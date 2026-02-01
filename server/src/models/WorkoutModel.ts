import db from '../db/connection.js';
import { v4 as uuidv4 } from 'uuid';
import { Workout, Exercise, ExerciseProgress, TrainingRecommendation } from '../types/index.js';

export class WorkoutModel {
  static async create(userId: string, workout: Omit<Workout, 'id' | 'user_id' | 'created_at'>): Promise<Workout> {
    const id = uuidv4();

    const stmt = db.prepare(`
      INSERT INTO workouts (
        id, user_id, workout_date, workout_type, name, exercises,
        duration_minutes, total_volume, avg_rpe, notes, whoop_activity_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Calculate total volume if not provided
    let totalVolume = workout.total_volume;
    if (!totalVolume && workout.exercises) {
      totalVolume = workout.exercises.reduce((sum, ex) => {
        const reps = typeof ex.reps === 'string' ? parseInt(ex.reps) : ex.reps;
        return sum + (ex.sets * reps * (ex.weight || 0));
      }, 0);
    }

    stmt.run(
      id,
      userId,
      workout.workout_date,
      workout.workout_type,
      workout.name || null,
      JSON.stringify(workout.exercises),
      workout.duration_minutes || null,
      totalVolume || null,
      workout.avg_rpe || null,
      workout.notes || null,
      workout.whoop_activity_id || null
    );

    // Update exercise progress for each exercise
    for (const exercise of workout.exercises) {
      await this.updateExerciseProgress(userId, exercise);
    }

    return this.findById(id) as Promise<Workout>;
  }

  static async findById(id: string): Promise<Workout | null> {
    const stmt = db.prepare('SELECT * FROM workouts WHERE id = ?');
    const result = stmt.get(id) as (Workout & { exercises: string }) | null;

    if (result) {
      result.exercises = JSON.parse(result.exercises as string);
    }

    return result;
  }

  static async getByUser(userId: string, limit: number = 10): Promise<Workout[]> {
    const stmt = db.prepare(`
      SELECT * FROM workouts
      WHERE user_id = ?
      ORDER BY workout_date DESC
      LIMIT ?
    `);

    const results = stmt.all(userId, limit) as (Workout & { exercises: string })[];
    return results.map(w => ({
      ...w,
      exercises: JSON.parse(w.exercises as string)
    }));
  }

  static async getByDateRange(userId: string, startDate: string, endDate: string): Promise<Workout[]> {
    const stmt = db.prepare(`
      SELECT * FROM workouts
      WHERE user_id = ? AND workout_date >= ? AND workout_date <= ?
      ORDER BY workout_date DESC
    `);

    const results = stmt.all(userId, startDate, endDate) as (Workout & { exercises: string })[];
    return results.map(w => ({
      ...w,
      exercises: JSON.parse(w.exercises as string)
    }));
  }

  static async getWeeklyVolume(userId: string): Promise<number> {
    const stmt = db.prepare(`
      SELECT COALESCE(SUM(total_volume), 0) as total
      FROM workouts
      WHERE user_id = ? AND workout_date >= date('now', '-7 days')
    `);

    const result = stmt.get(userId) as { total: number };
    return result.total;
  }

  static async getWorkoutCountThisWeek(userId: string): Promise<number> {
    const stmt = db.prepare(`
      SELECT COUNT(*) as count
      FROM workouts
      WHERE user_id = ? AND workout_date >= date('now', '-7 days')
    `);

    const result = stmt.get(userId) as { count: number };
    return result.count;
  }

  // Exercise Progress Tracking
  static async updateExerciseProgress(userId: string, exercise: Exercise): Promise<void> {
    const existing = await this.getExerciseProgress(userId, exercise.name);
    const reps = typeof exercise.reps === 'string' ? parseInt(exercise.reps) : exercise.reps;

    if (existing) {
      // Update existing progress
      const isPR = exercise.weight && existing.pr_weight && exercise.weight > existing.pr_weight;

      const stmt = db.prepare(`
        UPDATE exercise_progress SET
          current_weight = ?,
          current_reps = ?,
          current_sets = ?,
          pr_weight = CASE WHEN ? > COALESCE(pr_weight, 0) THEN ? ELSE pr_weight END,
          pr_reps = CASE WHEN ? > COALESCE(pr_reps, 0) AND ? >= COALESCE(pr_weight, 0) THEN ? ELSE pr_reps END,
          last_performed = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ? AND exercise_name = ?
      `);

      stmt.run(
        exercise.weight || existing.current_weight,
        reps,
        exercise.sets,
        exercise.weight || 0,
        exercise.weight || 0,
        reps,
        exercise.weight || 0,
        reps,
        userId,
        exercise.name
      );
    } else {
      // Create new progress entry
      const id = uuidv4();
      const stmt = db.prepare(`
        INSERT INTO exercise_progress (
          id, user_id, exercise_name, current_weight, current_reps,
          current_sets, pr_weight, pr_reps, last_performed
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      `);

      stmt.run(
        id,
        userId,
        exercise.name,
        exercise.weight || null,
        reps,
        exercise.sets,
        exercise.weight || null,
        reps
      );
    }
  }

  static async getExerciseProgress(userId: string, exerciseName: string): Promise<ExerciseProgress | null> {
    const stmt = db.prepare(`
      SELECT * FROM exercise_progress
      WHERE user_id = ? AND exercise_name = ?
    `);
    return stmt.get(userId, exerciseName) as ExerciseProgress | null;
  }

  static async getAllExerciseProgress(userId: string): Promise<ExerciseProgress[]> {
    const stmt = db.prepare(`
      SELECT * FROM exercise_progress
      WHERE user_id = ?
      ORDER BY last_performed DESC
    `);
    return stmt.all(userId) as ExerciseProgress[];
  }

  // Training Recommendations
  static async saveRecommendation(
    userId: string,
    date: string,
    recommendation: Omit<TrainingRecommendation, 'id' | 'user_id' | 'date' | 'created_at'>
  ): Promise<TrainingRecommendation> {
    const id = uuidv4();

    // Use INSERT OR REPLACE to handle unique constraint
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO training_recommendations (
        id, user_id, date, recovery_level, recommended_intensity,
        workout_suggestion, reasoning
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      userId,
      date,
      recommendation.recovery_level,
      recommendation.recommended_intensity,
      JSON.stringify(recommendation.workout_suggestion),
      recommendation.reasoning
    );

    return this.getRecommendation(userId, date) as Promise<TrainingRecommendation>;
  }

  static async getRecommendation(userId: string, date: string): Promise<TrainingRecommendation | null> {
    const stmt = db.prepare(`
      SELECT * FROM training_recommendations
      WHERE user_id = ? AND date = ?
    `);

    const result = stmt.get(userId, date) as (TrainingRecommendation & { workout_suggestion: string }) | null;

    if (result) {
      result.workout_suggestion = JSON.parse(result.workout_suggestion as string);
    }

    return result;
  }
}
