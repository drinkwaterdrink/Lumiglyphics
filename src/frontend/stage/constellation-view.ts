import { escapeHtml } from "../../shared/html-escape.js";
import type { CharacterDNA } from "../../shared/character-dna.js";

export function renderConstellationSvg(
  subject: CharacterDNA,
  cast: readonly CharacterDNA[],
): string {
  const bonds = (subject.relationships ?? []).slice(0, 8);
  const cx = 160;
  const cy = 96;
  const radius = 64;
  const nodes = bonds.map((bond, idx) => {
    const angle = (idx / Math.max(1, bonds.length)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.round(cx + Math.cos(angle) * radius);
    const y = Math.round(cy + Math.sin(angle) * radius);
    const matched = cast.find((c) => c.name.toLowerCase() === bond.targetName.toLowerCase());
    const tone = bond.affinity >= 40 ? "#6ee7b7" : bond.affinity <= -20 ? "#f87171" : "#93c5fd";
    return { bond, x, y, tone, matched };
  });

  const lines = nodes.map(
    (n) => `<line x1="${cx}" y1="${cy}" x2="${n.x}" y2="${n.y}" stroke="${n.tone}" stroke-opacity="0.6" stroke-width="1.8" stroke-dasharray="${n.bond.affinity >= 0 ? "none" : "4 3"}"/>`,
  ).join("");
  const satellites = nodes.map(
    (n) => `<g data-constellation-node="${escapeHtml(n.bond.targetName)}">
      <circle cx="${n.x}" cy="${n.y}" r="14" fill="var(--vn-shell-panel, #141a26)" stroke="${n.tone}" stroke-width="2"/>
      <text x="${n.x}" y="${n.y + 4}" text-anchor="middle" font-size="10" font-weight="700" fill="var(--vn-shell-text, #f4f6fb)">${escapeHtml(n.bond.targetName.slice(0, 3).toUpperCase())}</text>
      <title>${escapeHtml(n.bond.targetName)} (${escapeHtml(n.bond.dynamicLabel || n.bond.status || "bond")}, ${n.bond.affinity >= 0 ? "+" : ""}${n.bond.affinity})</title>
    </g>`,
  ).join("");

  return `<svg viewBox="0 0 320 192" width="100%" height="192" role="img" aria-label="Cast constellation for ${escapeHtml(subject.name)}" style="display:block;border-radius:12px;background:rgba(0,0,0,0.22);border:1px solid var(--vn-shell-border, rgba(255,255,255,0.14));margin-bottom:10px">
    ${lines}
    <circle cx="${cx}" cy="${cy}" r="20" fill="var(--vn-shell-accent, #85d9fa)" fill-opacity="0.22" stroke="var(--vn-shell-accent, #85d9fa)" stroke-width="2"/>
    <text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--vn-shell-text, #f4f6fb)">${escapeHtml(subject.name.slice(0, 6))}</text>
    ${satellites}
  </svg>`;
}
