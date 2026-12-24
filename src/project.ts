// The enclosing `.serena/project.yml` and the files its language servers
// serve. Every failure resolves to "not served": the guard fails open.

import { existsSync, readFileSync } from "node:fs";
import { dirname, extname, resolve, sep } from "node:path";

import { extensionsForServer, servesSymbols } from "./languages.ts";

const PROJECT_CONFIG = ".serena/project.yml";

/** The `language_servers:` list of a project.yml text, or undefined when absent or malformed. */
export function parseLanguageServers(text: string): string[] | undefined {
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const head = /^language_servers\s*:(.*)$/.exec(lines[index] ?? "");
    if (!head) continue;
    const rest = stripComment(head[1] ?? "").trim();
    if (rest.length > 0) {
      if (!rest.startsWith("[") || !rest.endsWith("]")) return undefined;
      const inner = rest.slice(1, -1).trim();
      if (inner.length === 0) return [];
      return inner
        .split(",")
        .map((part) => unquote(part))
        .filter((id) => id.length > 0);
    }
    const servers: string[] = [];
    for (let next = index + 1; next < lines.length; next += 1) {
      const line = lines[next] ?? "";
      if (/^\s*$/.test(line) || /^\s*#/.test(line)) continue;
      const bullet = /^\s*-\s*(.+?)\s*$/.exec(line);
      if (!bullet) return servers;
      const id = unquote(stripComment(bullet[1] ?? ""));
      if (id.length > 0) servers.push(id);
    }
    return servers;
  }
  return undefined;
}

/** Path of the enclosing `.serena/project.yml`, walking up from `startDir`. */
export function findProjectConfig(startDir: string): string | undefined {
  let current = resolve(startDir);
  for (let depth = 0; depth < 64; depth += 1) {
    const candidate = resolve(current, PROJECT_CONFIG);
    if (existsSync(candidate)) return candidate;
    const parent = dirname(current);
    if (parent === current) return undefined;
    current = parent;
  }
  return undefined;
}

/** The language servers declared for `directory`, or undefined when unreadable. */
export function projectServers(directory: string): string[] | undefined {
  const config = findProjectConfig(resolve(directory));
  if (config === undefined) return undefined;
  try {
    return parseLanguageServers(readFileSync(config, "utf8"));
  } catch {
    return undefined;
  }
}

/**
 * The declared language server that serves `filePath` within the session
 * directory `cwd`, or undefined when the file is not served.
 */
export function servedLanguage(filePath: string, cwd: string): string | undefined {
  try {
    const root = resolve(cwd);
    const absolute = resolve(root, filePath);
    if (!isInside(absolute, root)) return undefined;
    const extension = extname(absolute).toLowerCase();
    if (extension.length === 0) return undefined;
    const servers = projectServers(dirname(absolute));
    if (servers === undefined || servers.length === 0) return undefined;
    return servers.find((server) => servesSymbols(server) && extensionsForServer(server)?.includes(extension) === true);
  } catch {
    return undefined;
  }
}

/** Whether `absolute` is `directory` itself or sits inside it. */
export function isInside(absolute: string, directory: string): boolean {
  return absolute === directory || absolute.startsWith(directory + sep);
}

function stripComment(value: string): string {
  return value.replace(/\s+#.*$/, "");
}

function unquote(value: string): string {
  return value.trim().replace(/^["']/, "").replace(/["']$/, "").trim();
}
