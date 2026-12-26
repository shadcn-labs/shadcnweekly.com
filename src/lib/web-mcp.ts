import { ROUTES } from "@/constants/routes";

interface ToolDescriptor {
  description: string;
  inputSchema: object;
  name: string;
  outputSchema: object;
  title: string;
}

interface ToolRegistry {
  registerTool: (tool: object) => unknown;
}

interface ToolCallResponse {
  error?: { message: string };
  result?: {
    content: { text: string }[];
    isError?: boolean;
    structuredContent?: unknown;
  };
}

const annotations = { readOnlyHint: true };

const callTool = async (name: string, input: unknown): Promise<unknown> => {
  const response = await fetch(ROUTES.MCP, {
    body: JSON.stringify({
      id: 1,
      jsonrpc: "2.0",
      method: "tools/call",
      params: { arguments: input ?? {}, name },
    }),
    headers: {
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
    },
    method: "POST",
  });
  const { error, result } = (await response.json()) as ToolCallResponse;

  if (!result || result.isError) {
    throw new Error(
      error?.message ?? result?.content[0]?.text ?? `${name} failed`
    );
  }
  return result.structuredContent;
};

const readTools = () =>
  JSON.parse(
    document.querySelector("#web-mcp-tools")?.textContent ?? "[]"
  ) as ToolDescriptor[];

/**
 * Exposes the MCP tools to in-browser agents (WebMCP). The spec defines
 * `window.toolManager`; current Chrome ships `document.modelContext`, which
 * takes a flat descriptor.
 */
export const registerWebMcpTools = async () => {
  const { toolManager } = window as Window & { toolManager?: ToolRegistry };
  const { modelContext } = document as Document & {
    modelContext?: ToolRegistry;
  };
  if (!toolManager && !modelContext) {
    return;
  }

  await Promise.all(
    readTools().map(({ name, ...language }) => {
      const execute = (input: unknown) => callTool(name, input);
      if (toolManager) {
        return toolManager.registerTool({
          execute,
          name,
          naturalLanguageProperties: { ...language, annotations },
        });
      }
      const { description, inputSchema, title } = language;
      return modelContext?.registerTool({
        annotations,
        description,
        execute,
        inputSchema,
        name,
        title,
      });
    })
  );
};
