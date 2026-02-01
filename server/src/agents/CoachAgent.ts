import { BaseAgent } from './BaseAgent.js';
import { UserModel, MetricsModel, WorkoutModel } from '../models/index.js';
import { HealthProfile, DailyMetrics, Workout, Exercise, TrainingRecommendation } from '../types/index.js';

interface WorkoutSuggestion {
  type: string;
  name: string;
  exercises: Exercise[];
  notes: string;
  estimated_duration: number;
}

interface TrainingPlan {
  recovery_level: 'low' | 'moderate' | 'high';
  recommended_intensity: 'rest' | 'light' | 'moderate' | 'high';
  workout_suggestion: WorkoutSuggestion;
  reasoning: string;
  key_actions: string[];
}

export class CoachAgent extends BaseAgent {
  private systemPrompt = `You are an expert fitness coach and exercise physiologist. Your role is to provide personalized training recommendations based on:
- WHOOP recovery data (HRV, sleep, strain)
- User's training history and progression
- Current goals (cut/bulk/recomp/maintain)
- Equipment access and injuries

Key principles:
1. Recovery-first approach: Low recovery = reduce intensity, focus on mobility/Zone 2
2. Progressive overload: When recovery is high, push for PRs or volume increases
3. Double progression: First add reps, then add weight
4. Deload every 4-6 weeks or when recovery trends down for 3+ days
5. Balance push/pull/legs and avoid training same muscles on consecutive days

Always provide specific, actionable recommendations with exercise names, sets, reps, and RPE targets.

Respond in JSON format with this structure:
{
  "recovery_level": "low" | "moderate" | "high",
  "recommended_intensity": "rest" | "light" | "moderate" | "high",
  "workout_suggestion": {
    "type": "strength" | "cardio" | "mobility" | "hiit" | "rest",
    "name": "string",
    "exercises": [
      {
        "name": "string",
        "sets": number,
        "reps": number | "8-12",
        "weight": number (optional),
        "rpe": number (6-10),
        "notes": "string" (optional)
      }
    ],
    "notes": "string",
    "estimated_duration": number (minutes)
  },
  "reasoning": "string",
  "key_actions": ["string", "string", "string"]
}`;

  async generateRecommendation(userId: string): Promise<TrainingRecommendation | null> {
    try {
      // Gather all context
      const [healthProfile, todayMetrics, recentMetrics, recentWorkouts, exerciseProgress] = await Promise.all([
        UserModel.getHealthProfile(userId),
        MetricsModel.getByDate(userId, new Date().toISOString().split('T')[0]),
        MetricsModel.getRecent(userId, 7),
        WorkoutModel.getByUser(userId, 10),
        WorkoutModel.getAllExerciseProgress(userId),
      ]);

      const goals = await UserModel.getGoals(userId);
      const preferences = await UserModel.getPreferences(userId);

      // Build context message
      const context = this.buildContext({
        healthProfile,
        todayMetrics,
        recentMetrics,
        recentWorkouts,
        exerciseProgress,
        goals,
        preferences,
      });

      // Get recommendation from AI
      const response = await this.chat(this.systemPrompt, context, {
        temperature: 0.7,
        responseFormat: 'json',
      });

      const plan = this.parseJSON<TrainingPlan>(response);
      if (!plan) return null;

      // Save recommendation
      const today = new Date().toISOString().split('T')[0];
      const recommendation = await WorkoutModel.saveRecommendation(userId, today, {
        recovery_level: plan.recovery_level,
        recommended_intensity: plan.recommended_intensity,
        workout_suggestion: plan.workout_suggestion,
        reasoning: plan.reasoning,
      });

      return recommendation;
    } catch (error) {
      console.error('CoachAgent error:', error);
      return null;
    }
  }

