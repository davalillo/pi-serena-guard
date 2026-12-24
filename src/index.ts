// Pi lifecycle wiring for pi-serena-guard: session reminder, operation routing on
// tool_call, guidance delivery on tool_result and bootstrap tracking.
//
// docs/operation-routing.md specifies every rule wired here.

import type {
  BeforeAgentStartEventResult,
  ExtensionAPI,
  ExtensionContext,
  ToolCallEvent,
  ToolCallEventResult,
  ToolResultEvent,
  ToolResultEventResult,
} from "@earendil-works/pi-coding-agent";

import { decideToolCall, guidanceForResult } from "./routing.ts";
import { bareToolName, serenaNamespace } from "./serena.ts";

const MESSAGE_TYPE = "pi-serena-guard";

interface CallShape {
  toolName?: string;
  input?: Record<string, unknown>;
  toolCallId?: string;
  parentToolCallId?: string;
  isError?: boolean;
  content?: unknown[];
  structuredContent?: unknown;
}

export default function registerPiSerena(pi: ExtensionAPI): void {
  let bootstrap = false;
  let reminderShown = false;
  // Guidance parked per root tool call, so a nested call's guidance reaches the model.
  const parked = new Map<string, string[]>();
  // Nested call id -> root tool call id.
  const roots = new Map<string, string>();

  const namespace = (): string => {
    try {
      return serenaNamespace(pi.getAllTools());
    } catch {
      return "";
    }
  };

  pi.on("session_start", () => {
    bootstrap = false;
    reminderShown = false;
    parked.clear();
    roots.clear();
  });

  pi.on("before_agent_start", (): BeforeAgentStartEventResult | void => {
    if (reminderShown) return;
    reminderShown = true;
    const ns = namespace();
    if (ns === "" || bootstrap) return;
    return {
      message: {
        customType: MESSAGE_TYPE,
        display: false,
        content:
          `[pi-serena-guard] Serena is mounted (${ns}*). Call \`${ns}initial_instructions\` once now: ` +
          "native read and edit of files served by Serena are blocked until this session bootstraps it.",
      },
    };
  });

  pi.on("tool_call", (event: ToolCallEvent, ctx: ExtensionContext): ToolCallEventResult | void => {
    try {
      const call = event as unknown as CallShape;
      const name = call.toolName ?? "";
      const input = call.input ?? {};
      const callId = call.toolCallId ?? "";
      const parentId = call.parentToolCallId;
      if (parentId !== undefined && callId.length > 0) roots.set(callId, roots.get(parentId) ?? parentId);

      const cwd = ctx?.cwd ?? process.cwd();
      const decision = decideToolCall(name, input, { cwd, bootstrap, namespace: namespace() });
      if (decision !== undefined) return { block: true, reason: decision.reason };
      return;
    } catch {
      return; // fail open
    }
  });

  pi.on("tool_result", (event: ToolResultEvent, ctx: ExtensionContext): ToolResultEventResult | void => {
    try {
      const call = event as unknown as CallShape;
      const name = call.toolName ?? "";
      const input = call.input ?? {};
      const callId = call.toolCallId ?? "";
      const parentId = call.parentToolCallId;
      const isError = call.isError === true;
      const cwd = ctx?.cwd ?? process.cwd();

      if (!isError && name.includes("__") && bareToolName(name) === "initial_instructions") bootstrap = true;

      const rootId = roots.get(callId) ?? parentId ?? callId;
      const guidance = guidanceForResult(name, input, isError, { cwd, namespace: namespace() });
      if (guidance !== undefined) {
        const list = parked.get(rootId) ?? [];
        list.push(guidance);
        parked.set(rootId, list);
      }
      if (parentId !== undefined) return; // a nested result waits for the root result

      const texts = parked.get(rootId);
      if (texts === undefined || texts.length === 0) return;
      parked.delete(rootId);
      const content = [...(call.content ?? []), ...texts.map((text) => ({ type: "text", text }))];
      return { content, structuredContent: call.structuredContent } as unknown as ToolResultEventResult;
    } catch {
      return; // fail open
    }
  });

  pi.on("tool_execution_end", (event) => {
    const overview = event as unknown as { toolCallId?: string };
    const id = overview.toolCallId ?? "";
    parked.delete(id);
    roots.delete(id);
  });
}
