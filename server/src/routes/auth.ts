import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { UserModel } from '../models/UserModel.js';
import { generateToken } from '../utils/jwt.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

// Validation schemas
const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  phone: z.string().optional(),
  timezone: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

// Register
router.post('/register', async (req: Request, res: Response) => {
  try {
    const data = registerSchema.parse(req.body);

    // Check if user exists
    const existing = await UserModel.findByEmail(data.email);
    if (existing) {
      res.status(400).json({ success: false, error: 'Email already registered' });
      return;
    }

    // Create user
    const user = await UserModel.create(
      data.email,
      data.password,
      data.phone,
      data.timezone
    );

    // Generate token
    const token = generateToken({ userId: user.id, email: user.email });

    res.status(201).json({
      success: true,
      data: {
        token,
        user: {
          id: user.id,
          email: user.email,
          timezone: user.timezone,
        },
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors });
      return;
    }
    console.error('Register error:', error);
    res.status(500).json({ success: false, error: 'Registration failed' });
  }
});

// Login
router.post('/login', async (req: Request, res: Response) => {
  try {
    const data = loginSchema.parse(req.body);

    // Find user
    const user = await UserModel.findByEmail(data.email);
    if (!user) {
      res.status(401).json({ success: false, error: 'Invalid credentials' });
      return;
    }

    // Verify password
    const valid = await UserModel.verifyPassword(user, data.password);
    if (!valid) {
      res.status(401).json({ success: false, error: 'Invalid credentials' });
      return;
    }

    // Generate token
    const token = generateToken({ userId: user.id, email: user.email });

    res.json({
      success: true,
      data: {
        token,
        user: {
          id: user.id,
          email: user.email,
          timezone: user.timezone,
        },
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors });
      return;
    }
    console.error('Login error:', error);
    res.status(500).json({ success: false, error: 'Login failed' });
  }
});

// Get current user
router.get('/me', authMiddleware, async (req: Request, res: Response) => {
  try {
    const user = await UserModel.findById(req.user!.userId);
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const [preferences, goals, healthProfile] = await Promise.all([
      UserModel.getPreferences(user.id),
      UserModel.getGoals(user.id),
      UserModel.getHealthProfile(user.id),
    ]);

    res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          phone: user.phone,
          timezone: user.timezone,
        },
        preferences,
        goals,
        healthProfile,
      },
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ success: false, error: 'Failed to get user' });
  }
});

// Update preferences
router.put('/preferences', authMiddleware, async (req: Request, res: Response) => {
  try {
    await UserModel.updatePreferences(req.user!.userId, req.body);
    const preferences = await UserModel.getPreferences(req.user!.userId);

    res.json({ success: true, data: preferences });
  } catch (error) {
    console.error('Update preferences error:', error);
    res.status(500).json({ success: false, error: 'Failed to update preferences' });
  }
});

// Update goals
router.put('/goals', authMiddleware, async (req: Request, res: Response) => {
  try {
    await UserModel.updateGoals(req.user!.userId, req.body);
    const goals = await UserModel.getGoals(req.user!.userId);

    res.json({ success: true, data: goals });
  } catch (error) {
    console.error('Update goals error:', error);
    res.status(500).json({ success: false, error: 'Failed to update goals' });
  }
});

// Update health profile
router.put('/health-profile', authMiddleware, async (req: Request, res: Response) => {
  try {
    await UserModel.updateHealthProfile(req.user!.userId, req.body);
    const profile = await UserModel.getHealthProfile(req.user!.userId);

    res.json({ success: true, data: profile });
  } catch (error) {
    console.error('Update health profile error:', error);
    res.status(500).json({ success: false, error: 'Failed to update health profile' });
  }
});

export default router;
