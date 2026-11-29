import { createPromptDocument, type PromptSection } from '../../../shared/prompt-document.js';
import type { SerializerInput, SerializerResult } from './types.js';
import {
  parseSubjectsFromBrief,
  formatCameraFraming,
  formatSpatialPlacements,
  formatDialogueSafeArea,
  formatStyleDNAProse,
  formatSceneProse,
  formatReferenceDirectives
} from './helpers.js';

/** Recraft V4 / V4.1 architectural design brief serializer (positive-only, front-loaded layout & cast). */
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

  const spatialText = formatSpatialPlacements(shotSpec);
  const cameraText = formatCameraFraming(shotSpec, styleDNA);
  const safeArea = formatDialogueSafeArea(shotSpec, brief.subjectMode);
  const framingParts = [
    cameraText ? `Composition: ${cameraText}.` : '',
    safeArea ?? '',
    spatialText ? `Spatial placement: ${spatialText}.` : ''
  ].filter(Boolean);
  if (framingParts.length > 0) {
    sections.push({
      id: 'hierarchy-layout',
      priority: 1,
      required: false,
      compressible: true,
      text: framingParts.join(' ')
    });
  }

  let subjectText = '';
  if (brief.subjectMode === 'none') {
    subjectText = `Primary focus: ${cue?.visualFocus || brief.action || 'the scene'}, an empty, unoccupied setting.`;
  } else if (brief.subjectMode === 'ensemble') {
    const countLabel = subjects.length === 2 ? 'two' : String(subjects.length);
    const list = subjects.map(s => `— ${s.name}: ${s.appearance}${s.attire ? `, wearing ${s.attire}` : ''}`).join(' ');
    subjectText = `Include exactly ${countLabel} characters: ${list}. Action: ${brief.action || 'together in the scene'}.`;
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

  if (brief.scene) {
    const cleanScene = formatSceneProse(brief.scene);
    if (cleanScene) {
      sections.push({
        id: 'environment',
        priority: 1,
        required: false,
        compressible: true,
        text: `Environment: ${cleanScene}.`
      });
    }
  }

  if (brief.lighting) {
    sections.push({
      id: 'lighting-materials',
      priority: 1,
      required: false,
      compressible: true,
      text: `Lighting & palette: ${brief.lighting.trim().replace(/\.+$/, '')}.`
    });
  }

  const refs = formatReferenceDirectives(referencePlan);
  if (refs.length > 0) {
    sections.push({
      id: 'constraints',
      priority: 2,
      required: false,
      compressible: true,
      text: refs.join(' ')
    });
  }

  const prompt = sections.map(s => s.text.trim()).filter(Boolean).join(' ').replace(/\.\.+/g, '.');
  const document = createPromptDocument(profile.dialect, sections, [], undefined, warnings);
  return { document, prompt, negativePrompt: undefined, warnings };
}
