import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createEmptyCharacterDNA, mergeCharacterDNA } from '../../shared/character-dna.js';
import { activeBranchSwipeTags, filterLibraryForActiveBranch } from '../../backend/runtime/character-dna-workflow.js';

const rootDir = resolve(import.meta.dir, '../../..');
const read = (relPath: string): string => readFileSync(resolve(rootDir, relPath), 'utf8');

describe('Artwork Studio cast selector syncs strictly with active Character DNA', () => {
  test('branch filtering excludes characters discovered only on swiped-away branches', () => {
    const activeChar = mergeCharacterDNA(createEmptyCharacterDNA('Valentina', 'valentina'), {
      autoDiscovered: true,
      seenInSwipes: ['m1::0'],
    });
    const swipedAwayChar = mergeCharacterDNA(createEmptyCharacterDNA('Ghost NPC', 'ghost'), {
      autoDiscovered: true,
      seenInSwipes: ['m1::1'],
    });
    const activeTags = activeBranchSwipeTags([{ id: 'm1', swipe_id: 0 }]);
    const filtered = filterLibraryForActiveBranch(
      { version: 2, characters: { valentina: activeChar, ghost: swipedAwayChar } },
      activeTags
    );
    expect(Object.keys(filtered.characters)).toEqual(['valentina']);
  });

  test('backend turnViewWithAudio excludes deleted DNA characters and raw registry ghosts when building subjectCandidates', () => {
    const backendController = read('src/backend/runtime/controller.ts');
    expect(backendController).toContain('filterLibraryForActiveBranch(dnaLib, activeBranchSwipeTags(msgs))');
    expect(backendController).toContain('dnaLib?.deleted ?? {}');
    expect(backendController).not.toContain('source: "Chat roster"');
  });

  test('Artwork Studio syncs live Character DNA updates from host controller and renders candidates via activeSubjectCandidates()', () => {
    const studioSrc = read('src/frontend/image-review/studio.ts');
    const hostControllerSrc = read('src/frontend/host/controller.ts');
    expect(studioSrc).toContain('setCharacterDnaLibrary(characters: Record<string, CharacterDNA> | null): void');
    expect(studioSrc).toContain('private activeSubjectCandidates()');
    expect(hostControllerSrc).toContain('imageStudio.setCharacterDnaLibrary(message.library.characters);');
    expect(hostControllerSrc).toContain('imageStudio.setCharacterDnaLibrary(null);');
  });
});
