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

/** Krea 2 Turbo serializer: explicit medium first, then flowing subject, setting, composition and lighting. */
export function serializeKrea2Turbo(input: SerializerInput): SerializerResult {
  const { brief, shotSpec, styleDNA, profile, referencePlan, cue } = input;
  const warnings: string[] = [];
  const sections: PromptSection[] = [];
  const subjects = parseSubjectsFromBrief(brief, cue);

  const styleText = formatStyleDNAProse(styleDNA);
  if (styleText) {
    sections.push({
      id: 'medium-first',
      priority: 0,
      required: false,
      compressible: true,
      text: `${styleText}.`
    });
  }

  let subjectText = '';
  if (brief.subjectMode === 'none') {
    subjectText = `A scene showing ${cue?.visualFocus || brief.action || 'the setting'} with no people.`;
  } else if (brief.subjectMode === 'ensemble') {
    const list = subjects.map(s => `${s.name} (${s.appearance}${s.attire ? `, wearing ${s.attire}` : ''})`).join('; ');
    subjectText = `${list}, ${brief.action || 'interacting in the scene'}.`;
  } else {
    const main = subjects[0];
    const attire = main?.attire ? `, wearing ${main.attire}` : '';
    subjectText = `${main?.name || 'The subject'}, ${main?.appearance || 'distinct features'}${attire}, ${main?.action || brief.action || 'in the scene'}.`;
  }
  sections.push({
    id: 'subject-action',
    priority: 0,
    required: true,
    compressible: false,
    text: subjectText
  });

  if (brief.scene) {
    sections.push({
      id: 'setting',
      priority: 1,
      required: false,
      compressible: true,
      text: `Setting: ${brief.scene.trim()}.`
    });
  }

  const cameraText = formatCameraFraming(shotSpec, styleDNA);
  const spatialText = formatSpatialPlacements(shotSpec);
  const framing = [cameraText ? `Composition: ${cameraText}.` : '', spatialText ? `Placement: ${spatialText}.` : ''].filter(Boolean).join(' ');
  if (framing) {
    sections.push({
      id: 'composition',
      priority: 1,
      required: false,
      compressible: true,
      text: framing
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

  const safeArea = formatDialogueSafeArea(shotSpec, brief.subjectMode);
  const refs = formatReferenceDirectives(referencePlan);
  const extras = [...(safeArea ? [safeArea] : []), ...refs];
  if (extras.length > 0) {
    sections.push({
      id: 'references-constraints',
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
