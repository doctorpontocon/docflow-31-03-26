import axios from 'axios';

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1',
});

api.interceptors.request.use((config) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;

    if (status === 401 && typeof window !== 'undefined') {
      try {
        const path = window.location.pathname || '';
        const reqUrl = String(error?.config?.url || '');
        const isAuthRoute = path.startsWith('/login') || path.startsWith('/register');
        const isAuthRequest = reqUrl.includes('/login/access-token');

        if (!isAuthRoute && !isAuthRequest) {
          localStorage.removeItem('token');
          window.location.href = '/login';
        }
      } catch {
        // ignore
      }
    }

    return Promise.reject(error);
  }
);

export default api;
