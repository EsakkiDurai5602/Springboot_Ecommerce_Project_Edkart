import { loadConfig } from './config/env.js';
import { createMcpHttpApp } from './server/httpServer.js';
import { logger } from './utils/logger.js';

const config = loadConfig();

if (!config.mcpAuthToken || config.mcpAuthToken.length < 32) {
  logger.warn('MCP_AUTH_TOKEN is missing or shorter than 32 chars; configure it in .env before production use.');
}

const app = createMcpHttpApp(config);

const server = app.listen(config.port, config.host, () => {
  logger.info('EdKart MCP Server started', {
    host: config.host,
    port: config.port,
    environment: config.environment,
    backendBaseUrl: config.backendBaseUrl,
  });
});

function shutdown(signal) {
  logger.info('Shutting down EdKart MCP Server', { signal });
  server.close(() => process.exit(0));
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
