import type { VisualNovelConfig } from "../../config.js";
import type { SettingsPageId } from "./routes.js";

type WorkspaceLink = {
  label: string;
  page: SettingsPageId;
  field?: keyof VisualNovelConfig;
};

type SettingsWorkspace = {
  id: string;
  title: string;
  links: readonly WorkspaceLink[];
};

/** These shortcuts use the existing editors and their save handlers. */
export const SETTINGS_WORKSPACES: readonly SettingsWorkspace[] = [
  { id: "reader", title: "Reader", links: [
    { label: "Reading and choices", page: "reading" },
    { label: "Appearance and accessibility", page: "appearance" },
    { label: "Custom CSS", page: "css" },
  ] },
  { id: "director", title: "Director", links: [
    { label: "Story and camera", page: "director" },
    { label: "Illustrations", page: "images" },
    { label: "Image cap", page: "images", field: "maxImagesPerTurn" },
    { label: "Scene templates", page: "templates" },
    { label: "Shared style", page: "style" },
    { label: "Presentation rules", page: "rules" },
    { label: "Consistency and reuse", page: "consistency" },
    { label: "Advanced generation", page: "generation" },
  ] },
  { id: "cast", title: "Cast", links: [
    { label: "Saved cast artwork", page: "characters" },
    { label: "Cast display", page: "appearance", field: "castMode" },
  ] },
  { id: "scene", title: "Scene", links: [
    { label: "Staging and framing", page: "director", field: "imageFramingDirector" },
    { label: "Documents and visual props", page: "synergy", field: "stageVisualPropsMode" },
  ] },
  { id: "atmosphere", title: "Atmosphere", links: [
    { label: "Music and sound", page: "music" },
    { label: "Narration and voices", page: "speech" },
    { label: "Effects intensity", page: "appearance", field: "effectIntensity" },
  ] },
  { id: "world", title: "World", links: [
    { label: "Atlas mini-map", page: "synergy", field: "atlasMiniMapEnabled" },
    { label: "Entity reference collection", page: "reading", field: "collectEntityReferences" },
    { label: "Chapter Codex", page: "reading", field: "chapterCodexEnabled" },
  ] },
  { id: "intelligence", title: "Intelligence", links: [
    { label: "Preset compatibility", page: "synergy" },
    { label: "Connections", page: "connections" },
    { label: "Story context and prompt editors", page: "context" },
    { label: "System One", page: "system-one" },
    { label: "Story-reader parameters", page: "parameters" },
    { label: "Text filtering", page: "filtering" },
    { label: "Storage and logs", page: "storage" },
    { label: "Reset, import, export and setup", page: "reset" },
  ] },
];
