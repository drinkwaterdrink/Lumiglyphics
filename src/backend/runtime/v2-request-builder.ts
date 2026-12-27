import type {VisualNovelConfig} from '../../config.js';
import type {VisualCue} from '../../shared/contracts.js';
import type {VisualBrief,ImagePromptMetadata} from '../../shared/image-templates.js';
import type {ImagePromptProfileV2} from '../../shared/image-prompt-profile-v2.js';
import {resolveStyleDNA,type StyleDNA} from '../../shared/style-dna.js';
import {ImageShotSpecSchema,type ImageShotSpec} from '../../shared/image-shot-spec.js';
import {resolveImageOutputPlan} from './image-output-plan.js';
import {resolveShotSpec,type ShotDirectorInput} from './shot-director.js';
import {createReferencePlan, resolveReferencePlan} from './reference-plan.js';
import {compileModelPrompt} from './model-prompt-compiler.js';
import type {ImageGenerationRequest,RebuildOptions} from './image-review.js';
import type {StoredPortrait} from './storage.js';
import type {CharacterDNA, CharacterDNALibrary} from '../../shared/character-dna.js';

import {shoulderFocalIndex} from './prompt-serializers/flux3-klein.js';

// Keep the full source brief for later camera changes. Only the current payload
// and its approval checks should see the reduced set of visible facts.
function shoulderBrief(brief: VisualBrief, shot: ImageShotSpec): VisualBrief {
 const cast = brief.ensembleCast;
 if (brief.subjectMode !== 'ensemble' || !cast || cast.length < 2 || shot.camera.angle !== 'over-the-shoulder') return brief;
 const focal = shoulderFocalIndex(cast, shot.camera.focusTarget);
 const ensembleCast = cast.map((member, index) => {
  if (index !== 1 - focal) return member;
  const appearance = member.appearance.split(/[,;\n]+/).map(part => part.trim()).filter(part =>
   !/\b(?:eyes?|eyebrows?|eyelashes|lips?|nose|cheeks?|freckles|smile|mouth|face|facial)\b/i.test(part) ||
   /\b(?:hair|braids?|curls?|skin|fur|horns?|ears?|wings?|neck|shoulders?|hood|coat|scales|feathers)\b/i.test(part)
  ).join(', ');
  return {...member, appearance: appearance || member.attire || ''};
 });
 for (const placement of shot.composition.subjectPlacements ?? []) {
  const index = cast.findIndex(member => member.name === placement.subject);
  if (index !== 0 && index !== 1) continue;
  placement.depth = index === focal ? 'midground' : 'foreground';
  placement.scale = index === focal ? 'medium' : 'large';
 }
 const subjects = ensembleCast.map(m => m.name + ': ' + m.appearance +
  (m.attire && m.attire !== m.appearance ? '; wearing ' + m.attire : '')).join('\n');
 return {...brief, subjects, ensembleCast};
}

export interface V2ImageRequestInput {
 config:VisualNovelConfig;
 cue:VisualCue;
 brief:VisualBrief;
 request:ImageGenerationRequest;
 profile:ImagePromptProfileV2;
 metadata?:ImagePromptMetadata|undefined;
 /** Intentionally explicit: initial selection and template/style rebuild have different precedence. */
 styleId:string|null|undefined;
 portraits?:Record<string,StoredPortrait|undefined>|undefined;
 characterDNALibrary?:CharacterDNALibrary|Record<string,CharacterDNA>|undefined;
 planParameters?:Record<string,unknown>|undefined;
 previousShotRevision?:number|undefined;
 /** Caller-owned snapshot for this exact picture, never selected by completion order. */
 previousShot?:{cue:VisualCue;shotSpec:ImageShotSpec;styleDNA:StyleDNA}|undefined;
 /** Earlier beat snapshot in the same scene for cross-beat camera choreography continuity. */
 previousSceneShot?:{cue:VisualCue;shotSpec:ImageShotSpec;styleDNA:StyleDNA}|undefined;
 shotTransitionMode?:'same-picture'|'cross-beat'|'reframe'|undefined;
 rebuild?:RebuildOptions|undefined;
 shadow:Pick<ImageGenerationRequest,'prompt'|'negativePrompt'>;
 referenceSummary:string;
}

