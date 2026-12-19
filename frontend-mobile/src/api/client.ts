import axios, { AxiosError } from 'axios';
import * as SecureStore from 'expo-secure-store';
import { ENV } from '../config/env';

export const TOKEN_STORAGE_KEY = 'edkart_jwt_token';

type UnauthorizedHandler = () => void;
let onUnauthorizedCallback: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  onUnauthorizedCallback = handler;
}

export const apiClient = axios.create({
  baseURL: ENV.API_BASE_URL,
  timeout: ENV.REQUEST_TIMEOUT_MS,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

export const aiApiClient = axios.create({
  baseURL: ENV.AI_BASE_URL,
  timeout: ENV.AI_TIMEOUT_MS,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

async function attachJwt(config: any) {
  try {
    const token = await SecureStore.getItemAsync(TOKEN_STORAGE_KEY);
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Ignore secure store errors
  }
  return config;
}

function handleError(error: AxiosError<any>) {
  const status = error.response?.status;
  if (status === 401 && onUnauthorizedCallback) {
    onUnauthorizedCallback();
  }
  const message =
    error.response?.data?.message ||
    error.response?.data?.detail ||
    error.response?.data?.error ||
    (error.code === 'ECONNABORTED' ? 'Request timed out. Please try again.' : error.message) ||
    'Network request failed.';
  return Promise.reject(new Error(String(message)));
}

apiClient.interceptors.request.use(attachJwt);
apiClient.interceptors.response.use((r) => r, handleError);

aiApiClient.interceptors.request.use(attachJwt);
aiApiClient.interceptors.response.use((r) => r, handleError);
