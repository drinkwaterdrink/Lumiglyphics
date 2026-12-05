/** Local CSS/SVG only. Decorative light stays at the plate edge, behind text. */
type Palette = { accent: string; text: string; muted: string; solid: string; glow: string; font: string; radius: string; texture: string };
export const ATELIER_PALETTES = {
  'vaporwave-plaza': {accent:'#ff5fd2',text:'#fdf2ff',muted:'#cba9e8',solid:'#15092b',glow:'#22f0ff',font:'"Segoe UI", "Trebuchet MS", system-ui, sans-serif',radius:'.4rem',texture:'repeating-linear-gradient(0deg, rgba(34, 240, 255, 0.04) 0 1px, transparent 1px 6px), linear-gradient(135deg, #ff5fd21c, transparent 48%, #22f0ff18)'},
  'astral-glass': {accent:'#b7eaff',text:'#f2f5ff',muted:'#c3cde0',solid:'#101728',glow:'#bd9aff',font:'ui-rounded, "Segoe UI", system-ui, sans-serif',radius:'1rem',texture:'radial-gradient(ellipse at 0% 0%, #b7eaff22, transparent 45%), radial-gradient(ellipse at 100% 100%, #bd9aff1c, transparent 50%)'},
  'neon-rain': {accent:'#78f7dc',text:'#e6fff9',muted:'#b0d5d0',solid:'#0b191e',glow:'#fa83c4',font:'"Cascadia Code", ui-monospace, monospace',radius:'.35rem',texture:'repeating-linear-gradient(0deg, transparent 0 5px, #78f7dc05 5px 6px), linear-gradient(120deg, #78f7dc12, transparent 45%, #fa83c410)'},
  'obsidian-reliquary': {accent:'#d1b6f5',text:'#f5effc',muted:'#cbbfd7',solid:'#1a1422',glow:'#dbe2ed',font:'Georgia, "Times New Roman", serif',radius:'.65rem',texture:'radial-gradient(ellipse at 50% 0%, #d1b6f51c, transparent 65%), repeating-linear-gradient(135deg, transparent 0 20px, #dbe2ed04 20px 21px)'},
  'sumi-scroll': {accent:'#b52b27',text:'#1c1917',muted:'#575049',solid:'#f3ece0',glow:'#8c221f',font:'Georgia, "Yu Mincho", "Times New Roman", serif',radius:'.2rem',texture:'repeating-linear-gradient(90deg, rgba(28, 25, 23, 0.025) 0 1px, transparent 1px 14px), linear-gradient(180deg, #b52b2710, transparent 26%)'},
  'cobalt-blueprint': {accent:'#38bdf8',text:'#edf6ff',muted:'#93c5e8',solid:'#081c38',glow:'#7dd3fc',font:'ui-monospace, "Cascadia Code", monospace',radius:'0px',texture:'linear-gradient(rgba(56, 189, 248, 0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(56, 189, 248, 0.06) 1px, transparent 1px)'},
  'botanical-herbarium': {accent:'#245c43',text:'#182820',muted:'#4d6457',solid:'#f1f4ea',glow:'#5a8f72',font:'Georgia, "Palatino Linotype", serif',radius:'18px 4px 18px 4px',texture:'radial-gradient(ellipse at 88% 8%, #245c4316, transparent 52%), radial-gradient(ellipse at 12% 92%, #a3864412, transparent 48%)'},
  'velvet-opera': {accent:'#e5a982',text:'#fdf4ee',muted:'#d4a99d',solid:'#1c0810',glow:'#f4c8a8',font:'Georgia, "Iowan Old Style", serif',radius:'22px 22px 6px 6px',texture:'radial-gradient(ellipse at 50% 100%, #e5a9821c, transparent 58%), repeating-linear-gradient(90deg, #e5a98207 0 2px, transparent 2px 18px)'},
} satisfies Record<string, Palette>;

