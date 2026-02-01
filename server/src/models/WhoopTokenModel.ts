import db from '../db/connection.js';
import { v4 as uuidv4 } from 'uuid';
import { encrypt, decrypt } from '../utils/crypto.js';
import { WhoopTokens } from '../types/index.js';

export class WhoopTokenModel {
  static async save(
    userId: string,
    accessToken: string,
    refreshToken: string,
    expiresAt: Date,
    scopes?: string
  ): Promise<void> {
    const existing = await this.getByUserId(userId);

    // Encrypt tokens before storing
    const encryptedAccess = encrypt(accessToken);
    const encryptedRefresh = encrypt(refreshToken);

    if (existing) {
      const stmt = db.prepare(`
        UPDATE whoop_tokens SET
          access_token = ?,
          refresh_token = ?,
          expires_at = ?,
          scopes = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
      `);
      stmt.run(encryptedAccess, encryptedRefresh, expiresAt.toISOString(), scopes || null, userId);
    } else {
      const id = uuidv4();
      const stmt = db.prepare(`
        INSERT INTO whoop_tokens (
          id, user_id, access_token, refresh_token, expires_at, scopes
        ) VALUES (?, ?, ?, ?, ?, ?)
      `);
      stmt.run(id, userId, encryptedAccess, encryptedRefresh, expiresAt.toISOString(), scopes || null);
    }
  }

  static async getByUserId(userId: string): Promise<WhoopTokens | null> {
    const stmt = db.prepare('SELECT * FROM whoop_tokens WHERE user_id = ?');
    const result = stmt.get(userId) as WhoopTokens | null;

    if (result) {
      // Decrypt tokens
      try {
        result.access_token = decrypt(result.access_token);
        result.refresh_token = decrypt(result.refresh_token);
      } catch {
        // If decryption fails, tokens might be stored in plain text (dev mode)
        console.warn('Token decryption failed, using raw values');
      }
    }

    return result;
  }

  static async isExpired(userId: string): Promise<boolean> {
    const tokens = await this.getByUserId(userId);
    if (!tokens) return true;

    const expiresAt = new Date(tokens.expires_at);
    const now = new Date();

    // Add 5 minute buffer
    now.setMinutes(now.getMinutes() + 5);

    return now >= expiresAt;
  }

  static async delete(userId: string): Promise<void> {
    const stmt = db.prepare('DELETE FROM whoop_tokens WHERE user_id = ?');
    stmt.run(userId);
  }

  static async hasTokens(userId: string): Promise<boolean> {
    const stmt = db.prepare('SELECT 1 FROM whoop_tokens WHERE user_id = ?');
    return stmt.get(userId) !== undefined;
  }
}
