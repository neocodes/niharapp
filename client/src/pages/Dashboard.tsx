import { useEffect, useState } from 'react';
import {
  Activity,
  Moon,
  Heart,
  TrendingUp,
  Dumbbell,
  UtensilsCrossed,
  AlertCircle,
  ChevronRight,
  Zap,
  RefreshCw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { dashboard, whoop } from '../lib/api';
import { cn, getRecoveryColor, getRecoveryBgColor, formatDuration } from '../lib/utils';

interface DashboardData {
  todayMetrics: {
    recovery: number;
    sleep: number;
    strain: number;
    strainTarget: number;
    hrv: number;
    rhr: number;
    sleepDuration: number;
  } | null;
  recoveryTrend: {
    current: number | null;
    average: number;
    trend: 'up' | 'down' | 'stable';
  } | null;
  trainingRecommendation: {
    intensity: string;
    recoveryLevel: string;
    workoutType: string;
    reasoning: string;
  } | null;
  nutritionProgress: {
    calories: { consumed: number; target: number; percent: number };
    protein: { consumed: number; target: number; percent: number };
    carbs: { consumed: number; target: number; percent: number };
    fat: { consumed: number; target: number; percent: number };
  };
  mealCount: number;
  weeklyStats: {
    workoutCount: number;
    totalVolume: number;
    avgRecovery: number | null;
  };
  recentWorkouts: Array<{
    id: string;
    date: string;
    name: string;
    type: string;
    exerciseCount: number;
  }>;
  whoopConnected: boolean;
}

export default function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const fetchDashboard = async () => {
    try {
      const response = await dashboard.get();
      setData(response.data.data);
    } catch (error) {
      console.error('Failed to fetch dashboard:', error);
    } finally {
      setLoading(false);
    }
  };

  const syncWhoop = async () => {
    setSyncing(true);
    try {
      await whoop.sync();
      await fetchDashboard();
    } catch (error) {
      console.error('Failed to sync WHOOP:', error);
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="text-center py-12">
        <AlertCircle className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <p className="text-gray-600">Failed to load dashboard data</p>
        <button onClick={fetchDashboard} className="btn btn-primary mt-4">
          Retry
        </button>
      </div>
    );
  }

  const { todayMetrics, trainingRecommendation, nutritionProgress, weeklyStats, whoopConnected } = data;

  return (
    <div className="space-y-6 animate-slide-up">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-gray-500">
            {new Date().toLocaleDateString('en-US', {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
          </p>
        </div>
        {whoopConnected && (
          <button
            onClick={syncWhoop}
            disabled={syncing}
            className="btn btn-secondary flex items-center gap-2"
          >
            <RefreshCw className={cn('w-4 h-4', syncing && 'animate-spin')} />
            {syncing ? 'Syncing...' : 'Sync WHOOP'}
          </button>
        )}
      </div>

      {/* WHOOP Connect Banner */}
      {!whoopConnected && (
        <div className="bg-gradient-to-r from-primary-600 to-primary-700 rounded-xl p-6 text-white">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-semibold mb-1">Connect your WHOOP</h3>
              <p className="text-primary-100">
                Link your WHOOP account for personalized training recommendations
              </p>
            </div>
            <Link to="/settings" className="btn bg-white text-primary-600 hover:bg-primary-50">
              Connect
            </Link>
          </div>
        </div>
      )}

      {/* Recovery & Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Recovery Score */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <span className="text-sm font-medium text-gray-500">Recovery</span>
            <Activity className="w-5 h-5 text-gray-400" />
          </div>
          {todayMetrics?.recovery ? (
            <>
              <div className={cn('text-3xl font-bold', getRecoveryColor(todayMetrics.recovery))}>
                {todayMetrics.recovery}%
              </div>
              <div className="mt-2 h-2 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className={cn('h-full rounded-full', getRecoveryBgColor(todayMetrics.recovery))}
                  style={{ width: `${todayMetrics.recovery}%` }}
                />
              </div>
            </>
          ) : (
            <div className="text-gray-400 text-lg">--</div>
          )}
        </div>

        {/* Sleep Score */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <span className="text-sm font-medium text-gray-500">Sleep</span>
            <Moon className="w-5 h-5 text-gray-400" />
          </div>
          {todayMetrics?.sleep ? (
            <>
              <div className="text-3xl font-bold text-gray-900">
                {todayMetrics.sleep}%
              </div>
              <div className="text-sm text-gray-500 mt-1">
                {todayMetrics.sleepDuration
                  ? formatDuration(todayMetrics.sleepDuration)
                  : '--'}
              </div>
            </>
          ) : (
            <div className="text-gray-400 text-lg">--</div>
          )}
        </div>

        {/* HRV */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <span className="text-sm font-medium text-gray-500">HRV</span>
            <Heart className="w-5 h-5 text-gray-400" />
          </div>
          {todayMetrics?.hrv ? (
            <>
              <div className="text-3xl font-bold text-gray-900">
                {Math.round(todayMetrics.hrv)}
              </div>
              <div className="text-sm text-gray-500 mt-1">ms (rMSSD)</div>
            </>
          ) : (
            <div className="text-gray-400 text-lg">--</div>
          )}
        </div>

        {/* Strain */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <span className="text-sm font-medium text-gray-500">Strain</span>
            <Zap className="w-5 h-5 text-gray-400" />
          </div>
          {todayMetrics?.strain !== undefined ? (
            <>
              <div className="text-3xl font-bold text-gray-900">
                {todayMetrics.strain.toFixed(1)}
              </div>
              <div className="text-sm text-gray-500 mt-1">
                Target: {todayMetrics.strainTarget?.toFixed(1) || '--'}
              </div>
            </>
          ) : (
            <div className="text-gray-400 text-lg">--</div>
          )}
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Training Recommendation */}
        <div className="lg:col-span-2 card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-gray-900">Today's Training</h3>
            <Link
              to="/workouts"
              className="text-sm text-primary-600 hover:text-primary-700 flex items-center gap-1"
            >
              View all <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          {trainingRecommendation ? (
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <div
                  className={cn(
                    'w-12 h-12 rounded-lg flex items-center justify-center',
                    trainingRecommendation.intensity === 'rest'
                      ? 'bg-gray-100'
                      : trainingRecommendation.intensity === 'light'
                      ? 'bg-green-100'
                      : trainingRecommendation.intensity === 'moderate'
                      ? 'bg-yellow-100'
                      : 'bg-red-100'
                  )}
                >
                  <Dumbbell
                    className={cn(
                      'w-6 h-6',
                      trainingRecommendation.intensity === 'rest'
                        ? 'text-gray-500'
                        : trainingRecommendation.intensity === 'light'
                        ? 'text-green-600'
                        : trainingRecommendation.intensity === 'moderate'
                        ? 'text-yellow-600'
                        : 'text-red-600'
                    )}
                  />
                </div>
                <div>
                  <h4 className="font-semibold text-gray-900 capitalize">
                    {trainingRecommendation.intensity} Intensity{' '}
                    {trainingRecommendation.workoutType}
                  </h4>
                  <p className="text-sm text-gray-500">
                    Recovery: {trainingRecommendation.recoveryLevel}
                  </p>
                </div>
              </div>
              <p className="text-gray-600">{trainingRecommendation.reasoning}</p>
              <Link to="/workouts" className="btn btn-primary inline-flex">
                Start Workout
              </Link>
            </div>
          ) : (
            <div className="text-center py-8">
              <Dumbbell className="w-12 h-12 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500">
                Connect WHOOP to get personalized training recommendations
              </p>
            </div>
          )}
        </div>

        {/* Nutrition Progress */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-gray-900">Today's Nutrition</h3>
            <Link
              to="/meals"
              className="text-sm text-primary-600 hover:text-primary-700 flex items-center gap-1"
            >
              Log meal <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="space-y-4">
            {/* Calories */}
            <div>
              <div className="flex items-center justify-between text-sm mb-1">
                <span className="text-gray-600">Calories</span>
                <span className="font-medium">
                  {nutritionProgress.calories.consumed} / {nutritionProgress.calories.target}
                </span>
              </div>
              <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-green-500 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, nutritionProgress.calories.percent)}%` }}
                />
              </div>
            </div>

            {/* Protein */}
            <div>
              <div className="flex items-center justify-between text-sm mb-1">
                <span className="text-gray-600">Protein</span>
                <span className="font-medium">
                  {nutritionProgress.protein.consumed}g / {nutritionProgress.protein.target}g
                </span>
              </div>
              <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-500 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, nutritionProgress.protein.percent)}%` }}
                />
              </div>
            </div>

            {/* Carbs */}
            <div>
              <div className="flex items-center justify-between text-sm mb-1">
                <span className="text-gray-600">Carbs</span>
                <span className="font-medium">
                  {nutritionProgress.carbs.consumed}g / {nutritionProgress.carbs.target}g
                </span>
              </div>
              <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-yellow-500 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, nutritionProgress.carbs.percent)}%` }}
                />
              </div>
            </div>

            {/* Fat */}
            <div>
              <div className="flex items-center justify-between text-sm mb-1">
                <span className="text-gray-600">Fat</span>
                <span className="font-medium">
                  {nutritionProgress.fat.consumed}g / {nutritionProgress.fat.target}g
                </span>
              </div>
              <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-purple-500 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, nutritionProgress.fat.percent)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Weekly Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card flex items-center gap-4">
          <div className="w-12 h-12 bg-primary-100 rounded-lg flex items-center justify-center">
            <Dumbbell className="w-6 h-6 text-primary-600" />
          </div>
          <div>
            <div className="text-2xl font-bold text-gray-900">{weeklyStats.workoutCount}</div>
            <div className="text-sm text-gray-500">Workouts this week</div>
          </div>
        </div>

        <div className="card flex items-center gap-4">
          <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
            <TrendingUp className="w-6 h-6 text-green-600" />
          </div>
          <div>
            <div className="text-2xl font-bold text-gray-900">
              {weeklyStats.totalVolume.toLocaleString()}
            </div>
            <div className="text-sm text-gray-500">Total volume (lbs)</div>
          </div>
        </div>

        <div className="card flex items-center gap-4">
          <div className="w-12 h-12 bg-yellow-100 rounded-lg flex items-center justify-center">
            <Activity className="w-6 h-6 text-yellow-600" />
          </div>
          <div>
            <div className="text-2xl font-bold text-gray-900">
              {weeklyStats.avgRecovery ? `${weeklyStats.avgRecovery.toFixed(0)}%` : '--'}
            </div>
            <div className="text-sm text-gray-500">Avg recovery</div>
          </div>
        </div>
      </div>
    </div>
  );
}
