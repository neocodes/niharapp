import db from '../db/connection.js';
import { v4 as uuidv4 } from 'uuid';
import { Inventory, InventoryItem, ShoppingList, ShoppingItem } from '../types/index.js';

export class InventoryModel {
  static async create(
    userId: string,
    items: InventoryItem[],
    photoUrl?: string,
    confidence?: number
  ): Promise<Inventory> {
    const id = uuidv4();

    // Set expiration to 3 days from now (inventory becomes stale)
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 3);

    const stmt = db.prepare(`
      INSERT INTO inventory (
        id, user_id, scan_datetime, photo_url, items, confidence, expires_at
      ) VALUES (?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      userId,
      photoUrl || null,
      JSON.stringify(items),
      confidence || null,
      expiresAt.toISOString()
    );

    return this.findById(id) as Promise<Inventory>;
  }

  static async findById(id: string): Promise<Inventory | null> {
    const stmt = db.prepare('SELECT * FROM inventory WHERE id = ?');
    const result = stmt.get(id) as (Inventory & { items: string }) | null;

    if (result) {
      result.items = JSON.parse(result.items as string);
    }

    return result;
  }

  static async getLatest(userId: string): Promise<Inventory | null> {
    const stmt = db.prepare(`
      SELECT * FROM inventory
      WHERE user_id = ?
      ORDER BY scan_datetime DESC
      LIMIT 1
    `);

    const result = stmt.get(userId) as (Inventory & { items: string }) | null;

    if (result) {
      result.items = JSON.parse(result.items as string);
    }

    return result;
  }

  static async getHistory(userId: string, limit: number = 10): Promise<Inventory[]> {
    const stmt = db.prepare(`
      SELECT * FROM inventory
      WHERE user_id = ?
      ORDER BY scan_datetime DESC
      LIMIT ?
    `);

    const results = stmt.all(userId, limit) as (Inventory & { items: string })[];
    return results.map(i => ({
      ...i,
      items: JSON.parse(i.items as string)
    }));
  }

  static async updateItems(id: string, items: InventoryItem[]): Promise<Inventory> {
    const stmt = db.prepare('UPDATE inventory SET items = ? WHERE id = ?');
    stmt.run(JSON.stringify(items), id);
    return this.findById(id) as Promise<Inventory>;
  }
}

export class ShoppingListModel {
  static async create(
    userId: string,
    items: ShoppingItem[],
    storePreference?: string,
    notes?: string
  ): Promise<ShoppingList> {
    const id = uuidv4();

    // Calculate estimated total
    const estimatedTotal = items.reduce((sum, item) => sum + (item.estimated_price || 0), 0);

    const stmt = db.prepare(`
      INSERT INTO shopping_lists (
        id, user_id, items, status, store_preference, estimated_total, notes
      ) VALUES (?, ?, ?, 'pending', ?, ?, ?)
    `);

    stmt.run(
      id,
      userId,
      JSON.stringify(items),
      storePreference || null,
      estimatedTotal || null,
      notes || null
    );

    return this.findById(id) as Promise<ShoppingList>;
  }

  static async findById(id: string): Promise<ShoppingList | null> {
    const stmt = db.prepare('SELECT * FROM shopping_lists WHERE id = ?');
    const result = stmt.get(id) as (ShoppingList & { items: string }) | null;

    if (result) {
      result.items = JSON.parse(result.items as string);
    }

    return result;
  }

  static async getByUser(userId: string, limit: number = 10): Promise<ShoppingList[]> {
    const stmt = db.prepare(`
      SELECT * FROM shopping_lists
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT ?
    `);

    const results = stmt.all(userId, limit) as (ShoppingList & { items: string })[];
    return results.map(s => ({
      ...s,
      items: JSON.parse(s.items as string)
    }));
  }

  static async getPending(userId: string): Promise<ShoppingList[]> {
    const stmt = db.prepare(`
      SELECT * FROM shopping_lists
      WHERE user_id = ? AND status = 'pending'
      ORDER BY created_at DESC
    `);

    const results = stmt.all(userId) as (ShoppingList & { items: string })[];
    return results.map(s => ({
      ...s,
      items: JSON.parse(s.items as string)
    }));
  }

  static async updateStatus(
    id: string,
    status: ShoppingList['status'],
    orderUrl?: string,
    deliveryId?: string
  ): Promise<ShoppingList> {
    const stmt = db.prepare(`
      UPDATE shopping_lists SET
        status = ?,
        order_url = COALESCE(?, order_url),
        delivery_id = COALESCE(?, delivery_id)
      WHERE id = ?
    `);

    stmt.run(status, orderUrl || null, deliveryId || null, id);
    return this.findById(id) as Promise<ShoppingList>;
  }

  static async updateItems(id: string, items: ShoppingItem[]): Promise<ShoppingList> {
    const estimatedTotal = items.reduce((sum, item) => sum + (item.estimated_price || 0), 0);

    const stmt = db.prepare(`
      UPDATE shopping_lists SET items = ?, estimated_total = ? WHERE id = ?
    `);

    stmt.run(JSON.stringify(items), estimatedTotal, id);
    return this.findById(id) as Promise<ShoppingList>;
  }

  static async approve(id: string): Promise<ShoppingList> {
    return this.updateStatus(id, 'approved');
  }

  static async markOrdered(id: string, orderUrl: string, deliveryId?: string): Promise<ShoppingList> {
    return this.updateStatus(id, 'ordered', orderUrl, deliveryId);
  }

  static async markDelivered(id: string): Promise<ShoppingList> {
    return this.updateStatus(id, 'delivered');
  }
}
