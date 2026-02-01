import { Router, Request, Response } from 'express';
import { z } from 'zod';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { MealModel } from '../models/MealModel.js';
import { NutritionAgent } from '../agents/NutritionAgent.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

// Configure multer for file uploads
const uploadDir = path.join(process.cwd(), 'uploads', 'meals');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only JPEG, PNG, and WebP are allowed.'));
    }
  },
});

// Validation schemas
const foodItemSchema = z.object({
  name: z.string(),
  quantity: z.number(),
  unit: z.string(),
  calories: z.number(),
  protein: z.number(),
  carbs: z.number(),
  fat: z.number(),
  fiber: z.number().optional(),
});

const mealSchema = z.object({
  meal_datetime: z.string(),
  meal_type: z.enum(['breakfast', 'lunch', 'dinner', 'snack']).optional(),
  foods: z.array(foodItemSchema),
  notes: z.string().optional(),
});

const mealDescriptionSchema = z.object({
  description: z.string().min(1),
  meal_type: z.enum(['breakfast', 'lunch', 'dinner', 'snack']).optional(),
});

// Upload meal photo and analyze
router.post('/photo', authMiddleware, upload.single('photo'), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      res.status(400).json({ success: false, error: 'No photo uploaded' });
      return;
    }

    const mealType = req.body.meal_type as 'breakfast' | 'lunch' | 'dinner' | 'snack' | undefined;

    const nutritionAgent = new NutritionAgent();
    const meal = await nutritionAgent.analyzeMealPhoto(
      req.user!.userId,
      req.file.path,
      mealType
    );

    if (!meal) {
      res.status(500).json({ success: false, error: 'Failed to analyze meal photo' });
      return;
    }

    res.status(201).json({ success: true, data: meal });
  } catch (error) {
    console.error('Meal photo upload error:', error);
    res.status(500).json({ success: false, error: 'Failed to process meal photo' });
  }
});

// Analyze text description
router.post('/describe', authMiddleware, async (req: Request, res: Response) => {
  try {
    const data = mealDescriptionSchema.parse(req.body);

    const nutritionAgent = new NutritionAgent();
    const meal = await nutritionAgent.analyzeTextDescription(
      req.user!.userId,
      data.description,
      data.meal_type
    );

    if (!meal) {
      res.status(500).json({ success: false, error: 'Failed to analyze meal description' });
      return;
    }

    res.status(201).json({ success: true, data: meal });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors });
      return;
    }
    console.error('Meal describe error:', error);
    res.status(500).json({ success: false, error: 'Failed to analyze meal' });
  }
});

// Create meal manually
router.post('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    const data = mealSchema.parse(req.body);

    const meal = await MealModel.create(req.user!.userId, {
      ...data,
      calories: data.foods.reduce((sum, f) => sum + f.calories, 0),
      protein: data.foods.reduce((sum, f) => sum + f.protein, 0),
      carbs: data.foods.reduce((sum, f) => sum + f.carbs, 0),
      fat: data.foods.reduce((sum, f) => sum + f.fat, 0),
      fiber: data.foods.reduce((sum, f) => sum + (f.fiber || 0), 0),
      user_verified: true,
    });

    res.status(201).json({ success: true, data: meal });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors });
      return;
    }
    console.error('Create meal error:', error);
    res.status(500).json({ success: false, error: 'Failed to create meal' });
  }
});

// Get meals
router.get('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 20;
    const meals = await MealModel.getByUser(req.user!.userId, limit);

    res.json({ success: true, data: meals });
  } catch (error) {
    console.error('Get meals error:', error);
    res.status(500).json({ success: false, error: 'Failed to get meals' });
  }
});

// Get meals by date
router.get('/date/:date', authMiddleware, async (req: Request, res: Response) => {
  try {
    const meals = await MealModel.getByDate(req.user!.userId, req.params.date);
    res.json({ success: true, data: meals });
  } catch (error) {
    console.error('Get meals by date error:', error);
    res.status(500).json({ success: false, error: 'Failed to get meals' });
  }
});

// Get single meal
router.get('/:id', authMiddleware, async (req: Request, res: Response) => {
  try {
    const meal = await MealModel.findById(req.params.id);

    if (!meal) {
      res.status(404).json({ success: false, error: 'Meal not found' });
      return;
    }

    res.json({ success: true, data: meal });
  } catch (error) {
    console.error('Get meal error:', error);
    res.status(500).json({ success: false, error: 'Failed to get meal' });
  }
});

// Update meal (for user corrections)
router.put('/:id', authMiddleware, async (req: Request, res: Response) => {
  try {
    const updates: { foods?: any[]; user_verified?: boolean; notes?: string } = {};

    if (req.body.foods) {
      updates.foods = req.body.foods;
    }
    if (req.body.user_verified !== undefined) {
      updates.user_verified = req.body.user_verified;
    }
    if (req.body.notes !== undefined) {
      updates.notes = req.body.notes;
    }

    const meal = await MealModel.update(req.params.id, updates);
    res.json({ success: true, data: meal });
  } catch (error) {
    console.error('Update meal error:', error);
    res.status(500).json({ success: false, error: 'Failed to update meal' });
  }
});

// Delete meal
router.delete('/:id', authMiddleware, async (req: Request, res: Response) => {
  try {
    await MealModel.delete(req.params.id);
    res.json({ success: true, message: 'Meal deleted' });
  } catch (error) {
    console.error('Delete meal error:', error);
    res.status(500).json({ success: false, error: 'Failed to delete meal' });
  }
});

// Get daily progress
router.get('/progress/today', authMiddleware, async (req: Request, res: Response) => {
  try {
    const nutritionAgent = new NutritionAgent();
    const progress = await nutritionAgent.getDailyProgress(req.user!.userId);

    res.json({ success: true, data: progress });
  } catch (error) {
    console.error('Get progress error:', error);
    res.status(500).json({ success: false, error: 'Failed to get progress' });
  }
});

// Get meal suggestion
router.get('/suggestion/next', authMiddleware, async (req: Request, res: Response) => {
  try {
    const nutritionAgent = new NutritionAgent();
    const suggestion = await nutritionAgent.suggestNextMeal(req.user!.userId);

    res.json({ success: true, data: suggestion });
  } catch (error) {
    console.error('Get suggestion error:', error);
    res.status(500).json({ success: false, error: 'Failed to get suggestion' });
  }
});

// Get weekly nutrition
router.get('/nutrition/weekly', authMiddleware, async (req: Request, res: Response) => {
  try {
    const nutrition = await MealModel.getWeeklyNutrition(req.user!.userId);
    res.json({ success: true, data: nutrition });
  } catch (error) {
    console.error('Get weekly nutrition error:', error);
    res.status(500).json({ success: false, error: 'Failed to get weekly nutrition' });
  }
});

export default router;
