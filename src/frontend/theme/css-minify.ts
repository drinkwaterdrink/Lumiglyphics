/**
 * Lightweight, lossless CSS compactor for Shadow DOM stylesheet bundles.
 * Strips block comments and collapses redundant whitespace outside string literals
 * while preserving `calc(...)` operator spacing and media-query tokens.
 */
export function compactCss(css: string): string {
  const strings: string[] = [];
  const withoutStrings = css.replace(/(["'])(?:\\.|(?!\1)[^\\\r\n])*\1/g, (match) => {
    strings.push(match);
    return `__CSS_STR_${strings.length - 1}__`;
  });
  const compacted = withoutStrings
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .trim();
  return compacted.replace(/__CSS_STR_(\d+)__/g, (_, idx) => strings[Number(idx)] ?? "");
}

/**
 * Minifies static CSS template literals (no `${...}` interpolations) inside
 * TypeScript theme source files at build time without touching code or strings.
 */
export function compactThemeCssSource(source: string): string {
  const out: string[] = [];
  let i = 0;
  const n = source.length;

  const scanString = (quote: string): void => {
    const start = i++;
    while (i < n) {
      const ch = source[i];
      if (ch === "\\") {
        i += 2;
        continue;
      }
      if (ch === quote) {
        i += 1;
        break;
      }
      i += 1;
    }
    out.push(source.slice(start, i));
  };

  const skipInterpolation = (): void => {
    // Starts right after `${`
    let depth = 1;
    while (i < n && depth > 0) {
      const ch = source[i];
      if (ch === "'" || ch === '"') {
        i += 1;
        while (i < n) {
          if (source[i] === "\\") { i += 2; continue; }
          if (source[i] === ch) { i += 1; break; }
          i += 1;
        }
        continue;
      }
      if (ch === "`") {
        i += 1;
        while (i < n) {
          if (source[i] === "\\") { i += 2; continue; }
          if (source[i] === "$" && source[i + 1] === "{") {
            i += 2;
            skipInterpolation();
            continue;
          }
          if (source[i] === "`") { i += 1; break; }
          i += 1;
        }
        continue;
      }
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
      i += 1;
    }
  };

  while (i < n) {
    const ch = source[i]!;
    if (ch === "/" && source[i + 1] === "/") {
      const start = i;
      i += 2;
      while (i < n && source[i] !== "\n") i += 1;
      out.push(source.slice(start, i));
      continue;
    }
    if (ch === "/" && source[i + 1] === "*") {
      const start = i;
      i += 2;
      while (i < n && !(source[i] === "*" && source[i + 1] === "/")) i += 1;
      i = Math.min(n, i + 2);
      out.push(source.slice(start, i));
      continue;
    }
    if (ch === "'" || ch === '"') {
      scanString(ch);
      continue;
    }
    if (ch === "`") {
      const start = i++;
      let hasInterpolation = false;
      while (i < n) {
        const cur = source[i];
        if (cur === "\\") {
          i += 2;
          continue;
        }
        if (cur === "$" && source[i + 1] === "{") {
          hasInterpolation = true;
          i += 2;
          skipInterpolation();
          continue;
        }
        if (cur === "`") {
          i += 1;
          break;
        }
        i += 1;
      }
      const rawLiteral = source.slice(start, i);
      if (!hasInterpolation && rawLiteral.length > 82 && rawLiteral.endsWith("`")) {
        const body = rawLiteral.slice(1, -1);
        if (body.includes("{") && body.includes(":") && body.includes(";")) {
          out.push("`" + compactCss(body) + "`");
          continue;
        }
      }
      out.push(rawLiteral);
      continue;
    }
    out.push(ch);
    i += 1;
  }

  return out.join("");
}
