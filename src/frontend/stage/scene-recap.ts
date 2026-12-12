import { stripUnknownPresetTags } from "./rich-text.js";

export type ScenePassage = {
  speaker?: string | undefined;
  text: string;
  paragraphIndex?: number | undefined;
  recapImageId?: string | undefined;
  choiceLabel?: string | undefined;
  messageNumber?: number;
};

export function selectRecapPassages(entries: readonly ScenePassage[]): ScenePassage[] {
  const passages = entries.filter(entry => entry.paragraphIndex !== undefined && entry.text.trim());
  if (passages.length <= 4) return passages;
  const selected = new Set([passages[0]!, passages.at(-1)!]);
  for (const passage of [...passages].reverse()) {
    if (selected.size >= 4) break;
    if (passage.choiceLabel) selected.add(passage);
  }
  for (const passage of passages) {
    if (selected.size >= 4) break;
    if (passage.recapImageId) selected.add(passage);
  }
  if (selected.size < 4) {
    selected.add(passages[Math.floor(passages.length / 3)]!);
    if (selected.size < 4) selected.add(passages[Math.floor(2 * passages.length / 3)]!);
  }
  return passages.filter(entry => selected.has(entry));
}

/** A short, local review of the passages actually seen on this branch. */
export function renderSceneRecap(entries: readonly ScenePassage[], jump: (index: number, messageNumber?: number) => void): HTMLElement | null {
  const passages = selectRecapPassages(entries);
  if (passages.length < 2) return null;
  const recap = document.createElement("details");
  recap.dataset.vnRecap = "";
  const summary = document.createElement("summary");
  summary.textContent = passages.some(entry => entry.messageNumber) ? "Previously on · Recent replies" : "Previously on · This scene";
  recap.append(summary);
  for (const entry of passages) {
    const index = entry.paragraphIndex!;
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.recapJump = String(index);
    button.style.cssText = "display:flex;gap:10px;width:100%;min-height:44px;text-align:left;align-items:center;white-space:normal;margin-block:6px;overflow-wrap:anywhere";
    if (entry.recapImageId) {
      const art = document.createElement("img");
      art.alt = "";
      art.loading = "lazy";
      art.width = 64;
      art.height = 64;
      art.style.objectFit = "contain";
      art.onerror = () => art.remove();
      art.src = "/api/v1/images/" + encodeURIComponent(entry.recapImageId);
      button.append(art);
    }
    const copy = document.createElement("span");
    const title = document.createElement("strong");
    title.textContent = (entry.messageNumber ? "Reply " + entry.messageNumber : "Passage " + (index + 1)) + (entry.speaker ? " · " + entry.speaker : "");
    copy.append(title, document.createElement("br"));
    if (entry.choiceLabel) copy.append("Earlier choice · " + entry.choiceLabel, document.createElement("br"));
    const text = stripUnknownPresetTags(entry.text).replace(/\s+/g, " ").trim();
    copy.append(text.length > 150 ? text.slice(0, 149) + "…" : text);
    button.append(copy);
    button.onclick = () => jump(index, entry.messageNumber);
    recap.append(button);
  }
  return recap;
}
