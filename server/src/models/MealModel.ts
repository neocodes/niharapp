import db from '../db/connection.js';
import { v4 as uuidv4 } from 'uuid';
import { Meal, FoodItem, DailyNutrition } from '../types/index.js';

export class MealModel {
  static async create(userId: string, meal: Omit<Meal, 'id' | 'user_id' | 'created_at'>): Promise<Meal> {
    const id = uuidv4();

    // Calculate totals from foods if not provided
    let { calories, protein, carbs, fat, fiber } = meal;

    if (meal.foods && meal.foods.length > 0) {
      calories = meal.foods.reduce((sum, f) => sum + (f.calories || 0), 0);
      protein = meal.foods.reduce((sum, f) => sum + (f.protein || 0), 0);
      carbs = meal.foods.reduce((sum, f) => sum + (f.carbs || 0), 0);
      fat = meal.foods.reduce((sum, f) => sum + (f.fat || 0), 0);
      fiber = meal.foods.reduce((sum, f) => sum + (f.fiber || 0), 0);
    }

    const stmt = db.prepare(`
      INSERT INTO meals (
        id, user_id, meal_datetime, meal_type, photo_url, foods,
        calories, protein, carbs, fat, fiber, confidence, user_verified, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      userId,
      meal.meal_datetime,
      meal.meal_type || null,
      meal.photo_url || null,
      JSON.stringify(meal.foods),
      calories,
      protein,
      carbs,
      fat,
      fiber || 0,
      meal.confidence || null,
      meal.user_verified ? 1 : 0,
      meal.notes || null
    );

    // Update daily nutrition totals
    await this.updateDailyNutrition(userId, meal.meal_datetime.split('T')[0]);

    return this.findById(id) as Promise<Meal>;
  }

  static async findById(id: string): Promise<Meal | null> {
    const stmt = db.prepare('SELECT * FROM meals WHERE id = ?');
    const result = stmt.get(id) as (Meal & { foods: string; user_verified: number }) | null;

    if (result) {
      result.foods = JSON.parse(result.foods as string);
      result.user_verified = Boolean(result.user_verified);
    }

    return result;
  }

  static async update(id: string, updates: Partial<Meal>): Promise<Meal> {
    const fields: string[] = [];
    const values: unknown[] = [];

    if (updates.foods !== undefined) {
      fields.push('foods = ?');
      values.push(JSON.stringify(updates.foods));

      // Recalculate totals
      const calories = updates.foods.reduce((sum, f) => sum + (f.calories || 0), 0);
      const protein = updates.foods.reduce((sum, f) => sum + (f.protein || 0), 0);
      const carbs = updates.foods.reduce((sum, f) => sum + (f.carbs || 0), 0);
      const fat = updates.foods.reduce((sum, f) => sum + (f.fat || 0), 0);
      const fiber = updates.foods.reduce((sum, f) => sum + (f.fiber || 0), 0);

      fields.push('calories = ?', 'protein = ?', 'carbs = ?', 'fat = ?', 'fiber = ?');
      values.push(calories, protein, carbs, fat, fiber);
    }

    if (updates.user_verified !== undefined) {
      fields.push('user_verified = ?');
      values.push(updates.user_verified ? 1 : 0);
    }

    if (updates.notes !== undefined) {
      fields.push('notes = ?');
      values.push(updates.notes);
    }

    if (fields.length > 0) {
      values.push(id);
      const stmt = db.prepare(`UPDATE meals SET ${fields.join(', ')} WHERE id = ?`);
      stmt.run(...values);

      // Update daily nutrition
      const meal = await this.findById(id);
      if (meal) {
        await this.updateDailyNutrition(meal.user_id, meal.meal_datetime.split('T')[0]);
      }
    }

    return this.findById(id) as Promise<Meal>;
  }

  static async delete(id: string): Promise<void> {
    const meal = await this.findById(id);
    if (!meal) return;

    const stmt = db.prepare('DELETE FROM meals WHERE id = ?');
    stmt.run(id);

    // Update daily nutrition
    await this.updateDailyNutrition(meal.user_id, meal.meal_datetime.split('T')[0]);
  }

  static async getByUser(userId: string, limit: number = 20): Promise<Meal[]> {
    const stmt = db.prepare(`
      SELECT * FROM meals
      WHERE user_id = ?
      ORDER BY meal_datetime DESC
      LIMIT ?
    `);

    const results = stmt.all(userId, limit) as (Meal & { foods: string; user_verified: number })[];
    return results.map(m => ({
      ...m,
      foods: JSON.parse(m.foods as string),
      user_verified: Boolean(m.user_verified)
    }));
  }

  static async getByDate(userId: string, date: string): Promise<Meal[]> {
    const stmt = db.prepare(`
      SELECT * FROM meals
      WHERE user_id = ? AND date(meal_datetime) = ?
      ORDER BY meal_datetime ASC
    `);

    const results = stmt.all(userId, date) as (Meal & { foods: string; user_verified: number })[];
    return results.map(m => ({
      ...m,
      foods: JSON.parse(m.foods as string),
      user_verified: Boolean(m.user_verified)
    }));
  }

  // Daily Nutrition Totals
  static async updateDailyNutrition(userId: string, date: string): Promise<void> {
    const meals = await this.getByDate(userId, date);

    const totals = meals.reduce(
      (acc, meal) => ({
        calories: acc.calories + (meal.calories || 0),
        protein: acc.protein + (meal.protein || 0),
        carbs: acc.carbs + (meal.carbs || 0),
        fat: acc.fat + (meal.fat || 0),
        fiber: acc.fiber + (meal.fiber || 0),
        count: acc.count + 1
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, count: 0 }
    );

    const existing = await this.getDailyNutrition(userId, date);

    if (existing) {
      const stmt = db.prepare(`
        UPDATE daily_nutrition SET
          total_calories = ?,
          total_protein = ?,
          total_carbs = ?,
          total_fat = ?,
          total_fiber = ?,
          meal_count = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ? AND date = ?
      `);
      stmt.run(totals.calories, totals.protein, totals.carbs, totals.fat, totals.fiber, totals.count, userId, date);
    } else {
      const id = uuidv4();
      const stmt = db.prepare(`
        INSERT INTO daily_nutrition (
          id, user_id, date, total_calories, total_protein,
          total_carbs, total_fat, total_fiber, meal_count
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      stmt.run(id, userId, date, totals.calories, totals.protein, totals.carbs, totals.fat, totals.fiber, totals.count);
    }
  }

  static async getDailyNutrition(userId: string, date: string): Promise<DailyNutrition | null> {
    const stmt = db.prepare('SELECT * FROM daily_nutrition WHERE user_id = ? AND date = ?');
    return stmt.get(userId, date) as DailyNutrition | null;
  }

  static async getWeeklyNutrition(userId: string): Promise<DailyNutrition[]> {
    const stmt = db.prepare(`
      SELECT * FROM daily_nutrition
      WHERE user_id = ? AND date >= date('now', '-7 days')
      ORDER BY date DESC
    `);
    return stmt.all(userId) as DailyNutrition[];
  }
}
