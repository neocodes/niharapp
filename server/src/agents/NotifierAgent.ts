import { BaseAgent } from './BaseAgent.js';
import { NotificationModel } from '../models/NotificationModel.js';
import { MetricsModel } from '../models/MetricsModel.js';
import { UserModel, WorkoutModel } from '../models/index.js';
import { Notification, DailyMetrics, TrainingRecommendation } from '../types/index.js';
import Twilio from 'twilio';

interface MorningBriefing {
  greeting: string;
  sleep_summary: string;
  recovery_insight: string;
  training_recommendation: string;
  key_actions: string[];
  full_message: string;
}

export class NotifierAgent extends BaseAgent {
  private twilioClient: Twilio.Twilio | null = null;

  constructor() {
    super();
    if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
      this.twilioClient = Twilio(
        process.env.TWILIO_ACCOUNT_SID,
        process.env.TWILIO_AUTH_TOKEN
      );
    }
  }

  private morningBriefingPrompt = `You are a supportive health coach delivering a morning briefing.
Create a brief, motivating message based on the user's WHOOP data and training plan.

Keep it:
- Concise (under 200 words for voice, under 500 characters for text)
- Actionable with 1-2 key priorities
- Encouraging but honest about recovery status
- Natural and conversational

Format for voice delivery (will be read aloud).`;

  private sleepReminderPrompt = `You are a supportive health coach helping someone maintain good sleep habits.
Create a brief, friendly reminder to start winding down for bed.

Keep it:
- Short (under 100 words)
- Non-judgmental
- Include 1-2 practical tips
- Reference their recovery trend if declining`;

  async generateMorningBriefing(userId: string): Promise<MorningBriefing | null> {
    try {
      const today = new Date().toISOString().split('T')[0];

      const [metrics, recentMetrics, recommendation, preferences] = await Promise.all([
        MetricsModel.getByDate(userId, today),
        MetricsModel.getRecent(userId, 7),
        WorkoutModel.getRecommendation(userId, today),
        UserModel.getPreferences(userId),
      ]);

      // Check recovery trend
      const avgRecovery = recentMetrics.length > 0
        ? recentMetrics.reduce((sum, m) => sum + (m.recovery_score || 0), 0) / recentMetrics.length
        : null;

      const context = `
## Today's WHOOP Data
- Sleep Score: ${metrics?.sleep_score ?? 'N/A'}%
- Recovery: ${metrics?.recovery_score ?? 'N/A'}%
- HRV: ${metrics?.hrv ?? 'N/A'} ms
- Resting HR: ${metrics?.rhr ?? 'N/A'} bpm
- Sleep Duration: ${metrics?.sleep_duration_minutes ? Math.round(metrics.sleep_duration_minutes / 60 * 10) / 10 : 'N/A'} hours

## 7-Day Recovery Trend
- Average: ${avgRecovery?.toFixed(0) ?? 'N/A'}%
- Today vs Average: ${metrics?.recovery_score && avgRecovery ? (metrics.recovery_score > avgRecovery ? 'Above' : 'Below') : 'N/A'}

## Training Recommendation
- Suggested Intensity: ${recommendation?.recommended_intensity ?? 'moderate'}
- Workout Type: ${recommendation?.workout_suggestion?.type ?? 'strength'}
- Reasoning: ${recommendation?.reasoning ?? 'Based on your current recovery status'}

Generate a morning briefing message.`;

      const response = await this.chat(this.morningBriefingPrompt, context);

      // Parse or structure the response
      const lines = response.split('\n').filter(l => l.trim());
      const keyActions = lines.filter(l => l.startsWith('-') || l.startsWith('•')).map(l => l.replace(/^[-•]\s*/, ''));

      return {
        greeting: `Good morning! Your recovery is at ${metrics?.recovery_score ?? 'N/A'}%.`,
        sleep_summary: `You slept ${metrics?.sleep_duration_minutes ? Math.round(metrics.sleep_duration_minutes / 60 * 10) / 10 : 'N/A'} hours with a ${metrics?.sleep_score ?? 'N/A'}% sleep score.`,
        recovery_insight: `Your HRV is ${metrics?.hrv ?? 'N/A'}ms and resting heart rate is ${metrics?.rhr ?? 'N/A'} bpm.`,
        training_recommendation: `Today's recommendation: ${recommendation?.recommended_intensity ?? 'moderate'} intensity ${recommendation?.workout_suggestion?.type ?? 'workout'}.`,
        key_actions: keyActions.slice(0, 3),
        full_message: response,
      };
    } catch (error) {
      console.error('NotifierAgent morning briefing error:', error);
      return null;
    }
  }

  async generateSleepReminder(userId: string): Promise<string> {
    try {
      const recentMetrics = await MetricsModel.getRecent(userId, 3);
      const preferences = await UserModel.getPreferences(userId);

      const avgRecovery = recentMetrics.length > 0
        ? recentMetrics.reduce((sum, m) => sum + (m.recovery_score || 0), 0) / recentMetrics.length
        : null;

      const recoveryTrend = avgRecovery && avgRecovery < 50 ? 'declining' : 'stable';

      const context = `
User's target sleep time: ${preferences?.sleep_time ?? '23:00'}
Recent recovery trend: ${recoveryTrend}
Average recovery (last 3 days): ${avgRecovery?.toFixed(0) ?? 'N/A'}%

Generate a brief, friendly sleep reminder.`;

      return await this.chat(this.sleepReminderPrompt, context);
    } catch (error) {
      console.error('NotifierAgent sleep reminder error:', error);
      return "Time to start winding down! Put away screens and prepare for a good night's rest.";
    }
  }

  async sendNotification(notification: Notification): Promise<boolean> {
    const user = await UserModel.findById(notification.user_id);
    const preferences = await UserModel.getPreferences(notification.user_id);

    if (!user || !preferences?.notification_enabled) {
      await NotificationModel.cancel(notification.id);
      return false;
    }

    try {
      let message = notification.message;

      // Generate message if not provided
      if (!message) {
        if (notification.type === 'morning_call') {
          const briefing = await this.generateMorningBriefing(notification.user_id);
          message = briefing?.full_message || 'Good morning! Check your app for today\'s training plan.';
        } else if (notification.type === 'sleep_reminder') {
          message = await this.generateSleepReminder(notification.user_id);
        } else {
          message = 'Check your WhoopCoach app for updates.';
        }
      }

      // Send based on notification method
      const method = preferences.notification_method;

      if (method === 'sms' && this.twilioClient && user.phone) {
        await this.sendSMS(user.phone, message);
      } else if (method === 'call' && this.twilioClient && user.phone) {
        await this.makeCall(user.phone, message);
      } else if (method === 'whatsapp' && this.twilioClient && user.phone) {
        await this.sendWhatsApp(user.phone, message);
      }
      // For 'push', we would integrate with a push notification service

      await NotificationModel.markSent(notification.id);
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      await NotificationModel.markFailed(notification.id, errorMessage);
      console.error('Failed to send notification:', error);
      return false;
    }
  }

  private async sendSMS(phone: string, message: string): Promise<void> {
    if (!this.twilioClient) throw new Error('Twilio not configured');

    await this.twilioClient.messages.create({
      body: message,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: phone,
    });
  }

  private async makeCall(phone: string, message: string): Promise<void> {
    if (!this.twilioClient) throw new Error('Twilio not configured');

    // Create TwiML for the call
    const twiml = `
      <Response>
        <Say voice="alice">${this.escapeXml(message)}</Say>
        <Pause length="1"/>
        <Say voice="alice">Have a great day!</Say>
      </Response>
    `;

    await this.twilioClient.calls.create({
      twiml,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: phone,
    });
  }

  private async sendWhatsApp(phone: string, message: string): Promise<void> {
    if (!this.twilioClient) throw new Error('Twilio not configured');

    await this.twilioClient.messages.create({
      body: message,
      from: `whatsapp:${process.env.TWILIO_PHONE_NUMBER}`,
      to: `whatsapp:${phone}`,
    });
  }

  private escapeXml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  async processAllPendingNotifications(): Promise<number> {
    const pending = await NotificationModel.getPending();
    let sent = 0;

    for (const notification of pending) {
      const success = await this.sendNotification(notification);
      if (success) sent++;
    }

    return sent;
  }

  async scheduleUserNotifications(userId: string): Promise<void> {
    const preferences = await UserModel.getPreferences(userId);
    if (!preferences) return;

    // Cancel existing pending notifications
    await NotificationModel.cancelAllPending(userId);

    // Schedule new ones
    await NotificationModel.scheduleDailyNotifications(
      userId,
      preferences.wake_time,
      preferences.sleep_time
    );
  }

  async checkRecoveryTrend(userId: string): Promise<{
    shouldAlert: boolean;
    message: string;
  }> {
    const recentMetrics = await MetricsModel.getRecent(userId, 3);

    if (recentMetrics.length < 3) {
      return { shouldAlert: false, message: '' };
    }

    const avgRecovery = recentMetrics.reduce((sum, m) => sum + (m.recovery_score || 0), 0) / 3;

    if (avgRecovery < 40) {
      return {
        shouldAlert: true,
        message: `Your recovery has been low for 3 days straight (avg: ${avgRecovery.toFixed(0)}%). Consider taking a rest day and prioritizing sleep tonight.`,
      };
    }

    return { shouldAlert: false, message: '' };
  }
}
