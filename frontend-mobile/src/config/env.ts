function pickUrl(raw: string | undefined, fallback: string): string {
  const val = (raw || '').trim();
  if (!val || val.includes('your-edkart-domain.example.com')) {
    return fallback;
  }
  return val;
}

export const ENV = {
  API_BASE_URL: pickUrl(process.env.EXPO_PUBLIC_API_BASE_URL, 'https://edkart-shop.duckdns.org/api'),
  AI_BASE_URL: pickUrl(process.env.EXPO_PUBLIC_AI_BASE_URL, 'https://edkart-shop.duckdns.org/api/ai'),
  WS_URL: pickUrl(process.env.EXPO_PUBLIC_WS_URL, 'wss://edkart-shop.duckdns.org/ws/sync'),
  REQUEST_TIMEOUT_MS: 15000,
  AI_TIMEOUT_MS: 45000,
} as const;

export function getMediaOrigin(): string {
  return ENV.API_BASE_URL.replace(/\/api\/?$/, '');
}
