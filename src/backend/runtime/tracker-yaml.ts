const MAX_LINES = 2500;
const MAX_DEPTH = 16;

function malformed(): never {
  throw new Error("Malformed tracker YAML.");
}

interface Line {
  raw: string;
  indent: number;
  text: string;
}

function stripInlineComment(line: string): string {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inSingle) {
      if (ch === "'" && line[i + 1] === "'") {
        i++;
        continue;
      }
      if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === "\\") {
        i++;
        continue;
      }
      if (ch === '"') inDouble = false;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (ch === "#") {
      if (i === 0 || /\s/.test(line[i - 1]!)) {
        return line.slice(0, i).trimEnd();
      }
    }
  }
  if (inSingle || inDouble) malformed();
  return line.trimEnd();
}

function preprocessLines(raw: string): Line[] {
  const normalized = raw.replace(/\r\n?/g, "\n");
  const rawLines = normalized.split("\n");
  if (rawLines.length > MAX_LINES) malformed();

  const out: Line[] = [];
  for (const r of rawLines) {
    if (/^\t/.test(r) || /^ +\t/.test(r)) {
      // Only reject tab indentation on non-blank lines.
      if (r.trim().length > 0) malformed();
    }
    let indent = 0;
    while (indent < r.length && r[indent] === " ") indent++;
    out.push({
      raw: r,
      indent,
      text: r.slice(indent),
    });
  }
  return out;
}

function isIgnorableLine(line: Line): boolean {
  const stripped = stripInlineComment(line.text).trim();
  return stripped.length === 0;
}

function peekMeaningfulIndex(lines: Line[], index: number): number {
  let i = index;
  while (i < lines.length) {
    const line = lines[i]!;
    const trimmed = line.text.trim();
    if (trimmed === "---" || trimmed === "...") {
      i++;
      continue;
    }
    if (isIgnorableLine(line)) {
      i++;
      continue;
    }
    return i;
  }
  return -1;
}

function checkAnchorOrAlias(token: string): void {
  const t = token.trim();
  if (!t) return;
  if (/^(?:&|\*)[A-Za-z0-9_-]+(?:\s|$)/.test(t)) {
    malformed();
  }
}

function unescapeDoubleQuoted(inner: string): string {
  let out = "";
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i]!;
    if (ch !== "\\") {
      out += ch;
      continue;
    }
    i++;
    if (i >= inner.length) malformed();
    const esc = inner[i]!;
    switch (esc) {
      case '"':
      case "\\":
      case "/":
        out += esc;
        break;
      case "n":
        out += "\n";
        break;
      case "r":
        out += "\r";
        break;
      case "t":
        out += "\t";
        break;
      case "b":
        out += "\b";
        break;
      case "f":
        out += "\f";
        break;
      case "0":
        out += "\0";
        break;
      case "u": {
        const hex = inner.slice(i + 1, i + 5);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) malformed();
        out += String.fromCharCode(parseInt(hex, 16));
        i += 4;
        break;
      }
      default:
        out += esc;
        break;
    }
  }
  return out;
}

function parseQuotedString(s: string): { value: string; rest: string } {
  const quote = s[0]!;
  if (quote === '"') {
    for (let i = 1; i < s.length; i++) {
      const ch = s[i]!;
      if (ch === "\\") {
        i++;
        continue;
      }
      if (ch === '"') {
        return {
          value: unescapeDoubleQuoted(s.slice(1, i)),
          rest: s.slice(i + 1),
        };
      }
    }
    malformed();
  }
  if (quote === "'") {
    let out = "";
    for (let i = 1; i < s.length; i++) {
      const ch = s[i]!;
      if (ch === "'") {
        if (s[i + 1] === "'") {
          out += "'";
          i++;
          continue;
        }
        return { value: out, rest: s.slice(i + 1) };
      }
      out += ch;
    }
    malformed();
  }
  malformed();
}

function parseScalar(raw: string): unknown {
  const s = raw.trim();
  if (!s) return null;
  checkAnchorOrAlias(s);

  if (s[0] === '"' || s[0] === "'") {
    const parsed = parseQuotedString(s);
    if (parsed.rest.trim().length > 0) malformed();
    return parsed.value;
  }

  if (s === "null" || s === "Null" || s === "NULL" || s === "~") return null;
  if (s === "true" || s === "True" || s === "TRUE") return true;
  if (s === "false" || s === "False" || s === "FALSE") return false;

  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)) {
    const n = Number(s);
    if (Number.isFinite(n)) return n;
  }

  return s;
}

