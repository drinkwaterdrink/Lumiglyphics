import type { SubjectCorrection } from "../../shared/subject-correction.js";
export { SubjectCorrectionSchema } from "../../shared/subject-correction.js";
import type { VisualCue } from "../../shared/contracts.js";
import {
  characterIdFor, distillVisualTags, isUsableIdentity, resolveCharacterReference,
  subjectCategoryFromTags, type CharacterRegistry
} from "../../shared/identity.js";
import { templateSnapshot, type ImageTemplate, type VisualBrief } from "../../shared/image-templates.js";
import { isScenarioTitle } from "../../shared/card-role.js";
import { formatCharacterDNAForImagePrompt, type CharacterDNA, type CharacterDNALibrary } from "../../shared/character-dna.js";

const CATCH_ALL_LABELS = /^(?:everyone|everybody|all\s+(?:cast|characters?|members?|people)|the\s+(?:cast|group|crowd|ensemble)|named\s+ensemble|cast|group|crowd|ensemble|various|others)$/i;

export type SubjectCorrectionOptions = {
  dnaLibrary?: CharacterDNALibrary | Record<string, CharacterDNA>;
  sceneCast?: readonly string[];
  briefCast?: VisualBrief["ensembleCast"];
};

/** Keep scene context, but discard directions that might still describe the old person. */
function clearSubjectDirection(cue: VisualCue): VisualCue {
  return { ...cue, visualDescription: "", visualFocus: "", action: null, expression: null, promptDelta: "", resolvedAttire: null };
}

/** Only the selected cue changes. Never borrow the previous scene's body or wardrobe. */
export function correctVisualSubject(
  cue: VisualCue,
  subject: SubjectCorrection,
  registry: CharacterRegistry,
  templates: ImageTemplate[],
  options: SubjectCorrectionOptions = {}
): VisualCue {
  if (subject.kind === "ensemble_member") {
    if (cue.imageTemplate?.subjectMode !== "ensemble") {
      throw new Error("Choose an ensemble template before repairing a single cast slot.");
    }
    const rawName = subject.name.trim();
    if (!rawName || isScenarioTitle(rawName) || CATCH_ALL_LABELS.test(rawName)) {
      throw new Error("Enter a specific character name for this cast slot rather than a group or catch-all label.");
    }
    const baseSlots: NonNullable<VisualCue["ensembleSubjects"]> = cue.ensembleSubjects?.length
      ? cue.ensembleSubjects.map((slot, index) => ({ ...slot, slotId: slot.slotId ?? `slot-${index}` }))
      : options.briefCast?.length
        ? options.briefCast.map((member, index) => ({
            slotId: `slot-${index}`,
            name: member.name,
            appearance: member.appearance,
            ...(member.attire ? { attire: member.attire } : {}),
            ...(member.persona !== undefined ? { persona: member.persona } : {}),
          }))
        : (options.sceneCast ?? []).map((name, index) => ({ slotId: `slot-${index}`, name, appearance: "" }));
    if (subject.slotIndex < 0 || subject.slotIndex >= baseSlots.length) {
      throw new Error("The selected cast slot is no longer in this picture.");
    }
    const dnaMap = options.dnaLibrary
      ? (("characters" in options.dnaLibrary ? options.dnaLibrary.characters : options.dnaLibrary) as Record<string, CharacterDNA>)
      : undefined;
    const explicitDna = subject.rosterId && dnaMap?.[subject.rosterId] ? dnaMap[subject.rosterId] : undefined;
    const registryEntry = subject.rosterId && registry[subject.rosterId]
      ? registry[subject.rosterId]
      : resolveCharacterReference(registry, { name: rawName });
    const resolvedName = explicitDna?.name ?? (subject.rosterId ? registryEntry?.name ?? rawName : rawName);
    const dnaTags = explicitDna ? formatCharacterDNAForImagePrompt(explicitDna, { includeOutfit: false }) : "";
    const existingSlot = baseSlots[subject.slotIndex]!;
    const rawAppearance = subject.appearance?.trim() || dnaTags || registryEntry?.tags || "";
    const tags = distillVisualTags(rawAppearance);
    if (tags.length < 2 || !isUsableIdentity(resolvedName, tags)) {
      throw new Error(`Enter concrete appearance details for "${resolvedName}" (for example hair, eyes, skin, clothing or species). Other cast members' appearances will not be borrowed.`);
    }
    const identity = tags.join(", ");
    const resolvedRosterId = explicitDna?.id ?? subject.rosterId ?? registryEntry?.id;
    const trimmedAttire = subject.attire !== undefined ? subject.attire.trim() : undefined;
    const nextSlot: NonNullable<VisualCue["ensembleSubjects"]>[number] = {
      ...existingSlot,
      slotId: subject.slotId ?? existingSlot.slotId ?? `slot-${subject.slotIndex}`,
      ...(resolvedRosterId ? { rosterId: resolvedRosterId } : {}),
      name: resolvedName,
      appearance: identity,
      ...(trimmedAttire !== undefined
        ? (trimmedAttire ? { attire: trimmedAttire } : {})
        : existingSlot.attire ? { attire: existingSlot.attire } : {}),
      appearanceSource: "manual slot correction",
      ...(trimmedAttire !== undefined
        ? { attireSource: "manual slot correction" }
        : existingSlot.attireSource ? { attireSource: existingSlot.attireSource } : {}),
      sourceScope: subject.saveAppearance ? "this chat" : "this picture",
    };
    if (trimmedAttire === "" && "attire" in nextSlot) {
      delete nextSlot.attire;
    }
    const nextSlots = baseSlots.map((slot, index) => (index === subject.slotIndex ? nextSlot : slot));
    return {
      ...cue,
      ensembleSubjects: nextSlots,
    };
  }
  const clean = clearSubjectDirection(cue);
  if (subject.kind === "environment") {
    const template = templates.find(item => item.id === subject.templateId);
    if (!template || template.subjectMode !== "none") throw new Error("Choose a template with no people for an environment picture.");
    const { characterId: _id, ...rest } = clean;
    return { ...rest, character: null, resolvedIdentity: "", subjectCategory: "unknown", imageTemplate: templateSnapshot(template) };
  }
  const entry = resolveCharacterReference(registry, { name: subject.name });
  const name = entry?.name ?? subject.name;
  const tags = distillVisualTags(subject.appearance?.trim() || entry?.tags || "");
  if (tags.length < 2 || !isUsableIdentity(name, tags)) {
    throw new Error(`Enter concrete appearance details for "${name}" (for example hair, eyes, skin, clothing or species). No other character's appearance will be used.`);
  }
  if (cue.imageTemplate?.subjectMode === "none") throw new Error("Choose a character template before preparing this subject.");
  if (cue.imageTemplate?.subjectMode === "ensemble") throw new Error("Choose an ensemble cast slot below to repair one person, or choose a single-character template to replace the whole picture.");
  const identity = tags.join(", ");
  const explicitCategory = subject.appearance?.trim() ? subjectCategoryFromTags(identity) : "unknown";
  return {
    ...clean, character: name, characterId: entry?.id ?? characterIdFor(name), resolvedIdentity: identity,
    subjectCategory: explicitCategory !== "unknown" ? explicitCategory : entry?.subjectCategory ?? subjectCategoryFromTags(identity)
  };
}
