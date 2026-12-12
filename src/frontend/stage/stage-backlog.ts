import { renderSceneRecap } from "./scene-recap.js";
import { escapeHtml } from "./rich-text.js";
import { applyTextEffects } from "./text-effects.js";

export interface BacklogEntry {
  speaker?: string | undefined;
  text: string;
  formatted: string;
  paragraphIndex?: number | undefined;
}

export function renderStageBacklogContent(params: {
  container: HTMLElement;
  themeRoot: ParentNode;
  entries: readonly BacklogEntry[];
  onJump: (paragraphIndex: number) => void;
  onSyncEffects: () => void;
}): void {
  const { container, themeRoot, entries, onJump, onSyncEffects } = params;
  container.innerHTML = entries
    .map(
      (entry, index) => `
        <div data-vn-backlog-item data-vn-step="${index + 1}">
          <div class="backlog-item-header">
            ${entry.speaker ? `<span data-vn-backlog-speaker>${escapeHtml(entry.speaker)}</span>` : "<span></span>"}
            ${typeof entry.paragraphIndex === "number" ? `<button type="button" data-vn-backlog-jump="${entry.paragraphIndex}" class="backlog-jump-btn" title="Jump to this passage" aria-label="Jump to passage">Replay</button>` : ""}
          </div>
          <p data-vn-backlog-text>${entry.formatted}</p>
        </div>
      `,
    )
    .join("");
  for (const btn of container.querySelectorAll<HTMLButtonElement>("[data-vn-backlog-jump]")) {
    btn.onclick = (e) => {
      e.stopPropagation();
      const pIdx = parseInt(btn.dataset.vnBacklogJump ?? "", 10);
      if (!isNaN(pIdx)) {
        onJump(pIdx);
      }
    };
  }
  const recap = renderSceneRecap(entries, onJump);
  if (recap) container.prepend(recap);
  const searchInput = themeRoot.querySelector<HTMLInputElement>("[data-vn-backlog-search]");
  const countSpan = themeRoot.querySelector<HTMLElement>("[data-vn-backlog-search-count]");
  if (searchInput) {
    searchInput.value = "";
    if (countSpan) countSpan.textContent = "";
    searchInput.oninput = () => {
      const query = searchInput.value.trim().toLocaleLowerCase();
      const items = container.querySelectorAll<HTMLElement>("[data-vn-backlog-item]");
      let matchCount = 0;
      items.forEach((item) => {
        const text = (item.textContent ?? "").toLocaleLowerCase();
        const matches = !query || text.includes(query);
        item.hidden = !matches;
        if (matches) matchCount++;
      });
      if (countSpan) countSpan.textContent = query ? `${matchCount} found` : "";
    };
  }
  onSyncEffects();
  applyTextEffects(container);
  container.scrollTop = container.scrollHeight;
}
