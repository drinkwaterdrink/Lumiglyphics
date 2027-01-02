import { createPromptDocument, type PromptSection } from '../../../shared/prompt-document.js';
import type { SerializerInput, SerializerResult } from './types.js';
import {
  parseSubjectsFromBrief,
  formatCameraFraming,
  formatSceneProse,
  sanitizeQuoteAndUnitNotation,
  formatStyleDNAProse,
  formatDialogueSafeArea,
  formatReferenceDirectives
} from './helpers.js';
import type { VisualBrief } from '../../../shared/image-templates.js';
import type { StyleDNA } from '../../../shared/style-dna.js';
import type { SubjectPlacement } from '../../../shared/image-shot-spec.js';

function resolveKleinPlacement(
  placement: SubjectPlacement | undefined,
  idx: number
): { anchor: string; box: { x_min: number; y_min: number; x_max: number; y_max: number } } {
  const depth = placement?.depth ?? (idx === 0 ? 'foreground' : idx === 1 ? 'midground' : 'background');
  const horiz = placement?.horizontal ?? (idx === 0 ? 'left' : idx === 1 ? 'right' : 'center');
  const xCenterMap: Record<NonNullable<SubjectPlacement['horizontal']>, number> = {
    'far-left': 0.18,
    'left': 0.29,
    'center': 0.50,
    'right': 0.71,
    'far-right': 0.82
  };
  const depthBand: Record<'foreground' | 'midground' | 'background', [number, number, number]> = {
    foreground: [0.16, 0.90, 0.34],
    midground: [0.22, 0.78, 0.26],
    background: [0.14, 0.58, 0.18]
  };
  const [yMin, yMax, width] = depthBand[depth];
  const centerX = xCenterMap[horiz] ?? 0.50;
  const xMin = Number(Math.max(0.04, Math.min(0.96 - width, centerX - width / 2)).toFixed(2));
  const xMax = Number(Math.min(0.96, xMin + width).toFixed(2));
  const horizPhrase = horiz === 'center' ? 'in the center' : `on the ${horiz.replace('-', ' ')}`;
  const baseAnchor = `In the ${depth} ${horizPhrase}`;
  const anchor = placement?.blocking ? `${baseAnchor} (${placement.blocking.replace(/\.+$/, '')})` : baseAnchor;
  return {
    anchor,
    box: { x_min: xMin, y_min: yMin, x_max: xMax, y_max: yMax }
  };
}

/**
 * Checks if the request should follow the photographic or illustration/artwork branch.
 * For real photos, FLUX.3 Klein strictly bans the word "photorealistic" (reserved for CGI).
 */
function isPhotographicMedium(styleDNA?: StyleDNA, brief?: VisualBrief): boolean {
  const text = `${styleDNA?.medium || ''} ${styleDNA?.prefix || ''} ${brief?.scene || ''}`.toLowerCase();
  if (/\b(?:photo|photograph|candid|35mm|film|dslr|smartphone|camera roll|snapshot|raw photo)\b/.test(text)) {
    return true;
  }
  if (/\b(?:illustration|anime|manga|cel[- ]shaded|drawing|digital art|painting|watercolor|gouache|comic)\b/.test(text)) {
    return false;
  }
  return false;
}

/**
 * Extracts optional text in quotes within action or visualFocus for FLUX.3 Klein's typography lock.
 */
function extractQuotedText(text: string): string | null {
  const match = text.match(/['"]([^'"]{1,50})['"]/);
  return match && match[1] ? match[1].trim() : null;
}

/**
 * Resolves BFL's exact opening convention prefix for real photos or physical art mediums.
 */
