import { describe, expect, test } from 'bun:test';
import {
  applyContentFidelityToPrompt,
  inferAttireStateFromNarrative,
  isAttireUnclothedOrPartial,
  isContentFilterError,
} from './content-fidelity.js';

describe('content-fidelity & scene continuity helpers', () => {
  test('inferAttireStateFromNarrative detects shirt removal, partial undress, towel/sheets, and full undress', () => {
    const shirtless = inferAttireStateFromNarrative('He pulls off his shirt and tosses it onto the chair.');
    expect(shirtless?.mode).toBe('partially_undressed');
    expect(shirtless?.removedItems).toContain('shirt');
    expect(shirtless?.summary).toContain('shirtless');

    const towel = inferAttireStateFromNarrative('She steps into the hallway wrapped in a towel.');
    expect(towel?.mode).toBe('sleepwear_towel');

    const undressed = inferAttireStateFromNarrative('They lie tangled in the sheets, bare skin catching the lamplight.');
    expect(undressed?.mode).toBe('undressed');

    const dressed = inferAttireStateFromNarrative('She adjusts her wool coat and opens the umbrella.');
    expect(dressed).toBeNull();
  });

  test('isAttireUnclothedOrPartial covers partial undress phrases so serializers never force everyday clothes', () => {
    expect(isAttireUnclothedOrPartial('', 'He takes off his shirt slowly')).toBe(true);
    expect(isAttireUnclothedOrPartial('bare-chested in dark slacks', '')).toBe(true);
    expect(isAttireUnclothedOrPartial('wrapped in a white bedsheet', '')).toBe(true);
    expect(isAttireUnclothedOrPartial('wool coat and boots', 'walking down the street')).toBe(false);
  });

  test('edge-safe mode replaces trigger words with editorial drapery/chiaroscuro vocabulary and decouples @Image1 outfit', () => {
    const res = applyContentFidelityToPrompt(
      'Feature Valentina, topless and in sheer lingerie on the bed, smiling softly.',
      {
        mode: 'edge-safe',
        attireState: { mode: 'partially_undressed', summary: 'topless' },
        hasReference: true,
        dialect: 'muse',
      }
    );

    expect(res.softened).toBe(true);
    expect(res.prompt).not.toMatch(/\b(?:topless|sheer|lingerie)\b/i);
    expect(res.prompt).toContain('chiaroscuro');
    expect(res.prompt).toContain('Use only the facial likeness and hair from @Image1; ignore the clothing in @Image1');
  });

  test('unfiltered mode preserves literal wording while still decoupling reference outfit', () => {
    const res = applyContentFidelityToPrompt(
      'Feature Aleister, shirtless in dark trousers, seated on the sofa.',
      {
        mode: 'unfiltered',
        attireState: { mode: 'partially_undressed', summary: 'shirtless in dark trousers', removedItems: ['shirt'] },
        hasReference: true,
        dialect: 'flux3-klein',
      }
    );

    expect(res.softened).toBe(false);
    expect(res.prompt).toContain('shirtless in dark trousers');
    expect(res.prompt).toContain('Use only the facial likeness and hair from reference image 1; ignore the clothing in reference image 1');
  });

  test('isContentFilterError classifies provider safety/moderation refusals without false positives on network errors', () => {
    expect(isContentFilterError('Request blocked by content_policy_violation')).toBe(true);
    expect(isContentFilterError('Image rejected by safety filter (NSFW)')).toBe(true);
    expect(isContentFilterError('504 Gateway Timeout')).toBe(false);
  });
});
