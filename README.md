# WhoopCoach

AI-powered fitness and nutrition coaching app with WHOOP integration.

## Features

### Core Features
- **Daily Dashboard**: Recovery score, sleep metrics, recommended training intensity, and nutrition progress
- **Workout Tracking**: Log workouts with exercises, sets, reps, and weights. Track progression and PRs
- **Meal Photo Logging**: Upload meal photos for AI-powered macro estimation. Edit and verify portions
- **Fridge Photo Inventory**: Scan your fridge to track inventory and generate shopping lists
- **WHOOP Integration**: OAuth connection to sync sleep, recovery, strain, HRV, and RHR data

### AI Agents
- **Coach Agent**: Generates personalized training recommendations based on recovery and goals
- **Nutrition Agent**: Analyzes meal photos and estimates macros using GPT-4 Vision
- **Pantry Agent**: Identifies fridge contents and generates shopping lists for protein goals
- **Notifier Agent**: Sends morning calls, sleep reminders, and recovery alerts

### Notifications
- Morning briefings with WHOOP data summary
- Sleep reminders based on recovery trends
- Workout reminders and grocery alerts
- Supports: Push, SMS, Phone Call, WhatsApp

### Shopping & Ordering
- Generate shopping lists based on protein shortfall
- Approve and order flow with store handoff
- Track order status (pending → approved → ordered → delivered)

## Tech Stack

### Backend
- Node.js + Express + TypeScript
- SQLite (better-sqlite3)
- OpenAI GPT-4 for AI agents
- Twilio for notifications
- WHOOP API integration

### Frontend
- React 18 + TypeScript
- Vite for bundling
- Tailwind CSS for styling
- Zustand for state management
- React Router for navigation

## Getting Started

### Prerequisites
- Node.js 18+
- npm or yarn
- OpenAI API key
- WHOOP developer account (for OAuth)
- Twilio account (for notifications)

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd niharapp
```

2. Install dependencies:
```bash
npm install
cd server && npm install
cd ../client && npm install
cd ..
```

3. Set up environment variables:
```bash
cp server/.env.example server/.env
# Edit server/.env with your API keys
```

4. Initialize the database:
```bash
cd server && npm run db:migrate
```

5. Start development servers:
```bash
npm run dev
```

The app will be available at:
- Frontend: http://localhost:5173
- Backend: http://localhost:3001

## Environment Variables

Create a `.env` file in the `server` directory:

```env
# Server
PORT=3001
NODE_ENV=development
JWT_SECRET=your-secret-key
ENCRYPTION_KEY=32-character-key-for-token-encryption

# Database
DATABASE_URL=./data/whoopcoach.db

# WHOOP OAuth
WHOOP_CLIENT_ID=your-client-id
WHOOP_CLIENT_SECRET=your-client-secret
WHOOP_REDIRECT_URI=http://localhost:3001/api/auth/whoop/callback

# OpenAI
OPENAI_API_KEY=your-openai-key

# Twilio (optional)
TWILIO_ACCOUNT_SID=your-account-sid
TWILIO_AUTH_TOKEN=your-auth-token
TWILIO_PHONE_NUMBER=+1234567890

# Frontend
FRONTEND_URL=http://localhost:5173
```

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login
- `GET /api/auth/me` - Get current user
- `PUT /api/auth/preferences` - Update preferences
- `PUT /api/auth/goals` - Update goals

### WHOOP
- `GET /api/whoop/connect` - Start OAuth flow
- `GET /api/whoop/callback` - OAuth callback
- `POST /api/whoop/sync` - Manual data sync
- `GET /api/whoop/metrics/today` - Today's metrics

### Workouts
- `GET /api/workouts` - List workouts
- `POST /api/workouts` - Log workout
- `GET /api/workouts/recommendation/today` - Get AI recommendation

### Meals
- `POST /api/meals/photo` - Upload meal photo
- `POST /api/meals/describe` - Describe meal for analysis
- `GET /api/meals/progress/today` - Daily nutrition progress

### Inventory
- `POST /api/inventory/scan` - Scan fridge photo
- `GET /api/inventory/current` - Current inventory
- `POST /api/inventory/shopping-list/generate` - Generate shopping list
- `POST /api/inventory/shopping-list/:id/approve` - Approve and order

### Dashboard
- `GET /api/dashboard` - Full dashboard data
- `GET /api/dashboard/suggestions` - Quick action suggestions

## Database Schema

Main tables:
- `users` - User accounts
- `user_preferences` - Training and notification settings
- `goals` - Nutrition and fitness goals
- `whoop_tokens` - OAuth tokens (encrypted)
- `daily_metrics` - WHOOP data
- `workouts` - Workout logs
- `exercise_progress` - PR and progression tracking
- `meals` - Meal logs with photos
- `inventory` - Fridge inventory snapshots
- `shopping_lists` - Generated shopping lists
- `notifications` - Scheduled notifications
- `health_profiles` - Unified user health state

## License

MIT