function resolveKleinMediumPrefix(isPhoto: boolean, styleDNA?: StyleDNA, brief?: VisualBrief, shotSize?: string): string {
  if (isPhoto) {
    const text = `${styleDNA?.prefix || ''} ${brief?.scene || ''}`.toLowerCase();
    if (shotSize === 'close-up' || shotSize === 'macro' || shotSize === 'extreme-close-up') {
      return 'Close-up photograph';
    }
    if (/\b(?:smartphone|candid|phone|snapshot|casual|camera roll)\b/.test(text)) {
      return 'Candid handheld smartphone photograph';
    }
    if (/\b(?:studio|portrait session|backdrop)\b/.test(text)) {
      return 'Studio photograph';
    }
    if (/\b(?:outside|outdoor|nature|street|garden|forest|park|beach|sky|harbor|alley|road)\b/.test(text)) {
      return 'Full-color outdoor photograph';
    }
    if (/\b(?:room|loft|library|indoor|interior|kitchen|bedroom|parlor|cafe|laundromat|hall)\b/.test(text)) {
      return 'Full-color indoor photograph';
    }
    return 'Full-color photograph';
  }

  // Artwork / Illustration medium & physical surface
  const medium = styleDNA?.medium?.trim();
  const prefix = styleDNA?.prefix?.trim();
  if (prefix) {
    return sanitizeQuoteAndUnitNotation(prefix);
  }
  if (medium) {
    if (/\bwatercolor\b/i.test(medium)) return `${medium} on rough cold-press watercolor paper`;
    if (/\bgouache\b/i.test(medium)) return `${medium} on textured cardstock with crisp ink linework`;
    if (/\boil\b/i.test(medium)) return `${medium} on coarse linen canvas`;
    return `${medium} on fine archival paper`;
  }
  return 'Editorial visual novel digital illustration with clean cel-shaded linework';
}

function formatSoloSubjectAction(name: string, rawAction: string): string {
  let cleaned = rawAction.trim().replace(/\.+$/, '').replace(/,\s*$/, '').trim();
  if (!cleaned) return 'is standing poised in the scene';

  const escapedName = name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (escapedName) {
    const leadingNameRe = new RegExp(`^${escapedName}(?:\\s*,\\s*(?:a|an)\\s+[^,]{4,90},)?\\s+`, 'i');
    cleaned = cleaned.replace(leadingNameRe, '').trim();
  }
  cleaned = cleaned.replace(/^(?:is|are)\s+/i, '').replace(/,\s*\./g, '.').trim();
  if (!cleaned) return 'is standing poised in the scene';

  const firstWord = (cleaned.split(/\s+/)[0] || '').toLowerCase();
  const needsCopula =
    /ing$/.test(firstWord) ||
    /^(?:seated|standing|sitting|leaning|dressed|caught|poised|kneeling|crouching|hunched|slumped|perched|tucked|in|at|on|near|beside|by|under|with|against|from)$/.test(firstWord);

  return needsCopula ? `is ${cleaned}` : cleaned;
}

function summarizeBackgroundLocation(cleanScene: string): string {
  const parts = cleanScene
    .split(/,\s*/)
    .map(p => p.trim())
    .filter(p => p && !/^(?:morning|afternoon|evening|night|midnight|dawn|dusk|twilight|rain|raining|heavy rain|snow|snowing|overcast|fog|foggy|clear|sunny|cloudy|storm|stormy)$/i.test(p));
  if (parts.length === 0) return cleanScene.slice(0, 80).trim();
  const chosen: string[] = [];
  let len = 0;
  for (const part of parts.slice(0, 2)) {
    if (chosen.length > 0 && len + part.length + 2 > 80) break;
    chosen.push(part);
    len += part.length + 2;
  }
  return chosen.join(', ');
}

/**
 * Serializes prompts according to Black Forest Labs' official 9B Prompt Upsampler (flux-3-image-klein-pup)
 * training distribution and the 7 Golden Rules for FLUX.3 Image Klein on NanoGPT.
 */