function manualCameraOverrides(camera:RebuildOptions['manualCamera']):ShotDirectorInput['manualOverrides'] {
 if(!camera)return undefined;
 type Overrides=NonNullable<ShotDirectorInput['manualOverrides']>;
 const focalPoint=camera.focalPoint&&Number.isFinite(camera.focalPoint.x)&&Number.isFinite(camera.focalPoint.y)
  ?{x:Math.max(0,Math.min(100,Math.round(camera.focalPoint.x))),y:Math.max(0,Math.min(100,Math.round(camera.focalPoint.y)))}
  :undefined;
 return {
  ...(camera.shotSize?{shotSize:camera.shotSize as NonNullable<Overrides['shotSize']>}:{}),
  ...(camera.angle?{angle:camera.angle as NonNullable<Overrides['angle']>}:{}),
  ...(camera.lensFeel?{lens:camera.lensFeel as NonNullable<Overrides['lens']>}:{}),
  ...(camera.composition?{mode:camera.composition as NonNullable<Overrides['mode']>}:{}),
  ...(camera.depth?{depthOfField:camera.depth as NonNullable<Overrides['depthOfField']>}:{}),
  ...(camera.dialogueSafeArea==='always'?{safeArea:{edge:'bottom',fraction:0.25,reason:'dialogue-overlay'}}:{}),
  ...(focalPoint?{focalPoint}:{})
 };
}