function plate(id: string, p: Palette): string {
  const root=`[data-vn-root][data-vn-preset="${id}"]`;
  return `${root} {
    --vn-accent: ${p.accent}; --vn-text: ${p.text}; --vn-muted-text: ${p.muted};
    --vn-dialogue-bg: ${p.texture}, ${p.solid}; --vn-dialogue-border: ${p.accent}80;
    --vn-dialogue-width: min(76rem, calc(100 * var(--vn-vw, 1vw) - 2rem));
    --vn-font-family: ${p.font}; --vn-dialogue-font-size: clamp(1rem, 1.1vw + .7rem, 1.35rem);
    --vn-transition-duration: 300ms; --vn-accent-contrast: ${p.solid};
    --vn-chrome-bg: ${p.solid}; --vn-chrome-text: ${p.text}; --vn-chrome-border: ${p.accent}65;
    --vn-chrome-hover: ${p.accent}20; --vn-panel-bg: ${p.solid}f5;
    --vn-panel-solid: ${p.solid}; --vn-panel-border: ${p.accent}70;
    --vn-focus-ring: ${p.accent}; --vn-button-radius: ${p.radius};
  }
  ${root} [data-vn-ornament-group][data-vn-preset="${id}"] { display: block; }
  ${root} [data-vn-dialogue] {
    border-radius: ${p.radius}; border: 1px solid var(--vn-dialogue-border);
    font-family: var(--vn-font-family);
    background: var(--vn-dialogue-bg); outline: 1px solid ${p.glow}38; outline-offset: -5px;
    box-shadow: 0 .8rem 2rem #0005, inset 0 1px 0 ${p.accent}30;
  }
  ${root} [data-vn-dialogue]::before {
    content: ""; position: absolute; top: 0; left: 8%; right: 8%; height: 1px;
    background: linear-gradient(90deg, transparent, ${p.accent}, ${p.glow}, transparent);
    box-shadow: 0 0 8px ${p.glow}60; pointer-events: none;
  }
  ${root} [data-vn-dialogue]::after {
    content: ""; position: absolute; inset: 8px; border: 1px solid ${p.glow}65;
    clip-path: polygon(0 0, 18px 0, 18px 1px, 1px 1px, 1px 18px, 0 18px, 0 0, 100% 0, 100% 18px, calc(100% - 1px) 18px, calc(100% - 1px) 1px, calc(100% - 18px) 1px, calc(100% - 18px) 0, 100% 0, 100% 100%, calc(100% - 18px) 100%, calc(100% - 18px) calc(100% - 1px), calc(100% - 1px) calc(100% - 1px), calc(100% - 1px) calc(100% - 18px), 100% calc(100% - 18px), 100% 100%, 0 100%, 0 calc(100% - 18px), 1px calc(100% - 18px), 1px calc(100% - 1px), 18px calc(100% - 1px), 18px 100%, 0 100%);
    pointer-events: none;
  }
  @media (prefers-reduced-motion: no-preference) {
    ${root}[data-vn-effect-intensity="full"] [data-vn-dialogue]::before { animation: vn-${id}-edge 8s ease-in-out infinite; }
  }
  @keyframes vn-${id}-edge { 0%,100% { opacity: .45; } 50% { opacity: .95; } }
  ${root} [data-vn-control]:hover:not(:disabled),
  ${root} [data-vn-control][data-vn-active="true"] { color: ${p.accent}; background: ${p.accent}18; box-shadow: inset 0 -1px 0 ${p.accent}70; }
  ${root} [data-vn-choice]:hover:not(:disabled), ${root} [data-vn-choice]:focus-visible {
    border-color: ${p.accent}; background: ${p.accent}18; outline-color: ${p.accent};
  }
  ${root} [data-vn-backlog], ${root} [data-vn-input] { background: ${p.solid}; color: ${p.text}; }
  ${root} [data-vn-speaker], ${root} [data-vn-progress] { color: ${p.accent}; }
  ${root} [data-vn-continue] { border-color: ${p.accent}90; background: ${p.accent}15; color: ${p.text}; }
  ${root} [data-vn-continue]:hover { background: ${p.accent}28; }
  ${root} [data-vn-dialogue-text] { scrollbar-color: ${p.accent}80 transparent; }
  `;
}
export const ATELIER_CSS = Object.fromEntries(Object.entries(ATELIER_PALETTES).map(([id,p])=>[id,plate(id,p)])) as Record<keyof typeof ATELIER_PALETTES,string>;