function splitKeyValue(text: string): { key: string; value: string } | null {
  const s = text.trimStart();
  if (!s) return null;

  if (s[0] === '"' || s[0] === "'") {
    const parsed = parseQuotedString(s);
    const after = parsed.rest.trimStart();
    if (!after.startsWith(":")) return null;
    const afterColon = after.slice(1);
    if (afterColon.length > 0 && !/^\s/.test(afterColon)) return null;
    return { key: parsed.value, value: afterColon.trim() };
  }

  // Unquoted key: scan until `:` followed by whitespace or end-of-string.
  // Reject flow indicators `[` or `{` before key colon.
  if (s[0] === "[" || s[0] === "{") return null;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (ch === ":") {
      const next = s[i + 1];
      if (next === undefined || /\s/.test(next)) {
        const key = s.slice(0, i).trim();
        if (!key) return null;
        checkAnchorOrAlias(key);
        return { key, value: s.slice(i + 1).trim() };
      }
    }
  }
  return null;
}

function defineUniqueKey(obj: Record<string, unknown>, key: string, value: unknown): void {
  if (Object.prototype.hasOwnProperty.call(obj, key)) {
    malformed();
  }
  Object.defineProperty(obj, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
}

class FlowParser {
  private pos = 0;
  constructor(private readonly src: string) {}

  parse(depth: number): unknown {
    this.skipWs();
    const val = this.parseValue(depth);
    this.skipWs();
    if (this.pos < this.src.length) malformed();
    return val;
  }

  private skipWs(): void {
    while (this.pos < this.src.length && /\s/.test(this.src[this.pos]!)) {
      this.pos++;
    }
  }

  private parseValue(depth: number): unknown {
    if (depth > MAX_DEPTH) malformed();
    this.skipWs();
    if (this.pos >= this.src.length) malformed();
    const ch = this.src[this.pos]!;
    if (ch === "[") return this.parseArray(depth + 1);
    if (ch === "{") return this.parseObject(depth + 1);
    if (ch === '"' || ch === "'") {
      const { value, rest } = parseQuotedString(this.src.slice(this.pos));
      this.pos = this.src.length - rest.length;
      return value;
    }

    // Plain flow scalar: read until `,`, `]`, `}`, or `:` (when inside object key/value)
    const start = this.pos;
    while (this.pos < this.src.length) {
      const c = this.src[this.pos]!;
      if (c === "," || c === "]" || c === "}") break;
      this.pos++;
    }
    const raw = this.src.slice(start, this.pos).trim();
    if (!raw) malformed();
    return parseScalar(raw);
  }

  private parseArray(depth: number): unknown[] {
    if (depth > MAX_DEPTH) malformed();
    this.pos++; // '['
    const arr: unknown[] = [];
    this.skipWs();
    if (this.src[this.pos] === "]") {
      this.pos++;
      return arr;
    }
    while (this.pos < this.src.length) {
      arr.push(this.parseValue(depth));
      this.skipWs();
      const next = this.src[this.pos];
      if (next === ",") {
        this.pos++;
        this.skipWs();
        if (this.src[this.pos] === "]") {
          this.pos++;
          return arr;
        }
        continue;
      }
      if (next === "]") {
        this.pos++;
        return arr;
      }
      malformed();
    }
    malformed();
  }

  private parseObject(depth: number): Record<string, unknown> {
    if (depth > MAX_DEPTH) malformed();
    this.pos++; // '{'
    const obj: Record<string, unknown> = {};
    this.skipWs();
    if (this.src[this.pos] === "}") {
      this.pos++;
      return obj;
    }
    while (this.pos < this.src.length) {
      this.skipWs();
      const key = this.parseFlowKey();
      this.skipWs();
      if (this.src[this.pos] !== ":") malformed();
      this.pos++;
      const val = this.parseValue(depth);
      defineUniqueKey(obj, key, val);
      this.skipWs();
      const next = this.src[this.pos];
      if (next === ",") {
        this.pos++;
        this.skipWs();
        if (this.src[this.pos] === "}") {
          this.pos++;
          return obj;
        }
        continue;
      }
      if (next === "}") {
        this.pos++;
        return obj;
      }
      malformed();
    }
    malformed();
  }

  private parseFlowKey(): string {
    this.skipWs();
    const ch = this.src[this.pos];
    if (ch === '"' || ch === "'") {
      const { value, rest } = parseQuotedString(this.src.slice(this.pos));
      this.pos = this.src.length - rest.length;
      return value;
    }
    const start = this.pos;
    while (this.pos < this.src.length) {
      const c = this.src[this.pos]!;
      if (c === ":" || c === "," || c === "}" || c === "]") break;
      this.pos++;
    }
    const key = this.src.slice(start, this.pos).trim();
    if (!key) malformed();
    checkAnchorOrAlias(key);
    return key;
  }
}

function isBlockScalarHeader(val: string): { style: "|" | ">"; chomp: "clip" | "strip" | "keep" } | null {
  const m = val.trim().match(/^([|>])([-+])?$/);
  if (!m) return null;
  const style = m[1] as "|" | ">";
  const chomp = m[2] === "-" ? "strip" : m[2] === "+" ? "keep" : "clip";
  return { style, chomp };
}

class BlockParser {
  private idx = 0;

  constructor(private readonly lines: Line[]) {}

  parseRoot(): Record<string, unknown> {
    const first = peekMeaningfulIndex(this.lines, 0);
    if (first < 0) return {};
    this.idx = first;
    const line = this.lines[first]!;
    const stripped = stripInlineComment(line.text).trim();
    if (stripped.startsWith("{")) {
      const val = new FlowParser(stripped).parse(0);
      if (!val || typeof val !== "object" || Array.isArray(val)) malformed();
      return val as Record<string, unknown>;
    }
    if (stripped.startsWith("[") || stripped === "-" || stripped.startsWith("- ")) {
      malformed();
    }
    const val = this.parseMapping(line.indent, 0);
    const trailing = peekMeaningfulIndex(this.lines, this.idx);
    if (trailing >= 0) malformed();
    return val;
  }

  private parseInlineValue(rawVal: string, minIndentForBlock: number, depth: number): unknown {
    const trimmed = rawVal.trim();
    if (!trimmed) {
      const nextIdx = peekMeaningfulIndex(this.lines, this.idx);
      if (nextIdx < 0) return null;
      const nextLine = this.lines[nextIdx]!;
      const nextTrimmed = stripInlineComment(nextLine.text).trim();
      if (nextLine.indent >= minIndentForBlock) {
        return this.parseBlock(nextLine.indent, depth + 1);
      }
      // Allow YAML zero-indented sequence directly under a mapping key (`key:\n- item`).
      if (nextLine.indent === minIndentForBlock - 1 && (nextTrimmed === "-" || nextTrimmed.startsWith("- "))) {
        return this.parseSequence(nextLine.indent, depth + 1);
      }
      return null;
    }

    checkAnchorOrAlias(trimmed);

    const blockHeader = isBlockScalarHeader(trimmed);
    if (blockHeader) {
      return this.parseBlockScalar(blockHeader.style, blockHeader.chomp, minIndentForBlock);
    }

    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
      return new FlowParser(trimmed).parse(depth + 1);
    }

    return parseScalar(trimmed);
  }

  private parseBlockScalar(
    style: "|" | ">",
    chomp: "clip" | "strip" | "keep",
    minIndent: number,
  ): string {
    const collected: Array<{ indent: number; content: string; blank: boolean }> = [];
    let blockIndent: number | null = null;

    while (this.idx < this.lines.length) {
      const line = this.lines[this.idx]!;
      const isBlank = line.raw.trim().length === 0;
      if (isBlank) {
        collected.push({ indent: line.indent, content: "", blank: true });
        this.idx++;
        continue;
      }
      if (blockIndent === null) {
        if (line.indent < minIndent) break;
        blockIndent = line.indent;
      }
      if (line.indent < blockIndent) break;
      collected.push({
        indent: line.indent,
        content: line.raw.slice(blockIndent),
        blank: false,
      });
      this.idx++;
    }

    // Trim trailing blank lines unless chomp === "keep"
    let trailingBlanks = 0;
    while (collected.length > 0 && collected[collected.length - 1]!.blank) {
      collected.pop();
      trailingBlanks++;
    }

    let body = "";
    if (style === "|") {
      body = collected.map((c) => (c.blank ? "" : c.content)).join("\n");
    } else {
      // Folded scalar `>`: single newlines become spaces, blank lines become `\n`.
      const parts: string[] = [];
      for (let i = 0; i < collected.length; i++) {
        const cur = collected[i]!;
        if (cur.blank) {
          parts.push("\n");
          continue;
        }
        if (parts.length > 0 && parts[parts.length - 1] !== "\n") {
          parts.push(" ");
        }
        parts.push(cur.content);
      }
      body = parts.join("");
    }

    if (chomp === "strip") return body;
    if (chomp === "keep") {
      return body + (collected.length > 0 ? "\n" : "") + "\n".repeat(trailingBlanks);
    }
    return collected.length > 0 ? `${body}\n` : "";
  }

  private parseBlock(expectedIndent: number, depth: number): unknown {
    if (depth > MAX_DEPTH) malformed();
    const nextIdx = peekMeaningfulIndex(this.lines, this.idx);
    if (nextIdx < 0) return null;
    this.idx = nextIdx;
    const line = this.lines[nextIdx]!;
    if (line.indent < expectedIndent) return null;

    const clean = stripInlineComment(line.text).trim();
    if (clean === "-" || clean.startsWith("- ")) {
      return this.parseSequence(line.indent, depth);
    }
    if (clean.startsWith("[") || clean.startsWith("{")) {
      this.idx++;
      return new FlowParser(clean).parse(depth);
    }
    if (splitKeyValue(clean)) {
      return this.parseMapping(line.indent, depth);
    }
    malformed();
  }

  private parseMapping(mapIndent: number, depth: number): Record<string, unknown> {
    if (depth > MAX_DEPTH) malformed();
    const obj: Record<string, unknown> = {};

    while (true) {
      const nextIdx = peekMeaningfulIndex(this.lines, this.idx);
      if (nextIdx < 0) break;
      const line = this.lines[nextIdx]!;
      if (line.indent < mapIndent) break;
      if (line.indent > mapIndent) malformed();

      const clean = stripInlineComment(line.text).trim();
      if (clean === "-" || clean.startsWith("- ")) break;

      const kv = splitKeyValue(clean);
      if (!kv) malformed();

      this.idx = nextIdx + 1;
      const val = this.parseInlineValue(kv.value, mapIndent + 1, depth);
      defineUniqueKey(obj, kv.key, val);
    }

    return obj;
  }

  private parseSequence(seqIndent: number, depth: number): unknown[] {
    if (depth > MAX_DEPTH) malformed();
    const arr: unknown[] = [];

    while (true) {
      const nextIdx = peekMeaningfulIndex(this.lines, this.idx);
      if (nextIdx < 0) break;
      const line = this.lines[nextIdx]!;
      if (line.indent < seqIndent) break;
      if (line.indent > seqIndent) malformed();

      const clean = stripInlineComment(line.text).trim();
      if (clean !== "-" && !clean.startsWith("- ")) break;

      this.idx = nextIdx + 1;
      const afterDash = clean === "-" ? "" : clean.slice(2).trimStart();

      if (!afterDash) {
        const innerIdx = peekMeaningfulIndex(this.lines, this.idx);
        if (innerIdx < 0) {
          arr.push(null);
          continue;
        }
        const innerLine = this.lines[innerIdx]!;
        if (innerLine.indent <= seqIndent) {
          arr.push(null);
          continue;
        }
        arr.push(this.parseBlock(innerLine.indent, depth + 1));
        continue;
      }

      checkAnchorOrAlias(afterDash);

      const kv = splitKeyValue(afterDash);
      if (kv) {
        const itemObj: Record<string, unknown> = {};
        const keyIndent = seqIndent + 2;
        const firstVal = this.parseInlineValue(kv.value, keyIndent + 1, depth + 1);
        defineUniqueKey(itemObj, kv.key, firstVal);

        // Merge any subsequent keys belonging to this sequence item's mapping.
        while (true) {
          const contIdx = peekMeaningfulIndex(this.lines, this.idx);
          if (contIdx < 0) break;
          const contLine = this.lines[contIdx]!;
          if (contLine.indent <= seqIndent) break;
          if (contLine.indent < keyIndent) malformed();
          if (contLine.indent > keyIndent) malformed();

          const contClean = stripInlineComment(contLine.text).trim();
          if (contClean === "-" || contClean.startsWith("- ")) break;
          const contKv = splitKeyValue(contClean);
          if (!contKv) malformed();
          this.idx = contIdx + 1;
          const contVal = this.parseInlineValue(contKv.value, keyIndent + 1, depth + 1);
          defineUniqueKey(itemObj, contKv.key, contVal);
        }

        arr.push(itemObj);
        continue;
      }

      arr.push(this.parseInlineValue(afterDash, seqIndent + 1, depth));
    }

    return arr;
  }
}

export function parseTrackerYaml(raw: string): Record<string, unknown> {
  const lines = preprocessLines(raw);
  return new BlockParser(lines).parseRoot();
}
