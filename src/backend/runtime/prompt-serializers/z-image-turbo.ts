import { createPromptDocument, type PromptSection } from '../../../shared/prompt-document.js';
import type { SerializerInput, SerializerResult } from './types.js';
import {
  parseSubjectsFromBrief,
  formatCameraFraming,
  formatSpatialPlacements,
  formatDialogueSafeArea,
  formatStyleDNAProse,
  formatReferenceDirectives
} from './helpers.js';

/** Z-Image Turbo (S3-DiT) serializer: framing first, rich subject & materials, lighting, positive constraints only. */
export function serializeZImageTurbo(input: SerializerInput): SerializerResult {
  const { brief, shotSpec, styleDNA, profile, referencePlan, cue } = input;
  const warnings: string[] = [];
  const sections: PromptSection[] = [];
  const subjects = parseSubjectsFromBrief(brief, cue);

  const cameraText = formatCameraFraming(shotSpec, styleDNA);
  if (cameraText) {
    sections.push({
      id: 'shot-framing',
      priority: 1,
      required: false,
      compressible: true,
      text: `${cameraText}.`
    });
  }

  let subjectText = '';
  if (brief.subjectMode === 'none') {
    subjectText = `A detailed view of ${cue?.visualFocus || brief.action || 'the scene'}, an empty, unoccupied architectural setting.`;
  } else if (brief.subjectMode === 'ensemble') {
    const list = subjects.map(s => `${s.name} (${s.appearance}${s.attire ? `, wearing ${s.attire}` : ''})`).join('; ');
    subjectText = `${list}, ${brief.action || 'together in the scene'}.`;
  } else {
    const main = subjects[0];
    const attire = main?.attire ? `, wearing ${main.attire}` : '';
    subjectText = `${main?.name || 'Subject'} (${main?.appearance || 'distinct features'}${attire}), ${main?.action || brief.action || 'in the scene'}.`;
  }
  sections.push({
    id: 'subject-appearance',
    priority: 0,
    required: true,
    compressible: false,
    text: subjectText
  });

  const spatialText = formatSpatialPlacements(shotSpec);
  const envParts = [brief.scene?.trim(), spatialText].filter(Boolean).join('. ');
  if (envParts) {
    sections.push({
      id: 'environment',
      priority: 1,
      required: false,
      compressible: true,
      text: `${envParts}.`
    });
  }

  if (brief.lighting) {
    sections.push({
      id: 'lighting',
      priority: 1,
      required: false,
      compressible: true,
      text: `Lighting: ${brief.lighting.trim()}.`
    });
  }

  const styleText = formatStyleDNAProse(styleDNA);
  if (styleText) {
    sections.push({
      id: 'medium-style',
      priority: 2,
      required: false,
      compressible: true,
      text: `Style: ${styleText}.`
    });
  }

  const safeArea = formatDialogueSafeArea(shotSpec, brief.subjectMode);
  const refs = formatReferenceDirectives(referencePlan);
  const extras = [...(safeArea ? [safeArea] : []), ...refs, 'Clean, sharp, unblemished frame.'];
  sections.push({
    id: 'positive-constraints',
    priority: 2,
    required: false,
    compressible: true,
    text: extras.join(' ')
  });

  const prompt = sections.map(s => s.text.trim()).filter(Boolean).join(' ');
  const document = createPromptDocument(profile.dialect, sections, [], undefined, warnings);
  return { document, prompt, negativePrompt: undefined, warnings };
}