function ornament(id: string, shapes: string): string {
  return `<g data-vn-ornament-group="" data-vn-preset="${id}" aria-hidden="true" focusable="false" vector-effect="non-scaling-stroke" fill="none" stroke="currentColor" opacity="0.42">${shapes}</g>`;
}
export const ATELIER_ORNAMENTS = {
  'vaporwave-plaza': ornament('vaporwave-plaza', '<circle cx="800" cy="148" r="56" stroke-width="1.6" opacity="0.65"/><path d="M744 162H856 M750 174H850 M760 186H840 M774 196H826" stroke-width="2" opacity="0.7"/><path d="M40 165V40H165 M1435 40H1560V165 M40 860H180 M1420 860H1560" stroke-width="1.8"/><path d="M40 780L150 860 M1560 780L1450 860" stroke-width="1" opacity="0.5"/>'),
  'astral-glass': ornament('astral-glass', '<path d="M45 155V55H145 M1455 55H1555V155" stroke-width="1.5"/><g stroke-width="1"><circle cx="105" cy="105" r="32"/><path d="M73 105H137 M105 73V137 M80 80L130 130 M80 130L130 80"/><path d="M1460 80L1490 110L1520 80L1490 50Z M1450 135L1525 160"/></g><circle cx="1460" cy="138" r="3" fill="currentColor"/>'),
  'neon-rain': ornament('neon-rain', '<path d="M45 155V55H135 M1465 55H1555V155 M45 740V825H100 M1500 825H1555V740" stroke-width="2"/><path d="M65 75H105 M65 85H90 M1495 75H1535 M1510 85H1535" stroke-width="1"/><g opacity=".5"><path d="M75 220L65 260 M100 280L90 320 M1510 200L1500 240 M1535 310L1525 350"/></g>'),
  'obsidian-reliquary': ornament('obsidian-reliquary', '<path d="M45 165V75L75 45H165 M1435 45H1525L1555 75V165" stroke-width="1.8"/><path d="M57 150V80L80 57H150 M1450 57H1520L1543 80V150"/><path d="M85 100L100 85L115 100L100 115Z M1485 100L1500 85L1515 100L1500 115Z"/><path d="M650 45H755L780 60L800 40L820 60L845 45H950" stroke-width="1"/>'),
  'sumi-scroll': ornament('sumi-scroll', '<path d="M44 48H1556 M44 58H1556" stroke-width="1.2" opacity="0.55"/><rect x="44" y="42" width="16" height="22" fill="currentColor" stroke="none" opacity="0.72"/><rect x="1540" y="42" width="16" height="22" fill="currentColor" stroke="none" opacity="0.72"/><rect x="1504" y="102" width="32" height="32" stroke-width="1.6" opacity="0.65"/><path d="M1512 110H1528 M1520 110V126 M1512 126H1528" stroke-width="1.2" opacity="0.65"/>'),
  'cobalt-blueprint': ornament('cobalt-blueprint', '<path d="M36 140V36H140 M1460 36H1564V140 M36 760V864H140 M1460 864H1564V760" stroke-width="1.5"/><path d="M80 36V52 M120 36V46 M1480 36V46 M1520 36V52" stroke-width="1"/><circle cx="72" cy="72" r="14" stroke-width="1" opacity="0.6"/><path d="M54 72H90 M72 54V90" stroke-width="1" opacity="0.6"/><circle cx="1528" cy="72" r="14" stroke-width="1" opacity="0.6"/><path d="M1510 72H1546 M1528 54V90" stroke-width="1" opacity="0.6"/>'),
  'botanical-herbarium': ornament('botanical-herbarium', '<path d="M48 160C48 80 80 48 160 48 M1552 160C1552 80 1520 48 1440 48" stroke-width="1.5"/><path d="M72 132C78 96 96 78 132 72 M1528 132C1522 96 1504 78 1468 72" stroke-width="1.1" opacity="0.7"/><path d="M96 96C112 76 132 72 140 88C124 104 106 108 96 96Z M1504 96C1488 76 1468 72 1460 88C1476 104 1494 108 1504 96Z" stroke-width="1.1" opacity="0.65"/>'),
  'velvet-opera': ornament('velvet-opera', '<path d="M40 160Q40 48 152 48H680Q800 48 800 84Q800 48 920 48H1448Q1560 48 1560 160" stroke-width="1.5" opacity="0.68"/><path d="M56 150Q56 64 142 64H670 M930 64H1458Q1544 64 1544 150" stroke-width="1" opacity="0.45"/><path d="M800 28L810 46L800 64L790 46Z" fill="currentColor" stroke="none" opacity="0.72"/>'),
};

export const ATELIER_SHELL_CSS=Object.entries(ATELIER_PALETTES).map(([id,p])=>`[data-vn-shell][data-vn-preset="${id}"] {
  --vn-shell-bg: ${p.solid}; --vn-shell-bg-hover: color-mix(in srgb, ${p.accent} 15%, ${p.solid});
  --vn-shell-panel: ${p.solid}; --vn-shell-field: color-mix(in srgb, ${p.solid} 85%, black);
  --vn-shell-button: color-mix(in srgb, ${p.accent} 10%, ${p.solid}); --vn-shell-text: ${p.text};
  --vn-shell-muted: ${p.muted}; --vn-shell-border: ${p.accent}80; --vn-shell-accent: ${p.accent};
  --vn-shell-radius: ${p.radius}; --vn-shell-family: ${p.font};
  --vn-shell-shadow: 0 .3rem 1rem #0005, inset 0 1px 0 ${p.accent}20;
}`).join('\n');
