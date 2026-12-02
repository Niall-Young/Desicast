// Connection heartbeats were intentionally removed so DesiCast never performs
// background disk polling or keeps idle stdio MCP sessions alive.
export interface McpConnection {
  name: string;
  version: string;
}

export function trackMcpConnection(
  _directory: string,
  _client: McpConnection,
): () => void {
  return () => {};
}

export function readMcpConnections(
  _directory: string,
  _now = Date.now(),
): McpConnection[] {
  return [];
}
