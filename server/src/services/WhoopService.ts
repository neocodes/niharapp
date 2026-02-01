import axios, { AxiosInstance } from 'axios';
import { WhoopTokenModel } from '../models/WhoopTokenModel.js';
import { MetricsModel } from '../models/MetricsModel.js';
import { DailyMetrics } from '../types/index.js';

const WHOOP_API_BASE = 'https://api.prod.whoop.com/developer';
const WHOOP_AUTH_BASE = 'https://api.prod.whoop.com/oauth/oauth2';

interface WhoopCycle {
  id: number;
  user_id: number;
  start: string;
  end: string;
  timezone_offset: string;
  score_state: string;
  score: {
    strain: number;
    average_heart_rate: number;
    max_heart_rate: number;
    kilojoule: number;
  };
}

interface WhoopRecovery {
  cycle_id: number;
  sleep_id: number;
  user_id: number;
  created_at: string;
  updated_at: string;
  score_state: string;
  score: {
    user_calibrating: boolean;
    recovery_score: number;
    resting_heart_rate: number;
    hrv_rmssd_milli: number;
    spo2_percentage: number;
    skin_temp_celsius: number;
  };
}

interface WhoopSleep {
  id: number;
  user_id: number;
  created_at: string;
  updated_at: string;
  start: string;
  end: string;
  timezone_offset: string;
  nap: boolean;
  score_state: string;
  score: {
    stage_summary: {
      total_in_bed_time_milli: number;
      total_awake_time_milli: number;
      total_no_data_time_milli: number;
      total_light_sleep_time_milli: number;
      total_slow_wave_sleep_time_milli: number;
      total_rem_sleep_time_milli: number;
      sleep_cycle_count: number;
      disturbance_count: number;
    };
    sleep_needed: {
      baseline_milli: number;
      need_from_sleep_debt_milli: number;
      need_from_recent_strain_milli: number;
      need_from_recent_nap_milli: number;
    };
    respiratory_rate: number;
    sleep_performance_percentage: number;
    sleep_consistency_percentage: number;
    sleep_efficiency_percentage: number;
  };
}

export class WhoopService {
  private client: AxiosInstance;
  private userId: string;

  constructor(userId: string, accessToken: string) {
    this.userId = userId;
    this.client = axios.create({
      baseURL: WHOOP_API_BASE,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    });
  }

  static getAuthUrl(state: string): string {
    const clientId = process.env.WHOOP_CLIENT_ID;
    const redirectUri = process.env.WHOOP_REDIRECT_URI;

    const scopes = [
      'read:recovery',
      'read:cycles',
      'read:sleep',
      'read:workout',
      'read:profile',
      'read:body_measurement',
    ].join(' ');

    const params = new URLSearchParams({
      client_id: clientId || '',
      redirect_uri: redirectUri || '',
      response_type: 'code',
      scope: scopes,
      state,
    });

    return `${WHOOP_AUTH_BASE}/auth?${params.toString()}`;
  }

