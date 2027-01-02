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

const BUZZWORD_RE = /\b(?:photorealistic|hyperrealistic|ultra[- ]?detailed|8k|4k|masterpiece|best quality)\b,?\s*/gi;

function sanitizeMuseText(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .replace(BUZZWORD_RE, '')
    .replace(/\bnude\b/gi, 'warm beige')
    .replace(/\bsheer\b/gi, 'translucent gauzy')
    .replace(/,\s*,+/g, ',')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .replace(/,\s*$/g, '')
    .trim();
}

function ensureSentence(text: string): string {
  const cleaned = sanitizeMuseText(text);
  if (!cleaned) return '';
  return /[.!?"]$/.test(cleaned) ? cleaned : `${cleaned}.`;
}

function formatMuseReferences(referencePlan: SerializerInput['referencePlan']): string {
  const items = referencePlan?.references?.slice(0, 10) ?? [];
  if (items.length === 0) {
    return sanitizeMuseText(formatReferenceDirectives(referencePlan).join(' '));
  }
  const assignments = items.map((item, idx) => {
    const tag = `@Image${item.wireIndex ?? idx + 1}`;
    const subjectOrLabel = item.subject || item.label;
    const label = subjectOrLabel ? ` (${sanitizeMuseText(subjectOrLabel)})` : '';
    switch (item.role) {
      case 'identity':
        return `the person${label} from ${tag}`;
      case 'clothing':
        return `the outfit${label} from ${tag}`;
      case 'style':
        return `the style${label} from ${tag}`;
      case 'background':
      case 'composition':
        return `the setting${label} from ${tag}`;
      default:
        return `the reference${label} from ${tag}`;
    }
  });
  return `Use ${assignments.join(', ')}, matching shared scene lighting and color temperature across skin, fabric, and surroundings.`;
}

/**
 * Meta Muse Image 2 native 5-part connected-paragraph serializer.
 * Follows the official 5-part scaffold (shot/medium, subject & action, setting & layout,
 * lighting consequences, @Image1-@Image10 references & typography lock) with positive-only framing.
 */
export function serializeMuse(input: SerializerInput): SerializerResult {
  const { brief, shotSpec, styleDNA, profile, referencePlan, cue } = input;
  const warnings: string[] = [];
  const sections: PromptSection[] = [];
  const subjects = parseSubjectsFromBrief(brief, cue);

  // 1. Shot & Medium
  const styleText = sanitizeMuseText(formatStyleDNAProse(styleDNA));
  const cameraText = sanitizeMuseText(formatCameraFraming(shotSpec, styleDNA));
  const shotLead = [styleText, cameraText].filter(Boolean).join(', ');
  if (shotLead) {
    sections.push({
      id: 'brief-header',
      priority: 1,
      required: false,
      compressible: true,
      text: ensureSentence(shotLead)
    });
  }

  // 2. Subject & Single Clear Action
  let subjectText = '';
  if (brief.subjectMode === 'none') {
    subjectText = `Show ${cue?.visualFocus || brief.action || 'the setting'} clearly, with the space completely empty of people.`;
  } else if (brief.subjectMode === 'ensemble') {
    const list = subjects
      .map(s => {
        const parts = [s.name, s.appearance, s.attire ? `wearing ${s.attire}` : ''].filter(Boolean);
        return parts.join(', ');
      })
      .join('; ');
    subjectText = `Feature ${list} together, ${brief.action || 'interacting naturally in the scene'}.`;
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
    text: ensureSentence(subjectText)
  });

  // 3. Grounded Setting & Spatial Layout
  const spatialText = formatSpatialPlacements(shotSpec);
  const envParts = [brief.scene ? brief.scene.trim() : '', spatialText].filter(Boolean).map(ensureSentence);
  if (envParts.length > 0) {
    sections.push({
      id: 'environment-layout',
      priority: 1,
      required: false,
      compressible: true,
      text: envParts.join(' ')
    });
  }

  // 4. Lighting & Exposure Consequences
  if (brief.lighting) {
    sections.push({
      id: 'lighting',
      priority: 1,
      required: false,
      compressible: true,
      text: ensureSentence(brief.lighting)
    });
  }

  // 5. References (@Image1-@Image10), Safe Area & Typography Lock
  const refsText = formatMuseReferences(referencePlan);
  const safeArea = sanitizeMuseText(formatDialogueSafeArea(shotSpec, brief.subjectMode));
  const combinedSource = [cue?.visualFocus, brief.action, brief.scene].filter(Boolean).join(' ');
  const hasExplicitQuotedText = /"[^"\n]{1,120}"/.test(combinedSource);
  const typographyLock = hasExplicitQuotedText
    ? 'The quoted text is the only text; no other lettering.'
    : 'No lettering.';

  const finishParts = [refsText, safeArea ? ensureSentence(safeArea) : '', typographyLock].filter(Boolean);
  sections.push({
    id: 'constraints',
    priority: 2,
    required: false,
    compressible: true,
    text: finishParts.join(' ')
  });

  const prompt = sections.map(s => s.text.trim()).filter(Boolean).join(' ');
  const document = createPromptDocument(profile.dialect, sections, [], undefined, warnings);
  return { document, prompt, negativePrompt: undefined, warnings };
}
