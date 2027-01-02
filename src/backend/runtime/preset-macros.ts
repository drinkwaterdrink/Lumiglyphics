import type { SpindleAPI } from "lumiverse-spindle-types";
import type { CharacterDNALibrary } from "../../shared/character-dna.js";
import type { SceneState } from "../../shared/contracts.js";
import { PRESET_MACRO_NAMES, PRESET_SYNERGY_AUTHOR_GUIDE } from "../../shared/preset-synergy-guide.js";
export { PRESET_MACRO_NAMES, PRESET_SYNERGY_AUTHOR_GUIDE };

export function formatCastDnaMacro(library: CharacterDNALibrary | null | undefined): string {
  const entries = Object.values(library?.characters ?? {});
  if (!entries.length) return "";
  return entries
    .slice(0, 12)
    .map((c) => {
      const parts = [
        c.locked ? `${c.name} [Locked]` : c.name,
        c.build?.gender,
        c.build?.age,
        c.hair ? `Hair: ${c.hair}` : undefined,
        c.eyes ? `Eyes: ${c.eyes}` : undefined,
        c.faceFeatures ? `Face: ${c.faceFeatures}` : undefined,
        c.activeOutfit ? `Outfit: ${c.activeOutfit}` : undefined,
      ].filter(Boolean);
      return `- ${parts.join(" | ")}`;
    })
    .join("\n");
}

export function formatSceneWardrobeMacro(scene: SceneState | null | undefined): string {
  if (!scene) return "";
  const lines: string[] = [];
  if (scene.environment?.location) lines.push(`Location: ${scene.environment.location}`);
  if (scene.stagingState?.anchorFurniture) {
    lines.push(`Stage anchor: ${scene.stagingState.anchorFurniture}${scene.stagingState.proximity ? ` (${scene.stagingState.proximity})` : ""}`);
  }
  const attireEntries = Object.entries(scene.attireStates ?? {});
  if (attireEntries.length > 0) {
    for (const [name, state] of attireEntries.slice(0, 10)) {
      const posture = scene.stagingState?.postures?.[name];
      lines.push(`- ${name}: ${state.summary}${state.mode !== "dressed" ? ` [${state.mode}]` : ""}${posture ? ` (${posture})` : ""}`);
    }
  } else if (scene.character && scene.attire) {
    lines.push(`- ${scene.character}: ${scene.attire}`);
  }
  return lines.join("\n");
}

export function syncPresetSynergyMacros(
  spindle: Pick<SpindleAPI, "updateMacroValue">,
  payload: {
    dnaLibrary?: CharacterDNALibrary | null | undefined;
    scene?: SceneState | null | undefined;
  },
): void {
  if (typeof spindle.updateMacroValue !== "function") return;
  try {
    if (payload.dnaLibrary !== undefined) {
      spindle.updateMacroValue(PRESET_MACRO_NAMES.castDna, formatCastDnaMacro(payload.dnaLibrary));
    }
    if (payload.scene !== undefined) {
      spindle.updateMacroValue(PRESET_MACRO_NAMES.sceneWardrobe, formatSceneWardrobeMacro(payload.scene));
    }
  } catch {
    // Host macro cache update is best-effort.
  }
}

export function registerPresetSynergyMacros(
  spindle: Partial<Pick<SpindleAPI, "registerMacro" | "unregisterMacro" | "updateMacroValue">>,
): () => void {
  if (typeof spindle.registerMacro !== "function") return () => {};
  const registered: string[] = [];
  const defs = [
    {
      name: PRESET_MACRO_NAMES.castDna,
      category: "Lumiglyphics",
      description: "Active chat Character Folio visual DNA & outfit summary.",
      returnType: "string" as const,
      handler: "return '';",
      volatile: true,
    },
    {
      name: PRESET_MACRO_NAMES.sceneWardrobe,
      category: "Lumiglyphics",
      description: "Current scene outfits, spatial anchor, and character postures.",
      returnType: "string" as const,
      handler: "return '';",
      volatile: true,
    },
    {
      name: PRESET_MACRO_NAMES.authorGuide,
      category: "Lumiglyphics",
      description: "Compact authoring guide for Lumiglyphics HTML props, tags, and telemetry.",
      returnType: "string" as const,
      handler: "return '';",
      volatile: false,
    },
  ];
  for (const def of defs) {
    try {
      spindle.registerMacro(def);
      registered.push(def.name);
    } catch {
      // Ignore if host rejects duplicate or unsupported macro registration.
    }
  }
  if (typeof spindle.updateMacroValue === "function") {
    try {
      spindle.updateMacroValue(PRESET_MACRO_NAMES.authorGuide, PRESET_SYNERGY_AUTHOR_GUIDE);
      spindle.updateMacroValue(PRESET_MACRO_NAMES.castDna, "");
      spindle.updateMacroValue(PRESET_MACRO_NAMES.sceneWardrobe, "");
    } catch {}
  }
  return () => {
    if (typeof spindle.unregisterMacro !== "function") return;
    for (const name of registered) {
      try {
        spindle.unregisterMacro(name);
      } catch {}
    }
  };
}
