import type { AtlasMap, AtlasRoom, LocationDNA, StoryDNASet } from "../../shared/story-dna.js";

const BLUEPRINT_SVG_NS = "http://www.w3.org/2000/svg";

function synthesizeTopologicalMap(locations: Record<string, LocationDNA>, activeLocationName: string): AtlasMap | null {
  const entries = Object.values(locations);
  if (entries.length === 0) return null;
  const activeLow = activeLocationName.trim().toLowerCase();
  const tailLow = activeLow.split(/\s*(?:[-–—]|→|->)\s*/).pop()?.trim() ?? activeLow;
  const activeLoc = entries.find(
    (l) => l.name.toLowerCase() === activeLow || l.name.toLowerCase() === tailLow || activeLow.includes(l.name.toLowerCase()),
  ) ?? entries[0]!;

  // Arrange up to 12 discovered rooms in a clean non-overlapping architectural grid (each 15x10m with 5m corridors).
  const ordered = [activeLoc, ...entries.filter((e) => e.id !== activeLoc.id)].slice(0, 12);
  const cols = ordered.length <= 2 ? ordered.length : ordered.length <= 4 ? 2 : 3;
  const cellW = 20;
  const cellH = 14;
  const roomW = 15;
  const roomH = 10;

  const rooms: AtlasRoom[] = ordered.map((loc, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x1 = col * cellW;
    const y1 = row * cellH;
    const exits = (loc.connectedLocations ?? []).slice(0, 6).map((targetName, eIdx) => {
      const target = ordered.find((o) => o.name.toLowerCase() === targetName.toLowerCase());
      return {
        direction: eIdx === 0 ? "N" : eIdx === 1 ? "E" : eIdx === 2 ? "S" : "W",
        targetId: target?.id ?? targetName,
      };
    });
    return {
      id: loc.id,
      name: loc.name,
      ...(loc.architecture ? { dim: loc.architecture.slice(0, 60) } : {}),
      bbox: [x1, y1, x1 + roomW, y1 + roomH],
      level: 0,
      features: [...(loc.persistentElements ?? [])].slice(0, 12),
      adj: [...(loc.connectedLocations ?? [])].slice(0, 8),
      occupants: [],
      exits,
    };
  });

  const activeBbox = rooms[0]!.bbox!;
  return {
    id: "story_locations",
    name: activeLocationName.split(/\s*(?:[-–—]|→|->)\s*/)[0]?.trim() || "Known Locations",
    activeLevel: 0,
    levels: [{ z: 0, name: "Known Locations" }],
    activeRoomId: activeLoc.id,
    userPos: [activeBbox[0] + roomW / 2, activeBbox[1] + roomH / 2],
    rooms,
    updatedAt: Date.now(),
  };
}

export function resolveBlueprintMap(storyDna: StoryDNASet | null | undefined, activeLocationName: string): AtlasMap | null {
  if (!storyDna) return null;
  const atlasEntries = Object.values(storyDna.atlasMaps ?? {}).filter((m) => m.rooms.length > 0);
  if (atlasEntries.length > 0) {
    const locLow = activeLocationName.trim().toLowerCase();
    const tailLow = locLow.split(/\s*(?:[-–—]|→|->)\s*/).pop()?.trim() ?? locLow;
    const matched = atlasEntries.find((m) =>
      m.name.toLowerCase() === locLow
      || m.rooms.some((r) => r.name.toLowerCase() === tailLow || locLow.includes(r.name.toLowerCase())),
    );
    return matched ?? atlasEntries[atlasEntries.length - 1]!;
  }
  return synthesizeTopologicalMap(storyDna.locations ?? {}, activeLocationName);
}

export class BlueprintMiniMapDrawer {
  private overlayEl: HTMLDivElement | null = null;
  private lastTrigger: HTMLElement | null = null;
  private selectedLevel: number | null = null;
  private selectedRoomId: string | null = null;
  private keydownHandler: ((e: KeyboardEvent) => void) | null = null;

  constructor(
    private readonly mountRoot: ParentNode & Node,
    private readonly onInspectInLens?: (locationName: string) => void,
  ) {}

  hasAvailableMap(storyDna: StoryDNASet | null | undefined, activeLocationName: string): boolean {
    return resolveBlueprintMap(storyDna, activeLocationName) !== null;
  }

  isOpen(): boolean {
    return this.overlayEl !== null;
  }

