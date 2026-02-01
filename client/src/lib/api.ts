import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add auth token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle auth errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth
export const auth = {
  register: (data: { email: string; password: string; phone?: string; timezone?: string }) =>
    api.post('/auth/register', data),
  login: (data: { email: string; password: string }) =>
    api.post('/auth/login', data),
  getMe: () => api.get('/auth/me'),
  updatePreferences: (data: any) => api.put('/auth/preferences', data),
  updateGoals: (data: any) => api.put('/auth/goals', data),
  updateHealthProfile: (data: any) => api.put('/auth/health-profile', data),
};

// Dashboard
export const dashboard = {
  get: () => api.get('/dashboard'),
  getSuggestions: () => api.get('/dashboard/suggestions'),
};

// WHOOP
export const whoop = {
  getConnectUrl: () => api.get('/whoop/connect'),
  getStatus: () => api.get('/whoop/status'),
  disconnect: () => api.post('/whoop/disconnect'),
  sync: () => api.post('/whoop/sync'),
  getTodayMetrics: () => api.get('/whoop/metrics/today'),
  getRecentMetrics: (days: number = 7) => api.get(`/whoop/metrics/recent?days=${days}`),
};

// Workouts
export const workouts = {
  list: (limit: number = 10) => api.get(`/workouts?limit=${limit}`),
  get: (id: string) => api.get(`/workouts/${id}`),
  create: (data: any) => api.post('/workouts', data),
  getRecommendation: () => api.get('/workouts/recommendation/today'),
  generateRecommendation: () => api.post('/workouts/recommendation/generate'),
  getProgress: (exerciseName: string) => api.get(`/workouts/progress/${encodeURIComponent(exerciseName)}`),
  getAllProgress: () => api.get('/workouts/progress'),
  getProgression: (exerciseName: string) => api.get(`/workouts/progression/${encodeURIComponent(exerciseName)}`),
  getWeeklyStats: () => api.get('/workouts/stats/weekly'),
};

// Meals
export const meals = {
  list: (limit: number = 20) => api.get(`/meals?limit=${limit}`),
  get: (id: string) => api.get(`/meals/${id}`),
  getByDate: (date: string) => api.get(`/meals/date/${date}`),
  create: (data: any) => api.post('/meals', data),
  uploadPhoto: (file: File, mealType?: string) => {
    const formData = new FormData();
    formData.append('photo', file);
    if (mealType) formData.append('meal_type', mealType);
    return api.post('/meals/photo', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  describe: (description: string, mealType?: string) =>
    api.post('/meals/describe', { description, meal_type: mealType }),
  update: (id: string, data: any) => api.put(`/meals/${id}`, data),
  delete: (id: string) => api.delete(`/meals/${id}`),
  getProgress: () => api.get('/meals/progress/today'),
  getSuggestion: () => api.get('/meals/suggestion/next'),
  getWeeklyNutrition: () => api.get('/meals/nutrition/weekly'),
};

// Inventory
export const inventory = {
  getCurrent: () => api.get('/inventory/current'),
  getHistory: (limit: number = 10) => api.get(`/inventory/history?limit=${limit}`),
  scan: (file: File) => {
    const formData = new FormData();
    formData.append('photo', file);
    return api.post('/inventory/scan', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  updateItems: (id: string, items: any[]) => api.put(`/inventory/${id}/items`, { items }),
  getMissing: (days: number = 3) => api.get(`/inventory/missing?days=${days}`),
  generateShoppingList: (days: number = 3) => api.post('/inventory/shopping-list/generate', { days }),
  getShoppingLists: (limit: number = 10) => api.get(`/inventory/shopping-list?limit=${limit}`),
  getPendingShoppingLists: () => api.get('/inventory/shopping-list/pending'),
  getShoppingList: (id: string) => api.get(`/inventory/shopping-list/${id}`),
  updateShoppingListItems: (id: string, items: any[]) => api.put(`/inventory/shopping-list/${id}/items`, { items }),
  approveShoppingList: (id: string) => api.post(`/inventory/shopping-list/${id}/approve`),
  markOrdered: (id: string, orderUrl: string, deliveryId?: string) =>
    api.post(`/inventory/shopping-list/${id}/ordered`, { order_url: orderUrl, delivery_id: deliveryId }),
  markDelivered: (id: string) => api.post(`/inventory/shopping-list/${id}/delivered`),
};

// Notifications
export const notifications = {
  list: (limit: number = 20) => api.get(`/notifications?limit=${limit}`),
  getUpcoming: (hours: number = 24) => api.get(`/notifications/upcoming?hours=${hours}`),
  getMorningBriefing: () => api.get('/notifications/morning-briefing'),
  getSleepReminder: () => api.get('/notifications/sleep-reminder'),
  schedule: () => api.post('/notifications/schedule'),
  cancel: (id: string) => api.post(`/notifications/${id}/cancel`),
  cancelAll: (type?: string) => api.post('/notifications/cancel-all', { type }),
  getRecoveryAlert: () => api.get('/notifications/recovery-alert'),
  test: (type: string, message: string) => api.post('/notifications/test', { type, message }),
};

export default api;
