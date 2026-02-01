import { Router, Request, Response } from 'express';
import { NotificationModel } from '../models/NotificationModel.js';
import { NotifierAgent } from '../agents/NotifierAgent.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

// Get user's notifications
router.get('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 20;
    const notifications = await NotificationModel.getByUser(req.user!.userId, limit);

    res.json({ success: true, data: notifications });
  } catch (error) {
    console.error('Get notifications error:', error);
    res.status(500).json({ success: false, error: 'Failed to get notifications' });
  }
});

// Get upcoming notifications
router.get('/upcoming', authMiddleware, async (req: Request, res: Response) => {
  try {
    const hours = parseInt(req.query.hours as string) || 24;
    const notifications = await NotificationModel.getUpcoming(req.user!.userId, hours);

    res.json({ success: true, data: notifications });
  } catch (error) {
    console.error('Get upcoming notifications error:', error);
    res.status(500).json({ success: false, error: 'Failed to get notifications' });
  }
});

// Get morning briefing preview
router.get('/morning-briefing', authMiddleware, async (req: Request, res: Response) => {
  try {
    const notifierAgent = new NotifierAgent();
    const briefing = await notifierAgent.generateMorningBriefing(req.user!.userId);

    if (!briefing) {
      res.status(500).json({ success: false, error: 'Failed to generate briefing' });
      return;
    }

    res.json({ success: true, data: briefing });
  } catch (error) {
    console.error('Morning briefing error:', error);
    res.status(500).json({ success: false, error: 'Failed to generate briefing' });
  }
});

// Get sleep reminder preview
router.get('/sleep-reminder', authMiddleware, async (req: Request, res: Response) => {
  try {
    const notifierAgent = new NotifierAgent();
    const reminder = await notifierAgent.generateSleepReminder(req.user!.userId);

    res.json({ success: true, data: { message: reminder } });
  } catch (error) {
    console.error('Sleep reminder error:', error);
    res.status(500).json({ success: false, error: 'Failed to generate reminder' });
  }
});

// Schedule notifications
router.post('/schedule', authMiddleware, async (req: Request, res: Response) => {
  try {
    const notifierAgent = new NotifierAgent();
    await notifierAgent.scheduleUserNotifications(req.user!.userId);

    res.json({ success: true, message: 'Notifications scheduled' });
  } catch (error) {
    console.error('Schedule notifications error:', error);
    res.status(500).json({ success: false, error: 'Failed to schedule notifications' });
  }
});

// Cancel notification
router.post('/:id/cancel', authMiddleware, async (req: Request, res: Response) => {
  try {
    await NotificationModel.cancel(req.params.id);
    res.json({ success: true, message: 'Notification cancelled' });
  } catch (error) {
    console.error('Cancel notification error:', error);
    res.status(500).json({ success: false, error: 'Failed to cancel notification' });
  }
});

// Cancel all pending notifications
router.post('/cancel-all', authMiddleware, async (req: Request, res: Response) => {
  try {
    const type = req.body.type as any;
    await NotificationModel.cancelAllPending(req.user!.userId, type);

    res.json({ success: true, message: 'Notifications cancelled' });
  } catch (error) {
    console.error('Cancel all notifications error:', error);
    res.status(500).json({ success: false, error: 'Failed to cancel notifications' });
  }
});

// Check recovery trend and get alert if needed
router.get('/recovery-alert', authMiddleware, async (req: Request, res: Response) => {
  try {
    const notifierAgent = new NotifierAgent();
    const alert = await notifierAgent.checkRecoveryTrend(req.user!.userId);

    res.json({ success: true, data: alert });
  } catch (error) {
    console.error('Recovery alert error:', error);
    res.status(500).json({ success: false, error: 'Failed to check recovery' });
  }
});

// Test notification (for development)
router.post('/test', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { type, message } = req.body;

    // Create a notification scheduled for now
    const notification = await NotificationModel.create(
      req.user!.userId,
      type || 'morning_call',
      new Date().toISOString(),
      message
    );

    // Send it immediately
    const notifierAgent = new NotifierAgent();
    const success = await notifierAgent.sendNotification(notification);

    res.json({
      success,
      data: notification,
      message: success ? 'Test notification sent' : 'Failed to send notification',
    });
  } catch (error) {
    console.error('Test notification error:', error);
    res.status(500).json({ success: false, error: 'Failed to send test notification' });
  }
});

export default router;
