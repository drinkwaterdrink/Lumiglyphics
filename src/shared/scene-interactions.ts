import type { TurnKey } from './contracts.js';
import { samePresentationTurn, type PresentationEntity, type PresentationSnapshot, type ReaderPresentation } from './presentation-entities.js';
import { selectPresentationSnapshot } from './presentation-selectors.js';
import { visibleStoryDocuments } from './story-documents.js';
export type InteractionVerb = 'ask'|'examine'|'approach'|'use'|'custom';
export type InteractionDraft = {entityId:string;verb:InteractionVerb;text:string;origin:'local';key:TurnKey;paragraphIndex:number};
export type DraftMergeMode = 'insert'|'replace';

const CAPABILITY_FIELDS = new Set(['function', 'use', 'capability', 'mechanism', 'controls', 'effect']);

/** Only current public presence enables proximity. Missing capability data never enables Use. */
export function availableInteractionVerbs(entity:PresentationEntity,snapshot:PresentationSnapshot):InteractionVerb[] {
 const known=snapshot.entities.find(e=>e.id===entity.id&&e.kind===entity.kind&&e.name===entity.name&&e.firstParagraph<=snapshot.at.paragraphIndex);
 if(!known)return [];
 if(known.kind!=='npc'){
  const hasVerifiedUse = known.kind === 'object' && (
   known.facts.some(f => f.visibility === 'observed' && CAPABILITY_FIELDS.has(f.field) && (!f.revealedAt || f.revealedAt.paragraphIndex <= snapshot.at.paragraphIndex)) ||
   Boolean(snapshot.stateByEntity[entity.id]?.owner)
  );
  return hasVerifiedUse ? ['examine','use','custom'] : ['examine','custom'];
 }
 const state=snapshot.stateByEntity[entity.id];
 const place=state?.location?snapshot.entities.find(e=>e.kind==='place'&&(e.id===state.location||e.name.toLocaleLowerCase()===state.location!.toLocaleLowerCase())):undefined;
 const present=snapshot.presentEntityIds.includes(entity.id)&&state?.presence!=='absent'&&!(place&&snapshot.locationId&&place.id!==snapshot.locationId);
 return present?['ask','approach','custom']:['custom'];
}
function formatInteractionText(entityName: string, verb: InteractionVerb): string {
 const name = entityName.replace(/[\r\n]+/g, ' ').trim();
 if (verb === 'ask') return `I ask ${name} about `;
 if (verb === 'approach') return `I try to approach ${name}.`;
 if (verb === 'examine') return `I try to examine ${name}.`;
 if (verb === 'use') return `I try to use ${name} to `;
 return `I want to interact with ${name}: `;
}

export function buildInteractionDraft(entity:PresentationEntity,verb:InteractionVerb,snapshot:PresentationSnapshot):InteractionDraft|null {
 if(!availableInteractionVerbs(entity,snapshot).includes(verb))return null;
 return {entityId:entity.id,verb,text:formatInteractionText(entity.name,verb),origin:'local',key:{...snapshot.at.key},paragraphIndex:snapshot.at.paragraphIndex};
}

export function buildSyntheticInteractionDraft(
 entity: Pick<PresentationEntity, 'id' | 'kind' | 'name'>,
 key: TurnKey = { chatId: 'local', assistantMessageId: 'synthetic', swipeId: 0, sourceFingerprint: '', revision: 0 },
 paragraphIndex = 0,
): InteractionDraft[] {
 const verbs: InteractionVerb[] = entity.kind === 'object'
  ? ['examine', 'use', 'custom']
  : entity.kind === 'place'
   ? ['examine', 'custom']
   : ['ask', 'approach', 'custom'];
 return verbs.map((verb) => ({
  entityId: entity.id,
  verb,
  text: formatInteractionText(entity.name, verb),
  origin: 'local' as const,
  key: { ...key },
  paragraphIndex,
 }));
}
export function mergeInteractionDraft(current:string,text:string,mode:DraftMergeMode):string|null {
 if(!text.trim()||text.length>6000)return null;
 const merged=mode==='replace'||!current.trim()?text:`${current}\n\n${text}`;
 return merged.length<=12000?merged:null;
}

export interface StorySteeringChip {
 readonly id: string;
 readonly icon: string;
 readonly label: string;
 readonly note: string;
}

