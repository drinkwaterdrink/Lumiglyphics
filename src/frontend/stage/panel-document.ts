import { MAX_PANEL_HTML, type PropPresetId } from "../../shared/panels.js";

const HTML_TAGS = new Set("div span p pre code section article aside header footer main figure figcaption details summary table thead tbody tfoot tr td th caption colgroup col br hr h1 h2 h3 h4 h5 h6 ul ol li dl dt dd b strong i em s del u small sub sup blockquote img style input label".split(" "));
const SVG_TAGS = new Set("svg g path rect circle ellipse line polyline polygon text tspan defs lineargradient radialgradient stop clippath mask pattern filter feblend fecolormatrix fecomponenttransfer fecomposite feconvolvematrix fediffuselighting fedisplacementmap fedistantlight fedropshadow feflood fefunca fefuncb fefuncg fefuncr fegaussianblur femerge femergenode femorphology feoffset fepointlight fespecularlighting fespotlight fetile feturbulence title desc".split(" "));
const ATTRS = new Set("id class style title role aria-label aria-hidden aria-expanded aria-controls for type name checked open colspan rowspan scope width height alt src viewbox preserveaspectratio d x y x1 x2 y1 y2 cx cy r rx ry points fill fill-opacity fill-rule stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-opacity opacity transform xmlns offset stop-color stop-opacity gradientunits gradienttransform patternunits patterntransform clip-path mask filter color font-size text-anchor dominant-baseline dx dy stddeviation in in2 result mode values type operator k1 k2 k3 k4 flood-color flood-opacity data-prop-preset data-badge data-meta data-sender data-time data-stamp".split(" "));

export type PanelThemeVars = Partial<Record<"--vn-paper" | "--vn-ink" | "--vn-muted" | "--vn-accent" | "--vn-border", string>>;

const PROP_SKIN_CSS = `
[data-prop-preset]{max-width:100%;margin:0 auto;box-sizing:border-box;overflow-wrap:anywhere;border-radius:8px;padding:16px 18px;line-height:1.55}
[data-prop-preset] h1,[data-prop-preset] h2,[data-prop-preset] h3,[data-prop-preset] header{margin:0 0 10px;line-height:1.25}
[data-prop-preset] p{margin:0 0 10px}[data-prop-preset] p:last-child{margin-bottom:0}
[data-prop-preset="parchment"]{background:linear-gradient(155deg,#efe6d2 0%,#e2d4b7 60%,#d4c29c 100%);color:#211c17;border:1px solid #756143;box-shadow:0 8px 24px rgba(0,0,0,.38),inset 0 0 24px rgba(107,89,60,.22);font-family:Georgia,"Times New Roman",serif}
[data-prop-preset="parchment"] header,[data-prop-preset="parchment"] [data-badge]{border-bottom:1px solid #8a7350;padding-bottom:6px;letter-spacing:.1em;text-transform:uppercase;font-size:11px;color:#4f3f2a}
[data-prop-preset="terminal"]{background:repeating-linear-gradient(0deg,rgba(120,255,190,.03) 0 1px,transparent 1px 3px),#08110e;color:#9ef0c8;border:1px solid rgba(110,240,175,.35);box-shadow:0 0 20px rgba(32,180,120,.14),inset 0 0 18px rgba(0,0,0,.6);font:13px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace}
[data-prop-preset="terminal"] header,[data-prop-preset="terminal"] [data-meta]{border-bottom:1px dashed rgba(158,240,200,.35);padding-bottom:6px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#6fd4a4}
[data-prop-preset="phone"]{background:#111622;color:#e8eef8;border:1px solid #2b364d;border-radius:16px;padding:14px;box-shadow:0 10px 28px rgba(0,0,0,.5);font-family:system-ui,-apple-system,sans-serif}
[data-prop-preset="phone"] header{border-bottom:1px solid #263044;padding-bottom:8px;font-size:12px;font-weight:650;color:#9fb4d8}
[data-prop-preset="phone"] p,[data-prop-preset="phone"] .msg{background:#1c2538;border:1px solid #2d3a54;border-radius:12px;padding:8px 11px;margin:8px 0}
[data-prop-preset="phone"] small,[data-prop-preset="phone"] [data-time]{display:block;font-size:11px;color:#8fa3c4;margin-top:3px}
[data-prop-preset="dossier"]{background:#161a22;color:#e2e6ef;border:1px solid #394154;border-top:3px solid var(--vn-accent,#d49b4b);font-family:system-ui,-apple-system,sans-serif}
[data-prop-preset="dossier"] header{border-bottom:1px solid #2c3344;padding-bottom:6px;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#a8b3c7}
[data-prop-preset="dossier"] table{width:100%;border-collapse:collapse;font-size:13px}[data-prop-preset="dossier"] td,[data-prop-preset="dossier"] th{padding:6px 8px;border-bottom:1px solid #262c3b;text-align:left}
[data-prop-preset="relic"]{background:radial-gradient(circle at 50% 28%,#231e2c 0%,#121018 75%);color:#ece4d4;border:1px solid #9e844e;box-shadow:0 10px 28px rgba(0,0,0,.55),inset 0 0 18px rgba(158,132,78,.16);text-align:center;font-family:Georgia,serif}
[data-prop-preset="relic"] header{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#d2b778;border-bottom:1px solid rgba(158,132,78,.4);padding-bottom:6px}
[data-prop-preset="clipping"]{background:#f2ece1;color:#1d1a16;border:1px solid #b5aa97;font-family:Georgia,"Times New Roman",serif;box-shadow:0 6px 18px rgba(0,0,0,.35)}
[data-prop-preset="clipping"] header{border-top:2px solid #1d1a16;border-bottom:1px solid #1d1a16;padding:4px 0;margin-bottom:10px;text-align:center;font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:700}
`;