/** Pure V2 assembly. Profile lookup, source ownership, review and dispatch stay with the caller. */
export function buildV2ImageRequest(input:V2ImageRequestInput):{request:ImageGenerationRequest;metadata:ImagePromptMetadata|undefined;referencePlan?:ReturnType<typeof resolveReferencePlan>} {
 const {config,profile,rebuild}=input;
 const cue=input.brief.ensembleCast ? {...input.cue,ensembleSubjects:input.brief.ensembleCast} : input.cue;
 const request={...input.request,parameters:{...input.request.parameters}};
 const metadata=input.metadata?structuredClone(input.metadata):undefined;
 const cfgRatio = config.imageOutputAspectRatio !== 'default' && config.imageOutputAspectRatio !== 'smart' ? config.imageOutputAspectRatio : undefined;
 const tplAspect = cue.imageTemplate?.outputAspectRatio as string | undefined;
 const tplRatio = tplAspect && tplAspect !== 'default' && tplAspect !== 'smart' ? tplAspect : undefined;
 const effectiveRatio = rebuild?.aspectRatio ?? cue.preferredAspectRatio ?? cfgRatio ?? tplRatio ?? (config.imageOutputAspectRatio === 'smart' && input.request.outputPlan?.actualRatio && input.request.outputPlan.actualRatio !== 'smart' ? input.request.outputPlan.actualRatio : undefined);
 const resolvedPlan = resolveImageOutputPlan({capabilities:profile.outputCapabilities,parameters:input.planParameters??request.parameters,requestedRatio:effectiveRatio,resolutionPreference:config.imageResolutionPreference,source:profile.capabilitySource,modelId:request.model});
 const outputPlan = config.imageOutputAspectRatio === 'smart' && input.request.outputPlan?.framingMode === 'smart' && !rebuild?.aspectRatio
   ? { ...resolvedPlan, framingMode: 'smart' as const, ...(input.request.outputPlan.framingReason ? { framingReason: input.request.outputPlan.framingReason } : {}) }
   : resolvedPlan;
 const effectiveStyleId=(!rebuild?.styleId&&config.presentationRulesAllowStyleOverride&&cue.preferredStyleId)?cue.preferredStyleId:input.styleId;
 const styleSnapshot=resolveStyleDNA(config,effectiveStyleId);
 const effectiveStyleDNA:StyleDNA={...styleSnapshot.styleDNA};
 if(cue.imageTemplate&&!input.styleId&&cue.imageTemplate.positive.includes('{{style}}')&&!cue.imageTemplate.positive.includes('{{suffix}}')){
  delete effectiveStyleDNA.suffix;
 }
 const overrides=manualCameraOverrides(rebuild?.manualCamera);
 const framingToShotSize: Record<string, ShotDirectorInput['manualOverrides'] extends infer T ? T extends { shotSize?: infer S } ? S : never : never> = {
   'wide': 'wide',
   'close-up': 'close-up',
   'full body': 'full-body',
   'upper body': 'medium',
   'portrait': 'medium-close-up',
 };
 const ruleFramingShotSize = cue.preferredFraming ? framingToShotSize[cue.preferredFraming] : undefined;
 const effectiveOverrides = (overrides || ruleFramingShotSize)
   ? { ...(ruleFramingShotSize ? { shotSize: ruleFramingShotSize } : {}), ...(overrides ?? {}) }
   : undefined;
 const previous=input.previousShot;
 const scenePrev=input.previousSceneShot;
 const parsedPrevious=previous?ImageShotSpecSchema.safeParse(previous.shotSpec):undefined;
 const parsedScenePrev=scenePrev?ImageShotSpecSchema.safeParse(scenePrev.shotSpec):undefined;
 const samePicture=previous&&previous.cue.assetJobId===cue.assetJobId&&previous.cue.sceneId===cue.sceneId&&previous.cue.sceneRevision===cue.sceneRevision&&previous.cue.paragraphIndex===cue.paragraphIndex&&
  previous.cue.character===cue.character&&JSON.stringify(previous.cue.ensembleSubjects)===JSON.stringify(cue.ensembleSubjects)&&JSON.stringify(previous.cue.imageTemplate)===JSON.stringify(cue.imageTemplate);
 const sameSceneBeat=Boolean(!samePicture&&scenePrev&&scenePrev.cue.sceneId===cue.sceneId&&scenePrev.cue.sceneRevision===cue.sceneRevision);
 const shotTransitionMode:'same-picture'|'cross-beat'|'reframe'=input.shotTransitionMode??(samePicture?'same-picture':sameSceneBeat?'cross-beat':'same-picture');
 const prevSource=samePicture?previous:sameSceneBeat?scenePrev:(input.shotTransitionMode==='reframe'?previous:undefined);
 const prevParsed=samePicture?parsedPrevious:sameSceneBeat?parsedScenePrev:(input.shotTransitionMode==='reframe'?parsedPrevious:undefined);
 const continuity=prevParsed?.success&&prevSource&&(!rebuild?.reframe||input.shotTransitionMode==='reframe')&&cue.imageTemplate?.cameraPolicy!=='fixed'&&
  JSON.stringify(prevSource.styleDNA)===JSON.stringify(styleSnapshot.styleDNA)&&prevParsed.data.output.orientation===outputPlan.orientation&&prevParsed.data.output.actualRatio===outputPlan.actualRatio
  ?prevParsed.data:undefined;
 const directedTemplate=cue.imageTemplate&&cue.preferredFraming?{...cue.imageTemplate,framing:cue.preferredFraming}:cue.imageTemplate;
 const shotSpec=resolveShotSpec({brief:input.brief,outputPlan,template:directedTemplate,cue,styleDNA:effectiveStyleDNA,dialogueSafeAreaSetting:rebuild?.manualCamera?.dialogueSafeArea??config.dialogueSafeArea,...(continuity?{previousShot:continuity,shotTransitionMode}:{}),isDialogueOverlayTarget:!cue.visualSources?.includes('location art')&&!cue.visualSources?.includes('cast art'),revision:(input.previousShotRevision??0)+(rebuild?.reframe?1:0),...(effectiveOverrides&&Object.keys(effectiveOverrides).length?{manualOverrides:effectiveOverrides}:{})});
 request.promptProfileV2=profile;request.outputPlan=outputPlan;request.shotSpec=shotSpec;request.styleSnapshot=styleSnapshot.styleDNA;
 request.parameters={...request.parameters,...outputPlan.parameters};
 let builtReferencePlan: ReturnType<typeof resolveReferencePlan> | undefined;
 if(cue.imageTemplate?.cameraPolicy!=='fixed'||Boolean(rebuild?.manualCamera||rebuild?.fitToModel||input.styleId)){
  const isTextToImageModel=/text-to-image|txt2img/i.test(request.model??'');
  const referencePayloadSupported=!isTextToImageModel&&(profile.features.references===true||profile.dialect==='novelai'||['comfyui','swarmui'].some(p=>(profile.family??'').toLowerCase().includes(p)));
  const referencePlan=referencePayloadSupported?resolveReferencePlan({brief:input.brief,cue,portraits:input.portraits,characterDNALibrary:input.characterDNALibrary}):createReferencePlan([]);
  builtReferencePlan=referencePlan;
  const brief = profile.dialect === 'flux3-klein' ? shoulderBrief(input.brief, shotSpec) : input.brief;
  if (brief.ensembleCast) request.ensembleCast = structuredClone(brief.ensembleCast);
  const compiled=compileModelPrompt({brief,shotSpec,styleDNA:effectiveStyleDNA,profile,outputPlan,referencePlan,detailLevel:rebuild?.fitToModel?'compact':config.imagePromptDetail,promptExpansionEnabled:profile.promptExpansion?.enabled,userBudgetOverride:rebuild?.fitToModel?Math.min(profile.softBudgets.standard[0],profile.hardMaxCharacters):config.imagePromptBudgetOverride?config.imagePromptBudget:null,cue:brief.ensembleCast ? {...cue,ensembleSubjects:brief.ensembleCast} : cue,template:directedTemplate,modelId:request.model,denoiseStrength:typeof request.parameters?.strength==='number'?request.parameters.strength:typeof request.parameters?.denoise==='number'?request.parameters.denoise:undefined,originalReference:config.originalReference,originalCreationName:config.originalCreationName,contentFidelityMode:config.contentFidelityMode});
  request.prompt=compiled.prompt;
  const isPositiveOnly = profile.negativePolicy==='positive-only'||profile.dialect==='ideogram-v4'||profile.dialect==='flux3-klein'||profile.dialect==='muse';
  if(compiled.negativePrompt!==undefined && !isPositiveOnly){
    request.negativePrompt=compiled.negativePrompt;
  }else if(isPositiveOnly){
    delete request.negativePrompt;
    if(request.parameters){
      delete request.parameters.negativePrompt;
      delete request.parameters.negative_prompt;
      delete request.parameters.negative;
    }
  }
  if(compiled.parameterHints)request.parameters={...request.parameters,...compiled.parameterHints};
  if(config.spatialFrustumEnabled===false){
   if(request.parameters&&'layout_boxes' in request.parameters){
    delete request.parameters.layout_boxes;
   }
   request.prompt=request.prompt.replace(/<(?:character_[a-z0-9_]+|subject_[a-z0-9_]+|scene_typography)>\s*/gi,'').replace(/\s{2,}/g,' ').trim();
  }
  if(metadata){
   metadata.budgetSummary={complexity:compiled.budgetPlan.complexity,softRange:compiled.budgetPlan.softRange,hardLimit:compiled.budgetPlan.hardLimit,finalCharacters:request.prompt.length+(request.negativePrompt?.length??0)};
   metadata.promptLintWarnings=compiled.warnings;metadata.referenceSummary=input.referenceSummary;
   metadata.shadowPrompt={v1Prompt:input.shadow.prompt,...(input.shadow.negativePrompt!==undefined?{v1NegativePrompt:input.shadow.negativePrompt}:{}),v2Prompt:compiled.prompt,...(compiled.negativePrompt!==undefined?{v2NegativePrompt:compiled.negativePrompt}:{})};
  }
 }
 if(profile.negativePolicy==='positive-only'||profile.dialect==='ideogram-v4'||profile.dialect==='flux3-klein'||profile.dialect==='muse'){
  delete request.negativePrompt;
  if(request.parameters){
   delete request.parameters.negativePrompt;
   delete request.parameters.negative_prompt;
   delete request.parameters.negative;
  }
 }
 // Apply configured model generation controls without clobbering explicit per-picture overrides.
 const params = { ...(request.parameters ?? {}) };
 const modelId = request.model ?? "";
 const isFlux = profile.dialect === "flux3-klein" || profile.dialect === "flux3" || profile.dialect === "generic-prose" && /\bflux\b/i.test(modelId);
 if (isFlux) {
  if (!("enable_safety_checker" in params)) params.enable_safety_checker = config.imageSafetyChecker;
  if (!("enable_prompt_expansion" in params)) params.enable_prompt_expansion = config.imagePromptExpansion;
  if (!("loras" in params) && config.imageLoras.length > 0) {
   params.loras = config.imageLoras.map((l) => ({ path: l.path, scale: l.scale }));
  }
 } else if (profile.dialect === "seedream-5" || /seedream/i.test(modelId)) {
  if (!("enable_safety_checker" in params)) params.enable_safety_checker = config.imageSafetyChecker;
 } else if (profile.dialect === "ideogram-v4") {
  if (!("magic_prompt_option" in params) && config.ideogramMagicPrompt !== "AUTO") {
   params.magic_prompt_option = config.ideogramMagicPrompt;
  }
  if (!("style_type" in params) && config.ideogramStyleType !== "AUTO") {
   params.style_type = config.ideogramStyleType;
  }
 } else if (profile.dialect === "muse") {
  if (!("thinking_level" in params)) params.thinking_level = config.museThinkingLevel;
 } else if (profile.dialect === "recraft-v4" || /recraft/i.test(modelId)) {
  if (!("style" in params) && config.recraftStyle.trim()) {
   params.style = config.recraftStyle.trim();
  }
 }
 if (!("seed" in params) && typeof config.imageSeed === "number") {
  params.seed = config.imageSeed;
 }
 request.parameters = params;
 if(metadata){metadata.promptEngineVersion=2;metadata.promptDialect=profile.dialect;metadata.serializerRevision=profile.serializerRevision;metadata.outputPlan=outputPlan;metadata.shotSpec=shotSpec;metadata.styleSnapshot=styleSnapshot.styleDNA;}
 return {request,metadata,...(builtReferencePlan?{referencePlan:builtReferencePlan}:{})};
}
