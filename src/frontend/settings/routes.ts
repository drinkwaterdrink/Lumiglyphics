import type {VisualNovelConfig} from '../../config.js';
import type {SettingsSectionId} from './model.js';

export const SETTINGS_PAGES = [
 {id:'home',section:'reading',title:'All settings',description:'Make the reader your own.',parent:null},
 {id:'reading',section:'reading',title:'Reading',description:'Pace, choices, replies, and Adventure Time RPG mode.',parent:'home'},
 {id:'director',section:'reading',title:'Director',description:'Story pacing before replies and automatic camera framing for pictures.',parent:'home'},
 {id:'synergy',section:'reading',title:'Preset synergy',description:'Connect Vexa, Deus Ex, and custom preset tags to stage visuals, audio, and continuity.',parent:'home'},
 {id:'appearance',section:'look',title:'Appearance',description:'Theme, dialogue sheet and scene display.',parent:'home'},
 {id:'images',section:'pictures',title:'Images',description:'Choose how new illustrations are prepared.',parent:'home'},
 {id:'templates',section:'pictures',title:'Scene templates',description:'Choose what each kind of picture shows.',parent:'images'},
 {id:'style',section:'pictures',title:'Shared style',description:'Reusable style and exclusions for future pictures.',parent:'images'},
 {id:'rules',section:'pictures',title:'Presentation rules',description:'Optional template, background, effect and music preferences.',parent:'images'},
 {id:'consistency',section:'pictures',title:'Consistency & reuse',description:'Generation references and compatible saved pictures.',parent:'images'},
 {id:'generation',section:'pictures',title:'Advanced generation',description:'Model-specific controls and image overrides.',parent:'images'},
 {id:'characters',section:'characters',title:'Saved cast & location artwork',description:'Manage saved portrait assignments, preferred variants, and the location artwork library.',parent:'advanced'},
 {id:'audio',section:'sound',title:'Audio',description:'Speech, music and sound effects.',parent:'home'},
 {id:'music',section:'sound',title:'Music & sound',description:'Library and volume controls.',parent:'audio'},
 {id:'speech',section:'voice',title:'Speech',description:'Existing profiles and character voice overrides.',parent:'audio'},
 {id:'connections',section:'connections',title:'Connections',description:'Story-reader services and context.',parent:'home'},
 {id:'context',section:'connections',title:'Story context',description:'Choose which existing sources the reader can use.',parent:'connections'},
 {id:'system-one',section:'connections',title:'System One',description:'Optional bounded presentation decisions.',parent:'connections'},
 {id:'advanced',section:'advanced',title:'Advanced',description:'Technical editors and recovery.',parent:'home'},
 {id:'parameters',section:'advanced',title:'Story-reader parameters',description:'Raw JSON parameters for the story reader.',parent:'advanced'},
 {id:'filtering',section:'advanced',title:'Text filtering',description:'Display rules and ignored blocks.',parent:'advanced'},
 {id:'css',section:'advanced',title:'Custom CSS',description:'Your reader stylesheet.',parent:'advanced'},
 {id:'storage',section:'advanced',title:'Storage & logs',description:'Music folder and diagnostic logging.',parent:'advanced'},
 {id:'reset',section:'advanced',title:'Reset & setup',description:'Restore preferences or revisit setup.',parent:'advanced'},
] as const satisfies ReadonlyArray<{id:string;section:SettingsSectionId;title:string;description:string;parent:string|null}>;
export type SettingsPageId=typeof SETTINGS_PAGES[number]['id'];
const aliases:Record<string,SettingsPageId>={look:'appearance',pictures:'images',sound:'music',voice:'speech',cast:'characters',gallery:'characters',prompts:'style',models:'parameters',maintenance:'reset',framing:'director','preset-synergy':'synergy'};
export function settingsPage(value:unknown):typeof SETTINGS_PAGES[number]{
 const id=typeof value==='string'?(Object.hasOwn(aliases, value) ? aliases[value] : value):'home';
 return SETTINGS_PAGES.find(page=>page.id===id)??SETTINGS_PAGES[0];
}
export const SETTINGS_FIELD_PAGES={
 dataSaverMode:'images',relationshipTrackerEnabled:'reading',autoEnter:'reading',mode:'reading',rpgMode:'reading',generateChoices:'reading',textSpeed:'reading',autoPlayDelay:'reading',skipMode:'reading',tooltips:'reading',strictDocumentSensing:'reading',collectEntityReferences:'reading',mindLedgerEnabled:'reading',chapterCodexEnabled:'reading',atlasMiniMapEnabled:'synergy',subtextDirectionEnabled:'synergy',liveRelationshipMatrixEnabled:'synergy',transientConditionsEnabled:'synergy',chekhovPropsEnabled:'synergy',meanwhileCutawaysEnabled:'synergy',arcPacingSynergyEnabled:'synergy',worldWeatherLightingSynergyEnabled:'synergy',spatialAcousticsSynergyEnabled:'synergy',stageInventoryPillEnabled:'synergy',narrativeDirectorEnabled:'director',narrativeDirectorMode:'director',
 themePreset:'appearance',fallbackScenery:'appearance',sceneImageFit:'appearance',castMode:'appearance',castAbsenceDisplay:'appearance',musicTransitionPolicy:'music',effectIntensity:'appearance',filmGrain:'appearance',disabledSceneEffects:'appearance',textEffects:'appearance',textScale:'appearance',readerPreferences:'appearance',
 automaticImagePromptSettings:'images',imagePromptBudgetOverride:'images',imagePromptBudget:'images',optimizeSavedImagesWebp:'images',webpQuality:'images',generateImages:'images',imageGenerationTrigger:'images',imageReusePolicy:'images',fillImageTarget:'images',useNativeCardImages:'images',reviewImages:'images',documentImageMode:'images',documentImageConnectionId:'images',documentImageModel:'images',imageConnectionId:'images',maxImagesPerTurn:'images',imageOutputAspectRatio:'images',imageResolutionPreference:'images',dialogueSafeArea:'images',imageFramingDirector:'director',imagePromptDetail:'images',imagePromptEngineVersion:'images',ideogramPromptMode:'images',flux3KleinPromptMode:'images',musePromptMode:'images',contentFidelityMode:'images',spatialFrustumEnabled:'images',chromaticLutEnabled:'images',
 dynamicImageTemplates:'templates',defaultImageTemplateId:'templates',imageTemplates:'templates',imagePromptFormat:'templates',promptPrefix:'style',promptSuffix:'style',negativePrompt:'style',promptPresets:'style',selectedSharedStyleId:'style',originalReference:'style',originalCreationName:'style',novelAiQualityTags:'style',novelAiUseDefaultNegative:'style',
 persistentLocationArt:'consistency',persistentCastArt:'consistency',referenceAnchoring:'consistency',referenceSource:'consistency',imageModel:'generation',imageParameters:'generation',imageConcurrency:'generation',
 imageSafetyChecker:'generation',imagePromptExpansion:'generation',imageSeed:'generation',imageLoras:'generation',ideogramMagicPrompt:'generation',ideogramStyleType:'generation',museThinkingLevel:'generation',recraftStyle:'generation',
 bgmVolume:'music',sfxVolume:'music',ambientVolume:'music',builtInAudioEnabled:'music',speech:'speech',parserConnectionId:'connections',plannerReasoning:'connections',sidecarConnectionId:'connections',sidecarCollection:'connections',sidecarModel:'connections',sidecarExecutionMode:'connections',sidecarUseForAutofill:'connections',parserParameters:'parameters',systemOneMode:'system-one',systemOneApiUrl:'system-one',systemOneModel:'system-one',
 includeSimTrackerContext:'context',simTrackerMappings:'context',contextSources:'context',includeRecentMessages:'context',includeCharacterContext:'context',includePersonaContext:'context',includeLorebookContext:'context',customPlannerInstructions:'context',referencePromptOverride:'context',characterDnaPromptOverride:'context',characterDnaPolishOverride:'context',locationDnaPromptOverride:'context',itemDnaPromptOverride:'context',documentComposerOverride:'context',promptSynthesizerOverride:'context',promptEngineerOverride:'context',narrativeDirectorPromptOverride:'context',framingDirectorPromptOverride:'context',imagePromptSynthesizerMode:'director',aiTokenBudget:'context',systemPromptProfiles:'context',activeSystemPromptProfileId:'context',
 enabled:'home',presentationRulesAllowStyleOverride:'rules',debugLogging:'storage',showReplyCost:'reading',showPanelsMenu:'reading',stageVisualPropsMode:'synergy',characterThoughtsMode:'synergy',customCss:'css',ignoredTags:'filtering',displayRegexRules:'filtering',audioDirectory:'storage'
} as const satisfies Record<keyof VisualNovelConfig,SettingsPageId>;

