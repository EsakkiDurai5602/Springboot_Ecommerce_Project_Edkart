import express from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { AuthError, verifyServiceToken, verifyUserJwt } from '../auth/serviceAuth.js';
import { BackendClient } from '../clients/backendClient.js';
import { createEdKartMcpServer } from './mcpFactory.js';
import { logger } from '../utils/logger.js';

function createRateLimiter(maxPerMinute) {
  const buckets = new Map();
  const windowMs = 60_000;
  return (req, res, next) => {
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    let entry = buckets.get(key);
    if (!entry || now - entry.start >= windowMs) {
      entry = { start: now, count: 1 };
      buckets.set(key, entry);
    } else {
      entry.count += 1;
    }
    if (entry.count > maxPerMinute) {
      res.status(429).json({
        error: 'Too Many Requests',
        message: 'MCP rate limit exceeded. Please retry shortly.',
      });
      return;
    }
    next();
  };
}

export function createMcpHttpApp(config, customBackendClient = null) {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const backendClient = customBackendClient || new BackendClient(config);

  app.get('/health', (_req, res) => {
    res.json({
      status: 'UP',
      service: 'edkart-mcp-server',
      environment: config.environment,
      transport: 'streamable-http',
      backendBaseUrl: config.backendBaseUrl,
    });
  });

  app.use('/mcp', createRateLimiter(config.rateLimitMax || 120));

  // Service-to-service + User JWT authentication middleware for all /mcp endpoints
  app.use('/mcp', async (req, res, next) => {
    try {
      const providedMcpToken = req.header('x-mcp-token');
      verifyServiceToken(providedMcpToken, config.mcpAuthToken);

      const authHeader = req.header('authorization');
      const userContext = await verifyUserJwt(authHeader, config.jwtSecret);
      req.mcpAuthInfo = {
        token: providedMcpToken,
        clientId: 'edkart-ai-service',
        scopes: userContext ? [userContext.role] : ['PUBLIC'],
        user: userContext,
      };
      next();
    } catch (err) {
      const status = err instanceof AuthError ? err.statusCode : 401;
      logger.warn('MCP authentication rejected', { status, path: req.path, reason: err.message });
      res.status(status).json({
        error: 'Unauthorized',
        message: err.message || 'MCP authentication failed.',
      });
    }
  });

  // Stateless Streamable HTTP MCP handler per request (clean isolation of per-request auth context)
  app.post('/mcp', async (req, res) => {
    const requestAuthContext = req.mcpAuthInfo?.user || null;
    const { server } = createEdKartMcpServer({
      backendClient,
      getAuthContext: () => requestAuthContext,
      hideDisallowedTools: req.body?.method !== 'tools/call',
    });
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    res.on('close', () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });

    try {
      await server.connect(transport);
      req.auth = req.mcpAuthInfo;
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      logger.error('MCP StreamableHTTP request error', { error: err.message });
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: { code: -32603, message: 'Internal MCP server error' },
          id: null,
        });
      }
    }
  });

  app.get('/mcp', (_req, res) => {
    res.status(405).json({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Method not allowed on stateless MCP endpoint; use POST /mcp.' },
      id: null,
    });
  });

  app.delete('/mcp', (_req, res) => {
    res.status(405).json({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Method not allowed on stateless MCP endpoint.' },
      id: null,
    });
  });

  return app;
}
