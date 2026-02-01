import { useEffect, useState } from 'react';
import {
  Dumbbell,
  Plus,
  ChevronRight,
  Calendar,
  TrendingUp,
  Clock,
  X,
} from 'lucide-react';
import { workouts } from '../lib/api';
import { cn, formatDate } from '../lib/utils';

interface Workout {
  id: string;
  workout_date: string;
  workout_type: string;
  name: string;
  exercises: Array<{
    name: string;
    sets: number;
    reps: number | string;
    weight?: number;
    rpe?: number;
  }>;
  duration_minutes?: number;
  total_volume?: number;
}

interface Recommendation {
  recovery_level: string;
  recommended_intensity: string;
  workout_suggestion: {
    type: string;
    name: string;
    exercises: Array<{
      name: string;
      sets: number;
      reps: number | string;
      weight?: number;
      rpe?: number;
      notes?: string;
    }>;
    notes: string;
    estimated_duration: number;
  };
  reasoning: string;
}

export default function Workouts() {
  const [workoutList, setWorkoutList] = useState<Workout[]>([]);
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null);
  const [loading, setLoading] = useState(true);
  const [showLogModal, setShowLogModal] = useState(false);
  const [logForm, setLogForm] = useState({
    name: '',
    workout_type: 'strength',
    exercises: [{ name: '', sets: 3, reps: '10', weight: 0 }],
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [workoutsRes, recRes] = await Promise.all([
        workouts.list(20),
        workouts.getRecommendation(),
      ]);
      setWorkoutList(workoutsRes.data.data);
      setRecommendation(recRes.data.data);
    } catch (error) {
      console.error('Failed to fetch workouts:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleLogWorkout = async () => {
    setSaving(true);
    try {
      await workouts.create({
        workout_date: new Date().toISOString(),
        workout_type: logForm.workout_type,
        name: logForm.name,
        exercises: logForm.exercises.filter((e) => e.name),
      });
      setShowLogModal(false);
      setLogForm({
        name: '',
        workout_type: 'strength',
        exercises: [{ name: '', sets: 3, reps: '10', weight: 0 }],
      });
      fetchData();
    } catch (error) {
      console.error('Failed to log workout:', error);
    } finally {
      setSaving(false);
    }
  };

  const startRecommendedWorkout = () => {
    if (recommendation?.workout_suggestion) {
      setLogForm({
        name: recommendation.workout_suggestion.name,
        workout_type: recommendation.workout_suggestion.type,
        exercises: recommendation.workout_suggestion.exercises.map((e) => ({
          name: e.name,
          sets: e.sets,
          reps: String(e.reps),
          weight: e.weight || 0,
        })),
      });
      setShowLogModal(true);
    }
  };

  const addExercise = () => {
    setLogForm({
      ...logForm,
      exercises: [...logForm.exercises, { name: '', sets: 3, reps: '10', weight: 0 }],
    });
  };

  const removeExercise = (index: number) => {
    setLogForm({
      ...logForm,
      exercises: logForm.exercises.filter((_, i) => i !== index),
    });
  };

  const updateExercise = (index: number, field: string, value: any) => {
    const updated = [...logForm.exercises];
    updated[index] = { ...updated[index], [field]: value };
    setLogForm({ ...logForm, exercises: updated });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Workouts</h1>
          <p className="text-gray-500">Track your training and progress</p>
        </div>
        <button
          onClick={() => setShowLogModal(true)}
          className="btn btn-primary flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Log Workout
        </button>
      </div>

      {/* Today's Recommendation */}
      {recommendation && (
        <div className="card bg-gradient-to-r from-primary-50 to-primary-100 border-primary-200">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="font-semibold text-gray-900 mb-2">
                Today's Recommended Workout
              </h3>
              <div className="flex items-center gap-4 mb-3">
                <span
                  className={cn(
                    'px-3 py-1 rounded-full text-sm font-medium',
                    recommendation.recommended_intensity === 'rest'
                      ? 'bg-gray-200 text-gray-700'
                      : recommendation.recommended_intensity === 'light'
                      ? 'bg-green-100 text-green-700'
                      : recommendation.recommended_intensity === 'moderate'
                      ? 'bg-yellow-100 text-yellow-700'
                      : 'bg-red-100 text-red-700'
                  )}
                >
                  {recommendation.recommended_intensity} intensity
                </span>
                <span className="text-sm text-gray-600">
                  {recommendation.workout_suggestion?.type}
                </span>
              </div>
              <p className="text-sm text-gray-600 mb-4">{recommendation.reasoning}</p>
              <button onClick={startRecommendedWorkout} className="btn btn-primary">
                Start This Workout
              </button>
            </div>
            <Dumbbell className="w-12 h-12 text-primary-300" />
          </div>
        </div>
      )}

      {/* Workout History */}
      <div className="card">
        <h3 className="font-semibold text-gray-900 mb-4">Workout History</h3>
        {workoutList.length === 0 ? (
          <div className="text-center py-8">
            <Dumbbell className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500">No workouts logged yet</p>
            <button
              onClick={() => setShowLogModal(true)}
              className="btn btn-primary mt-4"
            >
              Log Your First Workout
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {workoutList.map((workout) => (
              <div
                key={workout.id}
                className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-primary-100 rounded-lg flex items-center justify-center">
                    <Dumbbell className="w-5 h-5 text-primary-600" />
                  </div>
                  <div>
                    <h4 className="font-medium text-gray-900">
                      {workout.name || workout.workout_type}
                    </h4>
                    <div className="flex items-center gap-3 text-sm text-gray-500">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-4 h-4" />
                        {formatDate(workout.workout_date)}
                      </span>
                      <span>{workout.exercises.length} exercises</span>
                      {workout.total_volume && (
                        <span className="flex items-center gap-1">
                          <TrendingUp className="w-4 h-4" />
                          {workout.total_volume.toLocaleString()} lbs
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-gray-400" />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Log Workout Modal */}
      {showLogModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-gray-900/50"
            onClick={() => setShowLogModal(false)}
          />
          <div className="relative bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 p-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold">Log Workout</h3>
              <button
                onClick={() => setShowLogModal(false)}
                className="p-2 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div>
                <label className="label">Workout Name</label>
                <input
                  type="text"
                  value={logForm.name}
                  onChange={(e) => setLogForm({ ...logForm, name: e.target.value })}
                  className="input"
                  placeholder="e.g., Upper Body Push"
                />
              </div>

              <div>
                <label className="label">Type</label>
                <select
                  value={logForm.workout_type}
                  onChange={(e) => setLogForm({ ...logForm, workout_type: e.target.value })}
                  className="input"
                >
                  <option value="strength">Strength</option>
                  <option value="cardio">Cardio</option>
                  <option value="hiit">HIIT</option>
                  <option value="mobility">Mobility</option>
                  <option value="sport">Sport</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="label mb-0">Exercises</label>
                  <button
                    type="button"
                    onClick={addExercise}
                    className="text-sm text-primary-600 hover:text-primary-700"
                  >
                    + Add Exercise
                  </button>
                </div>

                <div className="space-y-3">
                  {logForm.exercises.map((exercise, index) => (
                    <div key={index} className="p-3 bg-gray-50 rounded-lg space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={exercise.name}
                          onChange={(e) => updateExercise(index, 'name', e.target.value)}
                          className="input flex-1"
                          placeholder="Exercise name"
                        />
                        {logForm.exercises.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeExercise(index)}
                            className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="text-xs text-gray-500">Sets</label>
                          <input
                            type="number"
                            value={exercise.sets}
                            onChange={(e) =>
                              updateExercise(index, 'sets', parseInt(e.target.value) || 0)
                            }
                            className="input"
                            min="1"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-gray-500">Reps</label>
                          <input
                            type="text"
                            value={exercise.reps}
                            onChange={(e) => updateExercise(index, 'reps', e.target.value)}
                            className="input"
                            placeholder="10"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-gray-500">Weight (lbs)</label>
                          <input
                            type="number"
                            value={exercise.weight}
                            onChange={(e) =>
                              updateExercise(index, 'weight', parseInt(e.target.value) || 0)
                            }
                            className="input"
                            min="0"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="sticky bottom-0 bg-white border-t border-gray-200 p-4 flex justify-end gap-3">
              <button
                onClick={() => setShowLogModal(false)}
                className="btn btn-secondary"
              >
                Cancel
              </button>
              <button
                onClick={handleLogWorkout}
                disabled={saving}
                className="btn btn-primary"
              >
                {saving ? 'Saving...' : 'Save Workout'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
