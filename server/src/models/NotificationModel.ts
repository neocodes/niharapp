import db from '../db/connection.js';
import { v4 as uuidv4 } from 'uuid';
import { Notification } from '../types/index.js';

export class NotificationModel {
  static async create(
    userId: string,
    type: Notification['type'],
    scheduledAt: string,
    message?: string,
    metadata?: Record<string, unknown>
  ): Promise<Notification> {
    const id = uuidv4();

    const stmt = db.prepare(`
      INSERT INTO notifications (
        id, user_id, type, scheduled_at, message, metadata, status
      ) VALUES (?, ?, ?, ?, ?, ?, 'pending')
    `);

    stmt.run(
      id,
      userId,
      type,
      scheduledAt,
      message || null,
      metadata ? JSON.stringify(metadata) : null
    );

    return this.findById(id) as Promise<Notification>;
  }

  static async findById(id: string): Promise<Notification | null> {
    const stmt = db.prepare('SELECT * FROM notifications WHERE id = ?');
    const result = stmt.get(id) as (Notification & { metadata: string }) | null;

    if (result && result.metadata) {
      result.metadata = JSON.parse(result.metadata as string);
    }

    return result;
  }

  static async getPending(): Promise<Notification[]> {
    const stmt = db.prepare(`
      SELECT * FROM notifications
      WHERE status = 'pending' AND scheduled_at <= datetime('now')
      ORDER BY scheduled_at ASC
    `);

    const results = stmt.all() as (Notification & { metadata: string })[];
    return results.map(n => ({
      ...n,
      metadata: n.metadata ? JSON.parse(n.metadata as string) : undefined
    }));
  }

  static async getUpcoming(userId: string, hours: number = 24): Promise<Notification[]> {
    const stmt = db.prepare(`
      SELECT * FROM notifications
      WHERE user_id = ? AND status = 'pending'
        AND scheduled_at <= datetime('now', '+' || ? || ' hours')
      ORDER BY scheduled_at ASC
    `);

    const results = stmt.all(userId, hours) as (Notification & { metadata: string })[];
    return results.map(n => ({
      ...n,
      metadata: n.metadata ? JSON.parse(n.metadata as string) : undefined
    }));
  }

  static async getByUser(userId: string, limit: number = 20): Promise<Notification[]> {
    const stmt = db.prepare(`
      SELECT * FROM notifications
      WHERE user_id = ?
      ORDER BY scheduled_at DESC
      LIMIT ?
    `);

    const results = stmt.all(userId, limit) as (Notification & { metadata: string })[];
    return results.map(n => ({
      ...n,
      metadata: n.metadata ? JSON.parse(n.metadata as string) : undefined
    }));
  }

  static async markSent(id: string): Promise<void> {
    const stmt = db.prepare(`
      UPDATE notifications SET
        status = 'sent',
        sent_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
    stmt.run(id);
  }

  static async markFailed(id: string, error: string): Promise<void> {
    const stmt = db.prepare(`
      UPDATE notifications SET
        status = 'failed',
        error = ?
      WHERE id = ?
    `);
    stmt.run(error, id);
  }

  static async cancel(id: string): Promise<void> {
    const stmt = db.prepare(`
      UPDATE notifications SET status = 'cancelled' WHERE id = ?
    `);
    stmt.run(id);
  }

  static async cancelAllPending(userId: string, type?: Notification['type']): Promise<void> {
    if (type) {
      const stmt = db.prepare(`
        UPDATE notifications SET status = 'cancelled'
        WHERE user_id = ? AND type = ? AND status = 'pending'
      `);
      stmt.run(userId, type);
    } else {
      const stmt = db.prepare(`
        UPDATE notifications SET status = 'cancelled'
        WHERE user_id = ? AND status = 'pending'
      `);
      stmt.run(userId);
    }
  }

  static async scheduleDailyNotifications(userId: string, wakeTime: string, sleepTime: string): Promise<void> {
    const today = new Date().toISOString().split('T')[0];

    // Schedule morning call
    const morningTime = `${today}T${wakeTime}:00`;
    await this.create(userId, 'morning_call', morningTime);

    // Schedule sleep reminder (1 hour before sleep time)
    const [sleepHour, sleepMinute] = sleepTime.split(':').map(Number);
    let reminderHour = sleepHour - 1;
    if (reminderHour < 0) reminderHour = 23;
    const reminderTime = `${today}T${String(reminderHour).padStart(2, '0')}:${String(sleepMinute).padStart(2, '0')}:00`;
    await this.create(userId, 'sleep_reminder', reminderTime);
  }
}
