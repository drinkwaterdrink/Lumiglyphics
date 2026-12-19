import { characterAppearanceKey } from "../../shared/identity.js";

type RosterMember = { name: string; aliases?: readonly string[] };

const nonVisible = /\b(?:off[ -]?screen|off[ -]?camera|out of (?:frame|view)|not (?:visible|present|in frame)|absent|(?:only |merely )?mentioned|remembered|imagined|pictured|behind (?:the )?camera)\b/i;
const physicalStaging = /^(?:is\s+|are\s+)?(?:stands?|standing|sits?|sitting|seated|kneels?|kneeling|crouch(?:es|ing)?|leans?|leaning|lies|lying|walks?|walking|runs?|running|enters?|entering|faces?|facing|holds?|holding|waits?|waiting|occupies|occupying|at\b|in\b|on\b|beside\b|behind\b|near\b|(?:foreground|midground|background)\b)\b/i;
const positionPrefix = /^(?:(?:in|at|on)\s+(?:the\s+)?)?(?:foreground|midground|background|(?:far[- ])?left|(?:far[- ])?right|center)(?:[- ](?:left|right|center))?\s*[:,—-]\s*/i;
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Recover only named roster members with their own affirmative blocking line. */
export function recoverStagedCast(
  visible: readonly string[],
  relationships: readonly string[] | undefined,
  roster: readonly RosterMember[],
): string[] {
  const recovered = [...visible];
  if (!relationships?.length) return recovered;
  const names = new Map<string, { name: string; member: RosterMember } | null>();
  for (const member of roster) {
    for (const name of [member.name, ...member.aliases ?? []]) {
      const key = characterAppearanceKey(name);
      if (!key) continue;
      const previous = names.get(key);
      names.set(key, previous === undefined || previous?.member === member ? { name, member } : null);
    }
  }
  const matchers = [...names.values()]
    .filter(entry => entry !== null)
    .sort((left, right) => right.name.length - left.name.length)
    .map(({ name, member }) => ({ member, pattern: new RegExp(`^${escapeRegex(name)}(?=$|[^\\p{L}\\p{N}'’])`, "iu") }));
  const matchNamedMember = (line: string) => {
    for (const { member, pattern } of matchers) {
      const match = pattern.exec(line);
      if (match) return { member, next: line.slice(match[0].length).replace(/^[\s:,—-]+/, "") };
    }
    return null;
  };
  const staged = new Set<string>();
  for (const relationship of relationships) {
    if (nonVisible.test(relationship)) continue;
    const text = relationship.trim();
    const prefix = positionPrefix.exec(text);
    // Match the longest alias first so "Mira Vale" never resolves to "Mira".
    const match = matchNamedMember(text.slice(prefix?.[0].length ?? 0));
    if (!match) continue;
    const paired = /^and\s+/i.exec(match.next);
    const second = paired ? matchNamedMember(match.next.slice(paired[0].length)) : null;
    const blocking = second?.next ?? match.next;
    if (!physicalStaging.test(blocking) && !(prefix && !blocking)) continue;
    staged.add(match.member.name);
    if (second) staged.add(second.member.name);
  }
  const included = new Set(visible.map(name => {
    const key = characterAppearanceKey(name);
    return characterAppearanceKey(names.get(key)?.member.name ?? name);
  }));
  for (const name of staged) {
    if (!included.has(characterAppearanceKey(name))) recovered.push(name);
  }
  return recovered;
}

/** Resolve direct physical contact only. A mention or ambiguous alias is not staging. */
export function interactionCast(visible: readonly string[], text: string, roster: readonly RosterMember[]): string[] {
  const index = new Map<string,string|null>();
  for (const person of roster) {
    for (const alias of [person.name,...person.aliases??[]]) {
      const key=characterAppearanceKey(alias);
      if(key) index.set(key,index.has(key)&&index.get(key)!==person.name?null:person.name);
    }
  }
  const cast = new Set(visible.map(n=>index.get(characterAppearanceKey(n))??n));
  // This transient index is never persisted. Explicit names and aliases take priority.
  const context=new Map(index);
  for(const person of roster){
    const key=characterAppearanceKey(person.name.trim().split(/\s+/)[0]!);
    if(!key||index.has(key))continue;
    context.set(key,context.has(key)&&context.get(key)!==person.name?null:person.name);
  }
  const narration=text.slice(0,6000).replace(/“[^”]*(?:”|$)|"[^"]*(?:"|$)/g,'.');
  for (const clause of narration.split(/[.!?;\n]/)) {
    if(nonVisible.test(clause)||/\b(?:if|would|could|should|might|never|not|imagines?|recalls?|remembers?|plans?|asks?|says?)\b/i.test(clause))continue;
    const contact=/^\s*(.{1,100}?)\s+(?:cups?|cupped|tilts?|tilted|lifts?|lifted|holds?|held|grabs?|grabbed|takes?|took)\s+(.{1,100}?)['’]s\s+(?:chin|wrist|hand|arm|face|shoulder)\b/iu.exec(clause);
    if(!contact)continue;
    const actor=context.get(characterAppearanceKey(contact[1]!));
    const partner=context.get(characterAppearanceKey(contact[2]!));
    if(!actor||!partner||actor===partner)continue;
    const resolved=[...cast].map(name=>{
      const match=context.get(characterAppearanceKey(name));
      return match===actor||match===partner ? match : name;
    });
    if(!resolved.includes(actor)&&!resolved.includes(partner))continue;
    cast.clear();
    for(const name of resolved)cast.add(name);
    cast.add(actor);
    cast.add(partner);
  }
  return [...cast];
}
