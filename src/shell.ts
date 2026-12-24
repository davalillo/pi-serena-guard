// Conservative reading of shell command lines for the guard's shell rules.
// Anything this module cannot read unambiguously yields no targets, so a
// command never blocks on a guess.

const SEGMENT_BREAK = new Set([";", "\n", "|", "&"]);

/** Splits a command line into simple commands of shell words, quotes removed. */
export function splitSegments(command: string): string[][] {
  const segments: string[][] = [];
  let tokens: string[] = [];
  let token = "";
  let hasToken = false;
  let quote: '"' | "'" | "" = "";

  const flushToken = (): void => {
    if (hasToken) tokens.push(token);
    token = "";
    hasToken = false;
  };
  const flushSegment = (): void => {
    flushToken();
    if (tokens.length > 0) segments.push(tokens);
    tokens = [];
  };

  for (let index = 0; index < command.length; index += 1) {
    const char = command[index] ?? "";
    if (quote !== "") {
      if (char === quote) {
        quote = "";
        continue;
      }
      if (quote === '"' && char === "\\" && index + 1 < command.length) {
        index += 1;
        token += command[index] ?? "";
        hasToken = true;
        continue;
      }
      token += char;
      hasToken = true;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      hasToken = true;
      continue;
    }
    if (char === "\\" && index + 1 < command.length) {
      index += 1;
      token += command[index] ?? "";
      hasToken = true;
      continue;
    }
    if (SEGMENT_BREAK.has(char)) {
      flushSegment();
      continue;
    }
    if (/\s/.test(char)) {
      flushToken();
      continue;
    }
    token += char;
    hasToken = true;
  }
  flushSegment();
  return segments;
}

/** Files a command line writes into with an unambiguous in-place edit form. */
export function inPlaceEditTargets(command: string): string[] {
  const targets: string[] = [];
  for (const tokens of splitSegments(command)) {
    const name = commandName(tokens[0] ?? "");
    const args = tokens.slice(1);
    if (name === "sed") targets.push(...(sedFiles(args) ?? []));
    else if (name === "perl") targets.push(...(perlFiles(args) ?? []));
    else if (name === "tee") targets.push(...args.filter((arg) => !arg.startsWith("-")));
  }
  targets.push(...redirectionTargets(command));
  return targets;
}

/** Files `rm` removes in a command line. */
export function removedTargets(command: string): string[] {
  return operandsOf(command, "rm");
}

/** Files `mv` names in a command line, sources and destination alike. */
export function movedTargets(command: string): string[] {
  return operandsOf(command, "mv");
}

function operandsOf(command: string, name: string): string[] {
  const targets: string[] = [];
  for (const tokens of splitSegments(command)) {
    if (commandName(tokens[0] ?? "") !== name) continue;
    targets.push(...tokens.slice(1).filter((arg) => !arg.startsWith("-")));
  }
  return targets;
}

// Option tokens that consume the next token as their value, per reader command.
const READER_VALUE_OPTIONS: Record<string, ReadonlySet<string>> = {
  awk: new Set(["-F", "-v", "-f"]),
  cat: new Set(),
  head: new Set(["-c", "-n"]),
  less: new Set(["-b", "-h", "-j", "-o", "-p", "-x", "-y", "-z"]),
  more: new Set(["-n"]),
  nl: new Set(["-b", "-d", "-f", "-h", "-i", "-l", "-n", "-s", "-v", "-w"]),
  sed: new Set(["-e", "-f"]),
  tail: new Set(["-c", "-n"]),
};

// Readers whose first operand is a script rather than a file.
const SCRIPT_READERS = new Set(["awk", "sed"]);

/**
 * Files an unambiguous read-only shell reader names. Redirections, heredocs,
 * command substitutions and in-place edits yield nothing: the guard never
 * reads a command line on a guess.
 */
