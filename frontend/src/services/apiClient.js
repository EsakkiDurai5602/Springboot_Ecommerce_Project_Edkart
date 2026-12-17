import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('edkart_auth_token');
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`;
    }
    if (config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }
    return config;
  },
  (error) => Promise.reject(error)
);

const PUBLIC_AUTH_PATHS = ['/auth/login', '/auth/register', '/auth/signup', '/auth/forgot-password'];

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response) {
      const requestUrl = String(error.config?.url || '');
      const isPublicAuthCall = PUBLIC_AUTH_PATHS.some((prefix) => requestUrl.includes(prefix));
      const hadToken = Boolean(localStorage.getItem('edkart_auth_token'));

      if (error.response.status === 401 && !isPublicAuthCall && hadToken) {
        localStorage.removeItem('edkart_auth_token');
        localStorage.removeItem('edkart_user');
        window.dispatchEvent(new CustomEvent('edkart:session_expired'));
      }

      return Promise.reject({
        status: error.response.status,
        message: error.response.data?.message || error.response.data?.detail || 'Server returned an error.',
        errors: error.response.data?.validationErrors || error.response.data?.errors,
      });
    }
    if (error.request) {
      return Promise.reject({
        status: 0,
        message: 'Unable to reach the EdKart server. Please check your connection.',
      });
    }
    return Promise.reject({
      status: 500,
      message: error.message || 'An unexpected error occurred.',
    });
  }
);

export default apiClient;
