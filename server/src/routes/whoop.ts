import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { WhoopService } from '../services/WhoopService.js';
import { WhoopTokenModel } from '../models/WhoopTokenModel.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

// Store OAuth states temporarily (in production, use Redis or database)
const oauthStates = new Map<string, { userId: string; expiresAt: number }>();

// Start OAuth flow
router.get('/connect', authMiddleware, async (req: Request, res: Response) => {
  try {
    // Generate state for CSRF protection
    const state = crypto.randomBytes(32).toString('hex');

    // Store state with user ID (expires in 10 minutes)
    oauthStates.set(state, {
      userId: req.user!.userId,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });

    // Clean up expired states
    for (const [key, value] of oauthStates.entries()) {
      if (value.expiresAt < Date.now()) {
        oauthStates.delete(key);
      }
    }

    const authUrl = WhoopService.getAuthUrl(state);
    res.json({ success: true, data: { authUrl } });
  } catch (error) {
    console.error('WHOOP connect error:', error);
    res.status(500).json({ success: false, error: 'Failed to start OAuth flow' });
  }
});

// OAuth callback
router.get('/callback', async (req: Request, res: Response) => {
  try {
    const { code, state, error } = req.query;

    if (error) {
      res.redirect(`${process.env.FRONTEND_URL}/settings?whoop_error=${error}`);
      return;
    }

    if (!code || !state || typeof code !== 'string' || typeof state !== 'string') {
      res.redirect(`${process.env.FRONTEND_URL}/settings?whoop_error=invalid_request`);
      return;
    }

    // Verify state
    const storedState = oauthStates.get(state);
    if (!storedState || storedState.expiresAt < Date.now()) {
      res.redirect(`${process.env.FRONTEND_URL}/settings?whoop_error=invalid_state`);
      return;
    }

    const userId = storedState.userId;
    oauthStates.delete(state);

    // Exchange code for tokens
    const tokens = await WhoopService.exchangeCode(code);

    // Calculate expiration
    const expiresAt = new Date();
    expiresAt.setSeconds(expiresAt.getSeconds() + tokens.expires_in);

    // Save tokens
    await WhoopTokenModel.save(
      userId,
      tokens.access_token,
      tokens.refresh_token,
      expiresAt,
      tokens.scope
    );

    // Sync initial data
    const whoopService = await WhoopService.getClientForUser(userId);
    if (whoopService) {
      await whoopService.syncDailyMetrics();
    }

    res.redirect(`${process.env.FRONTEND_URL}/settings?whoop_connected=true`);
  } catch (error) {
    console.error('WHOOP callback error:', error);
    res.redirect(`${process.env.FRONTEND_URL}/settings?whoop_error=exchange_failed`);
  }
});

// Disconnect WHOOP
router.post('/disconnect', authMiddleware, async (req: Request, res: Response) => {
  try {
    await WhoopTokenModel.delete(req.user!.userId);
    res.json({ success: true, message: 'WHOOP disconnected' });
  } catch (error) {
    console.error('WHOOP disconnect error:', error);
    res.status(500).json({ success: false, error: 'Failed to disconnect WHOOP' });
  }
});

// Check connection status
router.get('/status', authMiddleware, async (req: Request, res: Response) => {
  try {
    const connected = await WhoopTokenModel.hasTokens(req.user!.userId);
    res.json({ success: true, data: { connected } });
  } catch (error) {
    console.error('WHOOP status error:', error);
    res.status(500).json({ success: false, error: 'Failed to check status' });
  }
});

// Manual sync
router.post('/sync', authMiddleware, async (req: Request, res: Response) => {
  try {
    const whoopService = await WhoopService.getClientForUser(req.user!.userId);

    if (!whoopService) {
      res.status(400).json({ success: false, error: 'WHOOP not connected' });
      return;
    }

    const metrics = await whoopService.syncDailyMetrics();

    res.json({
      success: true,
      data: metrics,
      message: 'WHOOP data synced successfully',
    });
  } catch (error) {
    console.error('WHOOP sync error:', error);
    res.status(500).json({ success: false, error: 'Failed to sync WHOOP data' });
  }
});

// Get today's metrics
router.get('/metrics/today', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { MetricsModel } = await import('../models/MetricsModel.js');
    const today = new Date().toISOString().split('T')[0];
    const metrics = await MetricsModel.getByDate(req.user!.userId, today);

    res.json({ success: true, data: metrics });
  } catch (error) {
    console.error('Get metrics error:', error);
    res.status(500).json({ success: false, error: 'Failed to get metrics' });
  }
});

// Get recent metrics
router.get('/metrics/recent', authMiddleware, async (req: Request, res: Response) => {
  try {
    const days = parseInt(req.query.days as string) || 7;
    const { MetricsModel } = await import('../models/MetricsModel.js');
    const metrics = await MetricsModel.getRecent(req.user!.userId, days);

    res.json({ success: true, data: metrics });
  } catch (error) {
    console.error('Get recent metrics error:', error);
    res.status(500).json({ success: false, error: 'Failed to get metrics' });
  }
});

// WHOOP webhook endpoint
router.post('/webhook', async (req: Request, res: Response) => {
  try {
    // In production, verify webhook signature
    const { type, user_id, data } = req.body;

    console.log('WHOOP webhook received:', type);

    // Handle different webhook types
    if (type === 'sleep.updated' || type === 'recovery.updated' || type === 'workout.updated') {
      // Find user by WHOOP user ID and sync their data
      // This would require storing the WHOOP user ID with our user
      // For now, log and acknowledge
      console.log('Webhook data:', data);
    }

    res.json({ success: true });
  } catch (error) {
    console.error('WHOOP webhook error:', error);
    res.status(500).json({ success: false });
  }
});

export default router;
