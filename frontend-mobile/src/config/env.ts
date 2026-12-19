export const ENV = {
  API_BASE_URL: process.env.EXPO_PUBLIC_API_BASE_URL || 'http://10.0.2.2:8085/api',
  AI_BASE_URL: process.env.EXPO_PUBLIC_AI_BASE_URL || 'http://10.0.2.2:8000/api/ai',
  WS_URL: process.env.EXPO_PUBLIC_WS_URL || 'ws://10.0.2.2:8085/ws/sync',
  REQUEST_TIMEOUT_MS: 15000,
  AI_TIMEOUT_MS: 45000,
} as const;

export function getMediaOrigin(): string {
  return ENV.API_BASE_URL.replace(/\/api\/?$/, '');
}
