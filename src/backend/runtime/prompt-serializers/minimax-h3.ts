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

/** MiniMax-H3 director-blueprint serializer: global scene -> spatial layout -> subjects -> camera & lighting. */
export function serializeMinimaxH3(input: SerializerInput): SerializerResult {
  const { brief, shotSpec, styleDNA, profile, referencePlan, cue } = input;
  const warnings: string[] = [];
  const sections: PromptSection[] = [];
  const subjects = parseSubjectsFromBrief(brief, cue);

  const styleText = formatStyleDNAProse(styleDNA);
  const globalScene = [brief.scene?.trim(), styleText].filter(Boolean).join('. ');
  if (globalScene) {
    sections.push({
      id: 'global-scene',
      priority: 1,
      required: false,
      compressible: true,
      text: `Scene blueprint: ${globalScene}.`
    });
  }

  const spatialText = formatSpatialPlacements(shotSpec);
  if (spatialText) {
    sections.push({
      id: 'spatial-layout',
      priority: 0,
      required: false,
      compressible: true,
      text: `Spatial positions: ${spatialText}.`
    });
  }

  let subjectText = '';
  if (brief.subjectMode === 'none') {
    subjectText = `Focal element: ${cue?.visualFocus || brief.action || 'environment details'}, no characters in frame.`;
  } else if (brief.subjectMode === 'ensemble') {
    const list = subjects.map(s => `${s.name} (${s.appearance}${s.attire ? `, wearing ${s.attire}` : ''})`).join('; ');
    subjectText = `Subjects: ${list}. Action: ${brief.action || 'standing together'}.`;
  } else {
    const main = subjects[0];
    const attire = main?.attire ? `, wearing ${main.attire}` : '';
    subjectText = `Subject: ${main?.name || 'Character'} (${main?.appearance || 'distinct features'}${attire}), ${main?.action || brief.action || 'in the scene'}.`;
  }
  sections.push({
    id: 'subject-elements',
    priority: 0,
    required: true,
    compressible: false,
    text: subjectText
  });

  const cameraText = formatCameraFraming(shotSpec, styleDNA);
  const tech = [cameraText ? `Camera: ${cameraText}.` : '', brief.lighting ? `Lighting: ${brief.lighting.trim()}.` : ''].filter(Boolean).join(' ');
  if (tech) {
    sections.push({
      id: 'camera-lighting',
      priority: 1,
      required: false,
      compressible: true,
      text: tech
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
