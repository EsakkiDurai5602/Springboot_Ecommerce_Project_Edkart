import dotenv from 'dotenv';

dotenv.config();

export function loadConfig(overrides = {}) {
  const env = { ...process.env, ...overrides };
  return {
    host: env.MCP_HOST || '0.0.0.0',
    port: Number(env.MCP_PORT || 3100),
    environment: env.ENVIRONMENT || env.NODE_ENV || 'development',
    backendBaseUrl: (env.BACKEND_BASE_URL || 'http://localhost:8085').replace(/\/+$/, ''),
    backendTimeoutMs: Number(env.BACKEND_TIMEOUT_MS || 8000),
    internalSecret: (env.EDKART_INTERNAL_SECRET || '').trim(),
    mcpAuthToken: (env.MCP_AUTH_TOKEN || '').trim(),
    jwtSecret: (env.JWT_SECRET || '').trim(),
    rateLimitMax: Number(env.MCP_RATE_LIMIT_MAX || 120),
  };
}
