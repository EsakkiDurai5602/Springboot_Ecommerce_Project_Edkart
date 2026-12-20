import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import * as SecureStore from 'expo-secure-store';
import { ENV } from '../config/env';

export const TOKEN_STORAGE_KEY = 'edkart_jwt_token';

type UnauthorizedHandler = () => void;
let onUnauthorizedCallback: UnauthorizedHandler | null = null;
let cachedToken: string | null | undefined = undefined;
const inFlightMutations = new Set<string>();
const MUTATION_METHODS = new Set(['post', 'put', 'patch', 'delete']);

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  onUnauthorizedCallback = handler;
}

export function setCachedToken(token: string | null) {
  cachedToken = token;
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

function buildMutationKey(config: InternalAxiosRequestConfig): string | null {
  const method = (config.method || 'get').toLowerCase();
  if (!MUTATION_METHODS.has(method)) return null;
  let bodyKey = '';
  try {
    bodyKey = typeof config.data === 'string' ? config.data : JSON.stringify(config.data ?? '');
  } catch {
    bodyKey = '';
  }
  return `${method}:${config.baseURL || ''}${config.url || ''}:${bodyKey}`;
}

async function attachJwtAndDedupe(config: InternalAxiosRequestConfig) {
  const mutKey = buildMutationKey(config);
  if (mutKey) {
    if (inFlightMutations.has(mutKey)) {
      const err: any = new Error('Please wait — your previous request is still processing.');
      err.code = 'DUPLICATE_REQUEST';
      return Promise.reject(err);
    }
    inFlightMutations.add(mutKey);
    (config as any).__mutationKey = mutKey;
  }

  try {
    if (cachedToken === undefined) {
      cachedToken = await SecureStore.getItemAsync(TOKEN_STORAGE_KEY);
    }
    if (cachedToken) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${cachedToken}`;
    }
  } catch {
    // Ignore secure store errors
  }
  return config;
}

function releaseMutationKey(config: any) {
  const mutKey = config?.__mutationKey;
  if (mutKey) {
    inFlightMutations.delete(mutKey);
  }
}

function handleError(error: AxiosError<any>) {
  releaseMutationKey(error?.config);
  if ((error as any)?.code === 'DUPLICATE_REQUEST') {
    return Promise.reject(error);
  }

  const status = error.response?.status;
  if (status === 401) {
    cachedToken = null;
    if (onUnauthorizedCallback) {
      onUnauthorizedCallback();
    }
  }
  let message =
    error.response?.data?.message ||
    error.response?.data?.detail ||
    error.response?.data?.error;

  if (!message) {
    if (status === 429) message = 'Too many requests. Please pause for a moment and try again.';
    else if (status === 409) message = 'This action conflicted with a recent update. Please refresh and retry.';
    else if (status && status >= 502 && status <= 504) message = 'Server is temporarily busy. Please try again shortly.';
    else if (error.code === 'ECONNABORTED') message = 'Request timed out. Please try again.';
    else message = error.message || 'Network request failed.';
  }
  return Promise.reject(new Error(String(message)));
}

function handleSuccess(response: any) {
  releaseMutationKey(response?.config);
  return response;
}

apiClient.interceptors.request.use(attachJwtAndDedupe);
apiClient.interceptors.response.use(handleSuccess, handleError);

aiApiClient.interceptors.request.use(attachJwtAndDedupe);
aiApiClient.interceptors.response.use(handleSuccess, handleError);
