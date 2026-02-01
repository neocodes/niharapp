import db from '../db/connection.js';
import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcryptjs';
import { User, UserPreferences, Goals, HealthProfile } from '../types/index.js';

export class UserModel {
  static async create(email: string, password: string, phone?: string, timezone?: string): Promise<User> {
    const id = uuidv4();
    const password_hash = await bcrypt.hash(password, 12);
    const tz = timezone || 'America/New_York';

    const stmt = db.prepare(`
      INSERT INTO users (id, email, password_hash, phone, timezone)
      VALUES (?, ?, ?, ?, ?)
    `);

    stmt.run(id, email.toLowerCase(), password_hash, phone || null, tz);

    // Create default preferences
    await this.createDefaultPreferences(id);

    // Create default goals
    await this.createDefaultGoals(id);

    // Create default health profile
    await this.createDefaultHealthProfile(id);

    return this.findById(id) as Promise<User>;
  }

  static async findById(id: string): Promise<User | null> {
    const stmt = db.prepare('SELECT * FROM users WHERE id = ?');
    return stmt.get(id) as User | null;
  }

  static async findByEmail(email: string): Promise<User | null> {
    const stmt = db.prepare('SELECT * FROM users WHERE email = ?');
    return stmt.get(email.toLowerCase()) as User | null;
  }

  static async verifyPassword(user: User, password: string): Promise<boolean> {
    return bcrypt.compare(password, user.password_hash);
  }

  static async updateTimezone(userId: string, timezone: string): Promise<void> {
    const stmt = db.prepare('UPDATE users SET timezone = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?');
    stmt.run(timezone, userId);
  }

  // Preferences
  static async createDefaultPreferences(userId: string): Promise<void> {
    const id = uuidv4();
    const stmt = db.prepare(`
      INSERT INTO user_preferences (id, user_id) VALUES (?, ?)
    `);
    stmt.run(id, userId);
  }

  static async getPreferences(userId: string): Promise<UserPreferences | null> {
    const stmt = db.prepare('SELECT * FROM user_preferences WHERE user_id = ?');
    const result = stmt.get(userId) as (UserPreferences & { injuries: string }) | null;
    if (result && result.injuries) {
      result.injuries = JSON.parse(result.injuries as string);
    }
    return result;
  }

  static async updatePreferences(userId: string, preferences: Partial<UserPreferences>): Promise<void> {
    const fields: string[] = [];
    const values: unknown[] = [];

    if (preferences.wake_time !== undefined) {
      fields.push('wake_time = ?');
      values.push(preferences.wake_time);
    }
    if (preferences.sleep_time !== undefined) {
      fields.push('sleep_time = ?');
      values.push(preferences.sleep_time);
    }
    if (preferences.notification_enabled !== undefined) {
      fields.push('notification_enabled = ?');
      values.push(preferences.notification_enabled ? 1 : 0);
    }
    if (preferences.notification_method !== undefined) {
      fields.push('notification_method = ?');
      values.push(preferences.notification_method);
    }
    if (preferences.training_days_per_week !== undefined) {
      fields.push('training_days_per_week = ?');
      values.push(preferences.training_days_per_week);
    }
    if (preferences.equipment_access !== undefined) {
      fields.push('equipment_access = ?');
      values.push(preferences.equipment_access);
    }
    if (preferences.injuries !== undefined) {
      fields.push('injuries = ?');
      values.push(JSON.stringify(preferences.injuries));
    }

    if (fields.length === 0) return;

    fields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(userId);

    const stmt = db.prepare(`
      UPDATE user_preferences SET ${fields.join(', ')} WHERE user_id = ?
    `);
    stmt.run(...values);
  }

  // Goals
  static async createDefaultGoals(userId: string): Promise<void> {
    const id = uuidv4();
    const stmt = db.prepare(`
      INSERT INTO goals (id, user_id, goal_type, calorie_target, protein_target)
      VALUES (?, ?, 'maintain', 2000, 150)
    `);
    stmt.run(id, userId);
  }

  static async getGoals(userId: string): Promise<Goals | null> {
    const stmt = db.prepare('SELECT * FROM goals WHERE user_id = ?');
    return stmt.get(userId) as Goals | null;
  }

  static async updateGoals(userId: string, goals: Partial<Goals>): Promise<void> {
    const fields: string[] = [];
    const values: unknown[] = [];

    const allowedFields = [
      'goal_type', 'calorie_target', 'protein_target', 'carbs_target',
      'fat_target', 'weight_goal', 'current_weight', 'activity_level'
    ];

    for (const field of allowedFields) {
      if (goals[field as keyof Goals] !== undefined) {
        fields.push(`${field} = ?`);
        values.push(goals[field as keyof Goals]);
      }
    }

    if (fields.length === 0) return;

    fields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(userId);

    const stmt = db.prepare(`
      UPDATE goals SET ${fields.join(', ')} WHERE user_id = ?
    `);
    stmt.run(...values);
  }

  // Health Profile
  static async createDefaultHealthProfile(userId: string): Promise<void> {
    const id = uuidv4();
    const stmt = db.prepare(`
      INSERT INTO health_profiles (
        id, user_id, current_training_phase, training_volume_trend,
        recovery_trend, days_since_deload
      ) VALUES (?, ?, 'base', 'maintaining', 'stable', 0)
    `);
    stmt.run(id, userId);
  }

  static async getHealthProfile(userId: string): Promise<HealthProfile | null> {
    const stmt = db.prepare('SELECT * FROM health_profiles WHERE user_id = ?');
    const result = stmt.get(userId) as HealthProfile | null;

    if (result) {
      // Parse JSON fields
      if (typeof result.meal_timing_preferences === 'string') {
        result.meal_timing_preferences = JSON.parse(result.meal_timing_preferences);
      }
      if (typeof result.preferred_protein_sources === 'string') {
        result.preferred_protein_sources = JSON.parse(result.preferred_protein_sources);
      }
      if (typeof result.dietary_restrictions === 'string') {
        result.dietary_restrictions = JSON.parse(result.dietary_restrictions);
      }
    }

    return result;
  }

  static async updateHealthProfile(userId: string, profile: Partial<HealthProfile>): Promise<void> {
    const fields: string[] = [];
    const values: unknown[] = [];

    const jsonFields = ['meal_timing_preferences', 'preferred_protein_sources', 'dietary_restrictions'];
    const allowedFields = [
      'protein_target', 'calorie_target', 'meal_timing_preferences',
      'current_training_phase', 'training_volume_trend', 'recovery_trend',
      'days_since_deload', 'preferred_protein_sources', 'dietary_restrictions',
      'grocery_store_preference', 'avg_recovery_7d', 'avg_sleep_score_7d',
      'weekly_training_volume'
    ];

    for (const field of allowedFields) {
      if (profile[field as keyof HealthProfile] !== undefined) {
        fields.push(`${field} = ?`);
        const value = profile[field as keyof HealthProfile];
        values.push(jsonFields.includes(field) ? JSON.stringify(value) : value);
      }
    }

    if (fields.length === 0) return;

    fields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(userId);

    const stmt = db.prepare(`
      UPDATE health_profiles SET ${fields.join(', ')} WHERE user_id = ?
    `);
    stmt.run(...values);
  }
}