  private buildContext(data: {
    healthProfile: HealthProfile | null;
    todayMetrics: DailyMetrics | null;
    recentMetrics: DailyMetrics[];
    recentWorkouts: Workout[];
    exerciseProgress: Array<{
      exercise_name: string;
      current_weight?: number;
      current_reps?: number;
      pr_weight?: number;
    }>;
    goals: { goal_type: string; calorie_target?: number; protein_target?: number } | null;
    preferences: { training_days_per_week: number; equipment_access: string; injuries?: string[] } | null;
  }): string {
    const { healthProfile, todayMetrics, recentMetrics, recentWorkouts, exerciseProgress, goals, preferences } = data;

    // Calculate averages
    const avgRecovery = recentMetrics.length > 0
      ? recentMetrics.reduce((sum, m) => sum + (m.recovery_score || 0), 0) / recentMetrics.length
      : null;

    const avgSleep = recentMetrics.length > 0
      ? recentMetrics.reduce((sum, m) => sum + (m.sleep_score || 0), 0) / recentMetrics.length
      : null;

    // Check recovery trend
    let recoveryTrend = 'stable';
    if (recentMetrics.length >= 3) {
      const recent3 = recentMetrics.slice(0, 3);
      const avgRecent = recent3.reduce((sum, m) => sum + (m.recovery_score || 0), 0) / 3;
      if (avgRecent < (avgRecovery || 0) * 0.9) recoveryTrend = 'declining';
      else if (avgRecent > (avgRecovery || 0) * 1.1) recoveryTrend = 'improving';
    }

    // Identify muscle groups trained recently
    const recentMuscleGroups = new Set<string>();
    const muscleGroupMap: Record<string, string[]> = {
      chest: ['bench press', 'chest press', 'push-up', 'fly', 'incline'],
      back: ['row', 'pull-up', 'lat pulldown', 'deadlift'],
      shoulders: ['shoulder press', 'lateral raise', 'front raise', 'overhead'],
      biceps: ['curl', 'bicep'],
      triceps: ['tricep', 'pushdown', 'skull crusher', 'dip'],
      legs: ['squat', 'leg press', 'lunge', 'leg curl', 'leg extension', 'calf'],
      core: ['plank', 'crunch', 'ab', 'core'],
    };

    for (const workout of recentWorkouts.slice(0, 3)) {
      for (const exercise of workout.exercises) {
        const name = exercise.name.toLowerCase();
        for (const [group, keywords] of Object.entries(muscleGroupMap)) {
          if (keywords.some(k => name.includes(k))) {
            recentMuscleGroups.add(group);
          }
        }
      }
    }

    return `
## Current User Context

### Today's Metrics
- Recovery Score: ${todayMetrics?.recovery_score ?? 'N/A'}%
- Sleep Score: ${todayMetrics?.sleep_score ?? 'N/A'}%
- HRV: ${todayMetrics?.hrv ?? 'N/A'} ms
- Resting HR: ${todayMetrics?.rhr ?? 'N/A'} bpm
- Current Strain: ${todayMetrics?.strain_score ?? 0}
- Strain Target: ${todayMetrics?.strain_target ?? 'N/A'}

### 7-Day Averages
- Avg Recovery: ${avgRecovery?.toFixed(1) ?? 'N/A'}%
- Avg Sleep Score: ${avgSleep?.toFixed(1) ?? 'N/A'}%
- Recovery Trend: ${recoveryTrend}

### Training Status
- Training Phase: ${healthProfile?.current_training_phase ?? 'base'}
- Days Since Deload: ${healthProfile?.days_since_deload ?? 0}
- Weekly Volume Trend: ${healthProfile?.training_volume_trend ?? 'maintaining'}
- Workouts This Week: ${recentWorkouts.filter(w => {
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      return new Date(w.workout_date) > weekAgo;
    }).length}
- Recently Trained Muscle Groups: ${Array.from(recentMuscleGroups).join(', ') || 'None in last 3 workouts'}

### User Goals & Preferences
- Goal: ${goals?.goal_type ?? 'maintain'}
- Training Days/Week: ${preferences?.training_days_per_week ?? 4}
- Equipment: ${preferences?.equipment_access ?? 'full_gym'}
- Injuries/Limitations: ${preferences?.injuries?.join(', ') || 'None'}

### Recent PRs & Progression
${exerciseProgress.slice(0, 5).map(ep =>
  `- ${ep.exercise_name}: ${ep.current_weight ?? 'BW'}lbs x ${ep.current_reps ?? 0} (PR: ${ep.pr_weight ?? 'N/A'}lbs)`
).join('\n') || 'No exercise history yet'}

### Last 3 Workouts
${recentWorkouts.slice(0, 3).map(w =>
  `- ${w.workout_date.split('T')[0]}: ${w.name || w.workout_type} (${w.exercises.length} exercises, Volume: ${w.total_volume?.toFixed(0) ?? 'N/A'})`
).join('\n') || 'No recent workouts'}

Please generate today's training recommendation based on this data.
`;
  }

  async getProgressionSuggestions(userId: string, exerciseName: string): Promise<{
    suggested_weight: number;
    suggested_reps: number;
    suggested_sets: number;
    reasoning: string;
  } | null> {
    const progress = await WorkoutModel.getExerciseProgress(userId, exerciseName);
    if (!progress) return null;

    // Simple double progression logic
    const currentWeight = progress.current_weight || 0;
    const currentReps = progress.current_reps || 8;
    const currentSets = progress.current_sets || 3;

    let suggestedWeight = currentWeight;
    let suggestedReps = currentReps;
    const suggestedSets = currentSets;
    let reasoning = '';

    // If hit top of rep range, increase weight
    if (currentReps >= 12) {
      suggestedWeight = Math.ceil((currentWeight * 1.05) / 2.5) * 2.5; // Round to nearest 2.5
      suggestedReps = 8;
      reasoning = `You hit ${currentReps} reps last time. Increasing weight by ~5% and resetting to 8 reps.`;
    } else {
      // Otherwise, try to add 1-2 reps
      suggestedReps = Math.min(currentReps + 1, 12);
      reasoning = `Aim to add 1 rep from your previous ${currentReps} reps at ${currentWeight}lbs.`;
    }

    return {
      suggested_weight: suggestedWeight,
      suggested_reps: suggestedReps,
      suggested_sets: suggestedSets,
      reasoning,
    };
  }
}