/** Curated one-tap Director chips for the VN composer. Never auto-submits. */
export const STORY_STEERING_CHIPS: readonly StorySteeringChip[] = [
 {
  id: 'slow-down',
  icon: '🕯️',
  label: 'Slow down',
  note: '[Director note: Slow down the pacing and savor the atmosphere, subtle body language, and dialogue.]',
 },
 {
  id: 'escalate',
  icon: '⚡',
  label: 'Escalate',
  note: '[Director note: Escalate the dramatic tension, stakes, or emotional conflict in this beat.]',
 },
 {
  id: 'sensory',
  icon: '👁️',
  label: 'Sensory',
  note: '[Director note: Ground the scene with vivid sensory details—lighting, textures, ambient sounds, and physical reactions.]',
 },
 {
  id: 'advance',
  icon: '⏩',
  label: 'Advance',
  note: '[Director note: Move the scene forward smoothly toward the next beat or transition.]',
 },
];

export function hasSteeringNote(draft: string, note: string): boolean {
 const clean = note.trim();
 return Boolean(clean) && draft.includes(clean);
}

/**
 * Toggle a visible `[Director note: ...]` line cleanly in/out of the editable
 * reply draft without ever auto-submitting.
 */
export function toggleSteeringNote(draft: string, note: string): string {
 const cleanNote = note.trim();
 if (!cleanNote) return draft;
 if (draft.includes(cleanNote)) {
  const lines = draft
   .split(/\r?\n/)
   .filter((line) => line.trim() !== cleanNote);
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
 }
 const trimmed = draft.trim();
 const next = trimmed ? `${trimmed}\n\n${cleanNote}` : cleanNote;
 return next.length <= 12000 ? next : draft;
}

export interface SceneSuggestion {
  label: string;
  text: string;
}

/** Use the revealed snapshot alone, never the saved character or document library. */
export function sceneSuggestions(
  snapshot: PresentationSnapshot,
  eligible: readonly PresentationEntity[],
  letterName?: string,
): SceneSuggestion[] {
  const suggestions: SceneSuggestion[] = [];
  const name = letterName?.replace(/\s+/g, " ").trim();
  if (name) suggestions.push({ label: "Inspect handwriting", text: "I look closely at the handwriting on " + name + "." });
  const person = eligible.find(entity => entity.kind === "npc" && availableInteractionVerbs(entity, snapshot).includes("ask"));
  if (person) {
    const who = person.name.replace(/\s+/g, " ").trim();
    suggestions.push({
      label: "Ask " + who,
      text: "I ask " + who + (name ? " about " + name + "." : " what they think we should do next."),
    });
  }
  const object = eligible.find(entity => entity.kind === "object" && entity.name !== name &&
    snapshot.presentEntityIds.includes(entity.id) && snapshot.stateByEntity[entity.id]?.presence !== "absent");
  const place = eligible.find(entity => entity.kind === "place" && entity.id === snapshot.locationId);
  for (const entity of [object, place]) {
    if (!entity || suggestions.length >= 3) continue;
    const draft = buildInteractionDraft(entity, "examine", snapshot);
    if (draft) suggestions.push({ label: "Examine " + entity.name, text: draft.text });
  }
  return suggestions;
}

export type ContextStoryChoice = {
 readonly id: string;
 readonly icon: string;
 readonly label: string;
 readonly draft: string;
 readonly kind: 'document' | 'npc-document' | 'object' | 'npc' | 'place';
 readonly entityId: string;
};

