// Database Schema for WhoopCoach
// This defines all tables needed for the application

export const schema = `
-- Users table
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  password_hash TEXT NOT NULL,
  timezone TEXT DEFAULT 'America/New_York',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- User preferences
CREATE TABLE IF NOT EXISTS user_preferences (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  wake_time TEXT DEFAULT '07:00',
  sleep_time TEXT DEFAULT '23:00',
  notification_enabled INTEGER DEFAULT 1,
  notification_method TEXT DEFAULT 'push', -- push, sms, call, whatsapp
  training_days_per_week INTEGER DEFAULT 4,
  equipment_access TEXT DEFAULT 'full_gym', -- home, full_gym, minimal
  injuries TEXT, -- JSON array of injuries
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- WHOOP OAuth tokens (encrypted)
CREATE TABLE IF NOT EXISTS whoop_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  access_token TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  expires_at DATETIME NOT NULL,
  scopes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Daily WHOOP metrics
CREATE TABLE IF NOT EXISTS daily_metrics (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  date DATE NOT NULL,
  sleep_score REAL,
  recovery_score REAL,
  strain_score REAL,
  strain_target REAL,
  rhr REAL, -- resting heart rate
  hrv REAL, -- heart rate variability
  sleep_duration_minutes INTEGER,
  sleep_efficiency REAL,
  respiratory_rate REAL,
  skin_temp REAL,
  raw_data TEXT, -- JSON of full WHOOP response
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, date),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- User goals
CREATE TABLE IF NOT EXISTS goals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  goal_type TEXT NOT NULL DEFAULT 'maintain', -- cut, bulk, recomp, maintain
  calorie_target INTEGER,
  protein_target INTEGER,
  carbs_target INTEGER,
  fat_target INTEGER,
  weight_goal REAL,
  current_weight REAL,
  activity_level TEXT DEFAULT 'moderate', -- sedentary, light, moderate, active, very_active
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Workouts
CREATE TABLE IF NOT EXISTS workouts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  workout_date DATETIME NOT NULL,
  workout_type TEXT NOT NULL, -- strength, cardio, mobility, hiit, sport
  name TEXT,
  exercises TEXT, -- JSON array of exercises with sets/reps/weight
  duration_minutes INTEGER,
  total_volume REAL,
  avg_rpe REAL, -- rate of perceived exertion
  notes TEXT,
  whoop_activity_id TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Exercise library with progression tracking
CREATE TABLE IF NOT EXISTS exercise_progress (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  exercise_name TEXT NOT NULL,
  current_weight REAL,
  current_reps INTEGER,
  current_sets INTEGER,
  pr_weight REAL,
  pr_reps INTEGER,
  last_performed DATETIME,
  progression_notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, exercise_name),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Meals
CREATE TABLE IF NOT EXISTS meals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  meal_datetime DATETIME NOT NULL,
  meal_type TEXT, -- breakfast, lunch, dinner, snack
  photo_url TEXT,
  foods TEXT NOT NULL, -- JSON array of food items
  calories INTEGER,
  protein REAL,
  carbs REAL,
  fat REAL,
  fiber REAL,
  confidence REAL, -- AI confidence score
  user_verified INTEGER DEFAULT 0,
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Daily nutrition totals (cached for quick access)
CREATE TABLE IF NOT EXISTS daily_nutrition (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  date DATE NOT NULL,
  total_calories INTEGER DEFAULT 0,
  total_protein REAL DEFAULT 0,
  total_carbs REAL DEFAULT 0,
  total_fat REAL DEFAULT 0,
  total_fiber REAL DEFAULT 0,
  meal_count INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, date),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Pantry/Fridge inventory
CREATE TABLE IF NOT EXISTS inventory (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  scan_datetime DATETIME NOT NULL,
  photo_url TEXT,
  items TEXT NOT NULL, -- JSON array of items with quantities
  confidence REAL,
  expires_at DATETIME, -- when this inventory snapshot is considered stale
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Shopping lists
CREATE TABLE IF NOT EXISTS shopping_lists (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  items TEXT NOT NULL, -- JSON array of items
  status TEXT DEFAULT 'pending', -- pending, approved, ordered, delivered
  store_preference TEXT,
  estimated_total REAL,
  order_url TEXT,
  delivery_id TEXT,
  notes TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL, -- morning_call, sleep_reminder, workout_reminder, grocery_alert
  scheduled_at DATETIME NOT NULL,
  sent_at DATETIME,
  status TEXT DEFAULT 'pending', -- pending, sent, failed, cancelled
  message TEXT,
  metadata TEXT, -- JSON with additional data
  error TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Training recommendations (from Coach Agent)
CREATE TABLE IF NOT EXISTS training_recommendations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  date DATE NOT NULL,
  recovery_level TEXT, -- low, moderate, high
  recommended_intensity TEXT, -- rest, light, moderate, high
  workout_suggestion TEXT, -- JSON with suggested workout
  reasoning TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, date),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- User Health Profile (central data store for all agents)
CREATE TABLE IF NOT EXISTS health_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,

  -- Goals & Targets
  protein_target INTEGER,
  calorie_target INTEGER,
  meal_timing_preferences TEXT, -- JSON

  -- Training State
  current_training_phase TEXT, -- base, build, peak, recovery
  training_volume_trend TEXT, -- increasing, maintaining, decreasing
  recovery_trend TEXT, -- improving, stable, declining
  days_since_deload INTEGER DEFAULT 0,

  -- Typical Preferences
  preferred_protein_sources TEXT, -- JSON array
  dietary_restrictions TEXT, -- JSON array
  grocery_store_preference TEXT,

  -- Computed Insights
  avg_recovery_7d REAL,
  avg_sleep_score_7d REAL,
  weekly_training_volume REAL,

  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_daily_metrics_user_date ON daily_metrics(user_id, date);
CREATE INDEX IF NOT EXISTS idx_workouts_user_date ON workouts(user_id, workout_date);
CREATE INDEX IF NOT EXISTS idx_meals_user_date ON meals(user_id, meal_datetime);
CREATE INDEX IF NOT EXISTS idx_notifications_user_status ON notifications(user_id, status);
CREATE INDEX IF NOT EXISTS idx_notifications_scheduled ON notifications(scheduled_at, status);
`;

export const dropSchema = `
DROP TABLE IF EXISTS health_profiles;
DROP TABLE IF EXISTS training_recommendations;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS shopping_lists;
DROP TABLE IF EXISTS inventory;
DROP TABLE IF EXISTS daily_nutrition;
DROP TABLE IF EXISTS meals;
DROP TABLE IF EXISTS exercise_progress;
DROP TABLE IF EXISTS workouts;
DROP TABLE IF EXISTS goals;
DROP TABLE IF EXISTS daily_metrics;
DROP TABLE IF EXISTS whoop_tokens;
DROP TABLE IF EXISTS user_preferences;
DROP TABLE IF EXISTS users;
`;
