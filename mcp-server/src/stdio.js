import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { loadConfig } from './config/env.js';
import { BackendClient } from './clients/backendClient.js';
import { createEdKartMcpServer } from './server/mcpFactory.js';

const config = loadConfig();
const backendClient = new BackendClient(config);

const { server } = createEdKartMcpServer({
  backendClient,
  getAuthContext: () => null,
});

const transport = new StdioServerTransport();
await server.connect(transport);
