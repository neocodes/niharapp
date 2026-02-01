import { Router } from 'express';
import authRoutes from './auth.js';
import whoopRoutes from './whoop.js';
import workoutRoutes from './workouts.js';
import mealRoutes from './meals.js';
import inventoryRoutes from './inventory.js';
import dashboardRoutes from './dashboard.js';
import notificationRoutes from './notifications.js';

const router = Router();

// Health check
router.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Mount routes
router.use('/auth', authRoutes);
router.use('/whoop', whoopRoutes);
router.use('/workouts', workoutRoutes);
router.use('/meals', mealRoutes);
router.use('/inventory', inventoryRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/notifications', notificationRoutes);

export default router;
