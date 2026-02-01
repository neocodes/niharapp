import { create } from 'zustand';
import { auth } from '../lib/api';

interface User {
  id: string;
  email: string;
  timezone: string;
}

interface Preferences {
  wake_time: string;
  sleep_time: string;
  notification_enabled: boolean;
  notification_method: string;
  training_days_per_week: number;
  equipment_access: string;
  injuries?: string[];
}

interface Goals {
  goal_type: string;
  calorie_target: number;
  protein_target: number;
  carbs_target?: number;
  fat_target?: number;
  weight_goal?: number;
  current_weight?: number;
}

interface AuthState {
  user: User | null;
  preferences: Preferences | null;
  goals: Goals | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, phone?: string) => Promise<void>;
  logout: () => void;
  fetchUser: () => Promise<void>;
  updatePreferences: (data: Partial<Preferences>) => Promise<void>;
  updateGoals: (data: Partial<Goals>) => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  preferences: null,
  goals: null,
  isAuthenticated: !!localStorage.getItem('token'),
  isLoading: false,
  error: null,

  login: async (email: string, password: string) => {
    set({ isLoading: true, error: null });
    try {
      const { data } = await auth.login({ email, password });
      localStorage.setItem('token', data.data.token);
      set({
        user: data.data.user,
        isAuthenticated: true,
        isLoading: false,
      });
      await get().fetchUser();
    } catch (error: any) {
      set({
        error: error.response?.data?.error || 'Login failed',
        isLoading: false,
      });
      throw error;
    }
  },

  register: async (email: string, password: string, phone?: string) => {
    set({ isLoading: true, error: null });
    try {
      const { data } = await auth.register({ email, password, phone });
      localStorage.setItem('token', data.data.token);
      set({
        user: data.data.user,
        isAuthenticated: true,
        isLoading: false,
      });
      await get().fetchUser();
    } catch (error: any) {
      set({
        error: error.response?.data?.error || 'Registration failed',
        isLoading: false,
      });
      throw error;
    }
  },

  logout: () => {
    localStorage.removeItem('token');
    set({
      user: null,
      preferences: null,
      goals: null,
      isAuthenticated: false,
    });
  },

  fetchUser: async () => {
    try {
      const { data } = await auth.getMe();
      set({
        user: data.data.user,
        preferences: data.data.preferences,
        goals: data.data.goals,
      });
    } catch (error) {
      console.error('Failed to fetch user:', error);
    }
  },

  updatePreferences: async (updates: Partial<Preferences>) => {
    try {
      const { data } = await auth.updatePreferences(updates);
      set({ preferences: data.data });
    } catch (error: any) {
      set({ error: error.response?.data?.error || 'Update failed' });
      throw error;
    }
  },

  updateGoals: async (updates: Partial<Goals>) => {
    try {
      const { data } = await auth.updateGoals(updates);
      set({ goals: data.data });
    } catch (error: any) {
      set({ error: error.response?.data?.error || 'Update failed' });
      throw error;
    }
  },
}));
