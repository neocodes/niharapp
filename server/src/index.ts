import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import routes from './routes/index.js';
import { startScheduler } from './scheduler.js';

// Initialize database
import './db/connection.js';

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve uploaded files
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

// API routes
app.use('/api', routes);

// Error handling middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Error:', err);

  if (err.name === 'MulterError') {
    res.status(400).json({
      success: false,
      error: err.message,
    });
    return;
  }

  res.status(err.status || 500).json({
    success: false,
    error: process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message,
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Not found',
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════════════════════╗
║                                                           ║
║   🏋️  WhoopCoach API Server                                ║
║                                                           ║
║   Running on: http://localhost:${PORT}                      ║
║   Environment: ${process.env.NODE_ENV || 'development'}                           ║
║                                                           ║
║   Endpoints:                                              ║
║   - GET  /api/health          Health check                ║
║   - POST /api/auth/register   Register new user           ║
║   - POST /api/auth/login      Login                       ║
║   - GET  /api/dashboard       Dashboard data              ║
║   - GET  /api/whoop/connect   Start WHOOP OAuth           ║
║   - POST /api/workouts        Log workout                 ║
║   - POST /api/meals/photo     Upload meal photo           ║
║   - POST /api/inventory/scan  Scan fridge                 ║
║                                                           ║
╚═══════════════════════════════════════════════════════════╝
  `);

  // Start background scheduler
  if (process.env.NODE_ENV !== 'test') {
    startScheduler();
  }
});

export default app;
