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

const inFlightMutations = new Set();
const MUTATION_METHODS = new Set(['post', 'put', 'patch', 'delete']);

function buildMutationKey(config) {
  const method = String(config?.method || 'get').toLowerCase();
  if (!MUTATION_METHODS.has(method)) return null;
  if (config?.data instanceof FormData) return null;
  let bodyKey = '';
  try {
    bodyKey = typeof config?.data === 'string' ? config.data : JSON.stringify(config?.data ?? '');
  } catch {
    bodyKey = '';
  }
  return `${method}:${config?.url || ''}:${bodyKey}`;
}

function releaseMutationKey(config) {
  const mutKey = config?.__mutationKey;
  if (mutKey) {
    inFlightMutations.delete(mutKey);
  }
}

apiClient.interceptors.request.use(
  (config) => {
    const mutKey = buildMutationKey(config);
    if (mutKey) {
      if (inFlightMutations.has(mutKey)) {
        return Promise.reject({
          status: 429,
          code: 'DUPLICATE_REQUEST',
          message: 'Please wait — your previous request is still processing.',
        });
      }
      inFlightMutations.add(mutKey);
      config.__mutationKey = mutKey;
    }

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
  (response) => {
    releaseMutationKey(response?.config);
    return response;
  },
  (error) => {
    releaseMutationKey(error?.config);
    if (error?.code === 'DUPLICATE_REQUEST') {
      return Promise.reject(error);
    }
    if (error.response) {
      const requestUrl = String(error.config?.url || '');
      const isPublicAuthCall = PUBLIC_AUTH_PATHS.some((prefix) => requestUrl.includes(prefix));
      const hadToken = Boolean(localStorage.getItem('edkart_auth_token'));

      if (error.response.status === 401 && !isPublicAuthCall && hadToken) {
        localStorage.removeItem('edkart_auth_token');
        localStorage.removeItem('edkart_user');
        window.dispatchEvent(new CustomEvent('edkart:session_expired'));
      }

      const status = error.response.status;
      let message = error.response.data?.message || error.response.data?.detail;
      if (!message) {
        if (status === 429) message = 'Too many requests. Please wait a moment and try again.';
        else if (status === 409) message = 'Conflicting update detected. Please refresh and try again.';
        else if (status >= 502 && status <= 504) message = 'Server is temporarily busy. Please try again shortly.';
        else message = 'Server returned an error.';
      }

      return Promise.reject({
        status,
        message,
        errors: error.response.data?.validationErrors || error.response.data?.errors,
      });
    }
    if (error.code === 'ECONNABORTED') {
      return Promise.reject({
        status: 408,
        message: 'Request timed out. Please try again.',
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
