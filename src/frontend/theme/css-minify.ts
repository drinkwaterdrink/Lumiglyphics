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