function cleanChoiceName(raw: string): string {
 return raw.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function truncateChoiceLabel(label: string, max = 38): string {
 return label.length > max ? `${label.slice(0, max - 1).trimEnd()}…` : label;
}

/**
 * Derive up to 3 spoiler-safe, editable reply suggestions grounded strictly in
 * entities and documents revealed at or before `paragraphIndex`. Never auto-submits.
 */
export function buildContextStoryChoices(
 presentation: ReaderPresentation | undefined,
 paragraphIndex: number,
 options?: { turnKey?: TurnKey; maxChoices?: number },
): ContextStoryChoice[] {
 if (!presentation || !Number.isInteger(paragraphIndex) || paragraphIndex < 0) return [];
 const snapshot = selectPresentationSnapshot(presentation, paragraphIndex);
 if (!snapshot) return [];
 if (options?.turnKey && !samePresentationTurn(snapshot.at.key, options.turnKey)) return [];
 const maxChoices = Math.max(0, Math.min(3, options?.maxChoices ?? 3));
 if (maxChoices === 0) return [];

 const choices: ContextStoryChoice[] = [];
 const seenIds = new Set<string>();
 const pushChoice = (choice: ContextStoryChoice): void => {
  if (choices.length >= maxChoices || seenIds.has(choice.id)) return;
  seenIds.add(choice.id);
  choices.push(choice);
 };

 const presentNpcs = snapshot.entities
  .filter((entity) =>
   entity.kind === 'npc'
   && entity.firstParagraph <= paragraphIndex
   && snapshot.presentEntityIds.includes(entity.id)
   && snapshot.stateByEntity[entity.id]?.presence !== 'absent',
  )
  .sort((a, b) => Number(b.id === snapshot.speakerEntityId) - Number(a.id === snapshot.speakerEntityId));

 const docs = visibleStoryDocuments(presentation.documents ?? [], paragraphIndex)
  .slice()
  .sort((a, b) => b.paragraphIndex - a.paragraphIndex);
 const docNames = new Set(docs.map((doc) => cleanChoiceName(doc.name).toLocaleLowerCase()));

 let askedNpcId: string | null = null;
 for (const doc of docs) {
  if (choices.length >= maxChoices) break;
  const docName = cleanChoiceName(doc.name);
  if (!docName) continue;
  pushChoice({
   id: `doc:${doc.id}`,
   icon: '📜',
   label: truncateChoiceLabel(`Examine ${docName}`),
   draft: `I examine ${docName} closely, studying its details and wording.`,
   kind: 'document',
   entityId: doc.id,
  });
  const npc = presentNpcs[0];
  if (npc) {
   const npcName = cleanChoiceName(npc.name);
   if (npcName) {
    askedNpcId = npc.id;
    pushChoice({
     id: `ask-doc:${npc.id}:${doc.id}`,
     icon: '💬',
     label: truncateChoiceLabel(`Ask ${npcName} about ${docName}`),
     draft: `I ask ${npcName} about ${docName}.`,
     kind: 'npc-document',
     entityId: doc.id,
    });
   }
  }
 }

 const usableObjects: Array<{ id: string; name: string }> = [];
 for (const entity of snapshot.entities) {
  if (entity.kind !== 'object' || entity.firstParagraph > paragraphIndex) continue;
  const name = cleanChoiceName(entity.name);
  if (!name || docNames.has(name.toLocaleLowerCase())) continue;
  if (availableInteractionVerbs(entity, snapshot).includes('use')) {
   usableObjects.push({ id: entity.id, name });
  }
  if (choices.length >= maxChoices) continue;
  pushChoice({
   id: `obj:${entity.id}`,
   icon: '🔍',
   label: truncateChoiceLabel(`Inspect ${name}`),
   draft: `I inspect ${name} closely.`,
   kind: 'object',
   entityId: entity.id,
  });
 }

 const sortedNpcs = presentNpcs.slice().sort(
  (a, b) => Number(a.id === askedNpcId) - Number(b.id === askedNpcId),
 );
 for (const npc of sortedNpcs) {
  if (choices.length >= maxChoices) break;
  const name = cleanChoiceName(npc.name);
  if (!name) continue;
  pushChoice({
   id: `npc:${npc.id}`,
   icon: '🗣️',
   label: truncateChoiceLabel(`Speak with ${name}`),
   draft: `I turn to ${name} and ask `,
   kind: 'npc',
   entityId: npc.id,
  });
 }

 for (const obj of usableObjects) {
  if (choices.length >= maxChoices) break;
  pushChoice({
   id: `use:${obj.id}`,
   icon: '✨',
   label: truncateChoiceLabel(`Use ${obj.name}`),
   draft: `I use ${obj.name} to `,
   kind: 'object',
   entityId: obj.id,
  });
 }

 const places = snapshot.entities
  .filter((entity) => entity.kind === 'place' && entity.firstParagraph <= paragraphIndex)
  .sort((a, b) => Number(b.id === snapshot.locationId) - Number(a.id === snapshot.locationId));
 for (const entity of places) {
  if (choices.length >= maxChoices) break;
  const name = cleanChoiceName(entity.name);
  if (!name) continue;
  pushChoice({
   id: `place:${entity.id}`,
   icon: '🧭',
   label: truncateChoiceLabel(`Look around ${name}`),
   draft: `I look around ${name} for anything I missed.`,
   kind: 'place',
   entityId: entity.id,
  });
 }

 return choices;
}

/**
 * Toggle a context-aware story choice draft cleanly in/out of the editable reply box.
 * Never auto-submits or duplicates an already-inserted suggestion.
 */
export function toggleContextChoiceDraft(
 currentDraft: string,
 choiceDraft: string,
): { next: string; active: boolean } | null {
 const clean = choiceDraft.trim();
 if (!clean) return null;
 if (currentDraft.includes(clean)) {
  const lines = currentDraft
   .split(/\r?\n/)
   .filter((line) => line.trim() !== clean);
  return {
   next: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(),
   active: false,
  };
 }
 const merged = mergeInteractionDraft(currentDraft, choiceDraft, 'insert');
 return merged === null ? null : { next: merged, active: true };
}
