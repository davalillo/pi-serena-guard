// The operation-routing matrix of docs/operation-routing.md: the block rules
// (R1-R3) on tool_call and the guidance rules (R4-R8) on tool_result.

import { statSync } from "node:fs";
import { resolve } from "node:path";

import { servesSymbols } from "./languages.ts";
import { isInside, projectServers, servedLanguage } from "./project.ts";
import { isSerenaEditCall } from "./serena.ts";
import { inPlaceEditTargets, movedTargets, readTargets, removedTargets } from "./shell.ts";

export interface CallContext {
  cwd: string;
  bootstrap: boolean;
  namespace: string;
}

export interface ResultContext {
  cwd: string;
  namespace: string;
}

export type CallDecision = { block: true; reason: string } | undefined;

interface Target {
  path: string;
  language: string;
}

/** tool_call decisions: R1, R2, R3. Every other call passes. */
export function decideToolCall(toolName: string, input: Record<string, unknown>, context: CallContext): CallDecision {
  if (context.namespace === "") return undefined; // fail open: Serena is not mounted
  switch (toolName) {
    case "edit":
    case "write": {
      const target = fileTarget(input.path, context.cwd);
      if (target === undefined) return undefined;
      return { block: true, reason: editBlocked(target, toolName, context.namespace) };
    }
    case "read": {
      const target = fileTarget(input.path, context.cwd);
      if (target === undefined) return undefined;
      if (context.bootstrap) return undefined;
      return { block: true, reason: readBlocked(target, context.namespace) };
    }
    case "bash":
    case "powershell": {
      const command = typeof input.command === "string" ? input.command : "";
      for (const token of inPlaceEditTargets(command)) {
        const target = fileTarget(token, context.cwd);
        if (target !== undefined) return { block: true, reason: shellEditBlocked(target) };
      }
      return undefined;
    }
    default:
      return undefined;
  }
}

/** tool_result guidance: R4, R5, R6, R7, R8. Never blocks. */
export function guidanceForResult(
  toolName: string,
  input: Record<string, unknown>,
  isError: boolean,
  context: ResultContext,
): string | undefined {
  if (context.namespace === "") return undefined;
  if (isError) return undefined;
  if (isSerenaEditCall(toolName) && toolName.startsWith(context.namespace)) return diagnosticsGuidance();
  switch (toolName) {
    case "read": {
      const target = fileTarget(input.path, context.cwd);
      if (target === undefined) return undefined;
      if (input.offset !== undefined || input.limit !== undefined) return undefined;
      return wholeReadGuidance(target);
    }
    case "grep":
      return grepGuidance(input, context.cwd);
    case "bash":
    case "powershell": {
      const command = typeof input.command === "string" ? input.command : "";
      const parts = new Set<string>();
      for (const token of readTargets(command)) {
        const target = fileTarget(token, context.cwd);
        if (target !== undefined) parts.add(readGuidance(target));
      }
      for (const token of removedTargets(command)) {
        const target = fileTarget(token, context.cwd);
        if (target !== undefined) parts.add(rmGuidance(target));
      }
      for (const token of movedTargets(command)) {
        const target = fileTarget(token, context.cwd);
        if (target !== undefined) parts.add(moveGuidance(target));
      }
      return parts.size > 0 ? [...parts].join("\n") : undefined;
    }
    default:
      return undefined;
  }
}

function grepGuidance(input: Record<string, unknown>, cwd: string): string | undefined {
  const rawPath = typeof input.path === "string" && input.path.length > 0 ? input.path : ".";
  const root = resolve(cwd);
  const absolute = resolve(root, rawPath);
  if (!isInside(absolute, root)) return undefined;
  const glob = typeof input.glob === "string" ? input.glob : "";
  const globExtension = /\.([A-Za-z0-9]+)$/.exec(glob)?.[0]?.toLowerCase();
  if (globExtension !== undefined && fileTarget(`grep-probe${globExtension}`, cwd) === undefined) return undefined;
  const direct = fileTarget(rawPath, cwd);
  if (direct !== undefined) return grepGuidanceText(rawPath);
  let isDirectory = false;
  try {
    isDirectory = statSync(absolute).isDirectory();
  } catch {
    return undefined;
  }
  if (!isDirectory) return undefined;
  const servers = projectServers(cwd) ?? [];
  if (!servers.some(servesSymbols)) return undefined;
  return grepGuidanceText(rawPath === "." ? "this project" : rawPath);
}

function fileTarget(rawPath: unknown, cwd: string): Target | undefined {
  if (typeof rawPath !== "string" || rawPath.length === 0) return undefined;
  const language = servedLanguage(rawPath, cwd);
  if (language === undefined) return undefined;
  return { path: rawPath, language };
}

function bootstrapTool(namespace: string): string {
  return `\`${namespace}initial_instructions\``;
}

function editBlocked(target: Target, toolName: string, namespace: string): string {
  return [
    `[pi-serena-guard] ${target.path} is served by Serena (${target.language}); native ${toolName} is blocked.`,
    `Call ${bootstrapTool(namespace)} once per session, then edit the file through Serena:`,
    "s.edit.replace_content (targeted change), s.edit.replace_symbol_body (whole symbol),",
    "s.edit.insert_before_symbol / s.edit.insert_after_symbol, s.fs.create_text_file (new file).",
    "Use s.lsp.rename_symbol for renames and ask s.info for signatures.",
  ].join("\n");
}

function readBlocked(target: Target, namespace: string): string {
  return [
    "[pi-serena-guard] Serena is mounted, but this session has not run initial_instructions yet.",
    `Call ${bootstrapTool(namespace)} first, then read ${target.path} through Serena`,
    "(s.lsp.get_symbols_overview, s.lsp.find_symbol with include_body).",
  ].join("\n");
}

function shellEditBlocked(target: Target): string {
  return `[pi-serena-guard] ${target.path} is served by Serena; edit served code through Serena (s.edit.*), not with an in-place shell command.`;
}

function wholeReadGuidance(target: Target): string {
  return `[pi-serena-guard] ${target.path} is served by Serena. Prefer symbol reads (s.lsp.get_symbols_overview, s.lsp.find_symbol with include_body) over a whole-file read.`;
}

function diagnosticsGuidance(): string {
  return "[pi-serena-guard] After editing served code through Serena, check the change with s.lsp.get_diagnostics_for_file.";
}

function rmGuidance(target: Target): string {
  return `[pi-serena-guard] ${target.path} is served by Serena. To remove a symbol rather than a file, use s.lsp.safe_delete_symbol so references are handled.`;
}

function moveGuidance(target: Target): string {
  return `[pi-serena-guard] ${target.path} is served by Serena. For a symbol rename use s.lsp.rename_symbol rather than a shell rename.`;
}

function readGuidance(target: Target): string {
  return `[pi-serena-guard] ${target.path} is served by Serena. Read it through Serena (s.lsp.get_symbols_overview, s.lsp.find_symbol with include_body) rather than with a shell reader.`;
}

function grepGuidanceText(scope: string): string {
  return `[pi-serena-guard] Serena serves ${scope}. For symbol definitions, references and implementations use s.lsp.find_symbol, s.lsp.find_referencing_symbols, s.lsp.find_implementations.`;
}
