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

/** Recraft V4 / V4.1 architectural design brief serializer (up to 10,000 chars, positive-only). */
export function serializeRecraftV4(input: SerializerInput): SerializerResult {
  const { brief, shotSpec, styleDNA, profile, referencePlan, cue } = input;
  const warnings: string[] = [];
  const sections: PromptSection[] = [];
  const subjects = parseSubjectsFromBrief(brief, cue);

  const styleText = formatStyleDNAProse(styleDNA);
  if (styleText) {
    sections.push({
      id: 'format-style',
      priority: 0,
      required: false,
      compressible: true,
      text: `Medium & style: ${styleText}.`
    });
  }

  let subjectText = '';
  if (brief.subjectMode === 'none') {
    subjectText = `Primary focus: ${cue?.visualFocus || brief.action || 'the scene'}, no people visible.`;
  } else if (brief.subjectMode === 'ensemble') {
    const list = subjects.map(s => `${s.name} (${s.appearance}${s.attire ? `, wearing ${s.attire}` : ''})`).join('; ');
    subjectText = `Primary subjects: ${list}. Action: ${brief.action || 'together in the scene'}.`;
  } else {
    const main = subjects[0];
    const attire = main?.attire ? `, wearing ${main.attire}` : '';
    subjectText = `Primary subject: ${main?.name || 'Character'} (${main?.appearance || 'distinct visual features'}${attire}), ${main?.action || brief.action || 'present in the scene'}.`;
  }
  sections.push({
    id: 'subject-hierarchy',
    priority: 0,
    required: true,
    compressible: false,
    text: subjectText
  });

  const spatialText = formatSpatialPlacements(shotSpec);
  const cameraText = formatCameraFraming(shotSpec, styleDNA);
  const composition = [spatialText ? `Spatial placement: ${spatialText}.` : '', cameraText ? `Composition: ${cameraText}.` : ''].filter(Boolean).join(' ');
  if (composition) {
    sections.push({
      id: 'hierarchy-layout',
      priority: 1,
      required: false,
      compressible: true,
      text: composition
    });
  }

  if (brief.scene) {
    sections.push({
      id: 'environment',
      priority: 1,
      required: false,
      compressible: true,
      text: `Environment: ${brief.scene.trim()}.`
    });
  }

  if (brief.lighting) {
    sections.push({
      id: 'lighting-materials',
      priority: 1,
      required: false,
      compressible: true,
      text: `Lighting & palette: ${brief.lighting.trim()}.`
    });
  }

  const safeArea = formatDialogueSafeArea(shotSpec);
  const refs = formatReferenceDirectives(referencePlan);
  const extras = [...(safeArea ? [safeArea] : []), ...refs];
  if (extras.length > 0) {
    sections.push({
      id: 'constraints',
      priority: 2,
      required: false,
      compressible: true,
      text: extras.join(' ')
    });
  }

  const prompt = sections.map(s => s.text.trim()).filter(Boolean).join(' ');
  const document = createPromptDocument(profile.dialect, sections, [], undefined, warnings);
  return { document, prompt, negativePrompt: undefined, warnings };
}
