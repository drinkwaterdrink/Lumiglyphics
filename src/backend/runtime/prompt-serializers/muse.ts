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

/** Meta Muse agentic creative-brief serializer (positive-only, natural-language production brief). */
export function serializeMuse(input: SerializerInput): SerializerResult {
  const { brief, shotSpec, styleDNA, profile, referencePlan, cue } = input;
  const warnings: string[] = [];
  const sections: PromptSection[] = [];
  const subjects = parseSubjectsFromBrief(brief, cue);

  const styleText = formatStyleDNAProse(styleDNA);
  const cameraText = formatCameraFraming(shotSpec, styleDNA);
  const briefHead = [styleText ? `Medium: ${styleText}.` : '', cameraText ? `Framing: ${cameraText}.` : ''].filter(Boolean).join(' ');
  if (briefHead) {
    sections.push({
      id: 'brief-header',
      priority: 1,
      required: false,
      compressible: true,
      text: briefHead
    });
  }

  let subjectText = '';
  if (brief.subjectMode === 'none') {
    subjectText = `Show ${cue?.visualFocus || brief.action || 'the setting'} clearly, with no people in the frame.`;
  } else if (brief.subjectMode === 'ensemble') {
    const list = subjects.map(s => `${s.name} (${s.appearance}${s.attire ? `, wearing ${s.attire}` : ''})`).join('; ');
    subjectText = `Feature ${list} together: ${brief.action || 'conversing in the scene'}.`;
  } else {
    const main = subjects[0];
    const attire = main?.attire ? `, wearing ${main.attire}` : '';
    subjectText = `Feature ${main?.name || 'the character'}, ${main?.appearance || 'distinct features'}${attire}, ${main?.action || brief.action || 'in the scene'}.`;
  }
  sections.push({
    id: 'subject-action',
    priority: 0,
    required: true,
    compressible: false,
    text: subjectText
  });

  const spatialText = formatSpatialPlacements(shotSpec);
  const environment = [brief.scene ? `Environment: ${brief.scene.trim()}.` : '', spatialText ? `Layout: ${spatialText}.` : ''].filter(Boolean).join(' ');
  if (environment) {
    sections.push({
      id: 'environment-layout',
      priority: 1,
      required: false,
      compressible: true,
      text: environment
    });
  }

  if (brief.lighting) {
    sections.push({
      id: 'lighting',
      priority: 1,
      required: false,
      compressible: true,
      text: `Lighting & mood: ${brief.lighting.trim()}.`
    });
  }

  const safeArea = formatDialogueSafeArea(shotSpec, brief.subjectMode);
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