function sanitizeCssVar(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64 || /[;{}<>\\]/.test(trimmed)) return null;
  return trimmed;
}

/** Sanitization is defense in depth; the opaque-origin sandbox and CSP remain mandatory. */
export function panelDocument(
  html: string,
  remote = false,
  options: { preset?: PropPresetId; themeVars?: PanelThemeVars } = {},
): string {
  if (html.length > MAX_PANEL_HTML) throw new Error("This card exceeds the 100 KB preview limit.");
  if (/\{\{[\s\S]*?\}\}/.test(html)) throw new Error("Unresolved host macros. Import the rendered card instead of its template.");
  const doc = new DOMParser().parseFromString(html, "text/html");
  for (const element of Array.from(doc.querySelectorAll("*"))) {
    const tag = element.localName.toLowerCase();
    if (["html", "head", "body"].includes(tag)) continue;
    if (!HTML_TAGS.has(tag) && !SVG_TAGS.has(tag)) { element.remove(); continue; }
    for (const attr of Array.from(element.attributes)) {
      const name = attr.name.toLowerCase();
      if (!ATTRS.has(name) || name.startsWith("on")) element.removeAttribute(attr.name);
    }
    if (tag === "style" && !remote && element.textContent) {
      element.textContent = element.textContent.replace(/@import\b[^;{}]*(?:;|$)/gi, "");
    }
    if (tag === "input" && !["checkbox", "radio"].includes(element.getAttribute("type") ?? "")) { element.remove(); continue; }
    if (tag === "img") {
      const src = element.getAttribute("src") ?? "";
      if (!/^data:image\/(?:png|jpeg|gif|webp|avif);base64,[a-z0-9+/=\s]+$/i.test(src) && !(remote && /^https:\/\//i.test(src))) element.removeAttribute("src");
      element.setAttribute("referrerpolicy", "no-referrer");
    }
  }
  const themeDecl = Object.entries(options.themeVars ?? {})
    .map(([k, v]) => {
      const safe = sanitizeCssVar(v);
      return safe ? `${k}:${safe};` : "";
    })
    .filter(Boolean)
    .join("");
  const bodyContent = options.preset && !/data-prop-preset\s*=/i.test(doc.body.innerHTML)
    ? `<div data-prop-preset="${options.preset}">${doc.body.innerHTML}</div>`
    : doc.body.innerHTML;
  const csp = `default-src 'none'; script-src 'none'; style-src 'unsafe-inline'${remote ? " https:" : ""}; img-src data:${remote ? " https:" : ""}; font-src ${remote ? "https:" : "'none'"}; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="no-referrer"><style>:root{${themeDecl}}html{color-scheme:dark}body{margin:8px;color:var(--vn-ink,#e8e8ed);font:14px/1.5 system-ui;overflow-wrap:anywhere}*,*:before,*:after{box-sizing:border-box}img,svg{max-width:100%}pre{white-space:pre-wrap}a{pointer-events:none}${PROP_SKIN_CSS}@media(prefers-reduced-motion:reduce){*,*:before,*:after{animation:none!important;transition:none!important}}</style>${doc.head.innerHTML}</head><body>${bodyContent}</body></html>`;
}
