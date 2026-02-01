import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Settings as SettingsIcon,
  User,
  Target,
  Bell,
  Link,
  CheckCircle,
  XCircle,
  ExternalLink,
} from 'lucide-react';
import { whoop } from '../lib/api';
import { useAuthStore } from '../store/authStore';
import { cn, formatTime } from '../lib/utils';

export default function Settings() {
  const [searchParams] = useSearchParams();
  const { preferences, goals, updatePreferences, updateGoals } = useAuthStore();

  const [whoopConnected, setWhoopConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [prefsForm, setPrefsForm] = useState({
    wake_time: preferences?.wake_time || '07:00',
    sleep_time: preferences?.sleep_time || '23:00',
    notification_enabled: preferences?.notification_enabled ?? true,
    notification_method: preferences?.notification_method || 'push',
    training_days_per_week: preferences?.training_days_per_week || 4,
    equipment_access: preferences?.equipment_access || 'full_gym',
  });

  const [goalsForm, setGoalsForm] = useState({
    goal_type: goals?.goal_type || 'maintain',
    calorie_target: goals?.calorie_target || 2000,
    protein_target: goals?.protein_target || 150,
    carbs_target: goals?.carbs_target || 250,
    fat_target: goals?.fat_target || 65,
    current_weight: goals?.current_weight || 0,
    weight_goal: goals?.weight_goal || 0,
  });

  useEffect(() => {
    checkWhoopStatus();

    // Check for WHOOP OAuth callback
    if (searchParams.get('whoop_connected') === 'true') {
      setWhoopConnected(true);
    }
  }, [searchParams]);

  useEffect(() => {
    if (preferences) {
      setPrefsForm({
        wake_time: preferences.wake_time || '07:00',
        sleep_time: preferences.sleep_time || '23:00',
        notification_enabled: preferences.notification_enabled ?? true,
        notification_method: preferences.notification_method || 'push',
        training_days_per_week: preferences.training_days_per_week || 4,
        equipment_access: preferences.equipment_access || 'full_gym',
      });
    }
  }, [preferences]);

  useEffect(() => {
    if (goals) {
      setGoalsForm({
        goal_type: goals.goal_type || 'maintain',
        calorie_target: goals.calorie_target || 2000,
        protein_target: goals.protein_target || 150,
        carbs_target: goals.carbs_target || 250,
        fat_target: goals.fat_target || 65,
        current_weight: goals.current_weight || 0,
        weight_goal: goals.weight_goal || 0,
      });
    }
  }, [goals]);

  const checkWhoopStatus = async () => {
    try {
      const response = await whoop.getStatus();
      setWhoopConnected(response.data.data.connected);
    } catch (error) {
      console.error('Failed to check WHOOP status:', error);
    } finally {
      setLoading(false);
    }
  };

  const connectWhoop = async () => {
    try {
      const response = await whoop.getConnectUrl();
      window.location.href = response.data.data.authUrl;
    } catch (error) {
      console.error('Failed to get WHOOP auth URL:', error);
    }
  };

  const disconnectWhoop = async () => {
    try {
      await whoop.disconnect();
      setWhoopConnected(false);
    } catch (error) {
      console.error('Failed to disconnect WHOOP:', error);
    }
  };

  const savePreferences = async () => {
    setSaving(true);
    try {
      await updatePreferences(prefsForm);
    } catch (error) {
      console.error('Failed to save preferences:', error);
    } finally {
      setSaving(false);
    }
  };

  const saveGoals = async () => {
    setSaving(true);
    try {
      await updateGoals(goalsForm);
    } catch (error) {
      console.error('Failed to save goals:', error);
    } finally {
      setSaving(false);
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
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
        <p className="text-gray-500">Manage your account and preferences</p>
      </div>

      {/* WHOOP Integration */}
      <div className="card">
        <div className="flex items-center gap-3 mb-4">
          <Link className="w-5 h-5 text-gray-400" />
          <h3 className="font-semibold text-gray-900">WHOOP Integration</h3>
        </div>

        <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                'w-10 h-10 rounded-full flex items-center justify-center',
                whoopConnected ? 'bg-green-100' : 'bg-gray-200'
              )}
            >
              {whoopConnected ? (
                <CheckCircle className="w-5 h-5 text-green-600" />
              ) : (
                <XCircle className="w-5 h-5 text-gray-400" />
              )}
            </div>
            <div>
              <p className="font-medium text-gray-900">
                {whoopConnected ? 'Connected' : 'Not Connected'}
              </p>
              <p className="text-sm text-gray-500">
                {whoopConnected
                  ? 'Your WHOOP data is syncing'
                  : 'Connect to sync recovery and sleep data'}
              </p>
            </div>
          </div>

          {whoopConnected ? (
            <button onClick={disconnectWhoop} className="btn btn-secondary">
              Disconnect
            </button>
          ) : (
            <button onClick={connectWhoop} className="btn btn-primary flex items-center gap-2">
              <ExternalLink className="w-4 h-4" />
              Connect WHOOP
            </button>
          )}
        </div>
      </div>

      {/* Goals */}
      <div className="card">
        <div className="flex items-center gap-3 mb-4">
          <Target className="w-5 h-5 text-gray-400" />
          <h3 className="font-semibold text-gray-900">Goals & Targets</h3>
        </div>

        <div className="space-y-4">
          <div>
            <label className="label">Goal Type</label>
            <select
              value={goalsForm.goal_type}
              onChange={(e) => setGoalsForm({ ...goalsForm, goal_type: e.target.value })}
              className="input"
            >
              <option value="maintain">Maintain Weight</option>
              <option value="cut">Lose Fat (Cut)</option>
              <option value="bulk">Build Muscle (Bulk)</option>
              <option value="recomp">Body Recomposition</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Current Weight (lbs)</label>
              <input
                type="number"
                value={goalsForm.current_weight}
                onChange={(e) =>
                  setGoalsForm({ ...goalsForm, current_weight: parseInt(e.target.value) || 0 })
                }
                className="input"
              />
            </div>
            <div>
              <label className="label">Goal Weight (lbs)</label>
              <input
                type="number"
                value={goalsForm.weight_goal}
                onChange={(e) =>
                  setGoalsForm({ ...goalsForm, weight_goal: parseInt(e.target.value) || 0 })
                }
                className="input"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Daily Calories</label>
              <input
                type="number"
                value={goalsForm.calorie_target}
                onChange={(e) =>
                  setGoalsForm({ ...goalsForm, calorie_target: parseInt(e.target.value) || 0 })
                }
                className="input"
              />
            </div>
            <div>
              <label className="label">Daily Protein (g)</label>
              <input
                type="number"
                value={goalsForm.protein_target}
                onChange={(e) =>
                  setGoalsForm({ ...goalsForm, protein_target: parseInt(e.target.value) || 0 })
                }
                className="input"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Daily Carbs (g)</label>
              <input
                type="number"
                value={goalsForm.carbs_target}
                onChange={(e) =>
                  setGoalsForm({ ...goalsForm, carbs_target: parseInt(e.target.value) || 0 })
                }
                className="input"
              />
            </div>
            <div>
              <label className="label">Daily Fat (g)</label>
              <input
                type="number"
                value={goalsForm.fat_target}
                onChange={(e) =>
                  setGoalsForm({ ...goalsForm, fat_target: parseInt(e.target.value) || 0 })
                }
                className="input"
              />
            </div>
          </div>

          <button onClick={saveGoals} disabled={saving} className="btn btn-primary">
            {saving ? 'Saving...' : 'Save Goals'}
          </button>
        </div>
      </div>

      {/* Preferences */}
      <div className="card">
        <div className="flex items-center gap-3 mb-4">
          <User className="w-5 h-5 text-gray-400" />
          <h3 className="font-semibold text-gray-900">Training Preferences</h3>
        </div>

        <div className="space-y-4">
          <div>
            <label className="label">Training Days per Week</label>
            <select
              value={prefsForm.training_days_per_week}
              onChange={(e) =>
                setPrefsForm({ ...prefsForm, training_days_per_week: parseInt(e.target.value) })
              }
              className="input"
            >
              {[2, 3, 4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>
                  {n} days
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">Equipment Access</label>
            <select
              value={prefsForm.equipment_access}
              onChange={(e) => setPrefsForm({ ...prefsForm, equipment_access: e.target.value })}
              className="input"
            >
              <option value="full_gym">Full Gym</option>
              <option value="home">Home Gym</option>
              <option value="minimal">Minimal Equipment</option>
            </select>
          </div>
        </div>
      </div>

      {/* Notifications */}
      <div className="card">
        <div className="flex items-center gap-3 mb-4">
          <Bell className="w-5 h-5 text-gray-400" />
          <h3 className="font-semibold text-gray-900">Notifications</h3>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-gray-900">Enable Notifications</p>
              <p className="text-sm text-gray-500">
                Morning calls, sleep reminders, and alerts
              </p>
            </div>
            <button
              onClick={() =>
                setPrefsForm({
                  ...prefsForm,
                  notification_enabled: !prefsForm.notification_enabled,
                })
              }
              className={cn(
                'relative inline-flex h-6 w-11 items-center rounded-full transition-colors',
                prefsForm.notification_enabled ? 'bg-primary-600' : 'bg-gray-200'
              )}
            >
              <span
                className={cn(
                  'inline-block h-4 w-4 transform rounded-full bg-white transition-transform',
                  prefsForm.notification_enabled ? 'translate-x-6' : 'translate-x-1'
                )}
              />
            </button>
          </div>

          {prefsForm.notification_enabled && (
            <>
              <div>
                <label className="label">Notification Method</label>
                <select
                  value={prefsForm.notification_method}
                  onChange={(e) =>
                    setPrefsForm({ ...prefsForm, notification_method: e.target.value })
                  }
                  className="input"
                >
                  <option value="push">Push Notification</option>
                  <option value="sms">SMS</option>
                  <option value="call">Phone Call</option>
                  <option value="whatsapp">WhatsApp</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Wake Time</label>
                  <input
                    type="time"
                    value={prefsForm.wake_time}
                    onChange={(e) => setPrefsForm({ ...prefsForm, wake_time: e.target.value })}
                    className="input"
                  />
                </div>
                <div>
                  <label className="label">Sleep Time</label>
                  <input
                    type="time"
                    value={prefsForm.sleep_time}
                    onChange={(e) => setPrefsForm({ ...prefsForm, sleep_time: e.target.value })}
                    className="input"
                  />
                </div>
              </div>
            </>
          )}

          <button onClick={savePreferences} disabled={saving} className="btn btn-primary">
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </div>
    </div>
  );
}
