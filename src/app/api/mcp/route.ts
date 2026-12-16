import { createMcpServer } from "@/lib/mcp/server";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";

function getBaseUrl() {
  return process.env.CHORE_CALENDAR_URL || `http://localhost:${process.env.PORT || 3000}`;
}

function forwardedCredentials(req: Request): Record<string, string> {
  const credentials: Record<string, string> = {};
  const authorization = req.headers.get("authorization");
  const cookie = req.headers.get("cookie");
  if (authorization) credentials.Authorization = authorization;
  if (cookie) credentials.Cookie = cookie;
  return credentials;
}

async function handleRequest(req: Request) {
  const server = createMcpServer(getBaseUrl(), forwardedCredentials(req));
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless
  });
  await server.connect(transport);
  return transport.handleRequest(req);
}

export { handleRequest as GET, handleRequest as POST, handleRequest as DELETE };
