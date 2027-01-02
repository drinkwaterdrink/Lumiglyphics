import type { SettingsPageId } from "./routes.js";

type SettingsAction = {
  id: string;
  page: SettingsPageId;
  selector: string;
  label: string;
  aliases?: string;
};

/** Search only navigates and focuses. Existing buttons own all side effects. */
export const SETTINGS_SEARCH_ACTIONS: readonly SettingsAction[] = [
  { id: "safe-export", page: "reset", selector: "[data-export-settings]", label: "Share settings (safe)", aliases: "export portable backup" },
  { id: "private-backup", page: "reset", selector: "[data-export-private-backup]", label: "Private backup (full)", aliases: "export settings custom prompts" },
  { id: "settings-import", page: "reset", selector: "[data-import-settings]", label: "Import settings JSON", aliases: "restore backup" },
  { id: "rescan-lore", page: "reset", selector: "[data-cleanup-lore]", label: "Rescan lore", aliases: "clean up dangling lore" },
  { id: "setup-guide", page: "reset", selector: "[data-show-setup]", label: "Show setup guide", aliases: "onboarding guided setup" },
  { id: "filter-preview", page: "filtering", selector: "[data-try-text-filter]", label: "Try text filters on this reply", aliases: "parser regex preview" },
  { id: "preset-guide", page: "filtering", selector: "[data-copy-preset-guide]", label: "Copy Preset Synergy Guide", aliases: "tracker macro author guide" },
  { id: "character-folio", page: "characters", selector: "[data-open-folio]", label: "Open Character Folio", aliases: "wardrobe DNA character profile" },
  { id: "world-lens", page: "characters", selector: "[data-open-world-lens]", label: "Open World Lens", aliases: "places items documents" },
];

export const SETTINGS_SEARCH_PREREQUISITES = new Map<string, { field: string; label: string }>([
  ["imagePromptBudget", { field: "imagePromptBudgetOverride", label: "Set a manual prompt budget" }],
  ["webpQuality", { field: "optimizeSavedImagesWebp", label: "Optimize saved images as WebP" }],
  ["narrativeDirectorMode", { field: "narrativeDirectorEnabled", label: "Enable the story director" }],
]);

export function searchPrerequisite(element: HTMLElement | undefined) {
  const control = element?.matches("[name]") ? element : element?.querySelector("[name]");
  return control?.matches(":disabled")
    ? SETTINGS_SEARCH_PREREQUISITES.get(control.getAttribute("name") ?? "")
    : undefined;
}
