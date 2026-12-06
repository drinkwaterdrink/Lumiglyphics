import { escapeHtml } from "../../shared/html-escape.js";

export interface KeepsakeCardInput {
  title?: string | undefined;
  subtitle?: string | undefined;
  speaker?: string | undefined;
  quote?: string | undefined;
  imageUrl?: string | undefined;
  accent?: string | undefined;
  panel?: string | undefined;
  text?: string | undefined;
}

export function renderKeepsakeCardSvg(input: KeepsakeCardInput): string {
  const title = escapeHtml((input.title ?? "Lumiglyphics Scene").slice(0, 80));
  const subtitle = escapeHtml((input.subtitle ?? "").slice(0, 96));
  const speaker = escapeHtml((input.speaker ?? "").slice(0, 48));
  const quote = escapeHtml((input.quote ?? subtitle ?? "").slice(0, 180));
  const accent = escapeHtml(input.accent || "#85d9fa");
  const panel = escapeHtml(input.panel || "#111622");
  const ink = escapeHtml(input.text || "#f4f6fb");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${panel}"/>
      <stop offset="100%" stop-color="#070a12"/>
    </linearGradient>
    <linearGradient id="rim" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.85"/>
      <stop offset="100%" stop-color="${accent}" stop-opacity="0.18"/>
    </linearGradient>
  </defs>
  <rect width="960" height="540" rx="22" fill="url(#bg)"/>
  ${input.imageUrl ? `<image href="${escapeHtml(input.imageUrl)}" x="24" y="24" width="912" height="350" preserveAspectRatio="xMidYMid slice" opacity="0.88"/>` : ""}
  <rect x="24" y="24" width="912" height="492" rx="16" fill="none" stroke="url(#rim)" stroke-width="2"/>
  <rect x="24" y="340" width="912" height="176" rx="14" fill="${panel}" fill-opacity="0.9"/>
  <text x="48" y="378" font-family="Georgia, serif" font-size="13" letter-spacing="2.2" fill="${accent}">${title.toUpperCase()}</text>
  ${speaker ? `<text x="48" y="408" font-family="system-ui, sans-serif" font-size="20" font-weight="700" fill="${ink}">${speaker}</text>` : ""}
  <text x="48" y="${speaker ? 444 : 422}" font-family="Georgia, serif" font-size="18" fill="${ink}" fill-opacity="0.92">${quote}</text>
  <text x="48" y="492" font-family="system-ui, sans-serif" font-size="12" fill="${ink}" fill-opacity="0.58">${subtitle || "LUMIGLYPHICS KEEPSAKE"}</text>
</svg>`;
}

function triggerDownload(url: string, filename: string): void {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function downloadSceneKeepsake(input: KeepsakeCardInput): Promise<boolean> {
  if (typeof document === "undefined") return false;
  const svg = renderKeepsakeCardSvg(input);
  const slug = (input.title ?? "scene-keepsake").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "scene-keepsake";
  const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const svgUrl = URL.createObjectURL(svgBlob);
  try {
    if (typeof Image !== "undefined") {
      const canvas = document.createElement("canvas");
      canvas.width = 960;
      canvas.height = 540;
      const ctx = canvas.getContext?.("2d");
      if (ctx) {
        const pngBlob = await new Promise<Blob | null>((resolve) => {
          const img = new Image();
          img.onload = () => {
            try {
              ctx.drawImage(img, 0, 0, 960, 540);
              canvas.toBlob((blob) => resolve(blob), "image/png");
            } catch {
              resolve(null);
            }
          };
          img.onerror = () => resolve(null);
          img.src = svgUrl;
        });
        if (pngBlob) {
          const pngUrl = URL.createObjectURL(pngBlob);
          triggerDownload(pngUrl, `${slug}-keepsake.png`);
          setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
          return true;
        }
      }
    }
    triggerDownload(svgUrl, `${slug}-keepsake.svg`);
    return true;
  } catch {
    return false;
  } finally {
    setTimeout(() => URL.revokeObjectURL(svgUrl), 1000);
  }
}
