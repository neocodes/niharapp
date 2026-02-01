// User Types
export interface User {
  id: string;
  email: string;
  phone?: string;
  password_hash: string;
  timezone: string;
  created_at: string;
  updated_at: string;
}

export interface UserPreferences {
  id: string;
  user_id: string;
  wake_time: string;
  sleep_time: string;
  notification_enabled: boolean;
  notification_method: 'push' | 'sms' | 'call' | 'whatsapp';
  training_days_per_week: number;
  equipment_access: 'home' | 'full_gym' | 'minimal';
  injuries?: string[];
  created_at: string;
  updated_at: string;
}

// WHOOP Types
export interface WhoopTokens {
  id: string;
  user_id: string;
  access_token: string;
  refresh_token: string;
  expires_at: string;
  scopes?: string;
  created_at: string;
  updated_at: string;
}

export interface DailyMetrics {
  id: string;
  user_id: string;
  date: string;
  sleep_score?: number;
  recovery_score?: number;
  strain_score?: number;
  strain_target?: number;
  rhr?: number;
  hrv?: number;
  sleep_duration_minutes?: number;
  sleep_efficiency?: number;
  respiratory_rate?: number;
  skin_temp?: number;
  raw_data?: string;
  created_at: string;
}

// Goals Types
export interface Goals {
  id: string;
  user_id: string;
  goal_type: 'cut' | 'bulk' | 'recomp' | 'maintain';
  calorie_target?: number;
  protein_target?: number;
  carbs_target?: number;
  fat_target?: number;
  weight_goal?: number;
  current_weight?: number;
  activity_level: 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
  created_at: string;
  updated_at: string;
}

// Workout Types
export interface Exercise {
  name: string;
  sets: number;
  reps: number | string; // Can be "8-12" range
  weight?: number;
  rpe?: number;
  notes?: string;
}

export interface Workout {
  id: string;
  user_id: string;
  workout_date: string;
  workout_type: 'strength' | 'cardio' | 'mobility' | 'hiit' | 'sport';
  name?: string;
  exercises: Exercise[];
  duration_minutes?: number;
  total_volume?: number;
  avg_rpe?: number;
  notes?: string;
  whoop_activity_id?: string;
  created_at: string;
}

export interface ExerciseProgress {
  id: string;
  user_id: string;
  exercise_name: string;
  current_weight?: number;
  current_reps?: number;
  current_sets?: number;
  pr_weight?: number;
  pr_reps?: number;
  last_performed?: string;
  progression_notes?: string;
  created_at: string;
  updated_at: string;
}

// Nutrition Types
export interface FoodItem {
  name: string;
  quantity: number;
  unit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
}

export interface Meal {
  id: string;
  user_id: string;
  meal_datetime: string;
  meal_type?: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  photo_url?: string;
  foods: FoodItem[];
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
  confidence?: number;
  user_verified: boolean;
  notes?: string;
  created_at: string;
}

export interface DailyNutrition {
  id: string;
  user_id: string;
  date: string;
  total_calories: number;
  total_protein: number;
  total_carbs: number;
  total_fat: number;
  total_fiber: number;
  meal_count: number;
  created_at: string;
  updated_at: string;
}

// Inventory Types
export interface InventoryItem {
  name: string;
  quantity: number;
  unit: string;
  category: 'protein' | 'carbs' | 'vegetables' | 'fruits' | 'dairy' | 'condiments' | 'other';
  estimated_servings?: number;
}

export interface Inventory {
  id: string;
  user_id: string;
  scan_datetime: string;
  photo_url?: string;
  items: InventoryItem[];
  confidence?: number;
  expires_at?: string;
  created_at: string;
}

// Shopping Types
export interface ShoppingItem {
  name: string;
  quantity: number;
  unit: string;
  category: string;
  priority: 'high' | 'medium' | 'low';
  estimated_price?: number;
}

export interface ShoppingList {
  id: string;
  user_id: string;
  created_at: string;
  items: ShoppingItem[];
  status: 'pending' | 'approved' | 'ordered' | 'delivered';
  store_preference?: string;
  estimated_total?: number;
  order_url?: string;
  delivery_id?: string;
  notes?: string;
}

// Notification Types
export interface Notification {
  id: string;
  user_id: string;
  type: 'morning_call' | 'sleep_reminder' | 'workout_reminder' | 'grocery_alert';
  scheduled_at: string;
  sent_at?: string;
  status: 'pending' | 'sent' | 'failed' | 'cancelled';
  message?: string;
  metadata?: Record<string, unknown>;
  error?: string;
  created_at: string;
}

// Training Recommendation Types
export interface TrainingRecommendation {
  id: string;
  user_id: string;
  date: string;
  recovery_level: 'low' | 'moderate' | 'high';
  recommended_intensity: 'rest' | 'light' | 'moderate' | 'high';
  workout_suggestion: {
    type: string;
    exercises: Exercise[];
    notes: string;
  };
  reasoning: string;
  created_at: string;
}

// Health Profile Types
export interface HealthProfile {
  id: string;
  user_id: string;
  protein_target?: number;
  calorie_target?: number;
  meal_timing_preferences?: {
    breakfast_time?: string;
    lunch_time?: string;
    dinner_time?: string;
    snack_times?: string[];
  };
  current_training_phase: 'base' | 'build' | 'peak' | 'recovery';
  training_volume_trend: 'increasing' | 'maintaining' | 'decreasing';
  recovery_trend: 'improving' | 'stable' | 'declining';
  days_since_deload: number;
  preferred_protein_sources?: string[];
  dietary_restrictions?: string[];
  grocery_store_preference?: string;
  avg_recovery_7d?: number;
  avg_sleep_score_7d?: number;
  weekly_training_volume?: number;
  created_at: string;
  updated_at: string;
}

// API Response Types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

// Auth Types
export interface AuthPayload {
  userId: string;
  email: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  phone?: string;
  timezone?: string;
}

// Dashboard Types
export interface DashboardData {
  user: {
    id: string;
    email: string;
    timezone: string;
  };
  todayMetrics?: DailyMetrics;
  todayNutrition?: DailyNutrition;
  goals?: Goals;
  trainingRecommendation?: TrainingRecommendation;
  recentWorkouts: Workout[];
  healthProfile?: HealthProfile;
}
