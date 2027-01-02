import type { VisualBrief } from '../../../shared/image-templates.js';
import type { ImageShotSpec } from '../../../shared/image-shot-spec.js';
import type { StyleDNA } from '../../../shared/style-dna.js';
import type { ReferencePlan, ReferenceItem } from '../../../shared/reference-plan.js';
import { isAttireUnclothedOrPartial } from '../../../shared/content-fidelity.js';
import type { VisualCue } from '../../../shared/contracts.js';
import { sanitizePoseExpression } from '../../../shared/character.js';

export interface SubjectFact {
  name: string;
  appearance: string;
  attire?: string | undefined;
  action?: string | undefined;
}

/**
 * Cleans embedded NovelAI bracket/emoticon tags inside a brief.action string and removes duplicate trailing pose clauses.
 */
function cleanActionAndDirection(rawAction?: string, rawDirection?: string): string | undefined {
  let act = (rawAction ?? '').trim();
  const dir = (rawDirection ?? '').trim();

  // If act contains raw {{...}}, emoticons, or Danbooru camera/pose tags from a stored brief, sanitize its semicolon segments
  const hasTagNoise = (s: string) =>
    /\{\{|\[\[|\^\^|!\?|rectangular mouth|wavy mouth|(?:^|,\s*)(?::3|:o|:p|:i|from side|from behind|doyagao|akanbe|jitome|tareme)(?:\s*,|$)/i.test(s);

  if (hasTagNoise(act)) {
    const segments = act.split(/\s*;\s*/).filter(Boolean);
    const cleanedSegments: string[] = [];
    const seenSegs = new Set<string>();
    for (const seg of segments) {
      const cleanedSeg = hasTagNoise(seg)
        ? sanitizePoseExpression(seg, {
            keepWeightBrackets: false,
            stripAnimeTropes: true,
            hasActiveSceneAction: segments.length > 1 && segments[0]!.length > 40
          })
        : seg.trim();
      if (!cleanedSeg) continue;
      const norm = cleanedSeg.toLowerCase();
      if (seenSegs.has(norm)) continue;
      seenSegs.add(norm);
      cleanedSegments.push(cleanedSeg);
    }
    act = cleanedSegments.join('; ');
  }

  const cleanDir = dir
    ? sanitizePoseExpression(dir, {
        keepWeightBrackets: false,
        stripAnimeTropes: true,
        hasActiveSceneAction: act.length > 40
      })
    : '';

  if (!act && !cleanDir) return undefined;
  if (!cleanDir) return act;
  if (!act) return cleanDir;

  const actLower = act.toLowerCase();
  const dirLower = cleanDir.toLowerCase();
  // Do not append direction if it is already equal to or at the end of brief.action
  if (
    actLower === dirLower ||
    actLower.endsWith(`; ${dirLower}`) ||
    actLower.endsWith(`, ${dirLower}`)
  ) {
    return act;
  }

  const trimmedAct = act.replace(/[.;,\s]+$/, '');
  return trimmedAct ? `${trimmedAct}, ${cleanDir}` : cleanDir;
}

export function sanitizeQuoteAndUnitNotation(text: string): string {
  if (!text) return '';
  return text
    // Replace 5'11" with 5 ft 11 in
    .replace(/\b(\d+)'\s*(\d+)(?:"|''|’’)?\b/g, '$1 ft $2 in')
    // Replace 6' with 6 ft
    .replace(/\b(\d+)'\b/g, '$1 ft')
    // Replace 11" with 11 inches
    .replace(/\b(\d+)"\b/g, '$1 inches')
    // Replace remaining double quotes with single quotes to protect JSON strings
    .replace(/"/g, "'")
    // Clean up punctuation collisions like ",." or ", ," or ";."
    .replace(/,\s*\./g, '.')
    .replace(/;\s*\./g, '.')
    .replace(/,\s*,/g, ',')
    .replace(/;\s*;/g, ';')
    .trim();
}

const NON_VISUAL_AUDIO_CLAUSE_RE = /\b(?:radiators?\s+tick(?:ing)?|distant\s+sirens?\s+wail(?:ing)?|floorboards?\s+creak(?:ing)?|wind\s+howl(?:ing|s)|rain\s+patter(?:ing|s)|humming\s+quietly|echoing\s+footsteps)\b[^,.;]*/gi;

export function formatSceneProse(sceneText: string): string {
  if (!sceneText) return '';
  return sanitizeQuoteAndUnitNotation(sceneText)
    .replace(NON_VISUAL_AUDIO_CLAUSE_RE, '')
    .split(/\s*;\s*/)
    .map(part => part.trim().replace(/^[,\s]+|[.\s]+$/g, ''))
    .filter(Boolean)
    .join(', ')
    .replace(/,\s*\./g, '.')
    .replace(/\s+/g, ' ')
    .trim();
}

const HAS_CLOTHING_REGEX = /\b(?:wearing|dressed in|outfit|coat|jacket|shirt|pants|trousers|dress|robe|suit|hoodie|sweater|uniform|vest|skirt|armor|armour|plate|chainmail|mail|cuirass|gauntlets|cloak|cape|mantle|tunic|gown|kimono|yukata|hanfu|qipao|cheongsam|corset|bodice|doublet|jerkin|tabard|surcoat|toga|sari|kaftan|shawl|poncho|cardigan|blouse|turtleneck|jeans|shorts|leggings|tights|overalls|jumpsuit|romper|swimsuit|bikini|lingerie|nightgown|pajamas|pyjamas|bathrobe|apron|scrubs|cassock|habit|parka|trench|blazer|tuxedo|capelet|brigandine|pauldrons|greaves)\b/i;

export function parseSubjectsFromBrief(brief: VisualBrief, cue?: VisualCue): SubjectFact[] {
  if (brief.subjectMode === 'none') return [];

  const isNarrativeUndressed = isAttireUnclothedOrPartial(
    brief.subjectPreparation?.attire ?? cue?.attire,
    `${brief.action} ${brief.scene}`
  );

  if (brief.subjectMode === 'ensemble') {
    const lines = brief.subjects.split('\n').filter((line: string) => line.includes(':'));
    if (lines.length > 0) {
      return lines.map((line: string) => {
        const colon = line.indexOf(':');
        const name = line.slice(0, colon).trim();
        const rawRest = line.slice(colon + 1).trim();
        const sanitizedRest = sanitizeQuoteAndUnitNotation(rawRest);
        
        const wearingMatch = sanitizedRest.match(/;\s*(?:wearing|dressed in)\s+(.*)$/i);
        let appearance = sanitizedRest;
        let attire: string | undefined = undefined;
        if (wearingMatch) {
          appearance = sanitizedRest.slice(0, wearingMatch.index).trim();
          attire = wearingMatch[1]!.trim();
        } else {
          const hasClothing = HAS_CLOTHING_REGEX.test(sanitizedRest);
          if (!hasClothing && !isNarrativeUndressed) {
            attire = 'scene-appropriate casual clothing';
          }
        }

        return {
          name,
          appearance,
          attire
        };
      });
    }

    if (brief.subjects.trim()) {
      const names = brief.subjects.split(/[,\n]/).map(s => s.trim()).filter(Boolean);
      if (names.length > 0) {
        return names.map(name => ({
          name,
          appearance: 'distinct physical features',
          attire: isNarrativeUndressed ? undefined : 'scene-appropriate casual clothing'
        }));
      }
    }
  }

  // Single subject
  const name = brief.subjectPreparation?.name || cue?.character || 'Subject';
  const rawAppearance = brief.subjectPreparation?.identity || cue?.resolvedIdentity || brief.subjects;
  const sanitizedAppearance = sanitizeQuoteAndUnitNotation(rawAppearance);
  let attire = brief.subjectPreparation?.attire ? sanitizeQuoteAndUnitNotation(brief.subjectPreparation.attire) : undefined;
  
  if (!attire) {
    const hasClothing = HAS_CLOTHING_REGEX.test(sanitizedAppearance);
    if (!hasClothing && !isNarrativeUndressed) {
      attire = 'everyday clothing suitable for the scene';
    }
  }

  const action = cleanActionAndDirection(brief.action, brief.subjectPreparation?.direction);

  return [{
    name,
    appearance: sanitizedAppearance,
    attire,
    action: action ? sanitizeQuoteAndUnitNotation(action) : undefined
  }];
}

export function formatCameraFraming(shotSpec: ImageShotSpec, styleDNA?: StyleDNA, options?: { omitDepthOfField?: boolean }): string {
  const parts: string[] = [];
  const customStyleText = [styleDNA?.prefix, styleDNA?.suffix].filter(Boolean).join(' ').toLowerCase();
  const hasCustomLens = Boolean(customStyleText && /\b(?:\d+mm|wide-angle|wide angle|smartphone lens|telephoto|fisheye)\b/i.test(customStyleText));
  const hasCustomDof = Boolean(customStyleText && /\b(?:depth of field|deep focus|shallow focus|background remains in focus|without cinematic lens blur|no bokeh)\b/i.test(customStyleText));
  const hasCustomAngle = Boolean(customStyleText && /\b(?:eye-level|eye level|tilted horizon|off-center framing|low-angle|high-angle|overhead)\b/i.test(customStyleText));

  const sizeMap: Record<string, string> = {
    'extreme-close-up': 'extreme close-up shot',
    'close-up': 'close-up shot',
    'medium-close-up': 'medium close-up framing',
    'medium': 'medium shot',
    'medium-wide': 'medium-wide shot',
    'full-body': 'full-body shot',
    'wide': 'wide shot',
    'establishing': 'wide establishing shot',
    'macro': 'macro detail close-up'
  };
  parts.push(sizeMap[shotSpec.camera.shotSize] || `${shotSpec.camera.shotSize} shot`);

  if (!hasCustomAngle) {
    const angleMap: Record<string, string> = {
      'eye-level': 'eye-level angle',
      'low-angle': 'low-angle viewpoint',
      'high-angle': 'high-angle viewpoint',
      'overhead': 'overhead bird\'s-eye view',
      'ground-level': 'ground-level low perspective',
      'three-quarter': 'three-quarter view',
      'profile': 'side profile view',
      'over-the-shoulder': 'over-the-shoulder perspective',
      'dutch-angle': 'tilted Dutch-angle frame for dramatic tension',
      'worms-eye': 'dramatic worm\'s-eye view looking upward',
      'birds-eye': 'high bird\'s-eye aerial viewpoint',
      'first-person-pov': 'immersive first-person POV perspective',
      'back-view': 'rear back-view silhouette perspective looking into the scene'
    };
    parts.push(angleMap[shotSpec.camera.angle] || shotSpec.camera.angle);
  }

  if (!hasCustomLens && shotSpec.camera.lens && shotSpec.camera.lens !== 'unspecified') {
    const lensMap: Record<string, string> = {
      'ultrawide': 'ultrawide lens feel',
      'wide': 'wide-angle lens',
      'normal': 'natural 50mm lens perspective',
      'portrait': 'portrait focal length',
      'telephoto': 'telephoto lens compression',
      'macro': 'macro lens magnification',
      'anamorphic': 'widescreen anamorphic cinema lens',
      '35mm-street': 'natural 35mm documentary street lens'
    };
    parts.push(lensMap[shotSpec.camera.lens] || `${shotSpec.camera.lens} lens`);
  }

  if (!options?.omitDepthOfField && !hasCustomDof && shotSpec.camera.depthOfField) {
    const dofMap: Record<string, string> = {
      'shallow': 'shallow depth of field with gentle background blur',
      'moderate': 'moderate depth of field',
      'deep': 'deep focus across all layers',
      'selective': 'selective crisp focus on the main subject'
    };
    parts.push(dofMap[shotSpec.camera.depthOfField] || `${shotSpec.camera.depthOfField} depth of field`);
  }

  if (shotSpec.crop) {
    parts.push(shotSpec.crop);
  }

  return parts.join(', ');
}

export function formatSpatialPlacements(shotSpec: ImageShotSpec): string {
  const placements = shotSpec.composition.subjectPlacements;
  if (!placements || placements.length <= 1) {
    return '';
  }

  const hasRichBlocking = Boolean(shotSpec.composition.stagingNote) || placements.some(p => Boolean(p.blocking));
  if (!hasRichBlocking) {
    const descriptions = placements.map((p) => {
      const posParts: string[] = [];
      if (p.depth) posParts.push(`in the ${p.depth}`);
      if (p.horizontal) posParts.push(`on the ${p.horizontal.replace('-', ' ')}`);
      return `${p.subject} positioned ${posParts.join(', ')}`;
    });

    return descriptions.join('; ');
  }

  const descriptions = placements.map((p) => {
    const depthText = p.depth ? `in the ${p.depth}` : 'in the scene';
    const horizText = p.horizontal ? ` (${p.horizontal.replace('-', ' ')})` : '';
    const blockingText = p.blocking ? `: ${p.blocking.replace(/\.+$/, '')}` : '';
    return `${p.subject} ${depthText}${horizText}${blockingText}`;
  });

  const staging = shotSpec.composition.stagingNote ? `. ${shotSpec.composition.stagingNote.replace(/\.+$/, '')}` : '';
  return `${descriptions.join('; ')}${staging}`;
}

export function formatDialogueSafeArea(shotSpec: ImageShotSpec, subjectMode?: VisualBrief['subjectMode']): string | null {
  if (!shotSpec.safeArea) return null;
  const edge = shotSpec.safeArea.edge;
  if (edge === 'bottom') {
    return subjectMode === 'none'
      ? 'Keep primary architectural focal points in the upper three-quarters of the composition, with calm foreground surfaces across the lower quarter.'
      : 'Frame faces, hands, and primary action in the upper three-quarters of the composition, leaving calm, uncluttered foreground surfaces across the lower quarter.';
  }
  const pct = Math.round(shotSpec.safeArea.fraction * 100);
  return `Keep primary focal elements clear of the ${edge} ${pct}% of the frame, leaving calm uncluttered space there.`;
}

/**
 * Strips human skin, pore, hair, and facial-asymmetry clauses from user suffixes
 * at compile time ONLY when subjectMode === 'none' (empty rooms/vistas), leaving
 * the user's saved preset untouched on disk.
 */
export function filterEmptySceneSuffix(suffix: string, subjectMode?: VisualBrief['subjectMode']): string {
  const trimmed = suffix.trim().replace(/^[,;.\s]+/, '');
  if (!trimmed) return '';
  if (subjectMode !== 'none') return trimmed;
  const sentences = trimmed.split(/(?<=[.!?])\s+/);
  const kept = sentences.filter((s) =>
    !/\b(?:unretouched skin|visible pores|facial asymmetry|stray flyaway hairs?|oily skin shine|skin texture)\b/i.test(s)
  );
  return kept.join(' ').trim();
}

export function formatStyleDNAProse(styleDNA: StyleDNA): string {
  const parts: string[] = [];
  const cleanMedium = styleDNA.medium?.replace(/[,;:\s]+$/, '').trim();
  const cleanPrefix = styleDNA.prefix?.replace(/[,;:\s]+$/, '').trim();
  // If prefix is present and identical to medium, compileModelPrompt emits prefix at P0 so we don't duplicate it here
  if (cleanMedium && cleanMedium !== cleanPrefix && !styleDNA.mediumDerivedFromPrefix) {
    parts.push(cleanMedium);
  }
  if (styleDNA.rendering && styleDNA.rendering.length > 0) parts.push(...styleDNA.rendering);
  if (styleDNA.linework && styleDNA.linework.length > 0) parts.push(...styleDNA.linework);
  if (styleDNA.shading && styleDNA.shading.length > 0) parts.push(...styleDNA.shading);
  if (styleDNA.realism && styleDNA.realism.length > 0) parts.push(...styleDNA.realism);
  if (styleDNA.surface && styleDNA.surface.length > 0) parts.push(...styleDNA.surface);
  if (styleDNA.atmosphere && styleDNA.atmosphere.length > 0) parts.push(...styleDNA.atmosphere);
  if (styleDNA.lightingOverlay?.type) parts.push(styleDNA.lightingOverlay.type);
  if (styleDNA.palette && styleDNA.palette.length > 0) parts.push(`palette of ${styleDNA.palette.join(', ')}`);
  if (styleDNA.texture && styleDNA.texture.length > 0) parts.push(...styleDNA.texture);
  return parts.join(', ');
}

export function formatReferenceDirectives(referencePlan?: ReferencePlan): string[] {
  if (!referencePlan || !referencePlan.references || referencePlan.references.length === 0) {
    return [];
  }

  const hasWireIndices = referencePlan.references.some((ref) => typeof ref.wireIndex === 'number');
  const activeRefs = hasWireIndices
    ? referencePlan.references.filter((ref) => typeof ref.wireIndex === 'number')
    : referencePlan.references;

  return activeRefs.map((ref: ReferenceItem, idx: number) => {
    const num = typeof ref.wireIndex === 'number' ? ref.wireIndex : idx + 1;
    if (ref.role === 'identity' && ref.subject) {
      return `Use reference image ${num} specifically for ${ref.subject}'s facial identity and hair; follow the scene prompt for current pose, outfit, and setting.`;
    }
    if (ref.role === 'clothing' && ref.subject) {
      return `Use reference image ${num} for ${ref.subject}'s clothing details.`;
    }
    if (ref.role === 'style') {
      return `Use reference image ${num} for overall artistic rendering style.`;
    }
    return `Use reference image ${num} as a visual reference.`;
  });
}