  close(): void {
    if (this.keydownHandler && typeof window !== "undefined") {
      window.removeEventListener("keydown", this.keydownHandler, true);
      this.keydownHandler = null;
    }
    this.overlayEl?.remove();
    this.overlayEl = null;
    const trigger = this.lastTrigger;
    this.lastTrigger = null;
    trigger?.focus?.();
  }

  destroy(): void {
    this.lastTrigger = null;
    this.close();
  }

  open(storyDna: StoryDNASet | null | undefined, activeLocationName: string, trigger?: HTMLElement | null): void {
    const map = resolveBlueprintMap(storyDna, activeLocationName);
    if (!map) return;
    this.close();
    this.lastTrigger = trigger ?? null;

    const activeRoom = (map.activeRoomId ? map.rooms.find((r) => r.id === map.activeRoomId) : undefined) ?? map.rooms[0]!;
    this.selectedLevel = map.activeLevel ?? activeRoom.level ?? 0;
    this.selectedRoomId = activeRoom.id;

    const backdrop = document.createElement("div");
    backdrop.className = "vn-blueprint-backdrop";
    backdrop.setAttribute("data-vn-blueprint-drawer", "");
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-label", `${map.name} floorplan`);
    backdrop.addEventListener("click", (e) => {
      e.stopPropagation();
      if (e.target === backdrop) this.close();
    });

    const panel = document.createElement("div");
    panel.className = "vn-blueprint-panel";
    panel.addEventListener("click", (e) => e.stopPropagation());

    const renderContent = () => {
      panel.replaceChildren();

      // Header
      const head = document.createElement("div");
      head.className = "vn-blueprint-head";
      const titleGroup = document.createElement("div");
      titleGroup.className = "vn-blueprint-title-wrap";
      const iconSpan = document.createElement("span");
      iconSpan.className = "vn-blueprint-icon";
      iconSpan.setAttribute("aria-hidden", "true");
      iconSpan.innerHTML = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polygon points="2.5,5 7.5,3 12.5,5 17.5,3 17.5,15 12.5,17 7.5,15 2.5,17"/><line x1="7.5" y1="3" x2="7.5" y2="15"/><line x1="12.5" y1="5" x2="12.5" y2="17"/></svg>`;
      const titleEl = document.createElement("h3");
      titleEl.className = "vn-blueprint-title";
      titleEl.textContent = map.name;
      titleGroup.append(iconSpan, titleEl);

      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "vn-blueprint-close";
      closeBtn.setAttribute("aria-label", "Close floorplan");
      closeBtn.textContent = "×";
      closeBtn.onclick = () => this.close();
      head.append(titleGroup, closeBtn);
      panel.append(head);

      // Floor switcher pills (if > 1 floor)
      const distinctLevels = map.levels.length > 0
        ? map.levels
        : [...new Set(map.rooms.map((r) => r.level))].sort((a, b) => a - b).map((z) => ({ z, name: z === 0 ? "Ground" : `Level ${z}` }));
      if (distinctLevels.length > 1) {
        const floorBar = document.createElement("div");
        floorBar.className = "vn-blueprint-floors";
        floorBar.setAttribute("role", "tablist");
        for (const lvl of distinctLevels) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `vn-blueprint-floor-pill${lvl.z === this.selectedLevel ? " is-active" : ""}`;
          btn.setAttribute("data-vn-blueprint-floor", String(lvl.z));
          btn.setAttribute("aria-selected", lvl.z === this.selectedLevel ? "true" : "false");
          btn.textContent = lvl.name;
          btn.onclick = () => {
            this.selectedLevel = lvl.z;
            const firstOnFloor = map.rooms.find((r) => r.level === lvl.z);
            if (firstOnFloor) this.selectedRoomId = firstOnFloor.id;
            renderContent();
          };
          floorBar.append(btn);
        }
        panel.append(floorBar);
      }

      // Filter rooms for current floor (fallback to all rooms if none match)
      let floorRooms = map.rooms.filter((r) => r.level === (this.selectedLevel ?? 0));
      if (floorRooms.length === 0) floorRooms = map.rooms;

      // Ensure every room on this floor has renderable bounds
      const positioned = floorRooms.map((room, idx) => {
        if (room.bbox && room.bbox[2] > room.bbox[0] && room.bbox[3] > room.bbox[1]) {
          return { room, x1: room.bbox[0], y1: room.bbox[1], x2: room.bbox[2], y2: room.bbox[3] };
        }
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const x1 = col * 18;
        const y1 = row * 13;
        return { room, x1, y1, x2: x1 + 14, y2: y1 + 10 };
      });

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const p of positioned) {
        if (p.x1 < minX) minX = p.x1;
        if (p.y1 < minY) minY = p.y1;
        if (p.x2 > maxX) maxX = p.x2;
        if (p.y2 > maxY) maxY = p.y2;
      }
      const pad = 4;
      const vbX = minX - pad;
      const vbY = minY - pad;
      const vbW = Math.max(20, maxX - minX + pad * 2);
      const vbH = Math.max(16, maxY - minY + pad * 2);

      const canvasWrap = document.createElement("div");
      canvasWrap.className = "vn-blueprint-canvas";
      const svg = document.createElementNS(BLUEPRINT_SVG_NS, "svg");
      svg.setAttribute("viewBox", `${vbX} ${vbY} ${vbW} ${vbH}`);
      svg.setAttribute("class", "vn-blueprint-svg");
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", `Architectural floorplan for ${map.name}`);

      // Connection lines for rooms linked via exits/adj without touching walls
      const byId = new Map(positioned.map((p) => [p.room.id.toLowerCase(), p]));
      const byName = new Map(positioned.map((p) => [p.room.name.toLowerCase(), p]));
      for (const p of positioned) {
        const cx1 = (p.x1 + p.x2) / 2;
        const cy1 = (p.y1 + p.y2) / 2;
        for (const ex of p.room.exits) {
          const tgt = byId.get(ex.targetId.toLowerCase()) ?? byName.get(ex.targetId.toLowerCase());
          if (!tgt) continue;
          const line = document.createElementNS(BLUEPRINT_SVG_NS, "line");
          line.setAttribute("x1", String(cx1));
          line.setAttribute("y1", String(cy1));
          line.setAttribute("x2", String((tgt.x1 + tgt.x2) / 2));
          line.setAttribute("y2", String((tgt.y1 + tgt.y2) / 2));
          line.setAttribute("class", "vn-bp-corridor-link");
          svg.append(line);
        }
      }

      // Rooms
      for (const p of positioned) {
        const isCurrent = p.room.id === map.activeRoomId;
        const isSelected = p.room.id === this.selectedRoomId;
        const g = document.createElementNS(BLUEPRINT_SVG_NS, "g");
        g.setAttribute("class", `vn-bp-room${isCurrent ? " is-current" : ""}${isSelected ? " is-selected" : ""}`);
        g.setAttribute("data-vn-blueprint-room", p.room.id);
        g.addEventListener("click", () => {
          this.selectedRoomId = p.room.id;
          renderContent();
        });

        const rect = document.createElementNS(BLUEPRINT_SVG_NS, "rect");
        rect.setAttribute("x", String(p.x1));
        rect.setAttribute("y", String(p.y1));
        rect.setAttribute("width", String(p.x2 - p.x1));
        rect.setAttribute("height", String(p.y2 - p.y1));
        rect.setAttribute("rx", "0.6");
        rect.setAttribute("class", "vn-bp-room-rect");
        g.append(rect);

        // Doorway ticks
        for (const ex of p.room.exits) {
          if (ex.x !== undefined && ex.y !== undefined) {
            const door = document.createElementNS(BLUEPRINT_SVG_NS, "circle");
            door.setAttribute("cx", String(ex.x));
            door.setAttribute("cy", String(ex.y));
            door.setAttribute("r", "0.55");
            door.setAttribute("class", "vn-bp-door");
            g.append(door);
          }
        }

        // Room label
        const label = document.createElementNS(BLUEPRINT_SVG_NS, "text");
        label.setAttribute("x", String((p.x1 + p.x2) / 2));
        label.setAttribute("y", String((p.y1 + p.y2) / 2 + 0.4));
        label.setAttribute("text-anchor", "middle");
        label.setAttribute("class", "vn-bp-room-label");
        const shortName = p.room.name.length > 18 ? `${p.room.name.slice(0, 16)}…` : p.room.name;
        label.textContent = shortName;
        g.append(label);

        // Occupants markers inside room
        p.room.occupants.slice(0, 4).forEach((occ, oIdx) => {
          const ox = occ.x !== undefined ? p.x1 + Math.max(1.2, Math.min(p.x2 - p.x1 - 1.2, occ.x)) : p.x1 + 2 + oIdx * 2.4;
          const oy = occ.y !== undefined ? p.y1 + Math.max(1.2, Math.min(p.y2 - p.y1 - 1.2, occ.y)) : p.y2 - 1.8;
          const dot = document.createElementNS(BLUEPRINT_SVG_NS, "circle");
          dot.setAttribute("cx", String(ox));
          dot.setAttribute("cy", String(oy));
          dot.setAttribute("r", "0.65");
          dot.setAttribute("class", "vn-bp-npc-dot");
          g.append(dot);
        });

        // User position beacon inside active room
        if (isCurrent) {
          const ux = map.userPos
            ? (map.userPos[0] >= p.x1 && map.userPos[0] <= p.x2 ? map.userPos[0] : p.x1 + Math.max(1.5, Math.min(p.x2 - p.x1 - 1.5, map.userPos[0])))
            : (p.x1 + p.x2) / 2;
          const uy = map.userPos
            ? (map.userPos[1] >= p.y1 && map.userPos[1] <= p.y2 ? map.userPos[1] : p.y1 + Math.max(1.5, Math.min(p.y2 - p.y1 - 1.5, map.userPos[1])))
            : p.y1 + 2.2;
          const youDot = document.createElementNS(BLUEPRINT_SVG_NS, "circle");
          youDot.setAttribute("cx", String(ux));
          youDot.setAttribute("cy", String(uy));
          youDot.setAttribute("r", "0.85");
          youDot.setAttribute("class", "vn-bp-user-dot");
          g.append(youDot);
        }

        svg.append(g);
      }

      canvasWrap.append(svg);
      panel.append(canvasWrap);

      // Selected Room Inspector
      const inspected = positioned.find((p) => p.room.id === this.selectedRoomId)?.room ?? positioned[0]?.room;
      if (inspected) {
        const inspector = document.createElement("div");
        inspector.className = "vn-blueprint-inspector";
        const inspHead = document.createElement("div");
        inspHead.className = "vn-blueprint-insp-head";
        const inspName = document.createElement("strong");
        inspName.textContent = inspected.name;
        inspHead.append(inspName);
        if (inspected.dim) {
          const dimSpan = document.createElement("span");
          dimSpan.className = "vn-blueprint-dim";
          dimSpan.textContent = inspected.dim;
          inspHead.append(dimSpan);
        }
        inspector.append(inspHead);

        const metaRows: string[] = [];
        if (inspected.occupants.length > 0) {
          metaRows.push(`Present: ${inspected.occupants.map((o) => o.name).join(", ")}`);
        }
        if (inspected.features.length > 0) {
          metaRows.push(`Landmarks: ${inspected.features.slice(0, 6).map((f) => f.replace(/\s*\[[^\]]*\]$/, "")).join(" · ")}`);
        }
        if (inspected.exits.length > 0) {
          const exitLabels = inspected.exits.map((e) => {
            const tgtName = map.rooms.find((r) => r.id === e.targetId)?.name ?? e.targetId;
            return `${e.direction} → ${tgtName}`;
          });
          metaRows.push(`Connections: ${exitLabels.join(" · ")}`);
        }
        if (metaRows.length > 0) {
          for (const line of metaRows) {
            const pEl = document.createElement("p");
            pEl.className = "vn-blueprint-meta";
            pEl.textContent = line;
            inspector.append(pEl);
          }
        } else {
          const empty = document.createElement("p");
          empty.className = "vn-blueprint-meta";
          empty.textContent = inspected.id === map.activeRoomId ? "Current active scene location." : "Explored connected room.";
          inspector.append(empty);
        }

        if (this.onInspectInLens) {
          const actions = document.createElement("div");
          actions.className = "vn-blueprint-actions";
          const lensBtn = document.createElement("button");
          lensBtn.type = "button";
          lensBtn.className = "vn-blueprint-lens-btn";
          lensBtn.setAttribute("data-vn-blueprint-open-lens", inspected.name);
          lensBtn.textContent = "Inspect Location in World Lens";
          lensBtn.onclick = () => {
            const targetLoc = inspected.name;
            this.close();
            this.onInspectInLens?.(targetLoc);
          };
          actions.append(lensBtn);
          inspector.append(actions);
        }
        panel.append(inspector);
      }
    };

    renderContent();
    backdrop.append(panel);
    this.mountRoot.appendChild(backdrop);
    this.overlayEl = backdrop;

    if (typeof window !== "undefined") {
      this.keydownHandler = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          this.close();
        }
      };
      window.addEventListener("keydown", this.keydownHandler, true);
    }
    panel.querySelector<HTMLButtonElement>(".vn-blueprint-close")?.focus?.();
  }
}
