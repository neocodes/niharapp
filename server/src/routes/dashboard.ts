import { Router, Request, Response } from 'express';
import { UserModel, MetricsModel, WorkoutModel, MealModel } from '../models/index.js';
import { WhoopTokenModel } from '../models/WhoopTokenModel.js';
import { CoachAgent } from '../agents/CoachAgent.js';
import { NutritionAgent } from '../agents/NutritionAgent.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

// Get dashboard data
router.get('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.userId;
    const today = new Date().toISOString().split('T')[0];

    // Fetch all dashboard data in parallel
    const [
      user,
      preferences,
      goals,
      healthProfile,
      todayMetrics,
      recentMetrics,
      todayNutrition,
      recentWorkouts,
      whoopConnected,
    ] = await Promise.all([
      UserModel.findById(userId),
      UserModel.getPreferences(userId),
      UserModel.getGoals(userId),
      UserModel.getHealthProfile(userId),
      MetricsModel.getByDate(userId, today),
      MetricsModel.getRecent(userId, 7),
      MealModel.getDailyNutrition(userId, today),
      WorkoutModel.getByUser(userId, 5),
      WhoopTokenModel.hasTokens(userId),
    ]);

    // Get or generate today's training recommendation
    let recommendation = await WorkoutModel.getRecommendation(userId, today);
    if (!recommendation && todayMetrics) {
      const coachAgent = new CoachAgent();
      recommendation = await coachAgent.generateRecommendation(userId);
    }

    // Calculate nutrition progress
    const nutritionProgress = {
      calories: {
        consumed: todayNutrition?.total_calories || 0,
        target: goals?.calorie_target || 2000,
        percent: goals?.calorie_target
          ? Math.min(100, ((todayNutrition?.total_calories || 0) / goals.calorie_target) * 100)
          : 0,
      },
      protein: {
        consumed: todayNutrition?.total_protein || 0,
        target: goals?.protein_target || 150,
        percent: goals?.protein_target
          ? Math.min(100, ((todayNutrition?.total_protein || 0) / goals.protein_target) * 100)
          : 0,
      },
      carbs: {
        consumed: todayNutrition?.total_carbs || 0,
        target: goals?.carbs_target || 250,
        percent: goals?.carbs_target
          ? Math.min(100, ((todayNutrition?.total_carbs || 0) / goals.carbs_target) * 100)
          : 0,
      },
      fat: {
        consumed: todayNutrition?.total_fat || 0,
        target: goals?.fat_target || 65,
        percent: goals?.fat_target
          ? Math.min(100, ((todayNutrition?.total_fat || 0) / goals.fat_target) * 100)
          : 0,
      },
    };

    // Calculate recovery trend
    const recoveryTrend = recentMetrics.length >= 3
      ? {
          current: todayMetrics?.recovery_score || null,
          average: recentMetrics.reduce((sum, m) => sum + (m.recovery_score || 0), 0) / recentMetrics.length,
          trend: calculateTrend(recentMetrics.map(m => m.recovery_score || 0)),
        }
      : null;

    // Weekly workout stats
    const weeklyWorkouts = recentWorkouts.filter(w => {
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      return new Date(w.workout_date) > weekAgo;
    });

    res.json({
      success: true,
      data: {
        user: {
          id: user?.id,
          email: user?.email,
          timezone: user?.timezone,
        },
        preferences,
        goals,
        healthProfile,
        whoopConnected,

        // Today's data
        todayMetrics: todayMetrics
          ? {
              recovery: todayMetrics.recovery_score,
              sleep: todayMetrics.sleep_score,
              strain: todayMetrics.strain_score,
              strainTarget: todayMetrics.strain_target,
              hrv: todayMetrics.hrv,
              rhr: todayMetrics.rhr,
              sleepDuration: todayMetrics.sleep_duration_minutes,
            }
          : null,

        recoveryTrend,
        trainingRecommendation: recommendation
          ? {
              intensity: recommendation.recommended_intensity,
              recoveryLevel: recommendation.recovery_level,
              workoutType: recommendation.workout_suggestion?.type,
              reasoning: recommendation.reasoning,
            }
          : null,

        nutritionProgress,
        mealCount: todayNutrition?.meal_count || 0,

        weeklyStats: {
          workoutCount: weeklyWorkouts.length,
          totalVolume: weeklyWorkouts.reduce((sum, w) => sum + (w.total_volume || 0), 0),
          avgRecovery: recentMetrics.length > 0
            ? recentMetrics.reduce((sum, m) => sum + (m.recovery_score || 0), 0) / recentMetrics.length
            : null,
        },

        recentWorkouts: recentWorkouts.slice(0, 3).map(w => ({
          id: w.id,
          date: w.workout_date,
          name: w.name || w.workout_type,
          type: w.workout_type,
          exerciseCount: w.exercises.length,
        })),
      },
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ success: false, error: 'Failed to load dashboard' });
  }
});

