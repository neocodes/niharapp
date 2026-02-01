import db from '../db/connection.js';
import { v4 as uuidv4 } from 'uuid';
import { DailyMetrics } from '../types/index.js';

export class MetricsModel {
  static async upsert(userId: string, date: string, metrics: Partial<DailyMetrics>): Promise<DailyMetrics> {
    const existing = await this.getByDate(userId, date);

    if (existing) {
      return this.update(existing.id, metrics);
    }

    return this.create(userId, date, metrics);
  }

  static async create(userId: string, date: string, metrics: Partial<DailyMetrics>): Promise<DailyMetrics> {
    const id = uuidv4();

    const stmt = db.prepare(`
      INSERT INTO daily_metrics (
        id, user_id, date, sleep_score, recovery_score, strain_score,
        strain_target, rhr, hrv, sleep_duration_minutes, sleep_efficiency,
        respiratory_rate, skin_temp, raw_data
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      userId,
      date,
      metrics.sleep_score ?? null,
      metrics.recovery_score ?? null,
      metrics.strain_score ?? null,
      metrics.strain_target ?? null,
      metrics.rhr ?? null,
      metrics.hrv ?? null,
      metrics.sleep_duration_minutes ?? null,
      metrics.sleep_efficiency ?? null,
      metrics.respiratory_rate ?? null,
      metrics.skin_temp ?? null,
      metrics.raw_data ?? null
    );

    return this.findById(id) as Promise<DailyMetrics>;
  }

  static async update(id: string, metrics: Partial<DailyMetrics>): Promise<DailyMetrics> {
    const fields: string[] = [];
    const values: unknown[] = [];

    const allowedFields = [
      'sleep_score', 'recovery_score', 'strain_score', 'strain_target',
      'rhr', 'hrv', 'sleep_duration_minutes', 'sleep_efficiency',
      'respiratory_rate', 'skin_temp', 'raw_data'
    ];

    for (const field of allowedFields) {
      if (metrics[field as keyof DailyMetrics] !== undefined) {
        fields.push(`${field} = ?`);
        values.push(metrics[field as keyof DailyMetrics]);
      }
    }

    if (fields.length > 0) {
      values.push(id);
      const stmt = db.prepare(`UPDATE daily_metrics SET ${fields.join(', ')} WHERE id = ?`);
      stmt.run(...values);
    }

    return this.findById(id) as Promise<DailyMetrics>;
  }

  static async findById(id: string): Promise<DailyMetrics | null> {
    const stmt = db.prepare('SELECT * FROM daily_metrics WHERE id = ?');
    return stmt.get(id) as DailyMetrics | null;
  }

  static async getByDate(userId: string, date: string): Promise<DailyMetrics | null> {
    const stmt = db.prepare('SELECT * FROM daily_metrics WHERE user_id = ? AND date = ?');
    return stmt.get(userId, date) as DailyMetrics | null;
  }

  static async getRecent(userId: string, days: number = 7): Promise<DailyMetrics[]> {
    const stmt = db.prepare(`
      SELECT * FROM daily_metrics
      WHERE user_id = ? AND date >= date('now', '-' || ? || ' days')
      ORDER BY date DESC
    `);
    return stmt.all(userId, days) as DailyMetrics[];
  }

  static async getDateRange(userId: string, startDate: string, endDate: string): Promise<DailyMetrics[]> {
    const stmt = db.prepare(`
      SELECT * FROM daily_metrics
      WHERE user_id = ? AND date >= ? AND date <= ?
      ORDER BY date DESC
    `);
    return stmt.all(userId, startDate, endDate) as DailyMetrics[];
  }

  static async getAverages(userId: string, days: number = 7): Promise<{
    avg_recovery: number | null;
    avg_sleep_score: number | null;
    avg_hrv: number | null;
    avg_rhr: number | null;
  }> {
    const stmt = db.prepare(`
      SELECT
        AVG(recovery_score) as avg_recovery,
        AVG(sleep_score) as avg_sleep_score,
        AVG(hrv) as avg_hrv,
        AVG(rhr) as avg_rhr
      FROM daily_metrics
      WHERE user_id = ? AND date >= date('now', '-' || ? || ' days')
    `);

    const result = stmt.get(userId, days) as {
      avg_recovery: number | null;
      avg_sleep_score: number | null;
      avg_hrv: number | null;
      avg_rhr: number | null;
    };

    return result;
  }
}
