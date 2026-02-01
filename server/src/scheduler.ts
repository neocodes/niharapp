import cron from 'node-cron';
import { NotifierAgent } from './agents/NotifierAgent.js';
import { WhoopService } from './services/WhoopService.js';
import db from './db/connection.js';

export function startScheduler() {
  console.log('Starting notification scheduler...');

  // Process pending notifications every minute
  cron.schedule('* * * * *', async () => {
    try {
      const notifierAgent = new NotifierAgent();
      const sent = await notifierAgent.processAllPendingNotifications();
      if (sent > 0) {
        console.log(`Sent ${sent} notifications`);
      }
    } catch (error) {
      console.error('Notification scheduler error:', error);
    }
  });

  // Sync WHOOP data for all users every 30 minutes
  cron.schedule('*/30 * * * *', async () => {
    try {
      console.log('Running WHOOP sync job...');

      // Get all users with WHOOP tokens
      const stmt = db.prepare('SELECT DISTINCT user_id FROM whoop_tokens');
      const users = stmt.all() as { user_id: string }[];

      for (const { user_id } of users) {
        try {
          const whoopService = await WhoopService.getClientForUser(user_id);
          if (whoopService) {
            await whoopService.syncDailyMetrics();
          }
        } catch (error) {
          console.error(`Failed to sync WHOOP for user ${user_id}:`, error);
        }
      }

      console.log(`WHOOP sync completed for ${users.length} users`);
    } catch (error) {
      console.error('WHOOP sync job error:', error);
    }
  });

  // Schedule daily notifications at midnight
  cron.schedule('0 0 * * *', async () => {
    try {
      console.log('Scheduling daily notifications...');

      // Get all users with notifications enabled
      const stmt = db.prepare(`
        SELECT user_id, wake_time, sleep_time
        FROM user_preferences
        WHERE notification_enabled = 1
      `);
      const users = stmt.all() as { user_id: string; wake_time: string; sleep_time: string }[];

      const notifierAgent = new NotifierAgent();

      for (const user of users) {
        try {
          await notifierAgent.scheduleUserNotifications(user.user_id);
        } catch (error) {
          console.error(`Failed to schedule notifications for user ${user.user_id}:`, error);
        }
      }

      console.log(`Scheduled notifications for ${users.length} users`);
    } catch (error) {
      console.error('Daily notification scheduling error:', error);
    }
  });

  // Check recovery trends and send alerts every 6 hours
  cron.schedule('0 */6 * * *', async () => {
    try {
      console.log('Checking recovery trends...');

      // Get users with declining recovery
      const stmt = db.prepare(`
        SELECT user_id
        FROM user_preferences
        WHERE notification_enabled = 1
      `);
      const users = stmt.all() as { user_id: string }[];

      const notifierAgent = new NotifierAgent();

      for (const { user_id } of users) {
        try {
          const alert = await notifierAgent.checkRecoveryTrend(user_id);
          if (alert.shouldAlert) {
            // Create an alert notification
            const { NotificationModel } = await import('./models/NotificationModel.js');
            await NotificationModel.create(
              user_id,
              'sleep_reminder',
              new Date().toISOString(),
              alert.message
            );
          }
        } catch (error) {
          console.error(`Failed to check recovery for user ${user_id}:`, error);
        }
      }
    } catch (error) {
      console.error('Recovery trend check error:', error);
    }
  });

  console.log('Scheduler started');
}
