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
  if (subject.kind === "cast_change") {
    type Member = NonNullable<VisualCue["ensembleSubjects"]>[number];
    const dna = options.dnaLibrary;
    const people = (dna && ("characters" in dna ? dna.characters : dna)) as Record<string,CharacterDNA> | undefined;
    const id = subject.rosterId;
    const person = id && people && Object.hasOwn(people,id) ? people[id] : undefined;
    const entry = id ? (Object.hasOwn(registry,id) ? registry[id] : undefined) : resolveCharacterReference(registry,{name:subject.name});
    if (id && (person?.name ?? entry?.name) !== subject.name) throw new Error("Roster changed. Refresh this picture.");
    const name = person?.name ?? entry?.name ?? subject.name;
    const keys = new Set([name,...(person?.aliases ?? entry?.aliases ?? [])].map(n=>n.toLowerCase()));
    const matches = (m: Member) => id && m.rosterId ? m.rosterId === id : keys.has(m.name.toLowerCase());
    const slots: Member[] = cue.imageTemplate?.subjectMode === "ensemble"
      ? cue.ensembleSubjects ?? options.briefCast ?? []
      : cue.imageTemplate?.subjectMode === "none" || !cue.character ? []
      : [{ ...cue.ensembleSubjects?.find(m=>m.name===cue.character), name:cue.character, appearance:cue.resolvedIdentity ?? "", ...(cue.resolvedAttire != null ? {attire:cue.resolvedAttire} : {}) }];
    const count = slots.filter(matches).length;
    if (count !== (subject.operation === "remove" ? 1 : 0)) throw new Error("Cast changed or ambiguous. Check the current preview.");
    const next = slots.filter(m=>!matches(m));
    const removed = (cue.removedSubjects ?? []).filter(m=>!matches(m));
    if (subject.operation === "remove") {
      const prior=slots.find(matches)!;
      removed.push({...prior,name,...(id?{rosterId:id}:{})});
    }
    if (subject.operation === "add") {
      const saved = cue.removedSubjects?.find(matches);
      const appearance = saved?.appearance || (person ? formatCharacterDNAForImagePrompt(person,{includeOutfit:false}) : entry?.tags ?? "").slice(0,1200);
      if (!isUsableIdentity(name,distillVisualTags(appearance))) throw new Error("Add appearance details for " + name + " in the folio first.");
      next.push({...saved,name,appearance,...(id?{rosterId:id}:{})});
    }
    if (!next.length || next.length>16) throw new Error("Choose a no-people template for an empty scene or keep 1–16 people.");
    const mode = next.length === 1 ? "one" : "ensemble";
    const compatible = templates.filter(t=>t.enabled && t.subjectMode===mode);
    const template = compatible.find(t=>t.id===cue.imageTemplate?.id) ?? compatible.find(t=>t.category==="portrait") ?? compatible[0];
    if (!template) throw new Error("Enable a compatible template first.");
    const first=next[0]!;
    const {shotHint,characterId,attire,ensembleOverflow,...base} = cue;
    const clean = subject.operation === "remove" ? clearSubjectDirection(base) : base;
    const moments=next.map(member=>member.moment).filter((m):m is string=>!!m&&!clean.visualDescription?.includes(m));
    const visualDescription=[...moments,clean.visualDescription].filter(Boolean).join(". ").slice(0,4000);
    return {...clean, visualDescription, character:first.name,characterId:first.rosterId ?? characterIdFor(first.name),
      resolvedIdentity:first.appearance,resolvedAttire:first.attire ?? null,
      subjectCategory:subjectCategoryFromTags(first.appearance),ensembleSubjects:next,removedSubjects:removed.slice(-16),
      imageTemplate:templateSnapshot(template),visualSources:["manual visible cast"]};
  }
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
