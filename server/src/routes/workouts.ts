import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { WorkoutModel } from '../models/WorkoutModel.js';
import { CoachAgent } from '../agents/CoachAgent.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

// Validation schemas
const exerciseSchema = z.object({
  name: z.string(),
  sets: z.number().min(1),
  reps: z.union([z.number(), z.string()]),
  weight: z.number().optional(),
  rpe: z.number().min(1).max(10).optional(),
  notes: z.string().optional(),
});

const workoutSchema = z.object({
  workout_date: z.string(),
  workout_type: z.enum(['strength', 'cardio', 'mobility', 'hiit', 'sport']),
  name: z.string().optional(),
  exercises: z.array(exerciseSchema),
  duration_minutes: z.number().optional(),
  notes: z.string().optional(),
});

// Create workout
router.post('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    const data = workoutSchema.parse(req.body);
    const workout = await WorkoutModel.create(req.user!.userId, data);

    res.status(201).json({ success: true, data: workout });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors });
      return;
    }
    console.error('Create workout error:', error);
    res.status(500).json({ success: false, error: 'Failed to create workout' });
  }
});

// Get workouts
router.get('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 10;
    const workouts = await WorkoutModel.getByUser(req.user!.userId, limit);

    res.json({ success: true, data: workouts });
  } catch (error) {
    console.error('Get workouts error:', error);
    res.status(500).json({ success: false, error: 'Failed to get workouts' });
  }
});

// Get single workout
router.get('/:id', authMiddleware, async (req: Request, res: Response) => {
  try {
    const workout = await WorkoutModel.findById(req.params.id);

    if (!workout) {
      res.status(404).json({ success: false, error: 'Workout not found' });
      return;
    }

    res.json({ success: true, data: workout });
  } catch (error) {
    console.error('Get workout error:', error);
    res.status(500).json({ success: false, error: 'Failed to get workout' });
  }
});

// Get today's recommendation
router.get('/recommendation/today', authMiddleware, async (req: Request, res: Response) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    let recommendation = await WorkoutModel.getRecommendation(req.user!.userId, today);

    // Generate if not exists
    if (!recommendation) {
      const coachAgent = new CoachAgent();
      recommendation = await coachAgent.generateRecommendation(req.user!.userId);
    }

    res.json({ success: true, data: recommendation });
  } catch (error) {
    console.error('Get recommendation error:', error);
    res.status(500).json({ success: false, error: 'Failed to get recommendation' });
  }
});

// Generate new recommendation
router.post('/recommendation/generate', authMiddleware, async (req: Request, res: Response) => {
  try {
    const coachAgent = new CoachAgent();
    const recommendation = await coachAgent.generateRecommendation(req.user!.userId);

    if (!recommendation) {
      res.status(500).json({ success: false, error: 'Failed to generate recommendation' });
      return;
    }

    res.json({ success: true, data: recommendation });
  } catch (error) {
    console.error('Generate recommendation error:', error);
    res.status(500).json({ success: false, error: 'Failed to generate recommendation' });
  }
});

// Get exercise progress
router.get('/progress/:exerciseName', authMiddleware, async (req: Request, res: Response) => {
  try {
    const progress = await WorkoutModel.getExerciseProgress(
      req.user!.userId,
      req.params.exerciseName
    );

    res.json({ success: true, data: progress });
  } catch (error) {
    console.error('Get exercise progress error:', error);
    res.status(500).json({ success: false, error: 'Failed to get exercise progress' });
  }
});

// Get all exercise progress
router.get('/progress', authMiddleware, async (req: Request, res: Response) => {
  try {
    const progress = await WorkoutModel.getAllExerciseProgress(req.user!.userId);
    res.json({ success: true, data: progress });
  } catch (error) {
    console.error('Get all progress error:', error);
    res.status(500).json({ success: false, error: 'Failed to get exercise progress' });
  }
});

// Get progression suggestion for an exercise
router.get('/progression/:exerciseName', authMiddleware, async (req: Request, res: Response) => {
  try {
    const coachAgent = new CoachAgent();
    const suggestion = await coachAgent.getProgressionSuggestions(
      req.user!.userId,
      req.params.exerciseName
    );

    res.json({ success: true, data: suggestion });
  } catch (error) {
    console.error('Get progression error:', error);
    res.status(500).json({ success: false, error: 'Failed to get progression suggestion' });
  }
});

// Get weekly stats
router.get('/stats/weekly', authMiddleware, async (req: Request, res: Response) => {
  try {
    const [volume, count] = await Promise.all([
      WorkoutModel.getWeeklyVolume(req.user!.userId),
      WorkoutModel.getWorkoutCountThisWeek(req.user!.userId),
    ]);

    res.json({
      success: true,
      data: {
        total_volume: volume,
        workout_count: count,
      },
    });
  } catch (error) {
    console.error('Get weekly stats error:', error);
    res.status(500).json({ success: false, error: 'Failed to get weekly stats' });
  }
});

export default router;
