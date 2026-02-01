import { useEffect, useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  UtensilsCrossed,
  Camera,
  Plus,
  X,
  Check,
  AlertCircle,
  Upload,
} from 'lucide-react';
import { meals } from '../lib/api';
import { cn, formatDate, getMacroColor } from '../lib/utils';

interface Meal {
  id: string;
  meal_datetime: string;
  meal_type: string;
  photo_url?: string;
  foods: Array<{
    name: string;
    quantity: number;
    unit: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }>;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  confidence?: number;
  user_verified: boolean;
}

interface NutritionProgress {
  consumed: { calories: number; protein: number; carbs: number; fat: number };
  targets: { calories: number; protein: number; carbs: number; fat: number };
  remaining: { calories: number; protein: number; carbs: number; fat: number };
  percentComplete: { calories: number; protein: number; carbs: number; fat: number };
  mealCount: number;
}

export default function Meals() {
  const [mealList, setMealList] = useState<Meal[]>([]);
  const [progress, setProgress] = useState<NutritionProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [description, setDescription] = useState('');
  const [mealType, setMealType] = useState<string>('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [mealsRes, progressRes] = await Promise.all([
        meals.list(20),
        meals.getProgress(),
      ]);
      setMealList(mealsRes.data.data);
      setProgress(progressRes.data.data);
    } catch (error) {
      console.error('Failed to fetch meals:', error);
    } finally {
      setLoading(false);
    }
  };

  const onDrop = useCallback(
    async (acceptedFiles: File[]) => {
      if (acceptedFiles.length === 0) return;

      setUploading(true);
      try {
        await meals.uploadPhoto(acceptedFiles[0], mealType || undefined);
        setShowAddModal(false);
        setMealType('');
        fetchData();
      } catch (error) {
        console.error('Failed to upload meal photo:', error);
      } finally {
        setUploading(false);
      }
    },
    [mealType]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'image/*': ['.jpeg', '.jpg', '.png', '.webp'],
    },
    maxFiles: 1,
    disabled: uploading,
  });

  const handleDescribeMeal = async () => {
    if (!description.trim()) return;

    setUploading(true);
    try {
      await meals.describe(description, mealType || undefined);
      setShowAddModal(false);
      setDescription('');
      setMealType('');
      fetchData();
    } catch (error) {
      console.error('Failed to analyze meal:', error);
    } finally {
      setUploading(false);
    }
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
          <h1 className="text-2xl font-bold text-gray-900">Meals</h1>
          <p className="text-gray-500">Track your nutrition and macros</p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="btn btn-primary flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Log Meal
        </button>
      </div>

      {/* Today's Progress */}
      {progress && (
        <div className="card">
          <h3 className="font-semibold text-gray-900 mb-4">Today's Progress</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {(['calories', 'protein', 'carbs', 'fat'] as const).map((macro) => (
              <div key={macro} className="text-center">
                <div className="relative w-20 h-20 mx-auto mb-2">
                  <svg className="w-full h-full transform -rotate-90">
                    <circle
                      cx="40"
                      cy="40"
                      r="36"
                      fill="none"
                      stroke="#e5e7eb"
                      strokeWidth="8"
                    />
                    <circle
                      cx="40"
                      cy="40"
                      r="36"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="8"
                      strokeDasharray={`${(progress.percentComplete[macro] / 100) * 226} 226`}
                      className={cn(
                        macro === 'calories'
                          ? 'text-green-500'
                          : macro === 'protein'
                          ? 'text-blue-500'
                          : macro === 'carbs'
                          ? 'text-yellow-500'
                          : 'text-purple-500'
                      )}
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-sm font-semibold">
                      {Math.round(progress.percentComplete[macro])}%
                    </span>
                  </div>
                </div>
                <div className="text-sm font-medium text-gray-900 capitalize">{macro}</div>
                <div className="text-xs text-gray-500">
                  {progress.consumed[macro]}
                  {macro !== 'calories' ? 'g' : ''} / {progress.targets[macro]}
                  {macro !== 'calories' ? 'g' : ''}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Meal History */}
      <div className="card">
        <h3 className="font-semibold text-gray-900 mb-4">Recent Meals</h3>
        {mealList.length === 0 ? (
          <div className="text-center py-8">
            <UtensilsCrossed className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500">No meals logged yet</p>
            <button
              onClick={() => setShowAddModal(true)}
              className="btn btn-primary mt-4"
            >
              Log Your First Meal
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {mealList.map((meal) => (
              <div
                key={meal.id}
                className="p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 bg-primary-100 rounded-lg flex items-center justify-center flex-shrink-0">
                      <UtensilsCrossed className="w-5 h-5 text-primary-600" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-medium text-gray-900 capitalize">
                          {meal.meal_type || 'Meal'}
                        </h4>
                        {meal.user_verified ? (
                          <span className="flex items-center gap-1 text-xs text-green-600">
                            <Check className="w-3 h-3" />
                            Verified
                          </span>
                        ) : meal.confidence && meal.confidence < 0.7 ? (
                          <span className="flex items-center gap-1 text-xs text-yellow-600">
                            <AlertCircle className="w-3 h-3" />
                            Review
                          </span>
                        ) : null}
                      </div>
                      <p className="text-sm text-gray-500">{formatDate(meal.meal_datetime)}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {meal.foods.slice(0, 3).map((food, i) => (
                          <span
                            key={i}
                            className="px-2 py-1 bg-white rounded text-xs text-gray-600"
                          >
                            {food.name}
                          </span>
                        ))}
                        {meal.foods.length > 3 && (
                          <span className="px-2 py-1 text-xs text-gray-500">
                            +{meal.foods.length - 3} more
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-semibold text-gray-900">
                      {meal.calories} cal
                    </div>
                    <div className="text-xs text-gray-500">
                      P: {meal.protein}g | C: {meal.carbs}g | F: {meal.fat}g
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Meal Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-gray-900/50"
            onClick={() => setShowAddModal(false)}
          />
          <div className="relative bg-white rounded-xl shadow-xl w-full max-w-lg">
            <div className="border-b border-gray-200 p-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold">Log Meal</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-2 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div>
                <label className="label">Meal Type (Optional)</label>
                <select
                  value={mealType}
                  onChange={(e) => setMealType(e.target.value)}
                  className="input"
                >
                  <option value="">Auto-detect</option>
                  <option value="breakfast">Breakfast</option>
                  <option value="lunch">Lunch</option>
                  <option value="dinner">Dinner</option>
                  <option value="snack">Snack</option>
                </select>
              </div>

              {/* Photo Upload */}
              <div>
                <label className="label">Upload Photo</label>
                <div
                  {...getRootProps()}
                  className={cn(
                    'border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors',
                    isDragActive
                      ? 'border-primary-500 bg-primary-50'
                      : 'border-gray-300 hover:border-gray-400',
                    uploading && 'opacity-50 cursor-not-allowed'
                  )}
                >
                  <input {...getInputProps()} />
                  {uploading ? (
                    <div className="flex flex-col items-center">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600 mb-2" />
                      <p className="text-gray-600">Analyzing meal...</p>
                    </div>
                  ) : (
                    <>
                      <Upload className="w-10 h-10 text-gray-400 mx-auto mb-2" />
                      <p className="text-gray-600">
                        Drag & drop a photo or click to browse
                      </p>
                      <p className="text-sm text-gray-400 mt-1">
                        AI will estimate the nutritional content
                      </p>
                    </>
                  )}
                </div>
              </div>

              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-gray-200" />
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-2 bg-white text-gray-500">or</span>
                </div>
              </div>

              {/* Text Description */}
              <div>
                <label className="label">Describe Your Meal</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="input min-h-[100px]"
                  placeholder="e.g., Grilled chicken breast with rice and steamed broccoli"
                />
              </div>

              <button
                onClick={handleDescribeMeal}
                disabled={!description.trim() || uploading}
                className="btn btn-primary w-full"
              >
                {uploading ? 'Analyzing...' : 'Analyze Meal'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
