import {it,expect} from 'bun:test';
import {createEmptyCharacterDNA,formatCharacterDNAForImagePrompt} from '../../shared/character-dna.js';
import {boundAppearanceByPriority} from './visual-brief.js';
import {createPromptAnchors,expandPromptAnchors} from './prompt-anchors.js';

it('keeps hair and eye colour even when other clauses reuse their words', () => {
  const d = createEmptyCharacterDNA('Mira');
  d.build.gender = 'woman';
  d.build.skinTone = 'warm brown';
  d.faceFeatures = 'round face, brown hair-framed brow';
  d.hair.color = 'dark brown';
  d.hair.style = 'loose waves';
  d.eyes.color = 'brown';
  const out = formatCharacterDNAForImagePrompt(d);
  expect(out).toContain('dark brown');
  expect(out).toContain('brown eyes');
});

it('over-budget appearance sheds low-value marks first and never the hair or eyes', () => {
  const text = 'Mid forties woman, warm olive complexion, elegant oval face, high cheekbones, deep espresso brown hair, long, falling past the shoulders, gold-flecked amber eyes, beauty mark beneath the left eye, small gold compass pendant';
  const out = boundAppearanceByPriority(text, 150);
  expect(out.length).toBeLessThanOrEqual(150);
  expect(out).toContain('espresso brown hair');
  expect(out).toContain('amber eyes');
  expect(out.startsWith('Mid forties woman')).toBe(true);
  expect(out).not.toContain('pendant');
});

it('repairs an omitted or repeated anchor instead of forcing a second model call', () => {
  const protection: any = { exact: 'Mira: silver hair, violet eyes', facts: [], subjects: [], minimumCharacters: 0 };
  const prompt = 'A quiet hall. Mira: silver hair, violet eyes reads. Use a soft rim light.';
  const anchors = createPromptAnchors(prompt, protection, ['Use a soft rim light.']);
  const cast = anchors.entries[0]!.token;
  const pin = anchors.pinnedEntries![0]!.token;
  const omitted = expandPromptAnchors(`A quiet hall with ${cast} reading`, anchors);
  expect(omitted.prompt).toContain('silver hair, violet eyes');
  expect(omitted.prompt).toContain('Use a soft rim light.');
  const doubled = expandPromptAnchors(`${cast} stands, then ${cast} sits, ${pin}`, anchors);
  expect(doubled.prompt.split('silver hair').length - 1).toBe(1);
});
