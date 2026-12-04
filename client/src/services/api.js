import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('mlms_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('mlms_token');
      localStorage.removeItem('mlms_admin');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export const authApi = {
  register: (payload) => api.post('/auth/register', payload).then((r) => r.data),
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data),
  forgotPassword: (payload) => api.post('/auth/forgot-password', payload).then((r) => r.data),
  resetPassword: (payload) => api.post('/auth/reset-password', payload).then((r) => r.data),
  logout: () => api.post('/auth/logout').then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
  changePassword: (payload) => api.post('/auth/change-password', payload).then((r) => r.data),
  getAlertSettings: () => api.get('/auth/alert-settings').then((r) => r.data),
  updateAlertSettings: (payload) => api.put('/auth/alert-settings', payload).then((r) => r.data),
  testAlertEmail: (payload) => api.post('/auth/alert-settings/test', payload).then((r) => r.data),
};

export const dashboardApi = {
  getOverview: () => api.get('/dashboard').then((r) => r.data),
};

export const borrowersApi = {
  list: (params) => api.get('/borrowers', { params }).then((r) => r.data),
  getOne: (id) => api.get(`/borrowers/${id}`).then((r) => r.data),
  create: (payload) => api.post('/borrowers', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/borrowers/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/borrowers/${id}`).then((r) => r.data),
  addPayment: (id, payload) => api.post(`/borrowers/${id}/payments`, payload).then((r) => r.data),
};

export const paymentsApi = {
  list: (params) => api.get('/payments', { params }).then((r) => r.data),
  create: (payload) => api.post('/payments', payload).then((r) => r.data),
};

export const notificationsApi = {
  list: (params) => api.get('/notifications', { params }).then((r) => r.data),
  markRead: (id) => api.patch(`/notifications/${id}/read`).then((r) => r.data),
  markAllRead: () => api.patch('/notifications/read-all').then((r) => r.data),
  runCheck: () => api.post('/notifications/run-check').then((r) => r.data),
};

export const reportsApi = {
  getOverview: (params) => api.get('/reports', { params }).then((r) => r.data),
  downloadExport: async (format, params = {}) => {
    const endpoint = format === 'excel' ? '/reports/export/excel' : '/reports/export/pdf';
    const response = await api.get(endpoint, {
      params,
      responseType: 'blob',
    });
    const ext = format === 'excel' ? 'xlsx' : 'pdf';
    const typeLabel = params.type || 'all';
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `lending-report-${typeLabel}.${ext}`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};

export default api;