// Get quick actions/suggestions
router.get('/suggestions', authMiddleware, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.userId;
    const suggestions: Array<{
      type: string;
      priority: 'high' | 'medium' | 'low';
      title: string;
      description: string;
      action: string;
    }> = [];

    // Check WHOOP connection
    const whoopConnected = await WhoopTokenModel.hasTokens(userId);
    if (!whoopConnected) {
      suggestions.push({
        type: 'setup',
        priority: 'high',
        title: 'Connect WHOOP',
        description: 'Link your WHOOP account for personalized training recommendations',
        action: '/settings/whoop',
      });
    }

    // Check nutrition progress
    const nutritionAgent = new NutritionAgent();
    const progress = await nutritionAgent.getDailyProgress(userId);

    if (progress.mealCount === 0) {
      suggestions.push({
        type: 'nutrition',
        priority: 'medium',
        title: 'Log your first meal',
        description: 'Track your nutrition to hit your protein target',
        action: '/meals/add',
      });
    } else if (progress.percentComplete.protein < 50 && new Date().getHours() > 14) {
      suggestions.push({
        type: 'nutrition',
        priority: 'high',
        title: 'Protein check',
        description: `You've hit ${progress.percentComplete.protein.toFixed(0)}% of your protein goal. ${progress.remaining.protein.toFixed(0)}g remaining.`,
        action: '/meals/suggestion',
      });
    }

    // Check today's workout
    const today = new Date().toISOString().split('T')[0];
    const todayWorkouts = await WorkoutModel.getByDateRange(userId, today, today);

    if (todayWorkouts.length === 0) {
      const recommendation = await WorkoutModel.getRecommendation(userId, today);
      if (recommendation && recommendation.recommended_intensity !== 'rest') {
        suggestions.push({
          type: 'workout',
          priority: 'medium',
          title: 'Training today',
          description: `Suggested: ${recommendation.recommended_intensity} intensity ${recommendation.workout_suggestion?.type || 'workout'}`,
          action: '/workouts/today',
        });
      }
    }

    // Check recovery trend
    const recentMetrics = await MetricsModel.getRecent(userId, 3);
    if (recentMetrics.length >= 3) {
      const avgRecovery = recentMetrics.reduce((sum, m) => sum + (m.recovery_score || 0), 0) / 3;
      if (avgRecovery < 40) {
        suggestions.push({
          type: 'recovery',
          priority: 'high',
          title: 'Recovery alert',
          description: 'Your recovery has been low. Consider rest and prioritizing sleep.',
          action: '/settings/sleep',
        });
      }
    }

    res.json({ success: true, data: suggestions });
  } catch (error) {
    console.error('Suggestions error:', error);
    res.status(500).json({ success: false, error: 'Failed to get suggestions' });
  }
});

// Helper function to calculate trend
function calculateTrend(values: number[]): 'up' | 'down' | 'stable' {
  if (values.length < 2) return 'stable';

  const recent = values.slice(0, Math.min(3, values.length));
  const older = values.slice(Math.min(3, values.length));

  if (older.length === 0) return 'stable';

  const recentAvg = recent.reduce((a, b) => a + b, 0) / recent.length;
  const olderAvg = older.reduce((a, b) => a + b, 0) / older.length;

  const diff = recentAvg - olderAvg;
  const threshold = olderAvg * 0.1; // 10% threshold

  if (diff > threshold) return 'up';
  if (diff < -threshold) return 'down';
  return 'stable';
}

export default router;
