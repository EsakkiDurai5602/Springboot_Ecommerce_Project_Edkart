import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { createToolHandlers } from '../tools/toolHandlers.js';
import { registerAllTools } from '../tools/registerTools.js';

export function createEdKartMcpServer({ backendClient, getAuthContext = () => null }) {
  const server = new McpServer({
    name: 'edkart-mcp-server',
    version: '1.0.0',
  });

  const handlers = createToolHandlers(backendClient);
  registerAllTools(server, handlers, getAuthContext);

  return { server, handlers };
}
