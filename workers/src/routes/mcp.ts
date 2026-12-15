import { Hono } from "hono";
import { HttpError } from "../lib/errors";
import { requireAiToken } from "../middleware/auth";
import {
  JSON_RPC_ERRORS,
  jsonRpcError,
  jsonRpcSuccess,
  MCP_PROTOCOL_VERSION,
  MCP_SERVER_INFO,
  type JsonRpcId,
  type JsonRpcRequest,
} from "../mcp/protocol";
import { executeMcpTool, isAllowedMcpTool, MCP_TOOLS } from "../mcp/tools";
import type { AppBindings } from "../types";

export const mcpRoutes = new Hono<AppBindings>();

// 모든 /mcp 요청에 AI 전용 Bearer 토큰 인증 강제
mcpRoutes.use("*", requireAiToken);

mcpRoutes.post("/", async (c) => {
  let payload: unknown;
  try {
    payload = await c.req.json();
  } catch {
    return c.json(jsonRpcError(null, JSON_RPC_ERRORS.PARSE_ERROR, "Parse error: invalid JSON"), 400);
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return c.json(
      jsonRpcError(null, JSON_RPC_ERRORS.INVALID_REQUEST, "Invalid Request: expected JSON-RPC object"),
      400
    );
  }

  const req = payload as Partial<JsonRpcRequest>;
  const id: JsonRpcId = req.id === undefined ? null : req.id;
  const isNotification = req.id === undefined;

  if (req.jsonrpc !== "2.0" || typeof req.method !== "string" || !req.method.trim()) {
    return c.json(
      jsonRpcError(id, JSON_RPC_ERRORS.INVALID_REQUEST, "Invalid Request: jsonrpc '2.0' and method are required"),
      400
    );
  }

  const method = req.method.trim();
  const params =
    req.params && typeof req.params === "object" && !Array.isArray(req.params)
      ? req.params
      : {};

  // MCP Streamable HTTP notification (응답 본문 불필요)
  if (method === "notifications/initialized" || (isNotification && method.startsWith("notifications/"))) {
    return c.body(null, 202);
  }

  switch (method) {
    case "initialize": {
      return c.json(
        jsonRpcSuccess(id, {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: {
            tools: {
              listChanged: false,
            },
          },
          serverInfo: MCP_SERVER_INFO,
        })
      );
    }

    case "ping": {
      return c.json(jsonRpcSuccess(id, {}));
    }

    case "tools/list": {
      return c.json(
        jsonRpcSuccess(id, {
          tools: MCP_TOOLS,
        })
      );
    }

    case "tools/call": {
      const toolName = typeof params.name === "string" ? params.name.trim() : "";
      if (!toolName) {
        return c.json(
          jsonRpcError(id, JSON_RPC_ERRORS.INVALID_PARAMS, "Invalid params: 'name' is required")
        );
      }

      if (!isAllowedMcpTool(toolName)) {
        console.log(
          JSON.stringify({
            timestamp: new Date().toISOString(),
            actor: "ai",
            tool: toolName,
            targetId: null,
            ok: false,
            error: "Blocked or unknown tool",
          })
        );
        return c.json(
          jsonRpcError(
            id,
            JSON_RPC_ERRORS.INVALID_PARAMS,
            `허용되지 않거나 존재하지 않는 도구입니다: ${toolName}`
          )
        );
      }

      const rawArgs = params.arguments;
      if (rawArgs !== undefined && (typeof rawArgs !== "object" || rawArgs === null || Array.isArray(rawArgs))) {
        return c.json(
          jsonRpcError(id, JSON_RPC_ERRORS.INVALID_PARAMS, "Invalid params: 'arguments' must be an object")
        );
      }

      try {
        const user = c.get("user");
        const result = await executeMcpTool(
          c.env.DB,
          user.id,
          toolName,
          (rawArgs as Record<string, unknown> | undefined) ?? {}
        );
        return c.json(jsonRpcSuccess(id, result));
      } catch (error) {
        if (error instanceof HttpError) {
          return c.json(jsonRpcError(id, JSON_RPC_ERRORS.INVALID_PARAMS, error.message, error.extra));
        }
        const message = error instanceof Error ? error.message : "Internal MCP tool error";
        return c.json(jsonRpcError(id, JSON_RPC_ERRORS.INTERNAL_ERROR, message));
      }
    }

    default: {
      return c.json(
        jsonRpcError(id, JSON_RPC_ERRORS.METHOD_NOT_FOUND, `Method not found: ${method}`)
      );
    }
  }
});