  static async exchangeCode(code: string): Promise<{
    access_token: string;
    refresh_token: string;
    expires_in: number;
    scope: string;
  }> {
    const response = await axios.post(
      `${WHOOP_AUTH_BASE}/token`,
      new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: process.env.WHOOP_CLIENT_ID || '',
        client_secret: process.env.WHOOP_CLIENT_SECRET || '',
        redirect_uri: process.env.WHOOP_REDIRECT_URI || '',
      }),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      }
    );

    return response.data;
  }

  static async refreshToken(refreshToken: string): Promise<{
    access_token: string;
    refresh_token: string;
    expires_in: number;
  }> {
    const response = await axios.post(
      `${WHOOP_AUTH_BASE}/token`,
      new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: process.env.WHOOP_CLIENT_ID || '',
        client_secret: process.env.WHOOP_CLIENT_SECRET || '',
      }),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      }
    );

    return response.data;
  }

  static async getClientForUser(userId: string): Promise<WhoopService | null> {
    const tokens = await WhoopTokenModel.getByUserId(userId);
    if (!tokens) return null;

    // Check if token is expired and refresh if needed
    if (await WhoopTokenModel.isExpired(userId)) {
      try {
        const newTokens = await WhoopService.refreshToken(tokens.refresh_token);
        const expiresAt = new Date();
        expiresAt.setSeconds(expiresAt.getSeconds() + newTokens.expires_in);

        await WhoopTokenModel.save(
          userId,
          newTokens.access_token,
          newTokens.refresh_token,
          expiresAt
        );

        return new WhoopService(userId, newTokens.access_token);
      } catch (error) {
        console.error('Failed to refresh WHOOP token:', error);
        return null;
      }
    }

    return new WhoopService(userId, tokens.access_token);
  }

  async getProfile(): Promise<{
    user_id: number;
    email: string;
    first_name: string;
    last_name: string;
  }> {
    const response = await this.client.get('/v1/user/profile/basic');
    return response.data;
  }

  async getCycles(startDate?: string, endDate?: string): Promise<WhoopCycle[]> {
    const params: Record<string, string> = {};
    if (startDate) params.start = startDate;
    if (endDate) params.end = endDate;

    const response = await this.client.get('/v1/cycle', { params });
    return response.data.records || [];
  }

  async getLatestCycle(): Promise<WhoopCycle | null> {
    const cycles = await this.getCycles();
    return cycles.length > 0 ? cycles[0] : null;
  }

  async getRecovery(cycleId: number): Promise<WhoopRecovery | null> {
    try {
      const response = await this.client.get(`/v1/cycle/${cycleId}/recovery`);
      return response.data;
    } catch {
      return null;
    }
  }

  async getLatestRecovery(): Promise<WhoopRecovery | null> {
    const cycle = await this.getLatestCycle();
    if (!cycle) return null;
    return this.getRecovery(cycle.id);
  }

  async getSleepRecords(startDate?: string, endDate?: string): Promise<WhoopSleep[]> {
    const params: Record<string, string> = {};
    if (startDate) params.start = startDate;
    if (endDate) params.end = endDate;

    const response = await this.client.get('/v1/activity/sleep', { params });
    return response.data.records || [];
  }

  async getLatestSleep(): Promise<WhoopSleep | null> {
    const sleeps = await this.getSleepRecords();
    return sleeps.length > 0 ? sleeps[0] : null;
  }

  async syncDailyMetrics(): Promise<DailyMetrics | null> {
    try {
      const [cycle, recovery, sleep] = await Promise.all([
        this.getLatestCycle(),
        this.getLatestRecovery(),
        this.getLatestSleep(),
      ]);

      const today = new Date().toISOString().split('T')[0];

      const metrics: Partial<DailyMetrics> = {
        strain_score: cycle?.score?.strain,
        recovery_score: recovery?.score?.recovery_score,
        rhr: recovery?.score?.resting_heart_rate,
        hrv: recovery?.score?.hrv_rmssd_milli,
        skin_temp: recovery?.score?.skin_temp_celsius,
        sleep_score: sleep?.score?.sleep_performance_percentage,
        sleep_duration_minutes: sleep?.score?.stage_summary
          ? Math.round(
              (sleep.score.stage_summary.total_in_bed_time_milli -
                sleep.score.stage_summary.total_awake_time_milli) /
                60000
            )
          : undefined,
        sleep_efficiency: sleep?.score?.sleep_efficiency_percentage,
        respiratory_rate: sleep?.score?.respiratory_rate,
        raw_data: JSON.stringify({ cycle, recovery, sleep }),
      };

      // Calculate strain target based on recovery
      if (recovery?.score?.recovery_score) {
        const recoveryScore = recovery.score.recovery_score;
        if (recoveryScore >= 67) {
          metrics.strain_target = 18; // High intensity day
        } else if (recoveryScore >= 34) {
          metrics.strain_target = 14; // Moderate intensity day
        } else {
          metrics.strain_target = 10; // Low intensity / recovery day
        }
      }

      return await MetricsModel.upsert(this.userId, today, metrics);
    } catch (error) {
      console.error('Failed to sync WHOOP metrics:', error);
      return null;
    }
  }
}