export function readTargets(command: string): string[] {
  const targets: string[] = [];
  for (const tokens of splitSegments(command)) {
    const name = commandName(tokens[0] ?? "");
    const valueOptions = READER_VALUE_OPTIONS[name];
    if (valueOptions === undefined) continue;
    const args = tokens.slice(1);
    if (args.some((arg) => /[<>`]/.test(arg) || arg.includes("$("))) continue;
    if (name === "sed" && args.some((arg) => /^-[a-zA-Z]*i/.test(arg) || arg.startsWith("--in-place"))) continue;
    const files: string[] = [];
    let scriptSeen = !SCRIPT_READERS.has(name);
    let index = 0;
    while (index < args.length) {
      const arg = args[index] ?? "";
      if (arg === "--") {
        files.push(...args.slice(index + 1));
        break;
      }
      if (arg.startsWith("-") && arg !== "-") {
        if (valueOptions.has(arg)) index += 1;
        if (SCRIPT_READERS.has(name) && (arg === "-e" || arg === "-f")) scriptSeen = true;
        index += 1;
        continue;
      }
      if (!scriptSeen) {
        scriptSeen = true;
        index += 1;
        continue;
      }
      files.push(arg);
      index += 1;
    }
    targets.push(...files);
  }
  return targets;
}

function commandName(token: string): string {
  const slash = token.lastIndexOf("/");
  return slash === -1 ? token : token.slice(slash + 1);
}

function sedFiles(args: string[]): string[] | undefined {
  let inPlace = false;
  let scriptSeen = false;
  const files: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? "";
    if (arg === "--") {
      files.push(...args.slice(index + 1));
      break;
    }
    if (arg.startsWith("-") && arg !== "-") {
      if (/^-[a-zA-Z]*i/.test(arg) || arg === "--in-place" || arg.startsWith("--in-place=")) inPlace = true;
      if (arg === "-e" || arg === "--expression" || arg === "-f" || arg === "--file") {
        scriptSeen = true;
        index += 1;
      } else if (/^-[a-zA-Z]*[ef]$/.test(arg)) {
        scriptSeen = true;
        index += 1;
      }
      continue;
    }
    if (!scriptSeen) {
      scriptSeen = true;
      continue;
    }
    files.push(arg);
  }
  return inPlace ? files : undefined;
}

function perlFiles(args: string[]): string[] | undefined {
  let inPlace = false;
  let scriptSeen = false;
  const files: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? "";
    if (arg === "--") {
      files.push(...args.slice(index + 1));
      break;
    }
    if (arg.startsWith("-") && arg !== "-") {
      if (/^-[a-zA-Z]*i/.test(arg)) inPlace = true;
      if (/^-[a-zA-Z]*[eE]$/.test(arg)) {
        scriptSeen = true;
        index += 1;
      }
      continue;
    }
    if (!scriptSeen) {
      scriptSeen = true;
      continue;
    }
    files.push(arg);
  }
  return inPlace ? files : undefined;
}

/** Redirection targets `>` and `>>` outside quotes; `2>&1` names no file. */
function redirectionTargets(command: string): string[] {
  const targets: string[] = [];
  let quote: '"' | "'" | "" = "";
  for (let index = 0; index < command.length; index += 1) {
    const char = command[index] ?? "";
    if (quote !== "") {
      if (char === quote) quote = "";
      else if (quote === '"' && char === "\\") index += 1;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (char === "\\") {
      index += 1;
      continue;
    }
    if (char !== ">") continue;
    if (command[index + 1] === ">") index += 1;
    let cursor = index + 1;
    while (cursor < command.length && /[ \t]/.test(command[cursor] ?? "")) cursor += 1;
    if (command[cursor] === "&") {
      index = cursor;
      continue;
    }
    let word = "";
    let wordQuote: '"' | "'" | "" = "";
    while (cursor < command.length) {
      const c = command[cursor] ?? "";
      if (wordQuote !== "") {
        if (c === wordQuote) {
          wordQuote = "";
          cursor += 1;
          continue;
        }
        word += c;
        cursor += 1;
        continue;
      }
      if (c === "'" || c === '"') {
        wordQuote = c;
        cursor += 1;
        continue;
      }
      if (/[\s;&|<>]/.test(c)) break;
      word += c;
      cursor += 1;
    }
    if (word.length > 0 && !/^\d+$/.test(word)) targets.push(word);
    index = cursor - 1;
  }
  return targets;
}