/** Home organization only: existing page aliases and ownership remain stable. */
export const SETTINGS_HOME_GROUPS = [
 {title:'Reading', sections:['reading']},
 {title:'Look & sound', sections:['look','sound']},
 {title:'Artwork', sections:['pictures']},
 {title:'Setup & advanced', sections:['connections','advanced']},
] as const;

export const SPEECH_SETTINGS_FIELDS = [
 'enable',
 'load-profiles',
 'narrator-profile',
 'narrator-voice',
 'character-default-profile',
 'character-default-voice',
 'add-character-name',
 'auto-cast-voices',
 'delivery-mode',
 'delivery-tag',
 'scene-aware-delivery',
 'delivery-compat',
 'autoplay',
 'volume',
] as const;
export type SpeechSettingsField = typeof SPEECH_SETTINGS_FIELDS[number];

export type SettingsDestination = {
 page?: SettingsPageId | string;
 field?: keyof VisualNovelConfig | `speech:${SpeechSettingsField}` | string;
};

export function resolveSettingsDestination(destination: SettingsDestination): SettingsPageId {
 if (destination.field) {
  if (destination.field.startsWith('speech:')) return 'speech';
  const mapped = settingsFieldPage(destination.field);
  if (mapped) return mapped;
 }
 return settingsPage(destination.page ?? 'home').id;
}

/** Registered config fields are the schema keys, including legacy settings. */
export function settingsFieldPage(field: string | null | undefined): SettingsPageId | undefined {
 return field && Object.hasOwn(SETTINGS_FIELD_PAGES, field)
  ? SETTINGS_FIELD_PAGES[field as keyof VisualNovelConfig]
  : undefined;
}

export function settingsBreadcrumb(id: SettingsPageId): string {
 const page = settingsPage(id);
 if (!page.parent || page.parent === "home") return page.title;
 return settingsBreadcrumb(page.parent) + " › " + page.title;
}