export function serializeFlux3Klein(input: SerializerInput): SerializerResult {
  const { brief, shotSpec, styleDNA, profile, referencePlan, cue } = input;
  const warnings: string[] = [];
  const sections: PromptSection[] = [];
  const parameterHints: Record<string, unknown> = {};

  const subjects = parseSubjectsFromBrief(brief, cue);
  const isPhoto = isPhotographicMedium(styleDNA, brief);
  const cleanScene = formatSceneProse(brief.scene);
  const shotSize = shotSpec?.camera?.shotSize || 'medium';

  // 1. Medium & Style Opening (Rule 1)
  const hasCustomPhotoPrefix = Boolean(
    styleDNA?.prefix?.trim() &&
    /\b(?:photograph|photo|snapshot|camera|smartphone|iphone|lens|shot)\b/i.test(styleDNA.prefix)
  );
  const mediumPrefix = hasCustomPhotoPrefix
    ? sanitizeQuoteAndUnitNotation(styleDNA!.prefix!.trim().replace(/[,;.\s]+$/, ''))
    : resolveKleinMediumPrefix(isPhoto, styleDNA, brief, shotSize);
  const sceneAtmosphere = brief.lighting
    ? sanitizeQuoteAndUnitNotation(brief.lighting).replace(/\.+$/, '')
    : 'natural ambient lighting';

  // 2. Camera Optics & Lighting (Rules 2, 3, & 6) — resolve depth-of-field once
  const styleAndComp = `${styleDNA?.prefix || ''} ${brief.composition || ''}`;
  const isExplicitDeep = shotSpec?.camera?.depthOfField === 'deep' ||
    /\b(?:deep focus|edge-to-edge focus|f\/11|f\/16)\b/i.test(styleAndComp);
  const isShallow = !isExplicitDeep && (
    shotSpec?.camera?.depthOfField === 'shallow' ||
    /\b(?:shallow|bokeh|f\/1\.4|portrait lens)\b/i.test(styleAndComp)
  );
  const isSelective = !isExplicitDeep && !isShallow && (
    shotSpec?.camera?.depthOfField === 'moderate' ||
    shotSpec?.camera?.depthOfField === 'selective' ||
    shotSpec?.camera?.angle === 'over-the-shoulder'
  );
  const opticsText = isShallow
    ? 'Shallow depth of field, shot at f/1.4, background rendered as soft circular bokeh shapes and color silhouettes'
    : isSelective
      ? 'Selective focus on the focal subject with natural depth falloff across foreground and background planes'
      : 'Deep edge-to-edge focus across all depth planes from foreground to background';

  const hasSubjects = brief.subjectMode !== 'none' && subjects.length > 0;
  const realismGrounding = isPhoto
    ? (hasSubjects
        ? 'Subtle fabric creases, natural skin texture, and fine surface reflections.'
        : 'Subtle architectural textures, weathered materials, and fine surface reflections.')
    : 'Rich volumetric shading and authentic textural contrast.';

  const sceneLead = mediumPrefix ? `${mediumPrefix}, set in ${cleanScene || 'the scene'}` : `Set in ${cleanScene || 'the scene'}`;
  const openingClause = `${sceneLead}. Illuminated by ${sceneAtmosphere}. ${opticsText}. ${realismGrounding}`.replace(/\s+/g, ' ').replace(/,\s*\./g, '.').trim();

  sections.push({
    id: 'medium-optics-opening',
    priority: 1,
    required: true,
    compressible: true,
    text: openingClause
  });

  // 3. Main Subject(s) with 6-Part Observable Profile (Rules 4 & 5) and NanoGPT Layout Boxes
  const layoutBoxes: Array<{
    label: string;
    description: string;
    box: { x_min: number; y_min: number; x_max: number; y_max: number };
  }> = [];

  if (brief.subjectMode === 'none' || subjects.length === 0) {
    const focus = cue?.visualFocus || (brief.action ? sanitizeQuoteAndUnitNotation(brief.action) : 'an open architectural setting');
    sections.push({
      id: 'subject-action',
      priority: 0,
      required: true,
      compressible: false,
      text: `An empty scene with no people present, centering on ${focus}.`
    });
  } else if (subjects.length === 1) {
    const s = subjects[0]!;
    const label = `subject_${s.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
    const attireStr = s.attire ? `, wearing ${s.attire}` : '';
    const actionStr = s.action || (brief.action ? sanitizeQuoteAndUnitNotation(brief.action) : 'standing poised in the scene');

    // 0.0 - 1.0 decimal fraction coordinates for NanoGPT
    const placement0 = shotSpec.composition.subjectPlacements?.[0];
    const resolved0 = placement0 ? resolveKleinPlacement(placement0, 0) : undefined;
    const rawBox = resolved0?.box ?? { x_min: 0.25, y_min: 0.15, x_max: 0.75, y_max: 0.90 };
    const singleBox = {
      ...rawBox,
      y_max: shotSpec.safeArea ? Math.min(rawBox.y_max, 0.78) : rawBox.y_max
    };
    layoutBoxes.push({
      label,
      description: `${s.name}: ${s.appearance}${attireStr}`,
      box: singleBox
    });

    const subjectAnchor = resolved0?.anchor ?? 'In the center foreground';
    const stagingSuffix = shotSpec.composition.stagingNote ? ` ${sanitizeQuoteAndUnitNotation(shotSpec.composition.stagingNote.trim().replace(/\.+$/, ''))}.` : '';
    const formattedAction = formatSoloSubjectAction(s.name, actionStr);
    const subjectClause = `${subjectAnchor}, <${label}> ${s.name} (${s.appearance}${attireStr}) ${formattedAction}.${stagingSuffix}`.replace(/\s+/g, ' ').replace(/,\s*\./g, '.').trim();

    sections.push({
      id: 'subject-action',
      priority: 0,
      required: true,
      compressible: false,
      text: subjectClause
    });
  } else {
    // 3+N Spatial Frustum & Dorsal OTS Conditioning: keep 1-3 primary boxed subjects, group extras in background
    const placements = shotSpec.composition.subjectPlacements || [];
    const hasDirectedPlacements = placements.length >= 2;
    const isOts = shotSpec.camera.angle === 'over-the-shoulder';
    const primarySubjects = subjects.slice(0, 3);
    const focalIndex = shoulderFocalIndex(primarySubjects, shotSpec.camera.focusTarget);
    const charWidth = Number((0.85 / Math.min(primarySubjects.length, 3)).toFixed(2));
    const ensembleClauses: string[] = [];

    primarySubjects.forEach((s, i) => {
      const slug = s.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || `subject_${i + 1}`;
      const label = `character_${slug}`;
      const attireStr = s.attire ? `, wearing ${s.attire}` : '';
      const otsRole = isOts && i === 1 - focalIndex
        ? (isExplicitDeep
            ? '; in foreground frame edge, dorsal over-the-shoulder silhouette'
            : '; in out-of-focus foreground frame edge, dorsal over-the-shoulder silhouette')
        : isOts && i === focalIndex
          ? '; tack-sharp midground focal subject facing camera'
          : '';

      if (hasDirectedPlacements) {
        const matchedPlacement = placements.find(p => p.subject.trim().toLowerCase() === s.name.trim().toLowerCase()) ?? placements[i];
        const resolved = resolveKleinPlacement(matchedPlacement, i);
        const clampedBox = shotSpec.safeArea
          ? { ...resolved.box, y_max: Math.min(resolved.box.y_max, 0.78) }
          : resolved.box;
        layoutBoxes.push({
          label,
          description: `${s.name}: ${s.appearance}${attireStr}`,
          box: clampedBox
        });
        ensembleClauses.push(`${resolved.anchor}, <${label}> ${s.name} (${s.appearance}${attireStr}${otsRole})`);
      } else {
        const xMin = Number((0.08 + i * charWidth).toFixed(2));
        const xMax = Number(Math.min(0.95, xMin + charWidth - 0.04).toFixed(2));
        const anchor = i === 0
          ? 'Frame-left in the foreground'
          : i === 1
            ? 'Frame-right in the foreground'
            : 'In the center midground';

        layoutBoxes.push({
          label,
          description: `${s.name}: ${s.appearance}${attireStr}`,
          box: { x_min: xMin, y_min: 0.18, x_max: xMax, y_max: shotSpec.safeArea ? 0.78 : 0.90 }
        });

        ensembleClauses.push(`${anchor}, <${label}> ${s.name} (${s.appearance}${attireStr}${otsRole})`);
      }
    });

    if (subjects.length > 3) {
      const backgroundNames = subjects.slice(3).map(s => `${s.name} (${s.appearance}${s.attire ? `, wearing ${s.attire}` : ''})`).join('; ');
      ensembleClauses.push(`Background group further back in the scene: ${backgroundNames}`);
    }

    const actionText = brief.action ? ` ${sanitizeQuoteAndUnitNotation(brief.action.trim().replace(/\.+$/, ''))}.` : '.';
    const stagingText = shotSpec.composition.stagingNote ? ` ${shotSpec.composition.stagingNote.trim().replace(/\.+$/, '')}.` : '';
    const ensembleText = `${ensembleClauses.join('; ')}${actionText}${stagingText}`.replace(/\s+/g, ' ').replace(/,\s*\./g, '.');

    sections.push({
      id: 'ensemble-subjects',
      priority: 0,
      required: true,
      compressible: false,
      text: ensembleText
    });
  }

  // 4. Supporting Props & Typography Lock (Rule 8)
  const quoted = extractQuotedText(`${brief.action} ${cue?.visualFocus || ''}`);
  if (quoted) {
    const typographyLabel = 'scene_typography';
    layoutBoxes.push({
      label: typographyLabel,
      description: `Typography reading "${quoted}"`,
      box: { x_min: 0.20, y_min: 0.08, x_max: 0.80, y_max: 0.25 }
    });

    sections.push({
      id: 'typography-lock',
      priority: 1,
      required: false,
      compressible: true,
      text: `Above, <${typographyLabel}> displays clean legible lettering that reads exactly "${quoted}", the only text in the scene.`
    });
  }

  // 4b. Camera & Framing (P1)
  const cameraText = formatCameraFraming(shotSpec, styleDNA, { omitDepthOfField: true });
  if (cameraText) {
    sections.push({
      id: 'camera-framing',
      priority: 1,
      required: false,
      compressible: true,
      text: `Shot composition: ${cameraText}.`
    });
  }

  // 4c. Visual Treatment & Style DNA (P1/P2)
  const rawStyleText = formatStyleDNAProse(styleDNA);
  if (rawStyleText) {
    const styleText = isPhoto ? rawStyleText.replace(/\bphotorealistic\b/gi, 'lifelike natural') : rawStyleText;
    sections.push({
      id: 'visual-style',
      priority: styleDNA.preserve ? 1 : 2,
      required: false,
      compressible: !styleDNA.preserve,
      text: `Visual treatment: ${styleText}.`
    });
  }

  // 5. 1/6th Background Rule (Rule 4)
  if (cleanScene) {
    const conciseBg = summarizeBackgroundLocation(cleanScene);
    const backgroundDesc = `In the background, ${conciseBg} forms silhouettes and environmental shapes against ambient atmospheric light gradients.`
      .replace(/\s+/g, ' ')
      .replace(/,\s*\./g, '.');

    sections.push({
      id: 'background-sixth',
      priority: 1,
      required: false,
      compressible: true,
      text: backgroundDesc
    });
  }

  // 6. Dialogue Safe Area & Multi-Reference Directives (P2)
  const constraints: string[] = [];
  const safeAreaText = formatDialogueSafeArea(shotSpec, brief.subjectMode);
  if (safeAreaText) {
    constraints.push(safeAreaText);
  }

  const refDirectives = formatReferenceDirectives(referencePlan);
  if (refDirectives.length > 0) {
    constraints.push(...refDirectives);
  }

  if (constraints.length > 0) {
    sections.push({
      id: 'constraints',
      priority: 2,
      required: false,
      compressible: true,
      text: constraints.join(' ')
    });
  }

  // Populate NanoGPT layout_boxes if layoutBoxes feature is enabled or parameter hint requested
  if (layoutBoxes.length > 0) {
    parameterHints['layout_boxes'] = layoutBoxes;
  }

  const prompt = sections
    .map(s => s.text.trim())
    .filter(Boolean)
    .join(' ')
    .replace(/,\s*\./g, '.')
    .replace(/\.\s*\./g, '.');

  if (prompt.length < 250 && input.complexity !== 'simple') {
    warnings.push('FLUX.3 Klein prompt is short for the scene complexity; Klein produces best results with 140–250 word File-Level captions.');
  }

  const document = createPromptDocument(
    profile.dialect,
    sections,
    [],
    Object.keys(parameterHints).length > 0 ? parameterHints : undefined,
    warnings
  );

  return {
    document,
    emittedStylePrefix: hasCustomPhotoPrefix || (!isPhoto && Boolean(styleDNA?.prefix?.trim())),
    prompt,
    negativePrompt: undefined,
    parameterHints: Object.keys(parameterHints).length > 0 ? parameterHints : undefined,
    warnings
  };
}

export function shoulderFocalIndex(subjects: readonly {name:string}[], focus?:string): 0|1 {
  return focus && subjects[0]?.name.trim().toLowerCase() === focus.trim().toLowerCase() ? 0 : 1;
}
