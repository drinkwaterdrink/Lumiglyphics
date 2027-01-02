import {comparisonRows} from "./picture-comparison.js";
import { isContentFilterError } from "../../shared/content-fidelity.js";
import { formatCharacterDNAForImagePrompt, type CharacterDNA } from "../../shared/character-dna.js";
import { isScenarioTitle } from "../../shared/card-role.js";
import { visualExcerpt } from "../../shared/visual-excerpt.js";
import {ImageActivityPanel} from './image-activity.js';
import {ReaderPictureReview} from './reader-picture-review.js';
import {BatchReviewSheet} from './batch-review-sheet.js';
import {createUiId} from '../request-id.js';
import {VersionComparison} from './version-comparison.js';
import {PromptHistory,type PromptEditSnapshot} from './prompt-history.js';
import {lintCompiledPrompt} from '../../shared/prompt-lint.js';
import {resolveImagePromptProfileV2} from '../../shared/image-prompt-profile-v2.js';
import {describePictureExplanation} from './picture-explanation.js';
import {sceneImageCandidatesFor,loadVnImageCandidates} from '../stage/image-loader.js';
import type {ImageRetryQueueView} from '../../shared/image-retries.js';
import type {LocalPictureOperations} from './local-operations.js';
import {changedWording,promptRevisionSummary} from './prompt-revision.js';
import {retainedSceneEvidence,changedSceneEvidence,type SceneEvidence} from '../../shared/prompt-scene-evidence.js';
import {promptProfileSummary} from "../../shared/image-prompt-profile.js";
import {assertCapabilityOutput} from '../../shared/model-output-capabilities.js';
import {inspectorState,pictureStateLabel,pictureStateSummary} from './inspector-model.js';
import {PreparedBriefView,PREPARED_BRIEF_CSS,type BriefDestination} from './prepared-brief-view.js';
import {PresentationRulesPanel} from '../settings/presentation-rules.js';
import type {PresentationRuleCatalog} from '../../shared/presentation-rules.js';
import { modelOutputHelp } from '../../shared/image-model-output.js';
import { LUMIGLYPHICS_VERSION } from '../../shared/build-info.js';
import { isPositiveOnlyModel } from '../../shared/image-payload-sanitizer.js';
import { IMAGE_PROMPT_MAX_CHARS, assertPromptLengths, fitPromptToBudget } from '../../shared/prompt-length.js';
import type { VisualNovelConfig } from "../../config.js";
import type { ImageTemplate } from "../../shared/image-templates.js";
import { BUILTIN_SHARED_STYLES } from "../../shared/image-styles.js";
import type { ConnectionCatalogOption, FrontendRequest, TurnView } from "../../protocol.js";
import type { ImageRequestRecord,ImageRequestEdits } from "../../shared/image-review.js";
import {isMobileWidth,trapFocusWithin} from './focus-trap.js';
import {
  extractLumiverseImageId,
  fetchImageBlobById,
  linkImageToLumiverseGallery,
  openSquareAvatarCropDialog,
  uploadLumiverseAvatar,
} from '../host/native-gallery.js';
import { FullscreenLightbox } from "../stage/fullscreen-lightbox.js";
import { STUDIO_REDESIGN_CSS } from "./studio-styles.js";

type Draft = { prompt: string; negative: string; parameters: string };
type CastDraft = Draft & {jobId:string;pins:string[];base:Pick<ImageRequestRecord,"provider"|"model"|"parameters">};

export function prioritizeUnfinishedRetryJobs(
  assets: ReadonlyArray<{ jobId: string; paragraphIndex: number; source?: string; status: string }>,
  selectedJob: string,
  cursor: number,
  retryActive: string | null,
  retryQueueJobs: ReadonlySet<string>,
): string[] {
  const eligible = assets.filter(
    (a) =>
      a.source !== "cache" &&
      !["generated", "browser_ready"].includes(a.status) &&
      !retryQueueJobs.has(a.jobId) &&
      a.jobId !== retryActive,
  );
  eligible.sort((a, b) => {
    if (a.jobId === selectedJob && b.jobId !== selectedJob) return -1;
    if (b.jobId === selectedJob && a.jobId !== selectedJob) return 1;
    const aAhead = a.paragraphIndex >= cursor;
    const bAhead = b.paragraphIndex >= cursor;
    if (aAhead !== bAhead) return aAhead ? -1 : 1;
    if (aAhead) return a.paragraphIndex - b.paragraphIndex;
    return b.paragraphIndex - a.paragraphIndex;
  });
  return eligible.map((a) => a.jobId);
}

export class ImageStudio {
  private readonly comparison=new VersionComparison();
  private lastOpenCursor:number|null=null;
  private workspaceScroll=0;
  private browseLibrary:(()=>void)|undefined;
  private readonly brief=new PreparedBriefView(destination=>this.navigateBrief(destination));
  private readonly host: HTMLElement;
  private readonly root: ShadowRoot;
  private readonly quickReview: ReaderPictureReview;
  private readonly batchReview: BatchReviewSheet;
  private selectedBatchJobs = new Set<string>();
  private filterAttention = false;
  private quickJob = '';
  private quickPending: {requestId: string; action: 'preview' | 'generate' | 'skip'} | undefined;
  private quickNotice = '';
  private preferences:PresentationRulesPanel;
  private turn: TurnView | null = null;
  private config: VisualNovelConfig | null = null;
  private previewLoad:AbortController|null=null;
  private previewKey='';
  private selectedJob = "";
  private operationSignature='';
  private planningChat = '';
  private maxImagesPerTurn: number | undefined;
  private previousWording = new Map<string, Draft & {requestId:string;sceneEvidence:SceneEvidence[]}>();
  private selectedRequest = "";
  private drafts = new Map<string, Draft>();
  private editHistories=new Map<string,PromptHistory>();
  private lintTimer:ReturnType<typeof setTimeout>|null=null;
  private focusOutTimer: ReturnType<typeof setTimeout> | undefined;
  private modelStatusTimer: ReturnType<typeof setTimeout> | undefined;
  private composing=false;
  private submitted = new Set<string>();
  private preparing = new Set<string>();
  private preparationStarts=new Map<string,{requestId:string|undefined;status:string|undefined;failureId:string|undefined}>();
  private review = true;
  private templates: ImageTemplate[] = [];
  private templateRequest = "";
  private activeAiFocus: '' | 'char' | 'loc' | 'cam' | 'action' = '';
  private pendingStyle: { key: string; id: string } | null = null;
  private styleSelectionKey(): string { const record = this.record(); return record ? this.draftKey(record) : `job:${this.selectedJob}`; }
  private defaultTemplate = "portrait";
  private studioLayoutMode: 'unified' | 'tabs' = 'tabs';
  private promptEditorExpanded = false;
  private draftFocalPoint: { x: number; y: number } = { x: 50, y: 36 };
  private pendingCast = new Map<string,{key:string;active:boolean;original?:CastDraft}>();
  private castComparisons=new Map<string,CastDraft>();
  private clauseStates=new Map<string,{pinned:Set<string>;muted:Set<string>}>();
  private rebuilding = new Set<string>();
  private directorDrafts=new Map<string,{base:string;choices:Map<string,string>}>();
  private cameraRequest="";
  private rewriteJobs=new Set<string>();
  private directions=new Map<string,string>();
  private directionJob="";
  private rerolling = new Set<string>();
  private characterDnaLibrary: Record<string, CharacterDNA> | null = null;
  private hostCharacterIdProvider: (() => string | null) | null = null;
  private hostExportBusy = false;
  private cursor = 0;
  private readonly activity=new ImageActivityPanel(record=>{if(!this.turn)return;this.submitted.add(record.requestId);this.send({type:'vn_image_review',chatId:this.turn.chatId,messageId:this.turn.messageId,sourceFingerprint:this.turn.sourceFingerprint,swipeId:this.turn.swipeId,requestId:record.requestId,...(record.jobId?{jobId:record.jobId}:{}),action:'generate'});});
  private recoveryJob = "";
  private replanning = false;
  private recovering: "stop"|"retry"|null=null;
  private dismissedNotices = new Set<string>();
  private renderHeavyTimeout: any = null;
  private tabObserver: ResizeObserver | null = null;
  private connectionCatalogStatus = 'idle';

  constructor(mount: HTMLElement, private readonly send: (request: FrontendRequest) => void, private readonly saveReview: (enabled: boolean) => void,private readonly onVisibility?:(open:boolean)=>void,private readonly onOperations?:(operations:LocalPictureOperations|null)=>void, onQuickReviewVisibility?: (open: boolean) => void, private readonly onOpenSettings?: (field: keyof VisualNovelConfig, trigger: HTMLElement) => void) {
    this.host = document.createElement("div");
    this.host.dataset.imageStudio = "";
    this.host.hidden = true;
    this.root = this.host.attachShadow({ mode: "open" });
    this.root.innerHTML = `<style>${STUDIO_REDESIGN_CSS}</style><button type="button" data-launch aria-expanded="false">Image prompts</button><section hidden aria-label="Image prompts"><div data-studio-header><div class="studio-header-pager"><button type="button" class="studio-icon-btn" data-header-prev aria-label="Previous picture"><svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></button><span data-header-pager-label>1 / 1</span><button type="button" class="studio-icon-btn" data-header-next aria-label="Next picture"><svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg></button></div><div data-studio-title-wrap><h2>Artwork Studio</h2><small data-build>${LUMIGLYPHICS_VERSION}</small></div><div class="studio-header-right"><button type="button" data-header-replan><svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg><span>Replan reply</span></button><button type="button" class="studio-icon-btn" data-close aria-label="Close image prompts" title="Close image prompts"><svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button></div></div><div data-studio-body><label class="toggle"><input type="checkbox" data-review checked>Review before generating</label><small data-review-help>Applies to the next image batch. Held pictures stay held. You can keep reading.</small><details data-card-role><summary>Card role for this chat</summary><label>Card role<select data-role aria-label="Card role"><option value="auto">Auto</option><option value="character">Character</option><option value="scenario">Scenario / world / narrator</option></select></label><button type="button" data-save-role>Save card role</button><small data-role-help>Applies to future replies. Existing pictures and held prompts stay unchanged. Auto uses available visual evidence.</small></details><details data-turn-recovery><summary>Reply recovery</summary><small>Retry unfinished pictures prepares only unfinished slots again and stops their current work. Completed pictures stay. New previews always need approval. Replan asks the story-reader model to reconsider the whole reply and may use text tokens.</small><button type="button" data-retry-unfinished>Prepare unfinished previews</button><button type="button" data-replan>Replan this reply</button></details><label>Picture<select data-picture aria-label="Picture"></select></label><label data-history hidden>Recorded request<select data-request aria-label="Recorded request"></select></label><div data-batch-recovery hidden><p data-batch-status role="status"></p><button type="button" data-stop-images>Stop pending pictures</button><small>Stops this reply’s waiting image work. Requests already sent may still finish at the provider. Completed pictures stay.</small></div><p data-scene></p><p data-meta></p><p data-model-help role="status" hidden></p><label>Picture template<select data-template aria-label="Picture template"></select></label><button type="button" data-use-template>Use template</button><div data-template-confirm hidden><p>Replacing rebuilds this prompt and parameters from the selected template. Your current edits will be replaced.</p><div class="row"><button type="button" data-keep>Keep edits</button><button type="button" data-replace>Replace with template</button></div></div><details data-recovery hidden><summary>Correct this picture’s subject</summary><small>Prepare a new preview for this picture only. No image is generated until you approve it.</small><label>Picture subject<select data-subject-mode aria-label="Picture subject"><option value="character">Character</option><option value="ensemble_member">Ensemble cast member (this slot only)</option><option value="environment">Environment / no people</option></select></label><div data-person-fields><div data-ensemble-slot-fields hidden><label>Cast slot to repair<select data-subject-slot aria-label="Cast slot to repair"></select></label><small data-legacy-ensemble-note hidden>This older request has no saved per-person snapshot. Choosing a slot prepares a scoped replacement for that slot only.</small><label>Match character in roster<select data-subject-roster aria-label="Match character in roster"></select></label><small data-roster-disambiguation hidden></small></div><label>Character name<input data-subject-name aria-label="Character name" list="vn-subject-candidates" maxlength="160"></label><datalist id="vn-subject-candidates" data-candidates></datalist><label>Appearance<textarea data-subject-appearance aria-label="Appearance" maxlength="2000" placeholder="Concrete visual details, separated by commas: hair, eyes, skin, clothes, species…"></textarea></label><div data-ensemble-attire-field hidden><label>Outfit for this slot (optional)<input type="text" data-subject-attire aria-label="Outfit for this slot" maxlength="1000" placeholder="Leave blank to keep current outfit…" style="min-height:44px;width:100%"></label></div><small>Use known appearance by leaving this blank, or supply details for this picture.</small><label class="toggle"><input type="checkbox" data-save-appearance>Save appearance for this character in this chat</label></div><small data-environment-help hidden>Choose a no-people template above. Character appearance and references are omitted.</small><button type="button" data-correct>Prepare corrected preview</button></details><details data-diagnostics><summary>Picture diagnostics</summary><p data-diagnostic></p><button type="button" data-copy-diagnostic>Copy diagnostics</button><small>Copies subject and template names and status only. No appearance descriptions, chat text, prompts or provider error payloads are included.</small></details><details><summary>Prompt sources</summary><p data-provenance></p></details><p data-edit-help role="status"></p><label class="field-label"><span class="field-label-head"><span>Positive prompt</span><span class="field-label-count" data-positive-count></span></span><textarea data-positive maxlength="65000" aria-label="Positive prompt" spellcheck="false" inputmode="text"></textarea></label><label class="field-label"><span class="field-label-head"><span>Negative prompt</span><span class="field-label-count" data-negative-count></span></span><textarea data-negative maxlength="65000" aria-label="Negative prompt" spellcheck="false" inputmode="text"></textarea></label><small data-prompt-profile></small><small data-combined-count role="status"></small><small>Regenerate prompt uses your story-reader model to prepare fresh wording. It uses text tokens; an image is generated only after approval.</small><small>Negative prompts and individual settings are model dependent.</small><details><summary>Parameters and references</summary><p data-reference></p><label>Parameters (JSON)<textarea data-parameters aria-label="Parameters (JSON)" spellcheck="false" inputmode="text"></textarea></label><small>Advanced overrides for this picture only. Reference bytes and host-managed fields are omitted. Your provider may ignore unsupported parameters.</small></details><small>Shows the extension request prepared for Lumiverse; the host converts it for the provider.</small></div><footer data-studio-footer><div class="row"><button type="button" data-generate>Generate this</button><button type="button" data-generate-next hidden>Approve and show next</button><button type="button" data-skip>Skip</button><button type="button" data-reset>Reset edits</button><button type="button" data-retry-image>Retry this picture</button><button type="button" data-soften-retry hidden>Soften wording &amp; retry</button><button type="button" data-prepare>Edit and regenerate</button><button type="button" data-regenerate-prompt>Regenerate prompt</button><button type="button" data-copy>Copy prompt</button></div><div data-notice-row hidden><p data-notice role="status"></p><button type="button" data-dismiss-notice aria-label="Dismiss image prompt notice" title="Dismiss image prompt notice">&#215;</button></div></footer></section>`;
    this.layoutInspector();
    const activityDetails = document.createElement('details');
    activityDetails.dataset.activityDetails = '';
    activityDetails.className = 'studio-activity-details';
    activityDetails.innerHTML = '<summary>Image activity &amp; generation status</summary>';
    activityDetails.append(this.activity.element);
    const prevVersMount = this.root.querySelector<HTMLElement>('[data-previous-versions-container]');
    if (prevVersMount?.parentElement) prevVersMount.parentElement.insertBefore(activityDetails, prevVersMount);
    else this.el('[data-context]').after(activityDetails);
    const scope=document.createElement('small');scope.dataset.correctionScope='';scope.setAttribute('role','status');
    this.el('[data-save-appearance]').closest('label')!.after(scope);
    this.el<HTMLInputElement>('[data-save-appearance]').onchange=()=>this.updateCorrectionScope();
    const quick=document.createElement('button');quick.type='button';quick.dataset.queueRetry='';quick.textContent='Retry picture';quick.setAttribute('aria-describedby','studio-quick-retry-help');
    const batchApprove=document.createElement('button');batchApprove.type='button';batchApprove.dataset.batchApprove='';batchApprove.textContent='Approve all held';batchApprove.hidden=true;
    this.el('[data-picture-quick-actions]').append(quick);
    this.el('[data-secondary-actions]').append(batchApprove);
    quick.onclick=()=>{if(!quick.disabled)this.queuePictures([this.selectedJob]);};
    batchApprove.onclick=()=>this.approveUnedited();
    this.el<HTMLSelectElement>('[data-artwork-connection]').onchange = () => {
      this.updateCostEstimate();
      this.syncGlobalDefaultModelButton();
    };
    this.el<HTMLButtonElement>('[data-set-global-model]').onclick = () => {
      const selectedId = this.el<HTMLSelectElement>('[data-artwork-connection]')?.value || '';
      const conn = this.imageConnections.find(c => c.id === selectedId);
      if (!conn) {
        this.showModelStatus('Select a specific connection profile first to set it as the global default.', 'error');
        return;
      }
      this.send({
        type: 'vn_set_config',
        patch: { imageConnectionId: conn.id, imageModel: conn.model || '' },
        chatId: this.turn?.chatId ?? '',
      });
      if (this.config) {
        this.config = { ...this.config, imageConnectionId: conn.id, imageModel: conn.model || '' };
      }
      this.syncGlobalDefaultModelButton();
      this.showModelStatus(`Global default image model set to ${conn.name}.`, 'success');
    };
    const queue=document.createElement('div');queue.dataset.retryQueue='';queue.innerHTML='<div class="row"><button type="button" data-queue-unfinished>Retry unfinished</button><button type="button" data-clear-retries>Clear queued retries</button></div><small data-queue-status role="status" aria-live="polite"></small>';
    const origin = document.createElement('small');
    origin.dataset.pictureOrigin = '';
    const fallback = document.createElement('div');
    fallback.dataset.plannerFallback = '';
    fallback.hidden = true;
    fallback.textContent = 'The story planner used a backup plan. The location or cast may be incomplete. ';
    const retryPlan = document.createElement('button');
    retryPlan.type = 'button';
    retryPlan.textContent = 'Retry planning (model call)';
    retryPlan.onclick = () => this.el<HTMLButtonElement>('[data-replan]').click();
    fallback.append(retryPlan);
    this.el('[data-state-detail]').after(origin, fallback, queue);
    this.el<HTMLButtonElement>('[data-queue-unfinished]').onclick=()=>this.queuePictures(prioritizeUnfinishedRetryJobs(this.turn?.assets??[],this.selectedJob,this.cursor,this.retryActive,this.retryQueueJobs));
    this.el<HTMLButtonElement>('[data-clear-retries]').onclick=()=>{if(this.turn)this.send({type:'vn_queue_image_retries',version:1,...this.recoveryScope(),revision:this.turn.revision,action:'clear'});};
    for(const [selector,key] of [['[data-output-size]','size'],['[data-output-ratio]','aspectRatio']] as const)this.el<HTMLSelectElement>(selector).onchange=()=>{
      try{
        const parameters=JSON.parse(this.el<HTMLTextAreaElement>('[data-parameters]').value);
        if(!parameters||typeof parameters!=='object'||Array.isArray(parameters))throw new Error('Parameters must be a JSON object.');
        parameters[key]=this.el<HTMLSelectElement>(selector).value;
        this.el<HTMLTextAreaElement>('[data-parameters]').value=JSON.stringify(parameters,null,2);
        this.el<HTMLTextAreaElement>('[data-parameters]').dispatchEvent(new Event('input',{bubbles:true}));
      }catch(error){this.showError(error instanceof Error?error.message:String(error));}
    };
    const preferences=document.createElement('details');preferences.className='adv-box';preferences.innerHTML='<summary>Remember a template preference</summary><button type="button" data-remember>Use selected template in a preference</button><div data-preferences></div>';
    const styleToolsMount = this.root.querySelector('[data-style-tools]');
    if (styleToolsMount) styleToolsMount.append(preferences);
    else this.el('[data-template-confirm]').after(preferences);
    this.preferences=new PresentationRulesPanel(()=>this.turn?.chatId??'',request=>this.send(request));
    preferences.querySelector('[data-preferences]')!.append(this.preferences.host);
    preferences.addEventListener('toggle',()=>{if(preferences.open)this.preferences.ensureLoaded();});
    preferences.querySelector<HTMLButtonElement>('[data-remember]')!.onclick=()=>{const target=this.el<HTMLSelectElement>('[data-template]').value;const source=this.record()?.imagePromptMetadata?.template.id;this.preferences.propose(target,source&&source!==target?'template':'dialogue',source);};

    this.el<HTMLButtonElement>('[data-restore-wording]').onclick=()=>{
      const record=this.record(), previous=this.previousWording.get(this.selectedJob);
      if(!record||!previous)return;
      this.drafts.set(this.draftKey(record),{prompt:previous.prompt,negative:previous.negative,parameters:this.el<HTMLTextAreaElement>('[data-parameters]').value});
      this.previousWording.delete(this.selectedJob);this.render();
    };
    mount.append(this.host);
    this.quickReview = new ReaderPictureReview(mount, {
      pick: jobId => {
        this.quickJob = jobId;
        this.quickNotice = '';
        this.renderQuickReview();
      },
      edit: draft => this.editQuickReview(draft),
      approve: () => this.submitQuickReview('generate'),
      approveNext: () => this.submitQuickReviewNext(),
      skip: () => this.submitQuickReview('skip'),
      switchSubjectMode: () => this.switchQuickSubjectMode(),
      chooseCast: () => {
        const record = this.quickRecord();
        if (!record) return;
        this.quickReview.close();
        this.openPicture(record.jobId);
        this.el<HTMLDetailsElement>('[data-recovery]').open = true;
      },
      retryPlan: () => {
        this.quickReview.close();
        this.el<HTMLButtonElement>('[data-replan]').click();
      },
      visibility: open => onQuickReviewVisibility?.(open),
      studio: () => {
        const record = this.quickRecord();
        if (!record) return;
        this.quickReview.close();
        this.open();
        this.selectedJob = record.jobId;
        this.selectedRequest = record.requestId;
        this.render();
        this.switchTab('prompt');
      },
    });
    this.batchReview = new BatchReviewSheet(mount, {
      approve: records => this.submitBatchReview(records, 'generate'),
      skip: records => this.submitBatchReview(records, 'skip'),
      edit: jobId => {
        this.selectedJob = jobId;
        this.selectedRequest = '';
        this.render();
        this.switchTab('prompt');
      },
      close: () => {},
    });
    this.el<HTMLButtonElement>('[data-generate-next]').onclick = () => this.approveAndShowNext();
    this.el<HTMLButtonElement>("[data-launch]").onclick = () => {
      if(this.el<HTMLElement>('section').hidden)this.open();else this.setOpen(false);
    };
    this.el<HTMLButtonElement>('[data-dismiss-notice]').onclick=()=>{
      const text=this.el<HTMLElement>('[data-notice]').textContent??'';
      if(this.dismissedNotices.size>=32)this.dismissedNotices.clear();
      this.dismissedNotices.add(this.noticeKey(text));this.setNotice('');this.el<HTMLButtonElement>('[data-close]').focus();
    };
    this.el<HTMLButtonElement>("[data-close]").onclick = () => {
      this.setOpen(false);
      const launch = this.el<HTMLButtonElement>("[data-launch]");
      if (launch && !launch.hidden && launch.isConnected && launch.getClientRects().length > 0) {
        launch.focus();
      }
    };
    this.el<HTMLInputElement>("[data-review]").onchange = () => { this.saveReview(this.el<HTMLInputElement>("[data-review]").checked); };
    this.el<HTMLSelectElement>("[data-picture]").onchange = () => { this.selectedJob = this.el<HTMLSelectElement>("[data-picture]").value; this.selectedRequest = ""; this.render(); };
    this.el<HTMLSelectElement>("[data-template]").onchange = () => this.render();
    this.el<HTMLSelectElement>("[data-request]").onchange = () => { this.selectedRequest = this.el<HTMLSelectElement>("[data-request]").value; this.render(); };
    for (const selector of ["[data-positive]", "[data-negative]", "[data-parameters]"]) this.el<HTMLTextAreaElement>(selector).oninput = () => {
      const record = this.record();
      const key = record ? this.draftKey(record) : `job:${this.selectedJob}`;
      this.drafts.set(key, { prompt: this.el<HTMLTextAreaElement>("[data-positive]").value, negative: this.el<HTMLTextAreaElement>("[data-negative]").value, parameters: this.el<HTMLTextAreaElement>("[data-parameters]").value });
      this.historyFor()?.edit(this.editSnapshot(),selector,Date.now());
      this.updateHistoryButtons();this.scheduleLint();
      this.updateCounts();
      this.renderPictureStripAndTriage();
    };
    this.el<HTMLButtonElement>("[data-use-template]").onclick = () => {
      const record = this.record(); if (!record || record.state !== "review" || this.rebuilding.has(record.requestId) || this.submitted.has(record.requestId) || this.rebuilding.has(record.requestId)) return;
      if (this.drafts.has(this.draftKey(record))) this.el<HTMLElement>("[data-template-confirm]").hidden = false;
      else this.rebuildTemplate();
    };
    this.el<HTMLButtonElement>("[data-keep]").onclick = () => { this.el<HTMLElement>("[data-template-confirm]").hidden = true; this.el<HTMLSelectElement>("[data-template]").value = this.record()?.imagePromptMetadata?.template.id ?? this.defaultTemplate; };
    this.el<HTMLButtonElement>("[data-replace]").onclick = () => this.rebuildTemplate();

    const isLockContinuity = () => {
      const subLock = this.el<HTMLInputElement>('[data-lock-subject]')?.checked ?? true;
      const lightLock = this.el<HTMLInputElement>('[data-lock-lighting]')?.checked ?? false;
      return subLock || lightLock;
    };

    this.el<HTMLButtonElement>('[data-reframe]').onclick = () => {
      const lockContinuity = isLockContinuity();
      if (this.record()?.state !== 'review') {
        if (!this.turn || !this.selectedJob || this.preparing.has(this.selectedJob)) return;
        const templateId = this.record()?.imagePromptMetadata?.template.id ?? this.el<HTMLSelectElement>('[data-template]').value ?? this.defaultTemplate;
        this.beginPreparation(this.selectedJob); this.render();
        this.send({ type: 'vn_prepare_image', chatId: this.turn.chatId, messageId: this.turn.messageId, sourceFingerprint: this.turn.sourceFingerprint, jobId: this.selectedJob, ...(templateId ? { templateId } : {}), reframe: true, lockContinuity });
        return;
      }
      const record = this.record();
      if (!record || record.state !== 'review' || this.rebuilding.has(record.requestId) || !this.turn) return;
      this.rebuilding.add(record.requestId);
      this.render();
      const templateId = record.imagePromptMetadata?.template.id ?? this.el<HTMLSelectElement>('[data-template]').value ?? this.defaultTemplate;
      this.send({
        type: 'vn_reprepare_image_template',
        chatId: this.turn.chatId,
        messageId: this.turn.messageId,
        sourceFingerprint: this.turn.sourceFingerprint,
        requestId: record.requestId,
        templateId,
        reframe: true,
        lockContinuity
      });
    };

    this.el<HTMLButtonElement>('[data-fit-model]').onclick = () => {
      if (this.record()?.state !== 'review') {
        if (!this.turn || !this.selectedJob || this.preparing.has(this.selectedJob)) return;
        const templateId = this.record()?.imagePromptMetadata?.template.id ?? this.el<HTMLSelectElement>('[data-template]').value ?? this.defaultTemplate;
        this.beginPreparation(this.selectedJob); this.render();
        this.send({ type: 'vn_prepare_image', chatId: this.turn.chatId, messageId: this.turn.messageId, sourceFingerprint: this.turn.sourceFingerprint, jobId: this.selectedJob, ...(templateId ? { templateId } : {}), fitToModel: true });
        return;
      }
      const record = this.record();
      if (!record || record.state !== 'review' || this.rebuilding.has(record.requestId) || !this.turn) return;
      this.rebuilding.add(record.requestId);
      this.render();
      const templateId = record.imagePromptMetadata?.template.id ?? this.el<HTMLSelectElement>('[data-template]').value ?? this.defaultTemplate;
      this.send({
        type: 'vn_reprepare_image_template',
        chatId: this.turn.chatId,
        messageId: this.turn.messageId,
        sourceFingerprint: this.turn.sourceFingerprint,
        requestId: record.requestId,
        templateId,
        fitToModel: true
      });
    };

    this.el<HTMLButtonElement>('[data-change-style-btn]').onclick = () => {
      this.pendingStyle = null;
      if (this.record()?.state !== 'review') {
        if (!this.turn || !this.selectedJob || this.preparing.has(this.selectedJob)) return;
        const styleId = this.el<HTMLSelectElement>('[data-style-select]').value;
        const templateId = this.record()?.imagePromptMetadata?.template.id ?? this.el<HTMLSelectElement>('[data-template]').value ?? this.defaultTemplate;
        this.beginPreparation(this.selectedJob); this.render();
        this.send({ type: 'vn_prepare_image', chatId: this.turn.chatId, messageId: this.turn.messageId, sourceFingerprint: this.turn.sourceFingerprint, jobId: this.selectedJob, ...(templateId ? { templateId } : {}), styleId });
        return;
      }
      const record = this.record();
      if (!record || record.state !== 'review' || this.rebuilding.has(record.requestId) || !this.turn) return;
      const styleId = this.el<HTMLSelectElement>('[data-style-select]').value;
      this.rebuilding.add(record.requestId);
      this.render();
      const templateId = record.imagePromptMetadata?.template.id ?? this.el<HTMLSelectElement>('[data-template]').value ?? this.defaultTemplate;
      this.send({
        type: 'vn_reprepare_image_template',
        chatId: this.turn.chatId,
        messageId: this.turn.messageId,
        sourceFingerprint: this.turn.sourceFingerprint,
        requestId: record.requestId,
        templateId,
        styleId
      });
    };

    this.el<HTMLButtonElement>('[data-regenerate-model-single]').onclick = () => {
      this.studioError = '';
      const connectionId = this.el<HTMLSelectElement>('[data-artwork-connection]')?.value || undefined;
      const conn = this.imageConnections.find(c => c.id === connectionId);
      const model = conn?.model || undefined;
      const profileName = conn?.name || connectionId || 'selected profile';

      const record = this.record();
      if (record?.state === 'review') {
        const singleBtn = this.el<HTMLButtonElement>('[data-regenerate-model-single]');
        singleBtn.disabled = true;
        singleBtn.textContent = 'Regenerating...';
        this.showModelStatus(`Starting generation with ${profileName}...`, 'working');
        const templateId = record.imagePromptMetadata?.template.id ?? this.el<HTMLSelectElement>('[data-template]').value ?? this.defaultTemplate;
        this.rebuilding.add(record.requestId);
        this.render();
        this.send({
          type: 'vn_reprepare_image_template',
          chatId: this.turn!.chatId,
          messageId: this.turn!.messageId,
          sourceFingerprint: this.turn!.sourceFingerprint,
          requestId: record.requestId,
          templateId,
          model,
          connectionId,
          generate: true
        });
        return;
      }

      if (!this.turn || !this.selectedJob || this.preparing.has(this.selectedJob)) return;
      const singleBtn = this.el<HTMLButtonElement>('[data-regenerate-model-single]');
      singleBtn.disabled = true;
      singleBtn.textContent = 'Regenerating...';
      this.showModelStatus(`Starting generation with ${profileName}...`, 'working');
      const templateId = record?.imagePromptMetadata?.template.id ?? this.el<HTMLSelectElement>('[data-template]').value ?? this.defaultTemplate;
      this.beginPreparation(this.selectedJob);
      this.render();
      this.send({
        type: 'vn_prepare_image',
        chatId: this.turn.chatId,
        messageId: this.turn.messageId,
        sourceFingerprint: this.turn.sourceFingerprint,
        jobId: this.selectedJob,
        ...(templateId ? { templateId } : {}),
        model,
        connectionId,
        quickGenerate: true
      });
    };

    this.el<HTMLButtonElement>('[data-regenerate-model-all]').onclick = () => {
      if (!this.turn) return;
      this.studioError = '';
      const connectionId = this.el<HTMLSelectElement>('[data-artwork-connection]')?.value || undefined;
      const conn = this.imageConnections.find(c => c.id === connectionId);
      const model = conn?.model || undefined;
      const profileName = conn?.name || connectionId || 'selected profile';

      const reviewable = (this.turn.imageRequests ?? []).filter(r => r.state === 'review');
      if (reviewable.length > 0) {
        for (const r of reviewable) {
          this.rebuilding.add(r.requestId);
          this.send({
            type: 'vn_reprepare_image_template',
            chatId: this.turn.chatId,
            messageId: this.turn.messageId,
            sourceFingerprint: this.turn.sourceFingerprint,
            requestId: r.requestId,
            templateId: r.imagePromptMetadata?.template.id ?? this.defaultTemplate,
            model,
            connectionId,
            generate: true
          });
        }
        this.showModelStatus(`Regenerating all ${reviewable.length} review pictures with ${profileName}...`, 'working');
        this.render();
        return;
      }

      const assets = this.turn.assets.filter(a => a.source !== 'cache');
      if (assets.length === 0) return;
      this.pendingBatchRegens = assets.slice(1).map((asset) => {
        const rec = this.turn!.imageRequests?.filter(r => r.jobId === asset.jobId).at(-1);
        const templateId = rec?.imagePromptMetadata?.template.id ?? this.defaultTemplate;
        return {
          type: 'vn_prepare_image' as const,
          chatId: this.turn!.chatId,
          messageId: this.turn!.messageId,
          sourceFingerprint: this.turn!.sourceFingerprint,
          jobId: asset.jobId,
          ...(templateId ? { templateId } : {}),
          model,
          connectionId,
          quickGenerate: true,
        };
      });
      const first = assets[0]!;
      const firstRec = this.turn.imageRequests?.filter(r => r.jobId === first.jobId).at(-1);
      const firstTemplateId = firstRec?.imagePromptMetadata?.template.id ?? this.defaultTemplate;
      this.beginPreparation(first.jobId);
      this.send({
        type: 'vn_prepare_image',
        chatId: this.turn.chatId,
        messageId: this.turn.messageId,
        sourceFingerprint: this.turn.sourceFingerprint,
        jobId: first.jobId,
        ...(firstTemplateId ? { templateId: firstTemplateId } : {}),
        model,
        connectionId,
        quickGenerate: true
      });
      this.showModelStatus(`Regenerating all ${assets.length} pictures with ${profileName}...`, 'working');
      this.render();
    };

    this.el<HTMLInputElement>('[data-auto-director]').onchange = () => {
      const auto = this.el<HTMLInputElement>('[data-auto-director]').checked;
      for (const sel of ['[data-camera-shot-size]','[data-camera-angle]','[data-camera-lens]','[data-camera-composition]','[data-camera-depth]','[data-camera-safe-area]']) {
        this.el<HTMLSelectElement>(sel).disabled = auto;
      }
      this.syncDirectorViewfinder();
    };
    for (const sel of ['[data-camera-shot-size]','[data-camera-angle]','[data-camera-lens]','[data-camera-composition]','[data-camera-depth]','[data-camera-safe-area]']) {
      this.el<HTMLSelectElement>(sel).onchange = () => this.syncDirectorViewfinder();
    }

    const dispatchCameraOperation = (mode: 'apply' | 'reframe' | 'relight') => {
      const auto = this.el<HTMLInputElement>('[data-auto-director]').checked;
      const lockContinuity = isLockContinuity();
      const manualCamera = auto ? undefined : {
        shotSize: this.el<HTMLSelectElement>('[data-camera-shot-size]').value || undefined,
        angle: this.el<HTMLSelectElement>('[data-camera-angle]').value || undefined,
        lensFeel: this.el<HTMLSelectElement>('[data-camera-lens]').value || undefined,
        composition: this.el<HTMLSelectElement>('[data-camera-composition]').value || undefined,
        depth: this.el<HTMLSelectElement>('[data-camera-depth]').value || undefined,
        dialogueSafeArea: (this.el<HTMLSelectElement>('[data-camera-safe-area]').value || 'auto') as any,
        focalPoint: { x: Math.round(this.draftFocalPoint.x), y: Math.round(this.draftFocalPoint.y) }
      };
      const flags = {
        ...(mode === 'reframe' ? { reframe: true } : {}),
        ...(mode === 'relight' ? { relight: true } : {}),
        lockContinuity,
        ...(manualCamera ? { manualCamera } : {})
      };
      if (this.record()?.state !== 'review') {
        if (!this.turn || !this.selectedJob || this.preparing.has(this.selectedJob)) return;
        const templateId = this.record()?.imagePromptMetadata?.template.id ?? this.el<HTMLSelectElement>('[data-template]').value ?? this.defaultTemplate;
        this.beginPreparation(this.selectedJob); this.render();
        this.send({
          type: 'vn_prepare_image',
          chatId: this.turn.chatId,
          messageId: this.turn.messageId,
          sourceFingerprint: this.turn.sourceFingerprint,
          jobId: this.selectedJob,
          ...(templateId ? { templateId } : {}),
          ...flags
        });
        return;
      }
      const record = this.record();
      if (!record || record.state !== 'review' || this.rebuilding.has(record.requestId) || !this.turn) return;
      const templateId = record.imagePromptMetadata?.template.id ?? this.el<HTMLSelectElement>('[data-template]').value ?? this.defaultTemplate;
      this.rebuilding.add(record.requestId);
      this.render();
      this.send({
        type: 'vn_reprepare_image_template',
        chatId: this.turn.chatId,
        messageId: this.turn.messageId,
        sourceFingerprint: this.turn.sourceFingerprint,
        requestId: record.requestId,
        templateId,
        ...flags
      });
    };

    this.el<HTMLButtonElement>('[data-apply-camera]').onclick = () => dispatchCameraOperation('apply');
    this.el<HTMLButtonElement>('[data-camera-reframe]').onclick = () => dispatchCameraOperation('reframe');
    this.el<HTMLButtonElement>('[data-camera-relight]').onclick = () => dispatchCameraOperation('relight');
    const isTypingInput = (el: EventTarget | null) => {
      const tag = (el as any)?.tagName?.toUpperCase?.();
      return tag === 'TEXTAREA' || (tag === 'INPUT' && !['checkbox', 'radio', 'range', 'button', 'submit'].includes((el as HTMLInputElement).type));
    };
    this.root.addEventListener('focusin', (event) => {
      if (isTypingInput(event.target)) this.el('section').dataset.typing = 'true';
    });
    this.root.addEventListener('focusout', () => {
      if (this.focusOutTimer) clearTimeout(this.focusOutTimer);
      this.focusOutTimer = setTimeout(() => {
        this.focusOutTimer = undefined;
        if (!this.host.isConnected) return;
        const active = this.root.activeElement;
        if (!isTypingInput(active)) delete this.el('section').dataset.typing;
      }, 60);
    });
    // Events retarget to this shadow host outside the studio; keep native
    // input focus/defaults while preventing reader advance and hotkeys.
    for(const type of ['click','keydown','wheel','pointerdown','pointerup','touchstart','touchend']) this.root.addEventListener(type,event=>event.stopPropagation());
    // Focus synchronously inside the user's tap without cancelling native caret placement.
    this.root.addEventListener('click', event => {
      const target = event.target;
      if ((target as any)?.tagName?.toUpperCase?.() === 'TEXTAREA' && !(target as any).readOnly && !(target as any).disabled) (target as any).focus({ preventScroll: true });
    });
    this.root.addEventListener("keydown", event => {
      const keyEvent = event as KeyboardEvent;
      if (keyEvent.key === "Escape") {
        if (this.studioLayoutMode === "tabs" && this.activeTab !== "picture") {
          this.switchTab("picture");
          return;
        }
        this.el<HTMLButtonElement>("[data-close]").click();
        return;
      }
      if (keyEvent.key === "Enter" && (keyEvent.ctrlKey || keyEvent.metaKey)) {
        const generate = this.el<HTMLButtonElement>("[data-generate]");
        if (!generate.hidden && !generate.disabled) { keyEvent.preventDefault(); generate.click(); }
      }
      // The mobile review surface is modal; keep keyboard focus inside it.
      if (keyEvent.key === "Tab" && this.mobileLayout() && !this.el<HTMLElement>("section").hidden) {
        trapFocusWithin(this.el("section"), keyEvent, (this.root.activeElement ?? document.activeElement) as Element | null);
      }
    });
    this.el<HTMLButtonElement>("[data-generate]").onclick = () => this.decide("generate");
    this.el<HTMLButtonElement>("[data-skip]").onclick = () => this.decide("skip");
    this.el<HTMLButtonElement>("[data-reset]").onclick = () => { const record = this.record(); if (record) this.drafts.delete(this.draftKey(record)); this.render(); };
    this.el<HTMLButtonElement>('[data-regenerate-prompt]').onclick=()=>this.regeneratePrompt();
    this.el<HTMLButtonElement>('[data-soften-retry]').onclick=()=>this.softenForFilterRetry();
    this.el<HTMLButtonElement>('[data-retry-image]').onclick=()=>{
      if(!this.turn||this.el<HTMLButtonElement>('[data-retry-image]').disabled)return;
      const record=this.record();
      const hasDraft = record ? this.drafts.has(this.draftKey(record)) : this.drafts.has(`job:${this.selectedJob}`);
      if(hasDraft)this.el<HTMLButtonElement>('[data-prepare]').click();
      else this.prepareSavedScene();
    };
    for(const [selector,action] of [['[data-stop-images]','stop'],['[data-retry-unfinished]','retry']] as const)this.el<HTMLButtonElement>(selector).onclick=()=>{
      if(!this.turn||this.recovering||this.el<HTMLButtonElement>(selector).disabled)return;
      this.recovering=action;this.render();
      this.send({type:'vn_recover_images',version:1,...this.recoveryScope(),revision:this.turn.revision,action});
    };
    this.el<HTMLButtonElement>("[data-prepare]").onclick = () => {
      if (!this.turn || this.preparing.has(this.selectedJob)) return;
      try {
        const record=this.record();const draft=record ? this.drafts.get(this.draftKey(record)) : this.drafts.get(`job:${this.selectedJob}`);
        const parameters=draft ? JSON.parse(draft.parameters) : undefined;
        const effectiveDraftNegative = draft && this.isPositiveOnlyRecord(record) ? '' : (draft?.negative ?? '');
        if(draft) {assertPromptLengths(draft.prompt,effectiveDraftNegative,record?.promptProfile);if(!parameters || typeof parameters!=='object' || Array.isArray(parameters)) throw new Error('Parameters must be a JSON object.');}
        const selectedConnId = this.root.querySelector<HTMLSelectElement>('[data-artwork-connection]')?.value || undefined;
        const selectedConn = selectedConnId ? this.imageConnections.find(c => c.id === selectedConnId) : undefined;
        const request:FrontendRequest={ type:'vn_prepare_image',chatId:this.turn.chatId,messageId:this.turn.messageId,sourceFingerprint:this.turn.sourceFingerprint,jobId:this.selectedJob,
          ...(this.el<HTMLSelectElement>('[data-template]').value ? {templateId:this.el<HTMLSelectElement>('[data-template]').value} : {}),
          ...(selectedConnId && selectedConnId !== record?.connectionId ? { connectionId: selectedConnId, ...(selectedConn?.model ? { model: selectedConn.model } : {}) } : {}),
          ...(draft ? {edits:{prompt:draft.prompt,negativePrompt:effectiveDraftNegative,parameters}} : {})};
        this.beginPreparation(this.selectedJob);this.render();this.send(request);
      } catch(error) {this.showError(error instanceof Error ? error.message : String(error));}
    };
    this.el<HTMLButtonElement>('[data-replan]').onclick = () => {
      if (!this.turn || this.replanning || this.el<HTMLButtonElement>('[data-replan]').disabled) return;
      this.replanning = true; this.render();
      this.send({type:'vn_replan_turn',version:1,...this.recoveryScope()});
    };
    this.el<HTMLButtonElement>('[data-copy-diagnostic]').onclick = async () => {
      try { await navigator.clipboard.writeText(this.diagnosticText()); this.setNotice('Diagnostics copied.'); }
      catch { this.setNotice('Clipboard unavailable. You can select the diagnostic text to copy it.'); }
    };
    this.el<HTMLSelectElement>('[data-subject-mode]').onchange=()=>{
      const mode=this.el<HTMLSelectElement>('[data-subject-mode]').value;
      const none=mode==='environment';
      const ensemble=mode==='ensemble_member';
      const picker=this.el<HTMLSelectElement>('[data-template]');
      const desired=none?'none':ensemble?'ensemble':'one';
      if(this.templates.find(t=>t.id===picker.value)?.subjectMode!==desired) {
        picker.value=this.templates.find(t=>t.category===(none?'environment':ensemble?'action':'portrait') && t.subjectMode===desired)?.id??this.templates.find(t=>t.subjectMode===desired)?.id??picker.value;
      }
      this.renderRecoveryMode();
    };
    this.el<HTMLSelectElement>('[data-subject-slot]').onchange=()=>this.syncEnsembleSlotSelection();
    this.el<HTMLSelectElement>('[data-subject-roster]').onchange=()=>{
      const rosterId=this.el<HTMLSelectElement>('[data-subject-roster]').value;
      const candidate=rosterId?this.activeSubjectCandidates().find(c=>(c.rosterId??`name:${c.name}`)===rosterId):undefined;
      if(candidate){
        this.el<HTMLInputElement>('[data-subject-name]').value=candidate.name;
        this.el<HTMLTextAreaElement>('[data-subject-appearance]').value=candidate.appearance??'';
        if(candidate.attire!==undefined)this.el<HTMLInputElement>('[data-subject-attire]').value=candidate.attire;
      }
      this.updateRosterDisambiguationHint();
    };
    this.el<HTMLInputElement>('[data-subject-name]').onchange=()=>{
      const name=this.el<HTMLInputElement>('[data-subject-name]').value;
      if(this.el<HTMLSelectElement>('[data-subject-mode]').value!=='ensemble_member'){
        this.el<HTMLTextAreaElement>('[data-subject-appearance]').value=this.activeSubjectCandidates().find(c=>c.name===name)?.appearance??'';
      }
      this.updateRosterDisambiguationHint();
    };
    this.el<HTMLButtonElement>('[data-save-role]').onclick=()=>{
      if(!this.turn) return;
      this.send({type:'vn_set_card_role',version:1,...this.recoveryScope(),role:this.el<HTMLSelectElement>('[data-role]').value as 'auto'|'character'|'scenario'});
    };
    this.el<HTMLButtonElement>('[data-correct]').onclick=()=>{
      if(!this.turn || this.preparing.has(this.selectedJob)) return;
      const mode=this.el<HTMLSelectElement>('[data-subject-mode]').value;
      const environment=mode==='environment';
      const ensemble=mode==='ensemble_member';
      const name=this.el<HTMLInputElement>('[data-subject-name]').value.trim();
      if(!environment && !name) {this.setNotice('Enter the character name first.');return;}
      const record=this.record();
      const templateId=this.el<HTMLSelectElement>('[data-template]').value;
      const saveAppearance=this.el<HTMLInputElement>('[data-save-appearance]').checked;
      const appearance=this.el<HTMLTextAreaElement>('[data-subject-appearance]').value;
      if(ensemble){
        const slotIndex=Math.max(0,Number(this.el<HTMLSelectElement>('[data-subject-slot]').value||'0')||0);
        const slot=this.ensembleSlotsForRecord(record)[slotIndex];
        const rosterVal=this.el<HTMLSelectElement>('[data-subject-roster]').value;
        const candidate=rosterVal?this.activeSubjectCandidates().find(c=>(c.rosterId??`name:${c.name}`)===rosterVal):undefined;
        const attireInput=this.el<HTMLInputElement>('[data-subject-attire]').value;
        const attire=attireInput.trim()?attireInput:undefined;
        const reviewId=record?.state==='review'?record.requestId:undefined;
        if(reviewId)this.rebuilding.add(reviewId);else this.beginPreparation(this.selectedJob);
        this.render();
        this.send({
          type:'vn_correct_image_subject',version:1,...this.recoveryScope(),jobId:this.selectedJob,
          ...(reviewId?{reviewRequestId:reviewId}:{}),templateId,
          subject:{
            kind:'ensemble_member',slotIndex,...(slot?.slotId?{slotId:slot.slotId}:{}),
            ...(candidate?.rosterId?{rosterId:candidate.rosterId}:{}),
            name,appearance,...(attire!==undefined?{attire}:{}),saveAppearance
          }
        });
        return;
      }
      const reviewId=record?.state==='review'?record.requestId:undefined;
      if(reviewId)this.rebuilding.add(reviewId);else this.beginPreparation(this.selectedJob);
      this.render();
      this.send({type:'vn_correct_image_subject',version:1,...this.recoveryScope(),jobId:this.selectedJob,...(reviewId?{reviewRequestId:reviewId}:{}),templateId,
        subject:environment?{kind:'environment',templateId}:{kind:'character',name,appearance,saveAppearance}});
    };
    for(const selector of ['[data-positive]','[data-negative]','[data-parameters]']){
      const input=this.el<HTMLTextAreaElement>(selector);
      input.addEventListener('compositionstart',()=>{this.composing=true;this.historyFor()?.beginComposition();});
      input.addEventListener('compositionend',()=>{this.historyFor()?.edit(this.editSnapshot(),selector,Date.now());this.historyFor()?.endComposition();this.composing=false;this.updateHistoryButtons();this.scheduleLint();});
    }
    this.el<HTMLButtonElement>('[data-prompt-undo]').onclick=()=>this.movePromptHistory(false);
    this.el<HTMLButtonElement>('[data-prompt-redo]').onclick=()=>this.movePromptHistory(true);
    this.root.addEventListener('keydown',rawEvent=>{const event=rawEvent as KeyboardEvent;if(event.isComposing||this.composing||!(event.ctrlKey||event.metaKey))return;const key=event.key.toLowerCase();if(key==='z'||key==='y'){if(!(event.target instanceof HTMLTextAreaElement)||!event.target.matches('[data-positive],[data-negative],[data-parameters]'))return;event.preventDefault();this.movePromptHistory(key==='y'||event.shiftKey);}});
    this.el<HTMLButtonElement>("[data-copy]").onclick = () => { void this.copy(); };
    this.render();
  }
  private el<T extends HTMLElement>(selector: string): T { return this.root.querySelector<T>(selector)!; }
  private retryQueueJobs=new Set<string>();
  private retryActive:string|null=null;
  setRetryQueue(queue:ImageRetryQueueView):void {
    if(!this.turn||queue.chatId!==this.turn.chatId||queue.messageId!==this.turn.messageId||queue.sourceFingerprint!==this.turn.sourceFingerprint||queue.swipeId!==this.turn.swipeId||queue.revision!==this.turn.revision)return;
    this.retryQueueJobs=new Set(queue.jobIds);this.retryActive=queue.activeJobId;this.render();
  }
  private queuePictures(ids:string[]):void {
    if(!this.turn||!ids.length)return;
    for(const id of ids)this.retryQueueJobs.add(id);
    const request:FrontendRequest={type:"vn_queue_image_retries",version:1,...this.recoveryScope(),revision:this.turn.revision,action:"enqueue",jobIds:ids};
    this.render();try{this.send(request);}catch(error){this.retryQueueJobs.clear();this.showError(error instanceof Error?error.message:String(error));}
  }
  private beginPreparation(jobId:string):void{
    const asset=this.turn?.assets.find(asset=>asset.jobId===jobId);
    const latest=this.turn?.imageRequests?.filter(record=>record.jobId===jobId).at(-1);
    this.preparationStarts.set(jobId,{requestId:latest?.requestId,status:asset?.status,failureId:asset?.failureId});
    this.preparing.add(jobId);
  }
  private prepareSavedScene():void {
    if(!this.turn||this.preparing.has(this.selectedJob))return;
    const jobId=this.selectedJob;this.beginPreparation(jobId);this.render();
    this.send({type:'vn_prepare_image',chatId:this.turn.chatId,messageId:this.turn.messageId,sourceFingerprint:this.turn.sourceFingerprint,jobId});
  }
  private layoutInspector():void {
    const body=this.el<HTMLElement>('[data-studio-body]');
    const sectionEl=this.el<HTMLElement>('section');
    const context=document.createElement('div');context.dataset.context='';context.className='hero-stage';
    context.innerHTML='<button type="button" data-thumbnail disabled aria-label="View selected artwork fullscreen"><img data-preview hidden alt="Selected picture"><div class="hero-placeholder" data-placeholder><div class="hero-placeholder-title" data-placeholder-title>Picture</div><div class="hero-placeholder-sub" data-placeholder-sub></div></div><span data-preview-safe-curtain hidden class="studio-vf-safe-curtain" style="font-size:8.5px;letter-spacing:0">SAFE ZONE</span><div class="hero-top-badges"><span class="status-pill" data-status role="status"></span><span class="zoom-hint"><svg class="ico" aria-hidden="true" style="width:12px;height:12px" viewBox="0 0 24 24"><path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/></svg><span>Fullscreen</span></span></div></button>';
    const opener = context.querySelector<HTMLButtonElement>("[data-thumbnail]")!;
    const openHeroFullscreen = (trigger: HTMLButtonElement) => {
      const img = this.el<HTMLImageElement>('[data-preview]');
      if (!img.src || img.hidden) return;
      const record = this.record();
      const asset = this.turn?.assets.find(entry => entry.jobId === this.selectedJob);
      const title = asset?.stageAsset?.role === 'background' ? 'Scene Background' : asset?.stageAsset?.role === 'portrait' ? 'Character Portrait' : 'Scene Artwork';
      const subtitle = this.turn ? `Reply · Revision ${this.turn.revision}` : undefined;
      FullscreenLightbox.open({
        src: img.src,
        ...(asset?.previousVersions?.[0]?.imageUrl ? { previousSrc: asset.previousVersions[0].imageUrl } : {}),
        title,
        subtitle,
        prompt: record?.prompt,
        negativePrompt: record?.negativePrompt,
        themeSource: this.host,
        opener: trigger,
      });
    };
    opener.addEventListener('click', () => openHeroFullscreen(opener));
    const safeMaskBtn = document.createElement('button');
    safeMaskBtn.type = 'button';
    safeMaskBtn.className = 'chip-btn';
    safeMaskBtn.dataset.toggleSafeMask = '';
    safeMaskBtn.setAttribute('aria-pressed', 'false');
    safeMaskBtn.textContent = 'Safe Zone Overlay';
    safeMaskBtn.onclick = () => {
      const curtain = context.querySelector<HTMLElement>('[data-preview-safe-curtain]');
      if (!curtain) return;
      curtain.hidden = !curtain.hidden;
      const active = !curtain.hidden;
      safeMaskBtn.setAttribute('aria-pressed', String(active));
    };
    const versionsContainer = document.createElement('div');
    versionsContainer.dataset.previousVersionsContainer = '';
    versionsContainer.hidden = true;
    versionsContainer.style.cssText = 'display:flex;flex-direction:column;gap:8px;';
    versionsContainer.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between">
        <strong style="font-size:12px;color:var(--accent)" title="The latest 50 versions per picture are retained.">Previous Versions</strong>
        <small data-versions-count style="opacity:0.75;font-size:10px"></small>
      </div>
      <div data-versions-strip style="display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;scrollbar-width:thin"></div>
    `;
    versionsContainer.append(this.comparison.element);
    const detail=document.createElement('p');detail.dataset.stateDetail='';detail.style.margin='0 0 6px';
    const prereq=document.createElement('div');prereq.dataset.imagePrerequisite='';prereq.hidden=true;
    const prereqText=document.createElement('span');prereqText.dataset.imagePrerequisiteText='';
    const prereqLink=document.createElement('button');prereqLink.type='button';prereqLink.className='chip-btn';prereqLink.dataset.imagePrerequisiteLink='';
    prereq.append(prereqText,prereqLink);
    const navigation=document.createElement('div');navigation.dataset.pictureNavigation='';
    navigation.innerHTML='<div data-picture-triage hidden><button type="button" class="chip-btn" data-filter-attention aria-pressed="false">Needs attention (0)</button><button type="button" class="chip-btn" data-select-unedited>Select unedited held</button><button type="button" class="chip-btn" data-clear-selection hidden>Clear</button><button type="button" class="chip-btn" data-approve-selected disabled>Approve selected (0)</button><small data-batch-call-bound role="status"></small></div><div data-picture-strip role="group" aria-label="Pictures in this reply"></div>';
    navigation.querySelector<HTMLButtonElement>('[data-filter-attention]')!.onclick = () => {
      this.filterAttention = !this.filterAttention;
      this.renderInspector();
    };
    navigation.querySelector<HTMLButtonElement>('[data-select-unedited]')!.onclick = () => {
      for (const record of this.uneditedReviewRecords(this.quickRecords())) {
        this.selectedBatchJobs.add(record.jobId);
      }
      this.renderInspector();
    };
    navigation.querySelector<HTMLButtonElement>('[data-clear-selection]')!.onclick = () => {
      this.selectedBatchJobs.clear();
      this.renderInspector();
    };
    navigation.querySelector<HTMLButtonElement>('[data-approve-selected]')!.onclick = (event) => {
      const reviewable = this.quickRecords();
      const unedited = this.uneditedReviewRecords(reviewable);
      const excludedEditedCount = reviewable.filter((r) => !this.submitted.has(r.requestId) && this.quickEdited(r)).length;
      const assets = this.turn?.assets ?? [];
      const items = unedited
        .filter((r) => this.selectedBatchJobs.has(r.jobId))
        .map((record) => ({
          record,
          index: Math.max(0, assets.findIndex((a) => a.jobId === record.jobId)),
        }));
      if (!items.length) return;
      this.batchReview.show(items, {
        excludedEditedCount,
        dataSaverMode: Boolean(this.config?.dataSaverMode),
        opener: event.currentTarget as HTMLElement,
      });
    };
    navigation.append(this.el('[data-picture]').closest('label')!);
    const editor=document.createElement('div');editor.dataset.promptEditor='';
    for(const selector of ['[data-edit-help]','[data-positive]','[data-negative]','[data-prompt-profile]','[data-combined-count]']){
      if(selector==='[data-combined-count]'){const budgetMeter=document.createElement('div');budgetMeter.dataset.budgetMeter='';budgetMeter.setAttribute('aria-hidden','true');budgetMeter.innerHTML='<div data-budget-fill></div>';editor.append(budgetMeter);}
      const element=this.el(selector);editor.append(element.tagName?.toUpperCase()==='TEXTAREA'?element.closest('label')!:element);
    }
    const dialectPreview = document.createElement("details");
    dialectPreview.dataset.dialectPreview = "";
    dialectPreview.hidden = true;
    dialectPreview.innerHTML = '<summary>Prompt format preview</summary>'
      + '<label>Format<select data-preview-format aria-label="Prompt preview format">'
      + '<option value="current">Current draft</option><option value="prose">Generic prose</option>'
      + '<option value="tags">Generic tags</option><option value="ideogram-json">Ideogram JSON</option>'
      + '<option value="ideogram-prose">Ideogram structured prose</option></select></label>'
      + '<p data-preview-format-status role="status"></p>'
      + '<label>Preview text<textarea data-preview-format-text readonly></textarea></label>';
    dialectPreview.ontoggle = () => this.renderDialectPreview();
    dialectPreview.querySelector("select")!.onchange = () => this.renderDialectPreview();
    editor.append(dialectPreview);
    const enrichSection = document.createElement('div');
    enrichSection.dataset.enrichSection = '';
    enrichSection.style.cssText = 'margin:8px 0;padding:10px;border-radius:10px;background:rgba(255,255,255,0.03);border:1px solid var(--edge);display:flex;flex-direction:column;gap:8px;';
    enrichSection.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <strong style="font-size:12px;color:var(--accent);display:inline-flex;align-items:center;gap:5px">✨ AI Prompt Editor</strong>
        <small data-ai-focus-hint style="opacity:0.78;font-size:11px">Pick a focus chip above or type any edit</small>
      </div>
      <div data-enrich-row style="display:flex;gap:6px;flex-wrap:wrap">
        <input type="text" data-enrich-guidance placeholder="Tell AI what to change (e.g. 'change outfit to rain-soaked coat', 'dramatic rim light')..." maxlength="400" style="flex:1 1 200px;min-height:44px;padding:6px 10px;border-radius:8px;border:1px solid var(--edge);background:var(--vn-shell-field,#101119);color:inherit;font-size:16px" />
        <button type="button" data-enrich-submit class="chip-btn" style="flex:none;min-height:44px;padding:6px 14px;border-color:var(--accent);font-weight:650">✨ Apply with AI</button>
      </div>
    `;
    const validation=document.createElement('small');validation.dataset.validation='';validation.role='alert';validation.hidden=true;editor.append(validation);
    const changed=document.createElement('div');changed.dataset.rewriteChanged='';changed.hidden=true;
    changed.innerHTML='<p>Rewrite ready. Review the wording before generating.</p><p data-revision-count></p><small data-revision-fields></small><p data-revision-scene hidden></p><details><summary>Compare previous wording</summary><p>The draft captured when you requested this rewrite. Your current wording is in the editors above. Counts do not verify that every detail was preserved.</p><ul data-previous-scene hidden></ul><label>Previous positive prompt<textarea readonly data-previous-positive></textarea></label><label>Previous negative prompt<textarea readonly data-previous-negative></textarea></label></details><button type="button" data-restore-wording>Restore previous wording</button>';editor.append(changed);
    const hiddenActions=document.createElement('div');hiddenActions.hidden=true;hiddenActions.dataset.secondaryActions='';
    for(const selector of ['[data-regenerate-prompt]','[data-reset]','[data-copy]','[data-skip]'])hiddenActions.append(this.el(selector));
    const reframe=document.createElement('button');reframe.type='button';reframe.dataset.reframe='';reframe.textContent='Reframe shot';
    const fitModel=document.createElement('button');fitModel.type='button';fitModel.dataset.fitModel='';fitModel.textContent='Fit to model';
    hiddenActions.append(reframe,fitModel);editor.append(hiddenActions);
    const tools=document.createElement('div');tools.dataset.pictureTools='';
    const template=document.createElement('details');template.dataset.templateTools='';template.innerHTML='<summary>Template and framing</summary>';
    for(const selector of ['[data-template]','[data-use-template]','[data-template-confirm]']){const element=this.el(selector);template.append(element.tagName?.toUpperCase()==='SELECT'?element.closest('label')!:element);}tools.append(template);

    const styleTools=document.createElement('details');styleTools.dataset.styleTools='';styleTools.open=false;
    styleTools.innerHTML=`<summary>Style in use</summary>
      <div style="margin:8px 0">
        <div data-active-style-badge style="font-size:11px;font-weight:600;margin-bottom:6px;color:var(--accent,#7c9cff)">
          Style used: <span data-active-style-name style="color:inherit">Neutral / follow the scene</span>
        </div>
        <label>Visual Style<select data-style-select aria-label="Select visual style" style="width:100%;box-sizing:border-box;margin-top:4px"></select></label>
        <button type="button" data-change-style-btn style="margin-top:8px">Apply selected style</button>
        <small style="display:block;margin-top:6px">Preserves scene facts, character identities and camera framing, recompiling with the target style's StyleDNA.</small>
      </div>`;
    tools.append(styleTools);

    const cameraTools=document.createElement('details');cameraTools.dataset.cameraTools='';cameraTools.open=false;
    cameraTools.innerHTML=`<summary>Camera &amp; Director overrides</summary>
      <div style="margin:8px 0">
        <label class="toggle"><input type="checkbox" data-auto-director checked>Auto Director (smart shot choices)</label>
        <div data-manual-camera-controls style="margin-top:8px">
          <div class="studio-camera-grid">
            <label>Shot size<select data-camera-shot-size disabled>
              <option value="">Auto</option>
              <option value="extreme-close-up">Extreme close-up</option>
              <option value="close-up">Close-up</option>
              <option value="medium-close-up">Medium close-up</option>
              <option value="medium">Medium</option>
              <option value="medium-wide">Medium-wide</option>
              <option value="full-body">Full-body</option>
              <option value="wide">Wide</option>
              <option value="establishing">Establishing</option>
              <option value="macro">Macro</option>
            </select></label>
            <label>Angle<select data-camera-angle disabled>
              <option value="">Auto</option>
              <option value="eye-level">Eye-level</option>
              <option value="low-angle">Low-angle</option>
              <option value="high-angle">High-angle</option>
              <option value="overhead">Overhead</option>
              <option value="ground-level">Ground-level</option>
              <option value="three-quarter">Three-quarter</option>
              <option value="profile">Profile</option>
              <option value="over-the-shoulder">Over-the-shoulder</option>
              <option value="dutch-angle">Dutch angle (tilted)</option>
              <option value="worms-eye">Worm’s-eye (looking up)</option>
              <option value="birds-eye">Bird’s-eye (aerial)</option>
              <option value="first-person-pov">First-person POV</option>
              <option value="back-view">Back-view / silhouette</option>
            </select></label>
            <label>Lens feel<select data-camera-lens disabled>
              <option value="">Auto</option>
              <option value="ultrawide">Ultrawide</option>
              <option value="wide">Wide</option>
              <option value="normal">Normal (50mm)</option>
              <option value="portrait">Portrait (85mm)</option>
              <option value="telephoto">Telephoto</option>
              <option value="macro">Macro</option>
              <option value="anamorphic">Anamorphic cinema</option>
              <option value="35mm-street">35mm street</option>
            </select></label>
            <label>Composition<select data-camera-composition disabled>
              <option value="">Auto</option>
              <option value="centered">Centered</option>
              <option value="rule-of-thirds">Rule of thirds</option>
              <option value="symmetrical">Symmetrical</option>
              <option value="layered-depth">Layered depth</option>
              <option value="leading-lines">Leading lines</option>
              <option value="negative-space">Negative space</option>
              <option value="lateral-ensemble">Lateral ensemble</option>
              <option value="frame-within-frame">Frame-within-frame</option>
              <option value="foreground-obstruction">Foreground obstruction</option>
            </select></label>
            <label>Depth of field<select data-camera-depth disabled>
              <option value="">Auto</option>
              <option value="deep">Deep focus</option>
              <option value="moderate">Moderate</option>
              <option value="shallow">Shallow / bokeh</option>
              <option value="selective">Selective</option>
            </select></label>
            <label>Dialogue safe area<select data-camera-safe-area disabled>
              <option value="auto">Auto</option>
              <option value="always">Always reserve bottom</option>
              <option value="off">Off (full bleed)</option>
            </select></label>
          </div>
          <div data-continuity-locks style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 4px">
            <label class="toggle" style="margin:0;flex:1 1 160px;min-height:44px;padding:6px 10px;border:1px solid var(--edge);border-radius:10px;background:var(--vn-shell-field,rgba(255,255,255,.04))"><input type="checkbox" data-lock-subject checked>Lock subject / Outfit</label>
            <label class="toggle" style="margin:0;flex:1 1 160px;min-height:44px;padding:6px 10px;border:1px solid var(--edge);border-radius:10px;background:var(--vn-shell-field,rgba(255,255,255,.04))"><input type="checkbox" data-lock-lighting>Lock atmosphere / Lighting</label>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
            <button type="button" data-camera-reframe style="flex:1 1 120px;min-height:44px">📐 Reframe</button>
            <button type="button" data-camera-relight style="flex:1 1 120px;min-height:44px">☀️ Relight</button>
          </div>
          <button type="button" data-apply-camera style="margin-top:8px;width:100%">Apply camera</button>
        </div>
      </div>`;
    tools.append(cameraTools);

    const modelTools = document.createElement('details'); modelTools.dataset.modelTools = '';
    modelTools.open = false;
    modelTools.innerHTML = `<summary>Image Model &amp; Regeneration</summary>
      <div style="margin:8px 0">
        <div data-active-model-badge style="font-size:11px;font-weight:600;margin-bottom:8px;color:var(--accent,#7c9cff)">
          Generated with: <span data-active-model-name style="font-weight:700;color:inherit">Active Connection Default</span>
        </div>
        <label>Connection Profile
          <select data-artwork-connection aria-label="Select image connection profile" style="width:100%;box-sizing:border-box;margin-top:4px"></select>
        </label>
        <small style="display:block;margin-top:6px;opacity:0.8">Select a connection profile to recompile and regenerate with that provider and model.</small>
        <div data-cost-estimate style="margin-top:8px;padding:8px 10px;border-radius:8px;background:rgba(255,255,255,0.03);border:1px solid var(--edge);font-size:12px"></div>
        <div data-model-status style="display:none;margin-top:8px;padding:8px 10px;border-radius:8px;font-size:12px;line-height:1.4"></div>
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
          <button type="button" data-regenerate-model-single style="font-size:12px;padding:6px 12px">Regenerate with selected profile</button>
          <button type="button" data-regenerate-model-all style="font-size:12px;padding:6px 12px">Regenerate all in scene</button>
          <button type="button" data-set-global-model style="font-size:12px;padding:6px 12px">Set as global default</button>
        </div>
      </div>`;

    const history=document.createElement('details');history.dataset.requestHistory='';history.innerHTML='<summary>Request history</summary>';history.append(this.el('[data-history]'));
    const settings=document.createElement('details');settings.dataset.replySettings='';settings.innerHTML='<summary>Reply and review settings</summary>';
    const toggle=this.el('[data-review]').closest('label')!,help=this.root.querySelector<HTMLElement>('[data-review-help]')??toggle.nextElementSibling;if(help)settings.append(toggle,help);else settings.append(toggle);
    for(const selector of ['[data-card-role]','[data-turn-recovery]','[data-batch-recovery]'])settings.append(this.el(selector));
    const meta=this.el('[data-meta]'),model=this.el('[data-model-help]'),notice=this.el('[data-notice-row]');
    const output=document.createElement('div');output.dataset.outputControls='';
    output.innerHTML='<p data-output-summary role="status"></p><div data-output-fields><label>Image size<select data-output-size aria-label="Image size"></select></label><label data-output-ratio-field>Aspect ratio<select data-output-ratio aria-label="Image aspect ratio"></select></label><small>Published values for this model. Changes apply to this picture only.</small></div>';
    const outputOptions=document.createElement('details');outputOptions.dataset.outputOptions='';outputOptions.innerHTML='<summary>Image size &amp; framing</summary>';outputOptions.append(output);

    const tabs = document.createElement('nav');
    tabs.dataset.studioTabs = '';
    tabs.className = 'studio-tab-bar';
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Artwork studio sections');

    const tabDefs = [
      { id: 'picture', label: 'Picture' },
      { id: 'scene', label: 'Scene' },
      { id: 'advanced', label: 'Advanced' },
    ] as const;

    for (const tab of tabDefs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'studio-tab-btn';
      btn.dataset.tab = tab.id;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', tab.id === 'picture' ? 'true' : 'false');
      btn.textContent = tab.label;
      btn.onclick = () => this.switchTab(tab.id);
      tabs.append(btn);
    }

    const syncTabHeight = () => {
      const measured = typeof tabs.getBoundingClientRect === 'function' ? tabs.getBoundingClientRect().height : 52;
      const height = Math.max(44, Math.ceil(measured || 52));
      this.el('section').style?.setProperty?.('--studio-tab-h', `${height}px`);
    };
    syncTabHeight();
    if (typeof ResizeObserver !== 'undefined') {
      this.tabObserver = new ResizeObserver(syncTabHeight);
      this.tabObserver.observe(tabs);
    }

    const cardHeader = (iconText: string, titleText: string, subtitleText?: string) => {
      const h = document.createElement('div');
      h.className = 'studio-card-header';
      const titleSpan = document.createElement('span');
      titleSpan.className = 'studio-card-title';
      const iconSpan = document.createElement('span');
      iconSpan.textContent = iconText;
      const textSpan = document.createElement('span');
      textSpan.textContent = titleText;
      titleSpan.append(iconSpan, textSpan);
      h.append(titleSpan);
      if (subtitleText) {
        const sub = document.createElement('small');
        sub.style.cssText = 'font-size:11px;opacity:0.75';
        sub.textContent = subtitleText;
        h.append(sub);
      }
      return h;
    };

    const sheetHeader = (titleText: string) => {
      const bar = document.createElement('div');
      bar.className = 'studio-sheet-header';
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.dataset.sheetBack = '';
      backBtn.textContent = '← Hub';
      backBtn.onclick = () => this.switchTab('picture');
      const title = document.createElement('strong');
      title.textContent = titleText;
      const doneBtn = document.createElement('button');
      doneBtn.type = 'button';
      doneBtn.className = 'studio-sheet-done';
      doneBtn.dataset.sheetDone = '';
      doneBtn.textContent = 'Done ✓';
      doneBtn.onclick = () => this.switchTab('picture');
      bar.append(backBtn, title, doneBtn);
      return bar;
    };

    const panelPicture = document.createElement('div');
    panelPicture.className = 'studio-tab-panel';
    panelPicture.dataset.tabPanel = 'picture';
    const hubBatchBar = document.createElement('div');
    hubBatchBar.className = 'studio-hub-batch';
    hubBatchBar.dataset.hubBatch = '';
    hubBatchBar.hidden = true;
    const mkHubBatchBtn = (attr: string, label: string, onClick: () => void) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute(attr, '');
      b.textContent = label;
      b.hidden = true;
      b.onclick = onClick;
      return b;
    };
    const hubBatchApprove = mkHubBatchBtn('data-hub-batch-approve', 'Approve all held', () => this.approveUnedited());
    const hubRetryUnfinished = mkHubBatchBtn('data-hub-retry-unfinished', 'Retry unfinished', () => this.el<HTMLButtonElement>('[data-queue-unfinished]').click());
    const hubStopPending = mkHubBatchBtn('data-hub-stop-pending', 'Stop pending', () => this.el<HTMLButtonElement>('[data-stop-images]').click());
    const hubClearQueue = mkHubBatchBtn('data-hub-clear-queue', 'Clear queued retries', () => this.el<HTMLButtonElement>('[data-clear-retries]').click());
    hubBatchBar.append(hubBatchApprove, hubRetryUnfinished, hubStopPending, hubClearQueue);

    let heroSwipeOrigin: { x: number; y: number } | null = null;
    const stepHeroAsset = (delta: number) => {
      const assets = this.turn?.assets ?? [];
      if (assets.length <= 1) return;
      const currentIdx = Math.max(0, assets.findIndex(a => a.jobId === this.selectedJob));
      const next = assets[(currentIdx + delta + assets.length) % assets.length];
      if (!next || next.jobId === this.selectedJob) return;
      this.selectedJob = next.jobId;
      this.selectedRequest = '';
      this.el<HTMLSelectElement>('[data-picture]').value = next.jobId;
      this.render();
    };
    const startSwipe = (x: number, y: number, target: EventTarget | null) => {
      if (typeof (target as any)?.closest === 'function' && (target as any).closest('button,a,input,select,textarea')) { heroSwipeOrigin = null; return; }
      heroSwipeOrigin = { x, y };
    };
    const finishSwipe = (x: number, y: number) => {
      if (!heroSwipeOrigin) return;
      const dx = x - heroSwipeOrigin.x;
      const dy = y - heroSwipeOrigin.y;
      heroSwipeOrigin = null;
      if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        stepHeroAsset(dx < 0 ? 1 : -1);
      }
    };
    context.addEventListener('pointerdown', (e) => {
      const pe = e as PointerEvent;
      startSwipe(pe.clientX, pe.clientY, pe.target);
    });
    context.addEventListener('pointerup', (e) => {
      const pe = e as PointerEvent;
      finishSwipe(pe.clientX, pe.clientY);
    });
    context.addEventListener('touchstart', (e) => {
      const te = e as TouchEvent;
      const t = te.touches?.[0];
      if (t) startSwipe(t.clientX, t.clientY, te.target);
    });
    context.addEventListener('touchend', (e) => {
      const te = e as TouchEvent;
      const t = te.changedTouches?.[0];
      if (t) finishSwipe(t.clientX, t.clientY);
    });

    const explanation=document.createElement('details');explanation.dataset.pictureExplanation='';explanation.innerHTML='<summary>Why this picture?</summary><p data-picture-explanation-text style="white-space:pre-wrap;overflow-wrap:anywhere"></p>';
    const corrections=document.createElement('details');corrections.dataset.pictureCorrections='';
    corrections.setAttribute('role','group');corrections.setAttribute('aria-label','Correct this picture');
    const correctionTitle=document.createElement('summary');correctionTitle.textContent='What needs changing? (Subject, camera, wording)';corrections.append(correctionTitle);
    const correctionButtons=document.createElement('div');correctionButtons.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:8px 0';
    for(const [goal,label] of [['subject','Person or outfit'],['camera','Camera or framing'],['prompt','Edit wording'],['replacement','Another image']] as const){
      const button=document.createElement('button');button.type='button';button.dataset.correctionGoal=goal;button.textContent=label;
      button.style.cssText='min-height:44px;white-space:normal;overflow-wrap:anywhere';button.onclick=()=>this.openCorrection(goal);correctionButtons.append(button);
    }
    const fixEnsembleBtn = document.createElement('button');
    fixEnsembleBtn.type = 'button';
    fixEnsembleBtn.dataset.fixEnsemblePerson = '';
    fixEnsembleBtn.textContent = 'Fix one person in group shot';
    fixEnsembleBtn.hidden = true;
    fixEnsembleBtn.style.cssText = 'width:100%;min-height:44px;margin:8px 0;padding:10px 12px;border:1px solid color-mix(in srgb,var(--accent) 45%,var(--edge));border-radius:10px;background:color-mix(in srgb,var(--accent) 12%,var(--vn-shell-field,rgba(255,255,255,.04)));color:inherit;font-weight:600;cursor:pointer;text-align:left;';
    fixEnsembleBtn.onclick = () => {
      const recoveryEl = this.el<HTMLDetailsElement>('[data-recovery]');
      recoveryEl.hidden = false;
      recoveryEl.open = true;
      this.el<HTMLSelectElement>('[data-subject-mode]').value = 'ensemble_member';
      this.renderRecoveryMode();
      recoveryEl.scrollIntoView?.({ block: 'nearest' });
      this.el<HTMLSelectElement>('[data-subject-slot]').focus?.();
    };
    const correctionHelp=document.createElement('small');correctionHelp.dataset.correctionHelp='';correctionHelp.setAttribute('role','status');
    correctionHelp.hidden=true;
    corrections.append(correctionButtons);
    const budgetBreakdown = document.createElement('small');
    budgetBreakdown.dataset.budgetBreakdown = '';
    budgetBreakdown.setAttribute('role', 'status');
    budgetBreakdown.hidden = true;
    const hubDialectTip = document.createElement('small');
    hubDialectTip.dataset.hubDialectTip = '';
    hubDialectTip.setAttribute('role', 'status');
    hubDialectTip.hidden = true;

    const captionRow = document.createElement('div');
    captionRow.className = 'hero-caption-row';
    const paragraphEl = document.createElement('small');
    paragraphEl.dataset.paragraph = '';
    captionRow.append(paragraphEl);

    const inlineRecoveryCard = document.createElement('div');
    inlineRecoveryCard.dataset.inlineRecoveryCard = '';
    inlineRecoveryCard.hidden = true;
    inlineRecoveryCard.innerHTML = `<strong data-inline-recovery-title>Picture needs attention</strong><span data-inline-recovery-desc style="font-size:12px;">Add characters, switch to Solo, or retry planning without losing other pictures.</span><div class="chip-row"><button type="button" class="chip-btn" data-inline-solo hidden>Switch to Solo</button><button type="button" class="chip-btn" data-inline-retry-plan>Retry planning</button><button type="button" class="chip-btn" data-inline-edit-cast>Edit cast…</button></div>`;
    inlineRecoveryCard.querySelector<HTMLButtonElement>('[data-inline-solo]')!.onclick = () => {
      const soloTemplate = this.templates.find(t => t.subjectMode === 'one' && t.category === 'portrait') ?? this.templates.find(t => t.subjectMode === 'one');
      if (soloTemplate) {
        this.el<HTMLSelectElement>('[data-template]').value = soloTemplate.id;
        if (this.record()?.state === 'review') this.el<HTMLButtonElement>('[data-use-template]').click();
        else this.el<HTMLButtonElement>('[data-prepare]').click();
      }
    };
    inlineRecoveryCard.querySelector<HTMLButtonElement>('[data-inline-retry-plan]')!.onclick = () => this.el<HTMLButtonElement>('[data-replan]').click();
    inlineRecoveryCard.querySelector<HTMLButtonElement>('[data-inline-edit-cast]')!.onclick = () => {
      this.switchTab('advanced');
      const rec = this.el<HTMLDetailsElement>('[data-recovery]');
      rec.hidden = false;
      rec.open = true;
      rec.scrollIntoView?.({ block: 'nearest' });
    };

    const hostExportRow = document.createElement('div');
    hostExportRow.dataset.hostExportRow = '';
    hostExportRow.className = 'chip-row';
    hostExportRow.hidden = true;
    hostExportRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;';
    const hostAvatarBtn = document.createElement('button');
    hostAvatarBtn.type = 'button';
    hostAvatarBtn.className = 'chip-btn';
    hostAvatarBtn.dataset.setHostAvatar = '';
    hostAvatarBtn.textContent = 'Set as character avatar';
    hostAvatarBtn.title = 'Open a 1:1 square cropper and upload this picture as the active Lumiverse character avatar.';
    hostAvatarBtn.onclick = () => { void this.handleSetHostAvatar(); };
    const hostGalleryBtn = document.createElement('button');
    hostGalleryBtn.type = 'button';
    hostGalleryBtn.className = 'chip-btn';
    hostGalleryBtn.dataset.linkHostGallery = '';
    hostGalleryBtn.textContent = 'Save to Lumiverse gallery';
    hostGalleryBtn.title = 'Link this saved picture to the active Lumiverse character gallery.';
    hostGalleryBtn.onclick = () => { void this.handleLinkHostGallery(); };
    hostExportRow.append(hostAvatarBtn, hostGalleryBtn);

    const leftCol = document.createElement('div');
    leftCol.className = 'picture-left-col';
    leftCol.append(
      context,
      hostExportRow,
      captionRow,
      this.el('[data-scene]'),
      navigation.querySelector('[data-picture-strip]')!,
      inlineRecoveryCard,
      prereq,
    );

    const castSection = document.createElement('div');
    castSection.className = 'studio-section-block';
    castSection.dataset.visibleCastSection = '';
    castSection.innerHTML = `<div class="field-label">Visible Cast · prepares a new preview</div><input type="search" data-cast-search aria-label="Search visible cast" placeholder="Find a character" hidden><div class="chip-row" data-cast-chips></div><details data-cast-comparison hidden><summary>Compare cast changes</summary><p>Review the new preview before approval. Your earlier wording may describe the previous cast. References and positions follow the new cast.</p><div style="white-space:pre-wrap;overflow-wrap:anywhere" data-cast-diff></div><button type="button" class="chip-btn" data-cast-original>Edit previous wording</button></details>`;

    const controlsSection = document.createElement('div');
    controlsSection.className = 'studio-section-block';
    const threeSelects = document.createElement('div');
    threeSelects.className = 'three-selects';

    const templateSelectEl = template.querySelector<HTMLSelectElement>('[data-template]')!;
    const templateLabel = templateSelectEl.closest('label')!;
    templateLabel.className = 'field-label';
    if (templateLabel.firstChild) templateLabel.firstChild.textContent = 'Template';
    templateSelectEl.className = 'select-input';

    // Style sits directly beside Template so a picture can be re-rendered in another look.
    const styleSelectEl = styleTools.querySelector<HTMLSelectElement>('[data-style-select]')!;
    const styleLabel = styleSelectEl.closest('label')!;
    styleLabel.className = 'field-label';
    if (styleLabel.firstChild) styleLabel.firstChild.textContent = 'Style';
    styleSelectEl.className = 'select-input';
    styleSelectEl.removeAttribute('style');
    styleSelectEl.onchange = () => {
      this.pendingStyle = { key: this.styleSelectionKey(), id: styleSelectEl.value };
    };
    const templateStylePair = document.createElement('div');
    templateStylePair.className = 'template-style-pair';
    templateStylePair.append(templateLabel, styleLabel);

    const modelSelectEl = modelTools.querySelector<HTMLSelectElement>('[data-artwork-connection]')!;
    const modelLabel = modelSelectEl.closest('label')!;
    modelLabel.className = 'field-label';
    if (modelLabel.firstChild) modelLabel.firstChild.textContent = 'Model';
    modelSelectEl.className = 'select-input';

    const shapeLabel = document.createElement('label');
    shapeLabel.className = 'field-label';
    shapeLabel.textContent = 'Shape';
    const shapeSelect = document.createElement('select');
    shapeSelect.className = 'select-input';
    shapeSelect.dataset.quickShape = '';
    shapeSelect.setAttribute('aria-label', 'Image shape');
    for (const [val, lbl] of [['auto', 'Auto'], ['16:9', '16:9'], ['1:1', '1:1'], ['3:4', '3:4'], ['9:16', '9:16']] as const) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = lbl;
      shapeSelect.append(opt);
    }
    shapeSelect.onchange = () => {
      try {
        const paramsEl = this.el<HTMLTextAreaElement>('[data-parameters]');
        const params = JSON.parse(paramsEl.value || '{}');
        if (!params || typeof params !== 'object' || Array.isArray(params)) return;
        if (shapeSelect.value === 'auto') delete params.aspectRatio;
        else params.aspectRatio = shapeSelect.value;
        paramsEl.value = JSON.stringify(params, null, 2);
        paramsEl.dispatchEvent(new Event('input', { bubbles: true }));
      } catch (err) {
        this.showError(err instanceof Error ? err.message : String(err));
      }
    };
    shapeLabel.append(shapeSelect);

    threeSelects.append(templateStylePair, modelLabel, shapeLabel);

    const templateApplyRow = document.createElement('div');
    templateApplyRow.className = 'row';
    const useTemplateBtn = template.querySelector<HTMLButtonElement>('[data-use-template]')!;
    useTemplateBtn.className = 'chip-btn';
    const applyStyleBtn = styleTools.querySelector<HTMLButtonElement>('[data-change-style-btn]')!;
    applyStyleBtn.className = 'chip-btn';
    applyStyleBtn.style.marginTop = '0';
    applyStyleBtn.textContent = 'Apply style';
    templateApplyRow.append(useTemplateBtn, applyStyleBtn);

    const cameraStyleWrap = document.createElement('div');
    const enrichInput = enrichSection.querySelector<HTMLInputElement>('[data-enrich-guidance]')!;
    const enrichSubmit = enrichSection.querySelector<HTMLButtonElement>('[data-enrich-submit]')!;
    const focusPrefixMap: Record<string, string> = {
      char: '[Character & Outfit] ',
      loc: '[Scene & Light] ',
      cam: '[Camera & Framing] ',
      action: '[Action Beat] ',
    };
    enrichSubmit.onclick = () => {
      const raw = enrichInput.value.trim();
      const prefix = this.activeAiFocus ? focusPrefixMap[this.activeAiFocus] ?? '' : '';
      const combined = raw && prefix && !raw.startsWith('[') ? `${prefix}${raw}` : raw;
      this.enrichPrompt(combined);
    };
    enrichInput.onkeydown = event => {
      if (event.key !== 'Enter' || event.isComposing || event.repeat) return;
      event.preventDefault();
      event.stopPropagation();
      if (!enrichSubmit.disabled) enrichSubmit.click();
    };
    const quickAutoRewrite = document.createElement('button');
    quickAutoRewrite.type = 'button';
    quickAutoRewrite.className = 'chip-btn';
    quickAutoRewrite.dataset.quickRewriteAuto = '';
    quickAutoRewrite.textContent = '✨ Auto Polish';
    quickAutoRewrite.title = 'Automatically polish wording, lighting, and flow without changing facts';
    quickAutoRewrite.onclick = () => this.enrichPrompt();
    const cancel=document.createElement("button");
    cancel.type="button";
    cancel.dataset.cancelRewrite="";
    cancel.className="chip-btn";
    cancel.textContent="Cancel rewrite";
    cancel.hidden=true;
    cancel.onclick=()=>{
      const record=this.record();
      if(!this.turn||!record||!this.rewriteJobs.has(this.selectedJob))return;
      this.send({type:"vn_cancel_rewrite",version:1,...this.recoveryScope(),revision:this.turn.revision,
        jobId:this.selectedJob,...(record.state==="review"?{reviewId:record.requestId}:{})});
      this.setNotice("Cancellation requested. Your wording is kept.");
    };
    enrichSection.querySelector('[data-enrich-row]')!.append(quickAutoRewrite, cancel);
    const reset=document.createElement("button");
    reset.type="button";
    reset.className="chip-btn";
    reset.dataset.resetDirector="";
    reset.textContent="Reset camera";
    reset.onclick=()=>{
      this.draftFocalPoint={x:50,y:36};
      const auto=this.el<HTMLInputElement>('[data-auto-director]');
      auto.checked=true;
      for(const field of this.root.querySelectorAll<HTMLSelectElement>('[data-manual-camera-controls] select'))field.selectedIndex=0;
      auto.dispatchEvent(new Event("change",{bubbles:true}));
      this.setNotice("Camera overrides reset to Auto Director.");
    };
    cameraStyleWrap.append(reset);

    controlsSection.append(threeSelects, templateApplyRow, template.querySelector('[data-template-confirm]')!, cameraStyleWrap);

    const livePromptStrip = document.createElement('div');
    livePromptStrip.dataset.livePromptStrip = '';
    livePromptStrip.className = 'studio-section-block';
    livePromptStrip.innerHTML = `<div data-live-prompt-head><span class="prompt-strip-title"><span>Live Prompt</span><span data-live-diff-badge hidden>Updated</span></span><div class="chip-row"><button type="button" class="chip-btn" data-live-undo hidden>Undo</button><button type="button" class="chip-btn" data-live-expand>Expand &amp; Edit</button></div></div><div data-live-prompt-preview></div>`;
    livePromptStrip.querySelector<HTMLButtonElement>('[data-live-undo]')!.onclick = () => this.el<HTMLButtonElement>('[data-reset]').click();
    livePromptStrip.querySelector<HTMLButtonElement>('[data-live-expand]')!.onclick = () => {
      this.promptEditorExpanded = !this.promptEditorExpanded;
      this.renderInspector();
    };

    const viewfinder = this.createDirectorViewfinder();
    cameraTools.querySelector('div')?.prepend(viewfinder);
    this.mountPromptEditorEnhancements(editor, enrichSection);
    const editTools=document.createElement('div');editTools.className='chip-row';editTools.dataset.promptEditTools='';editTools.hidden=true;editTools.style.display='none';editTools.innerHTML='<button type="button" class="chip-btn" data-prompt-undo aria-label="Undo prompt edit">Undo</button><button type="button" class="chip-btn" data-prompt-redo aria-label="Redo prompt edit">Redo</button>';
    const editorWrap = document.createElement('div');
    editorWrap.dataset.liveEditorWrap = '';
    editorWrap.append(editTools, editor);
    livePromptStrip.append(editorWrap);

    const rightCol = document.createElement('div');
    rightCol.className = 'picture-right-col';
    rightCol.append(castSection, controlsSection, livePromptStrip);

    const pictureGrid = document.createElement('div');
    pictureGrid.className = 'picture-grid';
    pictureGrid.append(leftCol, rightCol);
    const quickActions = document.createElement('div');
    quickActions.dataset.pictureQuickActions = '';
    const quickHelp = document.createElement('small');
    quickHelp.setAttribute('id', 'studio-quick-retry-help');
    quickHelp.textContent = 'Starts an image request without prompt review. Local prompt edits are excluded.';
    quickActions.append(quickHelp);
    panelPicture.append(pictureGrid, quickActions);

    const panelScene = document.createElement('div');
    panelScene.className = 'studio-tab-panel';
    panelScene.dataset.tabPanel = 'scene';
    panelScene.hidden = true;
    const sceneHead = document.createElement('div');
    sceneHead.className = 'scene-head-row';
    const sceneTitleWrap = document.createElement('div');
    const sceneCountHeading = document.createElement('div');
    sceneCountHeading.className = 'scene-head-title';
    sceneCountHeading.dataset.sceneCountHeading = '';
    sceneCountHeading.textContent = 'Pictures in this reply';
    const overview=document.createElement('p');overview.dataset.pictureOverview='';overview.setAttribute('role','status');overview.setAttribute('aria-atomic','true');
    sceneTitleWrap.append(sceneCountHeading, overview);
    const sceneHeadActions = document.createElement('div');
    sceneHeadActions.className = 'chip-row';
    sceneHeadActions.dataset.sceneHeadActions = '';
    hubBatchBar.className = 'chip-row';
    hubBatchBar.style.cssText = 'padding:0;border:0;background:transparent';
    for (const b of hubBatchBar.querySelectorAll('button')) b.className = 'chip-btn';
    const sceneRegenAllBtn = document.createElement('button');
    sceneRegenAllBtn.type = 'button';
    sceneRegenAllBtn.className = 'chip-btn';
    sceneRegenAllBtn.dataset.sceneRegenAll = '';
    sceneRegenAllBtn.textContent = 'Regenerate all';
    sceneRegenAllBtn.onclick = () => this.el<HTMLButtonElement>('[data-regenerate-model-all]').click();
    sceneHeadActions.append(hubBatchBar, sceneRegenAllBtn);
    sceneHead.append(sceneTitleWrap, sceneHeadActions);

    const sceneModelLabel = document.createElement('label');
    sceneModelLabel.className = 'field-label';
    sceneModelLabel.textContent = 'Apply Model to Whole Scene';
    const sceneModelSelect = document.createElement('select');
    sceneModelSelect.className = 'select-input';
    sceneModelSelect.dataset.sceneModelSelect = '';
    sceneModelSelect.setAttribute('aria-label', 'Apply Model to Whole Scene');
    sceneModelSelect.onchange = () => {
      const connEl = this.el<HTMLSelectElement>('[data-artwork-connection]');
      connEl.value = sceneModelSelect.value;
      connEl.dispatchEvent(new Event('change', { bubbles: true }));
      const selectedText = sceneModelSelect.selectedOptions?.[0]?.textContent ?? 'selected model';
      this.setNotice(`Selected ${selectedText} for the scene. Tap Regenerate all to apply.`);
    };
    sceneModelLabel.append(sceneModelSelect);

    const sceneGrid = document.createElement('div');
    sceneGrid.dataset.studioSceneGrid = '';
    panelScene.append(
      sceneHead,
      sceneModelLabel,
      navigation.querySelector('[data-picture-triage]')!,
      sceneGrid,
      navigation.querySelector('[data-picture]')!.closest('label')!,
    );

    const advCard = (title: string, children: HTMLElement[], open = false) => {
      const d = document.createElement('details');
      d.className = 'adv-box';
      d.open = open;
      const s = document.createElement('summary');
      s.textContent = title;
      const wrap = document.createElement('div');
      wrap.className = 'adv-stack';
      wrap.append(...children);
      d.append(s, wrap);
      return d;
    };
    const genControlsBody = document.createElement('div');
    genControlsBody.dataset.studioGenControls = '';
    genControlsBody.style.cssText = 'display:flex;flex-direction:column;gap:10px;';
    genControlsBody.innerHTML = `
      <small data-gen-model-caption style="opacity:0.78;font-size:11px"></small>
      <div data-gen-group="safety-expansion" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;">
        <label class="toggle" data-gen-safety-wrap style="margin:0"><input type="checkbox" data-gen-safety>Safety checker</label>
        <label class="toggle" data-gen-expansion-wrap style="margin:0"><input type="checkbox" data-gen-expansion>Prompt expansion</label>
      </div>
      <div data-gen-group="seed" style="display:grid;grid-template-columns:1fr auto;gap:8px;align-items:end;">
        <label class="field-label">Seed (blank = random)<input type="number" min="0" step="1" data-gen-seed placeholder="Random" class="select-input"></label>
        <button type="button" class="chip-btn" data-gen-seed-clear style="min-height:44px">Randomize</button>
      </div>
      <div data-gen-group="model-extras" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;">
        <label class="field-label" data-gen-ideogram-wrap>Ideogram Magic Prompt
          <select class="select-input" data-gen-ideogram-magic>
            <option value="">Default</option><option value="OFF">Off</option><option value="AUTO">Auto</option><option value="ON">On</option>
          </select>
        </label>
        <label class="field-label" data-gen-ideogram-style-wrap>Ideogram Style Type
          <select class="select-input" data-gen-ideogram-style>
            <option value="">Default</option><option value="AUTO">Auto</option><option value="GENERAL">General</option><option value="REALISTIC">Realistic</option><option value="DESIGN">Design</option>
          </select>
        </label>
        <label class="field-label" data-gen-muse-wrap>Muse Thinking
          <select class="select-input" data-gen-muse-thinking>
            <option value="">Default</option><option value="high">High / Best</option><option value="low">Low / Quick</option>
          </select>
        </label>
        <label class="field-label" data-gen-recraft-wrap>Recraft Style
          <select class="select-input" data-gen-recraft-style>
            <option value="">Default</option><option value="realistic_image">Realistic</option><option value="digital_illustration">Digital Illustration</option><option value="vector_illustration">Vector</option>
          </select>
        </label>
      </div>
      <div data-gen-group="loras" data-gen-loras-wrap style="display:flex;flex-direction:column;gap:6px;">
        <span class="field-label">Picture LoRAs (up to 3 .safetensors URLs)</span>
        <div data-gen-loras-list style="display:flex;flex-direction:column;gap:6px;"></div>
        <button type="button" class="chip-btn" data-gen-lora-add style="align-self:flex-start">+ Add LoRA</button>
      </div>
    `;
    const generationCard = advCard('Generation Controls (Resolution, Safety, Seed, LoRAs)', [
      output,
      genControlsBody,
      this.el('[data-parameters]').closest('details')!,
    ], false);
    const historyCard = advCard('Previous Versions & History', [versionsContainer, history]);
    const inspectorCard = advCard('Prompt Inspector & Diagnostics', [
      detail,
      meta,
      model,
      budgetBreakdown,
      hubDialectTip,
      this.brief.element,
      explanation,
      this.el('[data-diagnostics]').closest('details')!,
      this.el('[data-provenance]').closest('details')!,
    ]);
    // Keep legacy hidden controls mounted so scene-wide actions and existing handlers stay intact.
    const legacyHidden = document.createElement('div');
    legacyHidden.hidden = true;
    legacyHidden.append(styleTools, modelTools, outputOptions);

    const panelAdvanced = document.createElement('div');
    panelAdvanced.className = 'studio-tab-panel';
    panelAdvanced.dataset.tabPanel = 'advanced';
    panelAdvanced.hidden = true;
    panelAdvanced.append(
      corrections,
      fixEnsembleBtn,
      this.el('[data-recovery]'),
      generationCard,
      cameraTools,
      historyCard,
      inspectorCard,
      settings,
      legacyHidden,
    );
    for (const det of panelAdvanced.querySelectorAll('details')) det.classList.add('adv-box');
    const cardRoleEl = settings.querySelector<HTMLDetailsElement>('[data-card-role]');
    cardRoleEl?.classList.add('adv-box');
    const camQuickRow = document.createElement('div');
    camQuickRow.className = 'chip-row';
    camQuickRow.append(safeMaskBtn);
    cameraTools.querySelector('div')?.append(camQuickRow);
    navigation.remove();
    this.wireGenerationControls(genControlsBody);

    this.el<HTMLButtonElement>('[data-header-prev]').onclick = () => stepHeroAsset(-1);
    this.el<HTMLButtonElement>('[data-header-next]').onclick = () => stepHeroAsset(1);
    this.el<HTMLButtonElement>('[data-header-replan]').onclick = () => this.el<HTMLButtonElement>('[data-replan]').click();

    sectionEl.insertBefore(tabs, body);
    body.replaceChildren(correctionHelp, panelPicture, panelScene, panelAdvanced);
    this.el('[data-studio-footer]').append(notice);
    for(const field of ['positive','negative','parameters']){const note=document.createElement('small');note.dataset.promptLint=field;note.setAttribute('role','status');this.el(`[data-${field}]`).after(note);}
    const actionHelp=document.createElement('small');actionHelp.dataset.actionHelp='';this.el('[data-studio-footer]').append(actionHelp);
    const style=document.createElement('style');style.textContent=PREPARED_BRIEF_CSS;this.root.append(style);
  }
  private createDirectorViewfinder(): HTMLElement {
    const box = document.createElement('div');
    box.dataset.directorViewfinder = '';
    box.className = 'studio-viewfinder';
    const topRow = document.createElement('div');
    topRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap';
    const title = document.createElement('strong');
    title.style.cssText = 'font-size:12px;color:var(--accent)';
    title.textContent = '🎬 Director’s Viewfinder';
    const badge = document.createElement('small');
    badge.dataset.viewfinderSummary = '';
    badge.style.cssText = 'font-size:11px;font-weight:600;opacity:0.85';
    topRow.append(title, badge);

    const frame = document.createElement('div');
    frame.dataset.viewfinderFrame = '';
    frame.className = 'studio-vf-stage';
    const grid = document.createElement('div');
    grid.className = 'studio-vf-grid';
    const subjects = document.createElement('div');
    subjects.dataset.viewfinderSubjects = '';
    subjects.className = 'studio-vf-subjects';
    const curtain = document.createElement('div');
    curtain.dataset.viewfinderSafeCurtain = '';
    curtain.className = 'studio-vf-safe-curtain';
    curtain.textContent = 'VN Dialogue Safe Zone (Bottom 25%)';
    const reticle = document.createElement('div');
    reticle.dataset.vfReticle = '';
    reticle.className = 'studio-vf-reticle';
    reticle.style.left = `${this.draftFocalPoint.x}%`;
    reticle.style.top = `${this.draftFocalPoint.y}%`;
    frame.append(grid, subjects, curtain, reticle);
    let vfDragging = false;
    const updateFocalFromPointer = (ev: PointerEvent) => {
      if ((ev.target as HTMLElement | null)?.closest('.studio-vf-subject-chip')) return;
      const rect = frame.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = Math.round(Math.max(15, Math.min(85, ((ev.clientX - rect.left) / rect.width) * 100)));
      const y = Math.round(Math.max(18, Math.min(72, ((ev.clientY - rect.top) / rect.height) * 100)));
      this.draftFocalPoint = { x, y };
      const autoEl = this.el<HTMLInputElement>('[data-auto-director]');
      if (autoEl.checked) {
        autoEl.checked = false;
        for (const sel of ['[data-camera-shot-size]','[data-camera-angle]','[data-camera-lens]','[data-camera-composition]','[data-camera-depth]','[data-camera-safe-area]']) {
          this.el<HTMLSelectElement>(sel).disabled = false;
        }
      }
      this.syncDirectorViewfinder();
    };
    frame.addEventListener('pointerdown', (ev: PointerEvent) => {
      if ((ev.target as HTMLElement | null)?.closest('.studio-vf-subject-chip')) return;
      vfDragging = true;
      frame.setPointerCapture?.(ev.pointerId);
      updateFocalFromPointer(ev);
    });
    frame.addEventListener('pointermove', (ev: PointerEvent) => {
      if (vfDragging) updateFocalFromPointer(ev);
    });
    frame.addEventListener('pointerup', (ev: PointerEvent) => {
      vfDragging = false;
      frame.releasePointerCapture?.(ev.pointerId);
    });
    frame.addEventListener('pointercancel', () => { vfDragging = false; });

    const sizeRow = document.createElement('div');
    sizeRow.dataset.viewfinderSizePills = '';
    sizeRow.className = 'studio-vf-pill-row';
    sizeRow.setAttribute('aria-label', 'Shot size quick presets');
    const shotSizes = [
      ['extreme-close-up', 'ECU'],
      ['close-up', 'Close-Up'],
      ['medium-close-up', 'Med-Close'],
      ['medium', 'Medium'],
      ['full-body', 'Full-Body'],
      ['wide', 'Wide'],
      ['establishing', 'Establishing']
    ] as const;
    for (const [val, label] of shotSizes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'studio-vf-pill';
      btn.dataset.vfShot = val;
      btn.textContent = label;
      btn.setAttribute('aria-pressed', 'false');
      btn.onclick = () => {
        const auto = this.el<HTMLInputElement>('[data-auto-director]');
        auto.checked = false;
        for (const sel of ['[data-camera-shot-size]','[data-camera-angle]','[data-camera-lens]','[data-camera-composition]','[data-camera-depth]','[data-camera-safe-area]']) {
          this.el<HTMLSelectElement>(sel).disabled = false;
        }
        this.el<HTMLSelectElement>('[data-camera-shot-size]').value = val;
        this.syncDirectorViewfinder();
      };
      sizeRow.append(btn);
    }

    const angleRow = document.createElement('div');
    angleRow.dataset.viewfinderAnglePills = '';
    angleRow.className = 'studio-vf-pill-row';
    angleRow.setAttribute('aria-label', 'Camera angle quick presets');
    const angles = [
      ['eye-level', 'Eye-Level'],
      ['three-quarter', '3/4'],
      ['low-angle', 'Low'],
      ['high-angle', 'High'],
      ['over-the-shoulder', 'OTS'],
      ['profile', 'Profile'],
      ['overhead', 'Overhead']
    ] as const;
    for (const [val, label] of angles) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'studio-vf-pill';
      btn.dataset.vfAngle = val;
      btn.textContent = label;
      btn.setAttribute('aria-pressed', 'false');
      btn.onclick = () => {
        const auto = this.el<HTMLInputElement>('[data-auto-director]');
        auto.checked = false;
        for (const sel of ['[data-camera-shot-size]','[data-camera-angle]','[data-camera-lens]','[data-camera-composition]','[data-camera-depth]','[data-camera-safe-area]']) {
          this.el<HTMLSelectElement>(sel).disabled = false;
        }
        this.el<HTMLSelectElement>('[data-camera-angle]').value = val;
        this.syncDirectorViewfinder();
      };
      angleRow.append(btn);
    }

    box.append(topRow, frame, sizeRow, angleRow);
    return box;
  }

  private activeClauseKey = '';
  private mutedClauses = new Set<string>();
  private pinnedClauses = new Set<string>();

  /** Build the clickable clause pills representing the active request's structured sources. */
  private studioClausesForRecord(): Array<{ key: string; tone: string; label: string; text: string }> {
    const record = this.record();
    const brief = record?.imagePromptMetadata?.brief;
    const styleName = record?.imagePromptMetadata?.sharedStyle?.presetName || record?.imagePromptMetadata?.styleSnapshot?.medium || '';
    const clauses: Array<{ key: string; tone: string; label: string; text: string }> = [];
    if (brief?.subjects) {
      clauses.push({ key: 'char', tone: 'char', label: '🧬 Character DNA', text: brief.subjects });
    }
    if (brief?.scene || brief?.lighting) {
      const locText = [brief.scene, brief.lighting].filter(Boolean).join(', ');
      if (locText) clauses.push({ key: 'loc', tone: 'loc', label: '🏛️ Scene & Light', text: locText });
    }
    if (brief?.framing || record?.imagePromptMetadata?.shotSpec) {
      const ss = record?.imagePromptMetadata?.shotSpec;
      const camText = [brief?.framing, ss ? `${ss.camera.shotSize}, ${ss.camera.angle}, ${ss.camera.lens} lens, ${ss.composition.mode}` : ''].filter(Boolean).join(' · ');
      if (camText) clauses.push({ key: 'cam', tone: 'cam', label: '🎥 Camera & Framing', text: camText });
    }
    if (brief?.action) {
      clauses.push({ key: 'action', tone: 'cam', label: '🎬 Action Beat', text: brief.action });
    }
    if (styleName || record?.imagePromptMetadata?.styleSnapshot?.prefix) {
      const stText = [styleName, record?.imagePromptMetadata?.styleSnapshot?.prefix].filter(Boolean).join(' — ');
      clauses.push({ key: 'style', tone: 'style', label: '🎨 Shared Style', text: stText });
    }
    return clauses;
  }

  /** Collect raw clause texts currently pinned by the user (excluding muted clauses). */
  private currentPinnedClauseTexts(): string[] {
    if (!this.pinnedClauses.size) return [];
    return this.studioClausesForRecord()
      .filter((c) => this.pinnedClauses.has(c.key) && !this.mutedClauses.has(c.key) && c.text.trim())
      .map((c) => c.text.trim().slice(0, 300))
      .slice(0, 8);
  }
  private mountPromptEditorEnhancements(editor: HTMLElement, enrichSection?: HTMLElement): void {
    const posLabel = editor.querySelector<HTMLElement>('[data-positive]')?.closest('label') ?? null;
    const clauseBar = document.createElement('div');
    clauseBar.dataset.promptClauseBar = '';
    clauseBar.className = 'studio-clause-bar';
    clauseBar.setAttribute('aria-label', 'Prompt source clauses');

    const inspector = document.createElement('div');
    inspector.dataset.clauseInspector = '';
    inspector.className = 'studio-clause-inspector';
    inspector.hidden = true;
    const inspHead = document.createElement('div');
    inspHead.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px';
    const inspTitle = document.createElement('strong');
    inspTitle.dataset.clauseInspectorTitle = '';
    const inspClose = document.createElement('button');
    inspClose.type = 'button';
    inspClose.textContent = '×';
    inspClose.style.cssText = 'min-height:44px;min-width:44px;width:44px;padding:0;font-size:18px';
    inspClose.onclick = () => { this.activeClauseKey = ''; this.syncPromptClausePills(); };
    inspHead.append(inspTitle, inspClose);
    const inspText = document.createElement('pre');
    inspText.dataset.clauseInspectorText = '';
    inspText.className = 'studio-clause-inspector-text';
    const inspActions = document.createElement('div');
    inspActions.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap';
    const copyClauseBtn = document.createElement('button');
    copyClauseBtn.type = 'button';
    copyClauseBtn.style.cssText = 'min-height:44px;min-width:44px;padding:6px 12px;font-size:11px';
    copyClauseBtn.textContent = 'Copy clause';
    copyClauseBtn.onclick = async () => {
      const txt = inspText.textContent ?? '';
      if (!txt) return;
      try { await navigator.clipboard.writeText(txt); this.setNotice('Clause copied.'); }
      catch { this.setNotice('Copy unavailable here.'); }
    };
    const appendClauseBtn = document.createElement('button');
    appendClauseBtn.type = 'button';
    appendClauseBtn.style.cssText = 'min-height:44px;min-width:44px;padding:6px 12px;font-size:11px;border-color:var(--accent)';
    appendClauseBtn.textContent = 'Append to prompt';
    appendClauseBtn.onclick = () => {
      const txt = (inspText.textContent ?? '').trim();
      const field = this.el<HTMLTextAreaElement>('[data-positive]');
      if (!txt || field.readOnly) return;
      const cur = field.value.trim();
      field.value = cur ? `${cur}, ${txt}` : txt;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      this.setNotice('Appended clause to prompt draft.');
    };
    inspActions.append(copyClauseBtn, appendClauseBtn);
    inspector.append(inspHead, inspText, inspActions);

    const quickBar = document.createElement('div');
    quickBar.dataset.promptQuickBar = '';
    quickBar.className = 'studio-quickbar';
    const quickUndo = document.createElement('button');
    quickUndo.type = 'button';
    quickUndo.dataset.quickUndo = '';
    quickUndo.textContent = '↶ Undo';
    quickUndo.onclick = () => this.movePromptHistory(false);
    const quickRedo = document.createElement('button');
    quickRedo.type = 'button';
    quickRedo.dataset.quickRedo = '';
    quickRedo.textContent = '↷ Redo';
    quickRedo.onclick = () => this.movePromptHistory(true);
    const quickCopy = document.createElement('button');
    quickCopy.type = 'button';
    quickCopy.textContent = '📋 Copy';
    quickCopy.onclick = () => { void this.copy(); };
    const quickFit = document.createElement('button');
    quickFit.type = 'button';
    quickFit.dataset.quickFit = '';
    quickFit.textContent = '✨ Fit';
    quickFit.onclick = () => this.el<HTMLButtonElement>('[data-fit-model]')?.click();
    const quickReframe = document.createElement('button');
    quickReframe.type = 'button';
    quickReframe.dataset.quickReframe = '';
    quickReframe.textContent = '📐 Reframe';
    quickReframe.onclick = () => this.el<HTMLButtonElement>('[data-reframe]')?.click();
    const quickExpand = document.createElement('button');
    quickExpand.type = 'button';
    quickExpand.dataset.promptExpand = '';
    quickExpand.textContent = '⤢ Expand';
    quickExpand.onclick = () => {
      const ta = this.el<HTMLTextAreaElement>('[data-positive]');
      const expanded = ta.dataset.expanded === 'true';
      if (expanded) {
        delete ta.dataset.expanded;
        quickExpand.textContent = '⤢ Expand';
      } else {
        ta.dataset.expanded = 'true';
        quickExpand.textContent = '⤡ Compact';
      }
    };
    const quickReset = document.createElement('button');
    quickReset.type = 'button';
    quickReset.dataset.quickReset = '';
    quickReset.textContent = '↺ Reset';
    quickReset.onclick = () => this.el<HTMLButtonElement>('[data-reset]')?.click();
    const quickSkip = document.createElement('button');
    quickSkip.type = 'button';
    quickSkip.dataset.quickSkip = '';
    quickSkip.textContent = '⏭ Skip';
    quickSkip.onclick = () => this.el<HTMLButtonElement>('[data-skip]')?.click();
    quickBar.append(quickUndo, quickRedo, quickCopy, quickFit, quickReframe, quickExpand, quickReset, quickSkip);

    editor.insertBefore(clauseBar, posLabel);
    if (enrichSection) editor.insertBefore(enrichSection, posLabel);
    editor.insertBefore(inspector, posLabel);
    editor.insertBefore(quickBar, posLabel);
  }

  private syncDirectorViewfinder(): void {
    const vf = this.root.querySelector<HTMLElement>('[data-director-viewfinder]');
    if (!vf) return;
    const record = this.record();
    const shotSpec = record?.imagePromptMetadata?.shotSpec ?? record?.shotSpec;
    const auto = this.el<HTMLInputElement>('[data-auto-director]').checked;
    const activeShot = (!auto ? this.el<HTMLSelectElement>('[data-camera-shot-size]').value : '') || shotSpec?.camera.shotSize || 'medium';
    const activeAngle = (!auto ? this.el<HTMLSelectElement>('[data-camera-angle]').value : '') || shotSpec?.camera.angle || 'eye-level';
    const safeMode = !auto ? this.el<HTMLSelectElement>('[data-camera-safe-area]').value : (shotSpec?.safeArea ? 'always' : 'auto');
    const compMode = (!auto ? this.el<HTMLSelectElement>('[data-camera-composition]').value : '') || shotSpec?.composition.mode || 'rule-of-thirds';

    const summary = vf.querySelector<HTMLElement>('[data-viewfinder-summary]');
    if (summary) summary.textContent = `${auto ? 'Auto' : 'Manual'} · ${activeShot} · ${activeAngle} · ${compMode}${!auto ? ` · Focus ${this.draftFocalPoint.x}%,${this.draftFocalPoint.y}%` : ''}`;
    const camHubSub = this.root.querySelector<HTMLElement>('[data-hub-sub="camera"]');
    if (camHubSub) camHubSub.textContent = `${auto ? 'Auto' : 'Manual'} · ${activeShot}`;

    const frame = vf.querySelector<HTMLElement>('[data-viewfinder-frame]');
    if (frame) {
      const params = record?.parameters as Record<string, unknown> | undefined;
      const ratioRaw = String(params?.aspectRatio ?? params?.aspect_ratio ?? '16:9');
      frame.style.aspectRatio = ratioRaw === '9:16' ? '9 / 16' : ratioRaw === '1:1' ? '1 / 1' : ratioRaw === '4:3' ? '4 / 3' : ratioRaw === '3:4' ? '3 / 4' : '16 / 9';
      const reticle = frame.querySelector<HTMLElement>('[data-vf-reticle]');
      if (reticle) {
        reticle.style.left = `${this.draftFocalPoint.x}%`;
        reticle.style.top = `${this.draftFocalPoint.y}%`;
      }
    }
    const curtain = vf.querySelector<HTMLElement>('[data-viewfinder-safe-curtain]');
    if (curtain) curtain.hidden = safeMode === 'off';

    const subjectsBox = vf.querySelector<HTMLElement>('[data-viewfinder-subjects]');
    if (subjectsBox) {
      subjectsBox.replaceChildren();
      const placements = shotSpec?.composition.subjectPlacements ?? [];
      const cyclePlacement = () => {
        const autoEl = this.el<HTMLInputElement>('[data-auto-director]');
        if (autoEl.checked) {
          autoEl.checked = false;
          for (const sel of ['[data-camera-shot-size]','[data-camera-angle]','[data-camera-lens]','[data-camera-composition]','[data-camera-depth]','[data-camera-safe-area]']) {
            this.el<HTMLSelectElement>(sel).disabled = false;
          }
        }
        const compSel = this.el<HTMLSelectElement>('[data-camera-composition]');
        const cycle = ['rule-of-thirds', 'centered', 'layered-depth'];
        const curIdx = cycle.indexOf(compSel.value);
        compSel.value = cycle[(curIdx + 1) % cycle.length]!;
        this.syncDirectorViewfinder();
      };
      if (placements.length > 0) {
        for (const p of placements.slice(0, 4)) {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'studio-vf-subject-chip';
          chip.textContent = `${p.subject || 'Subject'} (${p.horizontal}, ${p.depth})`;
          chip.title = 'Click to cycle composition framing for this subject';
          chip.onclick = cyclePlacement;
          subjectsBox.append(chip);
        }
      } else {
        const names = record?.imagePromptMetadata?.brief?.subjectPreparation?.name
          ? [record.imagePromptMetadata.brief.subjectPreparation.name]
          : (record?.imagePromptMetadata?.brief?.subjects
            ? record.imagePromptMetadata.brief.subjects.split('\n').map(l => l.split(':')[0]?.trim() || '').filter(Boolean)
            : []);
        for (const name of (names.length ? names : ['Scene Focus']).slice(0, 4)) {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'studio-vf-subject-chip';
          chip.textContent = name;
          chip.title = 'Click to cycle composition framing';
          chip.onclick = cyclePlacement;
          subjectsBox.append(chip);
        }
      }
    }

    for (const pill of vf.querySelectorAll<HTMLButtonElement>('[data-vf-shot]')) {
      pill.setAttribute('aria-pressed', String(pill.dataset.vfShot === activeShot));
    }
    for (const pill of vf.querySelectorAll<HTMLButtonElement>('[data-vf-angle]')) {
      pill.setAttribute('aria-pressed', String(pill.dataset.vfAngle === activeAngle));
    }
  }

  private syncPromptClausePills(): void {
    const bar = this.root.querySelector<HTMLElement>('[data-prompt-clause-bar]');
    const inspector = this.root.querySelector<HTMLElement>('[data-clause-inspector]');
    if (!bar || !inspector) return;
    const clauses = this.studioClausesForRecord();

    bar.replaceChildren();
    bar.hidden = clauses.length === 0;
    if (!clauses.some(c => c.key === this.activeClauseKey)) this.activeClauseKey = '';

    const focusPlaceholders: Record<string, string> = {
      char: "Describe character, outfit, pose, or expression change...",
      loc: "Describe lighting, weather, mood, or setting change...",
      cam: "Describe camera angle, distance, or framing change...",
      action: "Describe what the characters are doing in this moment...",
    };
    const focusHints: Record<string, string> = {
      char: "Editing: Character & Outfit",
      loc: "Editing: Scene & Light",
      cam: "Editing: Camera & Framing",
      action: "Editing: Action Beat",
    };

    for (const clause of clauses) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'studio-clause-pill';
      btn.dataset.tone = clause.tone;
      const isMuted = this.mutedClauses.has(clause.key);
      const isPinned = this.pinnedClauses.has(clause.key);
      const isFocused = this.activeAiFocus === clause.key;
      btn.dataset.muted = String(isMuted);
      btn.dataset.pinned = String(isPinned);
      if (isFocused) btn.style.cssText = 'border-color:var(--accent);background:color-mix(in srgb,var(--accent) 22%,transparent);';
      else if (isMuted) btn.style.cssText = 'opacity:0.45;text-decoration:line-through;';
      btn.textContent = isMuted ? `🔇 ${clause.label}` : isPinned ? `📌 ${clause.label}` : clause.label;
      btn.setAttribute('aria-pressed', String(isFocused));
      btn.onclick = () => {
        if (clause.key === 'char' || clause.key === 'loc' || clause.key === 'cam' || clause.key === 'action') {
          this.activeAiFocus = this.activeAiFocus === clause.key ? '' : clause.key;
          const hintEl = this.root.querySelector<HTMLElement>('[data-ai-focus-hint]');
          const inputEl = this.root.querySelector<HTMLInputElement>('[data-enrich-guidance]');
          if (hintEl) hintEl.textContent = this.activeAiFocus ? (focusHints[this.activeAiFocus] ?? '') : 'Pick a focus chip above or type any edit';
          if (inputEl) {
            inputEl.placeholder = this.activeAiFocus
              ? (focusPlaceholders[this.activeAiFocus] ?? '')
              : "Tell AI what to change (e.g. 'change outfit to rain-soaked coat', 'dramatic rim light')...";
            if (this.activeAiFocus) inputEl.focus({ preventScroll: true });
          }
        } else {
          this.activeClauseKey = this.activeClauseKey === clause.key ? '' : clause.key;
        }
        this.syncPromptClausePills();
      };
      bar.append(btn);
    }
    if (clauses.length > 0) {
      const inspectToggle = document.createElement('button');
      inspectToggle.type = 'button';
      inspectToggle.className = 'studio-clause-pill';
      inspectToggle.textContent = this.activeClauseKey ? 'Hide source' : 'Inspect source';
      inspectToggle.onclick = () => {
        this.activeClauseKey = this.activeClauseKey ? '' : (this.activeAiFocus || clauses[0]!.key);
        this.syncPromptClausePills();
      };
      bar.append(inspectToggle);
    }

    const active = clauses.find(c => c.key === this.activeClauseKey);
    inspector.hidden = !active;
    if (active) {
      const title = inspector.querySelector<HTMLElement>('[data-clause-inspector-title]');
      const bodyText = inspector.querySelector<HTMLElement>('[data-clause-inspector-text]');
      if (title) title.textContent = active.label;
      if (bodyText) bodyText.textContent = active.text;

      let actionsRow = inspector.querySelector<HTMLElement>('[data-clause-inspector-actions]');
      if (!actionsRow) {
        actionsRow = document.createElement('div');
        actionsRow.setAttribute('data-clause-inspector-actions', '');
        actionsRow.style.cssText = 'display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;';
        inspector.append(actionsRow);
      }
      actionsRow.replaceChildren();

      const applyMutedFilterToDraft = (keyToToggle: string, muteNow: boolean) => {
        const promptInput = this.root.querySelector<HTMLTextAreaElement>('[data-positive]');
        if (!promptInput || promptInput.readOnly) return;
        const clauseObj = clauses.find(c => c.key === keyToToggle);
        if (!clauseObj) return;
        const snippet = clauseObj.text.trim();
        if (!snippet) return;
        if (muteNow) {
          if (promptInput.value.includes(snippet)) {
            promptInput.value = promptInput.value.replace(snippet, '').replace(/\s{2,}/g, ' ').replace(/\.\s*\./g, '.').trim();
            promptInput.dispatchEvent(new Event('input', { bubbles: true }));
          }
        } else if (!promptInput.value.includes(snippet)) {
          promptInput.value = promptInput.value ? `${promptInput.value.trim()} ${snippet}` : snippet;
          promptInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
      };

      const isMuted = this.mutedClauses.has(active.key);
      const isSolo = !isMuted && clauses.filter(c => c.key !== active.key).every(c => this.mutedClauses.has(c.key)) && clauses.length > 1;

      const muteBtn = document.createElement('button');
      muteBtn.type = 'button';
      muteBtn.setAttribute('data-clause-mute', '');
      muteBtn.textContent = isMuted ? '🔊 Unmute' : '🔇 Mute';
      muteBtn.style.cssText = 'min-height:44px;min-width:44px;padding:6px 12px;border-radius:6px;font-size:11px;font-weight:600;cursor:pointer;';
      muteBtn.onclick = () => {
        const nextMute = !this.mutedClauses.has(active.key);
        if (nextMute) this.mutedClauses.add(active.key);
        else this.mutedClauses.delete(active.key);
        applyMutedFilterToDraft(active.key, nextMute);
        this.syncPromptClausePills();
      };

      const soloBtn = document.createElement('button');
      soloBtn.type = 'button';
      soloBtn.setAttribute('data-clause-solo', '');
      soloBtn.textContent = isSolo ? '✨ Un-solo' : '🎯 Solo';
      soloBtn.style.cssText = 'min-height:44px;min-width:44px;padding:6px 12px;border-radius:6px;font-size:11px;font-weight:600;cursor:pointer;';
      soloBtn.onclick = () => {
        if (isSolo) {
          for (const c of clauses) {
            if (this.mutedClauses.has(c.key)) {
              this.mutedClauses.delete(c.key);
              applyMutedFilterToDraft(c.key, false);
            }
          }
        } else {
          this.mutedClauses.delete(active.key);
          applyMutedFilterToDraft(active.key, false);
          for (const c of clauses) {
            if (c.key !== active.key) {
              this.mutedClauses.add(c.key);
              applyMutedFilterToDraft(c.key, true);
            }
          }
        }
        this.syncPromptClausePills();
      };

      const isPinned = this.pinnedClauses.has(active.key);
      const pinBtn = document.createElement('button');
      pinBtn.type = 'button';
      pinBtn.setAttribute('data-clause-pin', '');
      pinBtn.setAttribute('aria-pressed', String(isPinned));
      pinBtn.textContent = isPinned ? '📌 Pinned' : '📌 Pin clause';
      pinBtn.style.cssText = 'min-height:44px;min-width:44px;padding:6px 12px;border-radius:6px;font-size:11px;font-weight:600;cursor:pointer;';
      pinBtn.onclick = () => {
        if (this.pinnedClauses.has(active.key)) this.pinnedClauses.delete(active.key);
        else {
          this.mutedClauses.delete(active.key);
          this.pinnedClauses.add(active.key);
        }
        this.syncPromptClausePills();
      };

      actionsRow.append(pinBtn, muteBtn, soloBtn);
    }
  }

  /** Navigation only: the selected request's existing actions retain approval and dispatch. */
  private openCorrection(goal:'subject'|'camera'|'prompt'|'replacement'):void {
    const help=this.el('[data-correction-help]');
    help.hidden=false;
    if(goal==='replacement'){
      const action=this.replacementAction();if(!action)return;
      help.textContent='Review the selected picture and prompt. The action below states whether it prepares a preview or starts an image request.';
      this.switchTab('picture');
      action.scrollIntoView({block:'nearest'});action.focus({preventScroll:true});return;
    }
    if(goal==='subject'&&!this.el('[data-recovery]').hidden){
      help.textContent='Correct this picture’s person or outfit below. Preparing a preview does not generate an image.';
      this.navigateBrief('subject');return;
    }
    if(goal==='camera'){
      help.textContent='Adjust the existing camera controls. Preparing a new preview still requires its explicit action.';
      this.navigateBrief('template');return;
    }
    help.textContent=goal==='subject'?'Edit the current wording to correct the person or outfit. Review it before generating.':'Edit the positive and negative wording. Your changes remain a local draft until you use an action.';
    this.navigateBrief('prompt');
  }
  private replacementAction():HTMLButtonElement|undefined {
    return Array.from(this.el('[data-studio-footer]').querySelectorAll<HTMLButtonElement>('button')).find(button=>
      button.matches('[data-primary-repair],[data-generate],[data-prepare],[data-retry-image]')&&!button.hidden&&!button.disabled);
  }
  private updateCorrectionNavigation():void {
    const selected=Boolean(this.turn?.assets.some(asset=>asset.jobId===this.selectedJob));
    this.el('[data-picture-corrections]').hidden=!selected||Boolean(this.planningChat)||this.turn?.status==='planning';
    for(const button of this.root.querySelectorAll<HTMLButtonElement>('[data-correction-goal]')){
      const goal=button.dataset.correctionGoal;
      const needsWording=goal==='prompt'||(goal==='subject'&&this.el('[data-recovery]').hidden);
      button.disabled=!selected||(goal==='replacement'?!this.replacementAction():goal==='camera'?this.el<HTMLSelectElement>('[data-template]').disabled:needsWording?this.el<HTMLTextAreaElement>('[data-positive]').readOnly:false);
    }
  }
  private diagnosticText(): string {
    const asset = this.turn?.assets.find(entry => entry.jobId === this.selectedJob);
    const d = asset?.diagnostic;
    return d ? [`Status: ${d.status.replaceAll('_', ' ')}`, `Subject: ${d.subject ?? 'None'}`, `Template: ${d.template ?? 'Legacy / unavailable'}`, `SimTracker: ${d.tracker}`, `Story reader: ${d.planner ?? 'Unavailable'}`, d.explanation, ...(asset?.previousImage ? ['The previous picture is displayed while its replacement waits or fails.'] : [])].join('\n') : 'Diagnostics are unavailable for this older picture. Refresh the reader after updating.';
  }
  private updateCorrectionScope():void{
    const save=this.el<HTMLInputElement>('[data-save-appearance]').checked;
    this.el('[data-correction-scope]').textContent=save?'Preparing this preview also saves the appearance for this named character in this chat. Existing held prompts and pictures keep their snapshots.':'This picture only. Preparing the preview does not save a chat-wide appearance override.';
  }
  private navigateBrief(destination:BriefDestination):void{
    let invalidParameters=false;
    if(destination==='output'){
      try{JSON.parse(this.el<HTMLTextAreaElement>('[data-parameters]').value);}catch{invalidParameters=true;}
    }
    const selector=destination==='prompt'?'[data-positive]':destination==='subject'?'[data-subject-mode]':destination==='template'?'[data-template]':this.el('[data-output-options]').hidden||this.el('[data-output-fields]').hidden?'[data-parameters]':'[data-output-size]';
    const target=this.el<HTMLElement>(invalidParameters?'[data-parameters]':selector);
    const panel=target.closest<HTMLElement>('[data-tab-panel]')?.dataset.tabPanel;
    this.switchTab(destination==='prompt'?'prompt':panel??'picture');
    for(let parent=target.parentElement;parent;parent=parent.parentElement)if(parent.tagName?.toUpperCase()==='DETAILS')(parent as any).open=true;
    target.scrollIntoView({block:'nearest'});target.focus({preventScroll:true});
  }
  private renderDialectPreview(): void {
    const preview = this.root.querySelector<HTMLDetailsElement>("[data-dialect-preview]");
    if (!preview) return;
    const record = this.record();
    preview.hidden = !record || Boolean(this.planningChat) || this.turn?.status === "planning";
    if (!record || preview.hidden) return;
    const select = this.el<HTMLSelectElement>("[data-preview-format]");
    const key = this.draftKey(record);
    if (preview.dataset.record !== key) {
      preview.dataset.record = key;
      select.value = "current";
    }
    const metadata = record.imagePromptMetadata;
    const shotSpec = record.shotSpec ?? metadata?.shotSpec;
    const outputPlan = record.outputPlan ?? metadata?.outputPlan;
    const canCompare = Boolean(metadata?.brief && shotSpec && outputPlan);
    for (const option of Array.from(select.children) as HTMLOptionElement[]) {
      option.disabled = option.value !== "current" && !canCompare;
    }
    if (!preview.open) return;
    const status = this.el("[data-preview-format-status]");
    const output = this.el<HTMLTextAreaElement>("[data-preview-format-text]");
    if (select.value === "current" || !metadata || !shotSpec || !outputPlan) {
      const draft = this.editSnapshot();
      const profile = record.promptProfileV2 ?? resolveImagePromptProfileV2(record.provider, record.model);
      const maximum = record.promptProfileV2?.hardMaxCharacters ?? record.promptProfile?.maxCharacters ?? profile.hardMaxCharacters;
      const total = draft.prompt.length + draft.negativePrompt.length;
      status.textContent = record.provider + " · " + record.model + " · " + profile.dialect
        + " · " + total.toLocaleString() + " / " + maximum.toLocaleString() + " draft characters. "
        + (profile.negativePolicy === "positive-only" ? "This format uses a positive prompt only. " : "")
        + (canCompare ? "" : "This picture has no saved scene data for alternate format previews.");
      output.value = ["Positive prompt", draft.prompt, "Negative prompt", draft.negativePrompt,
        "Parameters (as edited)", draft.parametersText].join("\n\n");
      return;
    }
    const format = select.value;
    const alternate = resolveImagePromptProfileV2("preview", undefined, format.startsWith("ideogram")
      ? { ideogramPromptMode: format === "ideogram-json" ? "json" : "structured-prose" } : {});
    const profile = format === "tags" ? { ...alternate, dialect: "generic-tags" as const } : alternate;
    try {
      const brief = metadata.brief as Record<string, unknown>;
      const fields = [brief.subject, brief.action, brief.setting, brief.lighting, brief.mood, brief.camera, brief.style]
        .filter((v): v is string => typeof v === "string" && v.trim().length > 0);
      const previewText = format === "ideogram-json"
        ? JSON.stringify({ format, scene: fields.join(", "), aspectRatio: outputPlan.requestedRatio ?? outputPlan.actualRatio ?? "16:9" }, null, 2)
        : format === "tags"
          ? fields.flatMap((f) => f.split(/,\s*/)).filter(Boolean).join(", ")
          : fields.join(". ");
      const count = previewText.length;
      status.textContent = count.toLocaleString() + " / " + profile.hardMaxCharacters.toLocaleString()
        + " characters in this example. Previewed from the saved scene without attached references. Choosing a format here makes no request.";
      output.value = previewText;
    } catch {
      status.textContent = "This saved scene couldn’t be previewed in the selected format.";
      output.value = "";
    }
  }

  private editSnapshot():PromptEditSnapshot{return {prompt:this.el<HTMLTextAreaElement>('[data-positive]').value,negativePrompt:this.el<HTMLTextAreaElement>('[data-negative]').value,parametersText:this.el<HTMLTextAreaElement>('[data-parameters]').value};}
  private historyFor():PromptHistory|undefined {const r=this.record();if(!r||!this.turn)return;const key=JSON.stringify([this.turn.chatId,this.turn.messageId,this.turn.swipeId,this.turn.sourceFingerprint,this.turn.revision,r.jobId,r.requestId,r.state==='review'?'review':'replacement']);let history=this.editHistories.get(key);if(!history){history=new PromptHistory(this.editSnapshot());this.editHistories.set(key,history);while(this.editHistories.size>8)this.editHistories.delete(this.editHistories.keys().next().value!);}return history;}
  private updateHistoryButtons():void{const h=this.historyFor();const disPos=this.el<HTMLTextAreaElement>('[data-positive]').disabled;this.el<HTMLButtonElement>('[data-prompt-undo]').disabled=!h?.canUndo||disPos;this.el<HTMLButtonElement>('[data-prompt-redo]').disabled=!h?.canRedo||disPos;const qUndo=this.root.querySelector<HTMLButtonElement>('[data-quick-undo]');const qRedo=this.root.querySelector<HTMLButtonElement>('[data-quick-redo]');if(qUndo)qUndo.disabled=!h?.canUndo||disPos;if(qRedo)qRedo.disabled=!h?.canRedo||disPos;}
  private movePromptHistory(redo:boolean):void{if(this.composing||this.el<HTMLTextAreaElement>('[data-positive]').disabled)return;const r=this.record(),h=this.historyFor();if(!r||!h)return;const next=redo?h.redo():h.undo();this.el<HTMLTextAreaElement>('[data-positive]').value=next.prompt;this.el<HTMLTextAreaElement>('[data-negative]').value=next.negativePrompt;this.el<HTMLTextAreaElement>('[data-parameters]').value=next.parametersText;this.drafts.set(this.draftKey(r),{prompt:next.prompt,negative:next.negativePrompt,parameters:next.parametersText});this.updateCounts();this.updateHistoryButtons();this.scheduleLint();}
  private scheduleLint():void{if(this.lintTimer)clearTimeout(this.lintTimer);this.lintTimer=setTimeout(()=>{this.lintTimer=null;this.updateInlineLint();},200);}
  private updateInlineLint():void{const record=this.record();for(const field of ['positive','negative','parameters'])this.el(`[data-prompt-lint="${field}"]`).textContent='';if(!record)return;const snapshot=this.editSnapshot();const profile=record.promptProfileV2??{...resolveImagePromptProfileV2(record.provider,record.model),...(record.promptProfile?{hardMaxCharacters:record.promptProfile.maxCharacters}:{})};const result=lintCompiledPrompt({prompt:snapshot.prompt,negativePrompt:snapshot.negativePrompt,profile,brief:record.imagePromptMetadata?.brief,referenceAttachmentKnown:false});for(const field of ['positive','negative'] as const){const messages=[...result.errors,...result.warnings].filter(message=>field==='negative'?message.includes('positive-only'):!message.includes('positive-only'));this.el(`[data-prompt-lint="${field}"]`).textContent=messages.length?`Advisory: ${messages.join(' ')}`:'';}try{const value=JSON.parse(snapshot.parametersText);if(!value||typeof value!=='object'||Array.isArray(value))throw Error();}catch{this.el('[data-prompt-lint="parameters"]').textContent='Parameters must be a JSON object. Your text is kept for editing.';}}
  private draftKey(record:ImageRequestRecord): string {return record.state==='review' ? record.requestId : `replacement:${record.jobId}:${record.requestId}`;}
  private updateCounts(): void {
    const previous=this.previousWording.get(this.selectedJob);
    if(previous){
      const result=promptRevisionSummary(previous,{prompt:this.el<HTMLTextAreaElement>('[data-positive]').value,negative:this.el<HTMLTextAreaElement>('[data-negative]').value});
      const change=result.delta===0?'same length':`${Math.abs(result.delta).toLocaleString()} ${result.delta<0?'fewer':'more'}`;
      this.el('[data-revision-count]').textContent=`Combined: ${result.before.toLocaleString()} → ${result.after.toLocaleString()} characters · ${change}`;
      this.el('[data-revision-fields]').textContent=([['Positive',result.positive],['Negative',result.negative]] as const).map(([name,field])=>`${name}: ${field.before.toLocaleString()} → ${field.after.toLocaleString()}${field.changed?'':' (unchanged)'}`).join(' · ');
      this.el<HTMLTextAreaElement>('[data-previous-positive]').value=previous.prompt;
      this.el<HTMLTextAreaElement>('[data-previous-negative]').value=previous.negative;
      const changed=changedSceneEvidence(previous.sceneEvidence,this.el<HTMLTextAreaElement>('[data-positive]').value);
      const note=this.el('[data-revision-scene]');note.hidden=!changed.length;
      note.textContent=changed.length?`Review ${changed.map(entry=>entry.field).join(' and ')}: the exact previous wording changed. It may have been paraphrased; check who does what and where.`:'';
      const list=this.el('[data-previous-scene]');list.hidden=!previous.sceneEvidence.length;list.replaceChildren();
      for(const entry of previous.sceneEvidence){const item=document.createElement('li');item.textContent=`Previous ${entry.field}: ${entry.text}`;list.append(item);}
    }
    let total=0;
    for(const name of ['positive','negative'] as const) {
      const length=this.el<HTMLTextAreaElement>(`[data-${name}]`).value.length;
      total+=length;
      this.el<HTMLElement>(`[data-${name}-count]`).textContent=`${length.toLocaleString()} characters`;
    }
    const record=this.record(),profile=record?.promptProfile,profileV2=record?.promptProfileV2,isIdeogram=Boolean(record?.model&&/ideogram/i.test(record.model)),maximum=profileV2?.hardMaxCharacters??profile?.maxCharacters??(isIdeogram?10000:IMAGE_PROMPT_MAX_CHARS);
    let error='';
    const posOnly = this.isPositiveOnlyRecord(record);
    const effectiveNeg = posOnly ? '' : this.el<HTMLTextAreaElement>('[data-negative]').value;
    try{assertPromptLengths(this.el<HTMLTextAreaElement>('[data-positive]').value,effectiveNeg,profile);}catch(cause){error=cause instanceof Error?cause.message:String(cause);}
    this.el<HTMLElement>('[data-combined-count]').textContent=`${total.toLocaleString()} / ${maximum.toLocaleString()} combined characters${error?' — blocked draft; repair required':''}`;
    this.renderDialectPreview();
    const promptHubSub = this.root.querySelector<HTMLElement>('[data-hub-sub="prompt"]');
    if (promptHubSub) promptHubSub.textContent = `${total.toLocaleString()} / ${maximum.toLocaleString()} chars`;
    const fill=this.root.querySelector<HTMLElement>('[data-budget-fill]');if(fill){const pct=Math.min(100,Math.round((total/Math.max(1,maximum))*100));fill.style.width=`${pct}%`;fill.dataset.tone=total>maximum?'over':pct>=85?'warn':'ok';}
    this.el<HTMLElement>('[data-prompt-profile]').textContent=profile?promptProfileSummary(profile):'Legacy request · 3,000 combined characters. Counts are characters, not tokens.';
    if(!error&&!this.el<HTMLTextAreaElement>('[data-positive]').value.trim())error='Enter a positive prompt before generating.';
    let parameters:Record<string,unknown>|undefined;
    try{const value:unknown=JSON.parse(this.el<HTMLTextAreaElement>('[data-parameters]').value);if(!value||typeof value!=='object'||Array.isArray(value))throw new Error();parameters=value as Record<string,unknown>;}catch{if(!error)error='Parameters must be a valid JSON object.';}
    if(!error&&profile?.output&&profile.outputManaged&&parameters)try{assertCapabilityOutput(profile.output,parameters);}catch(cause){error=cause instanceof Error?cause.message:String(cause);}
    const renderHeavy = () => {
      if (typeof document === 'undefined' || !this.host.isConnected) return;
      this.renderOutputControls(parameters);
      this.brief.render(this.planningChat||this.turn?.status==='planning'?undefined:this.record(),{prompt:this.el<HTMLTextAreaElement>('[data-positive]').value,negativePrompt:this.el<HTMLTextAreaElement>('[data-negative]').value,...(parameters?{parameters}:{})},{
        prompt:!this.el<HTMLTextAreaElement>('[data-positive]').readOnly,
        subject:!this.el('[data-recovery]').hidden,
        template:!this.el<HTMLSelectElement>('[data-template]').disabled,
        output:Boolean(this.record()),
      });
    };
    if (this.renderHeavyTimeout) clearTimeout(this.renderHeavyTimeout);
    if (!this.host.isConnected || typeof window === 'undefined' || (globalThis as any).IS_TEST) {
      renderHeavy();
    } else {
      this.renderHeavyTimeout = setTimeout(renderHeavy, 180);
    }
    this.updateRewriteLabel();
    const repair=this.el<HTMLButtonElement>('[data-regenerate-prompt]');
    const needsAdaptation=Boolean(this.record())&&(total>maximum||profile?.negativeMode==='positive-only'&&Boolean(this.el<HTMLTextAreaElement>('[data-negative]').value.trim()));
    const repairPrimary=needsAdaptation&&this.record()?.canRegeneratePrompt!==false;
    const destination=this.el<HTMLElement>(repairPrimary?'[data-studio-footer] > .row':'[data-secondary-actions]');
    if(repair.parentElement!==destination)destination.prepend(repair);
    repair.toggleAttribute('data-primary-repair',repairPrimary);
    const state=this.currentInspectorState();
    const selectedRecord=this.record();
    const hasEdits=Boolean(selectedRecord&&selectedRecord.state!=='review'&&this.drafts.has(this.draftKey(selectedRecord)));
    this.el('[data-reset]').hidden=selectedRecord?.state!=='review'&&!hasEdits;
    const editPrimary=hasEdits&&(state.kind==='failed'||state.kind==='cancelled'||state.kind==='completed');
    const prepare=this.el<HTMLButtonElement>('[data-prepare]');
    const previewDestination=this.el<HTMLElement>(editPrimary||state.action==='prepare'?'[data-studio-footer] > .row':'[data-secondary-actions]');
    if(prepare.parentElement!==previewDestination)previewDestination.prepend(prepare);
    prepare.hidden=editPrimary?repairPrimary:state.action!=='prepare';
    this.el('[data-retry-image]').hidden=repairPrimary||editPrimary||state.action!=='retry';
    this.el('[data-generate]').hidden=repairPrimary||state.action!=='generate';
    const selectedAsset = this.turn?.assets.find(entry => entry.jobId === this.selectedJob);
    prepare.textContent=selectedAsset?.source==='cache'?'Generate fresh':editPrimary?'Prepare edited preview':state.kind==='historical'?'Prepare new preview':'Prepare replacement';
    if(repairPrimary){
      this.el('[data-studio-footer]').hidden=false;
      this.el('[data-queue-retry]').hidden=true;
      this.el('[data-action-help]').textContent='Fits this draft using text tokens. Preserves character details; no image is generated.';
    }else if(this.el('[data-queue-retry]').dataset.eligible!==undefined){
      this.el('[data-queue-retry]').hidden=hasEdits||this.el('[data-queue-retry]').dataset.eligible!=='true';
    }
    if(!repairPrimary){
      const quickVisible=!this.el('[data-queue-retry]').hidden;
      this.el('[data-studio-footer]').hidden=!state.action&&!quickVisible&&!editPrimary;
      this.el('[data-action-help]').textContent=editPrimary?'Prepares your edited wording for review. No image is generated.':state.action==='generate'?'Starts an image request with this prompt.':'Prepares a preview. Generate only after approval.';
    }
    const validation=this.el<HTMLElement>('[data-validation]');validation.textContent=[error,error?this.record()?.promptAdaptationError:''].filter(Boolean).join('\n');validation.hidden=!error||!this.record();
    const needsAttention=Boolean(error&&selectedRecord)&&['held','failed','cancelled','completed','historical'].includes(state.kind);
    this.el('section').dataset.state=needsAttention?'needs-attention':state.kind;
    this.el('[data-status]').textContent=needsAttention?'Prompt needs attention':editPrimary?'Edited prompt ready':state.title;
    this.el('[data-state-detail]').textContent=needsAttention?(needsAdaptation?'Fit the wording to this model, or edit it below. Your current draft is kept until a valid replacement is ready.':'Correct the highlighted draft or parameter fields before preparing or generating this picture.'):editPrimary?'Your edits are local. Prepare an edited preview to review them before generating a replacement picture.':state.detail;
    if(editPrimary)this.el('[data-edit-help]').textContent='Edit the wording below, then choose Prepare edited preview. Your saved request stays unchanged until approval.';
    for(const selector of ['[data-positive]','[data-negative]'])this.el(selector).setAttribute('aria-invalid',String(Boolean(error)));
    for(const selector of ['[data-generate]','[data-prepare]']){const button=this.el<HTMLButtonElement>(selector);if(button.dataset.available!==undefined)button.disabled=button.dataset.available!=='true'||Boolean(error);}
    const retry=this.el<HTMLButtonElement>('[data-retry-image]');
    if(retry.dataset.available!==undefined)retry.disabled=retry.dataset.available!=='true'||Boolean(error&&record&&this.drafts.has(this.draftKey(record)));
    this.updateCorrectionNavigation();
    const planning = !this.turn || Boolean(this.planningChat) || this.turn.status === 'planning';
    const reviewable = this.quickRecords();
    const unedited = this.uneditedReviewRecords(reviewable);
    const batchLabel = `${unedited.length === reviewable.length ? 'Approve all held' : 'Approve unedited'} (${unedited.length})`;
    const reviewJobIds = new Set(this.turn?.imageRequests?.filter(record => record.state === 'review').map(record => record.jobId));
    const batchBtn = this.root.querySelector<HTMLButtonElement>('[data-batch-approve]');
    if (batchBtn) {
      batchBtn.hidden = reviewable.length <= 1 || !unedited.length;
      batchBtn.textContent = batchLabel;
      if (batchBtn.dataset.available !== undefined) batchBtn.disabled = planning;
    }
    const ctxEl = this.root.querySelector<HTMLElement>('[data-context]');
    if (ctxEl) ctxEl.dataset.swipeable = String(!planning && (this.turn?.assets.length ?? 0) > 1);
    const hubBatch = this.root.querySelector<HTMLElement>('[data-hub-batch]');
    if (hubBatch) {
      const assets = this.turn?.assets ?? [];
      const hasBusy = !planning && assets.some(entry => entry.status === 'queued' || entry.status === 'generating');
      const retryableUnfinished = planning ? [] : assets.filter(a => a.source !== 'cache' && !['generated', 'browser_ready'].includes(a.status) && !reviewJobIds.has(a.jobId) && !this.retryQueueJobs.has(a.jobId) && this.retryActive !== a.jobId);
      const hubApprove = hubBatch.querySelector<HTMLButtonElement>('[data-hub-batch-approve]');
      const hubRetry = hubBatch.querySelector<HTMLButtonElement>('[data-hub-retry-unfinished]');
      const hubStop = hubBatch.querySelector<HTMLButtonElement>('[data-hub-stop-pending]');
      const hubClear = hubBatch.querySelector<HTMLButtonElement>('[data-hub-clear-queue]');
      if (hubApprove) {
        hubApprove.hidden = planning || reviewable.length <= 1 || !unedited.length;
        hubApprove.textContent = `${batchLabel} · Image`;
        hubApprove.disabled = planning;
      }
      if (hubRetry) {
        hubRetry.hidden = retryableUnfinished.length === 0;
        hubRetry.textContent = `Retry unfinished (${retryableUnfinished.length}) · Image`;
        hubRetry.disabled = this.replanning || Boolean(this.recovering);
      }
      if (hubStop) {
        hubStop.hidden = !hasBusy;
        hubStop.disabled = Boolean(this.recovering);
      }
      if (hubClear) {
        hubClear.hidden = planning || this.retryQueueJobs.size === 0;
        hubClear.textContent = `Clear queued (${this.retryQueueJobs.size})`;
      }
      hubBatch.hidden = Boolean(hubApprove?.hidden ?? true) && Boolean(hubRetry?.hidden ?? true) && Boolean(hubStop?.hidden ?? true) && Boolean(hubClear?.hidden ?? true);
    }
    this.updateCostEstimate();
  }

  private renderOutputControls(parameters?:Record<string,unknown>):void{
    const profile=this.record()?.promptProfile,caps=profile?.output,managed=profile?.outputManaged===true;
    this.el<HTMLElement>('[data-output-options]').hidden=!caps;
    if(!caps)return;
    const editable=!this.el<HTMLTextAreaElement>('[data-parameters]').readOnly;
    this.el<HTMLElement>('[data-output-summary]').textContent=[profile.outputSummary??'Published model output values are available.',managed&&parameters?`Current size: ${String(parameters.size??'connection default')}${parameters.aspectRatio!==undefined?`; ratio: ${String(parameters.aspectRatio)}`:''}.`:'Custom raw settings remain authoritative; edit them in the image connection.'].join('\n');
    this.el<HTMLElement>('[data-output-fields]').hidden=!managed;
    const fill=(selector:string,values:string[],current:unknown)=>{
      const select=this.el<HTMLSelectElement>(selector),selected=typeof current==='string'?current:values[0]??'';
      const choices=[...values];if(selected&&!choices.includes(selected))choices.unshift(selected);
      select.replaceChildren(...choices.map(value=>{const option=document.createElement('option');option.value=value;option.textContent=values.includes(value)?value:`Unsupported: ${value}`;return option;}));
      select.value=selected;select.disabled=!editable;
    };
    fill('[data-output-size]',caps.sizes,parameters?.size);
    this.el<HTMLElement>('[data-output-ratio-field]').hidden=!caps.ratios;
    if(caps.ratios)fill('[data-output-ratio]',caps.ratios,parameters?.aspectRatio??parameters?.aspect_ratio);
  }

  private recoveryScope() {return {chatId:this.turn!.chatId,messageId:this.turn!.messageId,swipeId:this.turn!.swipeId,sourceFingerprint:this.turn!.sourceFingerprint,requestId:createUiId()};}
  private ensembleSlotsForRecord(record: ImageRequestRecord | undefined): Array<{ slotIndex: number; slotId: string; rosterId?: string; name: string; appearance: string; attire?: string | null; sourceLabel: string }> {
    const brief = record?.imagePromptMetadata?.brief;
    if (brief?.ensemblePreparation?.length) {
      return brief.ensemblePreparation.map(member => ({
        slotIndex: member.slotIndex,
        slotId: member.slotId,
        ...(member.rosterId ? { rosterId: member.rosterId } : {}),
        name: member.name,
        appearance: member.appearance,
        attire: member.attire,
        sourceLabel: `${member.appearanceSource} (${member.sourceScope})`
      }));
    }
    if (brief?.ensembleCast?.length) {
      return brief.ensembleCast.map((member, slotIndex) => ({
        slotIndex,
        slotId: `slot-${slotIndex}`,
        name: member.name,
        appearance: member.appearance,
        attire: member.attire ?? null,
        sourceLabel: 'legacy ensemble snapshot'
      }));
    }
    const asset = this.turn?.assets.find(a => a.jobId === this.selectedJob);
    const names = asset?.stageAsset?.characters ?? (brief?.subjects ? brief.subjects.split('\n').map(l => l.split(':')[0]?.trim() ?? '').filter(Boolean) : []);
    return names.map((name, slotIndex) => ({ slotIndex, slotId: `slot-${slotIndex}`, name, appearance: '', sourceLabel: 'legacy scene cast' }));
  }

  private syncEnsembleSlotSelection(): void {
    const slots = this.ensembleSlotsForRecord(this.record());
    const slotIndex = Math.max(0, Number(this.el<HTMLSelectElement>('[data-subject-slot]').value || '0') || 0);
    const slot = slots[slotIndex];
    if (!slot) return;
    this.el<HTMLInputElement>('[data-subject-name]').value = slot.name;
    this.el<HTMLTextAreaElement>('[data-subject-appearance]').value = slot.appearance;
    this.el<HTMLInputElement>('[data-subject-attire]').value = slot.attire ?? '';
    const rosterSelect = this.el<HTMLSelectElement>('[data-subject-roster]');
    const matched = this.activeSubjectCandidates().find(c =>
      (slot.rosterId && c.rosterId === slot.rosterId) || c.name.toLowerCase() === slot.name.toLowerCase()
    );
    rosterSelect.value = matched ? (matched.rosterId ?? `name:${matched.name}`) : '';
    this.updateRosterDisambiguationHint();
  }

  setCharacterDnaLibrary(characters: Record<string, CharacterDNA> | null): void {
    this.characterDnaLibrary = characters ? structuredClone(characters) : null;
    if (this.turn) this.render();
  }

  /** Supplies the active Lumiverse character card ID for native avatar/gallery exports. */
  setHostCharacterIdProvider(provider: (() => string | null) | null): void {
    this.hostCharacterIdProvider = provider;
    if (this.turn) this.render();
  }

  private activeSavedImageId(): string | null {
    const asset = this.turn?.assets.find((entry) => entry.jobId === this.selectedJob);
    if (!asset) return null;
    const direct = typeof asset.imageId === 'string' && asset.imageId.trim() ? asset.imageId.trim() : null;
    if (direct) return direct;
    return extractLumiverseImageId(asset.imageUrl);
  }

  private syncHostExportRow(planning: boolean): void {
    const row = this.root.querySelector<HTMLElement>('[data-host-export-row]');
    if (!row) return;
    const imageId = this.activeSavedImageId();
    const characterId = this.hostCharacterIdProvider?.()?.trim() || '';
    const visible = !planning && Boolean(imageId && characterId);
    row.hidden = !visible;
    const avatarBtn = row.querySelector<HTMLButtonElement>('[data-set-host-avatar]');
    const galleryBtn = row.querySelector<HTMLButtonElement>('[data-link-host-gallery]');
    if (avatarBtn) avatarBtn.disabled = !visible || this.hostExportBusy;
    if (galleryBtn) galleryBtn.disabled = !visible || this.hostExportBusy;
  }

  private async handleSetHostAvatar(): Promise<void> {
    if (this.hostExportBusy) return;
    const characterId = this.hostCharacterIdProvider?.()?.trim() || '';
    const imageId = this.activeSavedImageId();
    if (!characterId || !imageId) {
      this.setNotice('No active Lumiverse character or saved image is available.');
      return;
    }
    this.hostExportBusy = true;
    this.syncHostExportRow(false);
    try {
      const original = await fetchImageBlobById(imageId);
      const crop = await openSquareAvatarCropDialog(this.root, original, {
        kind: 'character',
        title: 'Set Lumiverse character avatar',
      });
      if (!crop) return;
      await uploadLumiverseAvatar('character', characterId, crop, original);
      this.setNotice('Updated the active Lumiverse character avatar.');
    } catch (error) {
      this.setNotice(error instanceof Error ? error.message : 'Could not update the character avatar.');
    } finally {
      this.hostExportBusy = false;
      this.syncHostExportRow(false);
    }
  }

  private async handleLinkHostGallery(): Promise<void> {
    if (this.hostExportBusy) return;
    const characterId = this.hostCharacterIdProvider?.()?.trim() || '';
    const imageId = this.activeSavedImageId();
    if (!characterId || !imageId) {
      this.setNotice('No active Lumiverse character or saved image is available.');
      return;
    }
    this.hostExportBusy = true;
    this.syncHostExportRow(false);
    try {
      const result = await linkImageToLumiverseGallery(characterId, imageId);
      this.setNotice(
        result.alreadyPresent
          ? 'This picture is already saved in the Lumiverse character gallery.'
          : 'Saved this picture to the Lumiverse character gallery.',
      );
    } catch (error) {
      this.setNotice(error instanceof Error ? error.message : 'Could not save this picture to the Lumiverse gallery.');
    } finally {
      this.hostExportBusy = false;
      this.syncHostExportRow(false);
    }
  }

  private activeSubjectCandidates(): NonNullable<TurnView["subjectCandidates"]> {
    if (this.characterDnaLibrary !== null) {
      return Object.values(this.characterDnaLibrary)
        .filter((dna) => Boolean(dna?.name && !isScenarioTitle(dna.name)))
        .slice(0, 48)
        .map((dna) => {
          const appearance = formatCharacterDNAForImagePrompt(dna, { includeOutfit: false });
          const attire =
            (dna.activeWardrobeKey && dna.wardrobeStates?.[dna.activeWardrobeKey]) ||
            dna.activeOutfit ||
            dna.signatureOutfit ||
            undefined;
          return {
            name: dna.name,
            appearance,
            rosterId: dna.id,
            ...(dna.aliases?.length ? { aliases: dna.aliases } : {}),
            ...(attire ? { attire } : {}),
            source: dna.locked ? "Locked DNA" : "Character Folio",
          };
        });
    }
    return this.turn?.subjectCandidates ?? [];
  }

  private updateRosterDisambiguationHint(): void {
    const hint = this.root.querySelector<HTMLElement>('[data-roster-disambiguation]');
    if (!hint) return;
    const name = this.el<HTMLInputElement>('[data-subject-name]').value.trim().toLowerCase();
    const candidates = this.activeSubjectCandidates();
    const matching = name ? candidates.filter(c => {
      const tokens = [c.name, ...(c.aliases ?? [])].map(v => v.trim().toLowerCase()).filter(Boolean);
      return tokens.some(t => t === name || t.includes(name) || name.includes(t));
    }) : [];
    hint.hidden = matching.length < 2;
    hint.textContent = matching.length >= 2
      ? `Multiple cast entries match "${this.el<HTMLInputElement>('[data-subject-name]').value.trim()}": ${matching.map(c => c.aliases?.length ? `${c.name} (${c.aliases.join(', ')})` : c.name).join(' · ')}. Choose the exact roster entry above.`
      : '';
  }

  private renderRecoveryMode():void {
    this.updateCorrectionScope();
    const mode=this.el<HTMLSelectElement>('[data-subject-mode]').value;
    const environment=mode==='environment';
    const ensemble=mode==='ensemble_member';
    this.el<HTMLElement>('[data-person-fields]').hidden=environment;
    this.el<HTMLElement>('[data-environment-help]').hidden=!environment;
    this.el<HTMLElement>('[data-ensemble-slot-fields]').hidden=!ensemble;
    this.el<HTMLElement>('[data-ensemble-attire-field]').hidden=!ensemble;
    if(ensemble){
      const record=this.record();
      this.el<HTMLElement>('[data-legacy-ensemble-note]').hidden=Boolean(record?.imagePromptMetadata?.brief?.ensemblePreparation?.length);
    }
  }
  private records(): ImageRequestRecord[] { return this.turn?.imageRequests?.filter((record) => record.jobId === this.selectedJob) ?? []; }
  private record(): ImageRequestRecord | undefined { return this.records().find((record) => record.requestId === this.selectedRequest) ?? this.records().at(-1); }

  private quickRecords(): ImageRequestRecord[] {
    const latest = new Map(this.turn?.imageRequests?.map(record => [record.jobId, record]));
    return (this.turn?.assets ?? []).flatMap(asset => {
      const record = latest.get(asset.jobId);
      return record?.state === 'review' && !this.rebuilding.has(record.requestId)
        && !this.rerolling.has(record.requestId)
        && (!this.submitted.has(record.requestId) || this.quickPending?.requestId === record.requestId) ? [record] : [];
    });
  }

  private quickRecord(): ImageRequestRecord | undefined {
    return this.quickRecords().find(record => record.jobId === this.quickJob);
  }

  openQuickReview(): boolean {
    if (this.quickReview.open) return true;
    const records = this.quickRecords();
    const record = records.find(entry => entry.paragraphIndex === this.cursor) ?? records[0];
    if (!record || this.planningChat === this.turn?.chatId) return false;
    this.quickJob = record.jobId;
    this.quickNotice = '';
    this.quickReview.show();
    this.renderQuickReview();
    return true;
  }

  closeQuickReview(): void { this.quickReview.close(); }

  private quickEdits(record: ImageRequestRecord): ImageRequestEdits {
    const draft = this.drafts.get(record.requestId);
    if (!draft) return {};
    const edits: ImageRequestEdits = {};
    if (draft.prompt !== record.prompt) edits.prompt = draft.prompt;
    if (draft.negative !== record.negativePrompt) edits.negativePrompt = draft.negative;
    if (draft.parameters !== JSON.stringify(record.parameters, null, 2)) {
      const parameters: unknown = JSON.parse(draft.parameters);
      if (!parameters || typeof parameters !== 'object' || Array.isArray(parameters)) throw new Error('Parameters must be a JSON object. Edit them in Art Studio.');
      if (JSON.stringify(parameters) !== JSON.stringify(record.parameters)) edits.parameters = parameters as Record<string, unknown>;
    }
    return edits;
  }

  private quickEdited(record: ImageRequestRecord): boolean {
    try { return Object.keys(this.quickEdits(record)).length > 0; }
    catch { return true; }
  }

  private editQuickReview(draft: Pick<Draft, 'prompt' | 'negative'>): void {
    const record = this.quickRecord();
    if (!record || this.quickPending) return;
    const parameters = this.drafts.get(record.requestId)?.parameters ?? JSON.stringify(record.parameters, null, 2);
    this.drafts.set(record.requestId, {...draft, parameters});
    this.quickNotice = '';
    this.quickReview.updateApproval(this.quickEdited(record), false, true, '');
  }

  private submitQuickReview(decision: 'generate' | 'skip'): void {
    const record = this.quickRecord();
    const turn = this.turn;
    if (!record || !turn || this.quickPending || this.submitted.has(record.requestId)) return;
    try {
      const edits = decision === 'generate' ? this.quickEdits(record) : {};
      const action = Object.keys(edits).length ? 'preview' : decision;
      this.quickPending = {requestId: record.requestId, action};
      this.quickNotice = action === 'preview' ? 'Checking your edits…' : action === 'skip' ? 'Skipping picture…' : 'Approving picture…';
      this.submitted.add(record.requestId);
      this.renderQuickReview();
      this.send({type: 'vn_image_review', chatId: turn.chatId, messageId: turn.messageId,
        swipeId: turn.swipeId, sourceFingerprint: turn.sourceFingerprint, jobId: record.jobId, requestId: record.requestId, action,
        ...(action === 'preview' ? {edits} : {})});
    } catch (error) {
      this.showReviewError(error instanceof Error ? error.message : String(error), record.requestId);
    }
  }

  private submitQuickReviewNext(): void {
    const record = this.quickRecord();
    const turn = this.turn;
    if (!record || !turn || this.quickPending || this.submitted.has(record.requestId) || this.quickEdited(record)) return;
    const records = this.quickRecords();
    const currentIndex = records.findIndex(entry => entry.jobId === record.jobId);
    const nextRecord = records.find((_, index) => index > currentIndex) ?? records.find(entry => entry.jobId !== record.jobId);
    if (!nextRecord) {
      this.submitQuickReview('generate');
      return;
    }
    this.submitted.add(record.requestId);
    this.selectedBatchJobs.delete(record.jobId);
    this.quickJob = nextRecord.jobId;
    this.quickNotice = 'Picture approved. Showing next held picture.';
    this.send({
      type: 'vn_image_review',
      chatId: turn.chatId,
      messageId: turn.messageId,
      swipeId: turn.swipeId,
      sourceFingerprint: turn.sourceFingerprint,
      jobId: record.jobId,
      requestId: record.requestId,
      action: 'generate',
    });
    this.render();
    this.renderQuickReview();
  }

  private quickOppositeTemplate(record: ImageRequestRecord | undefined): { id: string; label: string } | null {
    const currentId = record?.imagePromptMetadata?.template.id;
    const current = currentId ? this.templates.find(template => template.id === currentId) : undefined;
    if (!current || (current.subjectMode !== 'one' && current.subjectMode !== 'ensemble')) return null;
    const desired = current.subjectMode === 'ensemble' ? 'one' : 'ensemble';
    const match = this.templates.find(template => template.category === current.category && template.subjectMode === desired)
      ?? this.templates.find(template => template.subjectMode === desired);
    if (!match) return null;
    return { id: match.id, label: desired === 'one' ? 'Switch to Solo' : 'Switch to Group shot' };
  }

  private switchQuickSubjectMode(): void {
    const record = this.quickRecord();
    const turn = this.turn;
    const target = this.quickOppositeTemplate(record);
    if (!record || !turn || !target || this.quickPending || this.rebuilding.has(record.requestId) || this.submitted.has(record.requestId)) return;
    this.rebuilding.add(record.requestId);
    this.quickNotice = `${target.label}…`;
    this.renderQuickReview();
    this.send({
      type: 'vn_reprepare_image_template',
      chatId: turn.chatId,
      messageId: turn.messageId,
      sourceFingerprint: turn.sourceFingerprint,
      requestId: record.requestId,
      templateId: target.id,
      lockContinuity: true,
    });
  }

  private renderQuickReview(): void {
    if (!this.quickReview.open) return;
    const records = this.quickRecords();
    const record = records.find(entry => entry.jobId === this.quickJob) ?? records[0];
    this.quickJob = record?.jobId ?? '';
    const busy = Boolean(this.quickPending) || Boolean(record && this.rebuilding.has(record.requestId));
    this.quickReview.render(records, record, record && this.drafts.get(record.requestId),
      Boolean(record && this.quickEdited(record)), busy, this.quickNotice,
      this.quickOppositeTemplate(record)?.label);
  }

  setTurn(turn: TurnView | null): void {
    if(!turn||(this.planningChat&&turn.chatId!==this.planningChat))this.planningChat='';
    if(this.turn?.chatId!==turn?.chatId||!turn)this.setOpen(false);
    if(this.turn?.chatId!==turn?.chatId)this.preferences.clear();
    if (this.turn?.chatId !== turn?.chatId || this.turn?.sourceFingerprint !== turn?.sourceFingerprint || this.turn?.messageId !== turn?.messageId || this.turn?.swipeId !== turn?.swipeId || this.turn?.revision !== turn?.revision) { this.quickReview.close();this.batchReview.close();this.selectedBatchJobs.clear();this.filterAttention=false;this.quickPending=undefined;this.quickNotice='';this.workspaceScroll=0;this.lastOpenCursor=null;this.cameraRequest="";this.directorDrafts.clear();this.castComparisons.clear();this.clauseStates.clear();this.rewriteJobs.clear();this.directions.clear();this.directionJob="";this.editHistories.clear();this.drafts.clear(); this.previousWording.clear(); this.submitted.clear(); this.preparing.clear();this.preparationStarts.clear(); this.rebuilding.clear();this.pendingCast.clear(); this.rerolling.clear(); this.selectedJob = ""; this.selectedRequest = ""; this.recoveryJob = "";this.retryQueueJobs.clear();this.retryActive=null;this.draftFocalPoint={x:50,y:36}; }
    this.replanning = false;this.recovering=null;
    this.turn = turn;
    if (this.quickPending) {
      const {requestId, action} = this.quickPending;
      const previous = turn?.imageRequests?.find(record => record.requestId === requestId);
      if (previous?.state !== 'review') {
        const replacement = previous && turn?.imageRequests?.filter(record => record.jobId === previous.jobId).at(-1);
        const revised = action === 'preview' && replacement?.state === 'review';
        if (revised) this.drafts.delete(requestId);
        this.submitted.delete(requestId);
        this.quickPending = undefined;
        this.quickNotice = revised ? 'Edits validated. Review this prompt before generating.'
          : previous?.state === 'approved' ? 'Picture approved.'
          : previous?.state === 'skipped' ? 'Picture skipped.' : 'This review is no longer available.';
      }
    }
    for(const [id,pending] of this.pendingCast){
      const original=pending.original;
      if(!original)continue;
      const latest=turn?.imageRequests?.filter(r=>r.jobId===original.jobId).at(-1);
      if(!latest||latest.requestId===id||latest.state!=="review")continue;
      this.castComparisons.set(latest.requestId,original);
      if(this.castComparisons.size>8)this.castComparisons.delete(this.castComparisons.keys().next().value!);
      const updated={...latest.parameters};
      if(original.base.provider===latest.provider&&original.base.model===latest.model){
        try{
          const edits=JSON.parse(original.parameters);
          for(const key of ["seed","steps","width","height","cfg_scale","guidance_scale"]){
            if(Number.isFinite(edits[key])&&edits[key]!==original.base.parameters?.[key])updated[key]=edits[key];
          }
        }catch{/* Invalid edits stay available in the previous draft. */}
      }
      this.drafts.set(this.draftKey(latest),{prompt:latest.prompt,negative:latest.negativePrompt??"",parameters:JSON.stringify(updated,null,2)});
    }
    for (const id of this.pendingCast.keys()) {
      const old = turn?.imageRequests?.find(r=>r.requestId===id);
      if (!old || turn?.imageRequests?.filter(r=>r.jobId===old.jobId).at(-1)?.requestId!==id) this.pendingCast.delete(id);
    }
    for(const pending of [this.rerolling,this.rebuilding])for(const id of pending){
      const record=turn?.imageRequests?.find(record=>record.requestId===id);
      const latest=turn?.imageRequests?.filter(candidate=>candidate.jobId===record?.jobId).at(-1);
      if(!record||latest?.requestId!==id||record.state!=='review'){
        pending.delete(id);
        if(pending===this.rebuilding&&this.quickReview.open)this.quickNotice='';
      }
    }
    for (const record of turn?.imageRequests ?? []) if (record.state !== "review") {
      const draft=this.drafts.get(record.requestId);
      if(record.state==='cancelled'&&draft&&!this.drafts.has(this.draftKey(record)))this.drafts.set(this.draftKey(record),draft);
      this.submitted.delete(record.requestId); this.drafts.delete(record.requestId);
    }
    for(const jobId of this.preparing){
      const baseline=this.preparationStarts.get(jobId);
      const asset=turn?.assets.find(asset=>asset.jobId===jobId);
      const latest=turn?.imageRequests?.filter(record=>record.jobId===jobId).at(-1);
      const terminal=asset&&['failed','cancelled','generated','browser_ready'].includes(asset.status);
      if(!asset||latest?.requestId!==baseline?.requestId||terminal&&(asset.status!==baseline?.status||asset.failureId!==baseline?.failureId)){
        this.preparing.delete(jobId);this.preparationStarts.delete(jobId);
      }
    }
    if (this.preparing.size === 0 && this.pendingBatchRegens.length > 0 && this.turn) {
      const next = this.pendingBatchRegens.shift()!;
      if (next.chatId === this.turn.chatId && next.messageId === this.turn.messageId) {
        this.beginPreparation(next.jobId);
        this.send(next);
      } else {
        this.pendingBatchRegens = [];
      }
    }
    this.render();
  }
  setPlanning(chatId:string,planning:boolean):void {this.planningChat=planning?chatId:this.planningChat===chatId?'':this.planningChat;this.render();}
  setConfig(config: VisualNovelConfig): void { this.config = config; this.host.dataset.vnPreset = config.themePreset; this.activity.setSaver(config.dataSaverMode);this.maxImagesPerTurn=config.maxImagesPerTurn;this.preferences.setConfig(config); this.templates = config.imageTemplates.map(t => ({ ...t })); this.defaultTemplate = config.defaultImageTemplateId; this.render(); }
  private rebuildTemplate(): void {
    const record = this.record(); const templateId = this.el<HTMLSelectElement>("[data-template]").value;
    if (!this.turn || record?.state !== "review" || !templateId || this.rebuilding.has(record.requestId) || this.submitted.has(record.requestId) || this.rebuilding.has(record.requestId)) return;
    this.rebuilding.add(record.requestId); this.render();
    this.send({ type: "vn_reprepare_image_template", chatId: this.turn.chatId, messageId: this.turn.messageId, sourceFingerprint: this.turn.sourceFingerprint, requestId: record.requestId, templateId });
  }
  getElement():HTMLElement {return this.host;}
  close():void {if(!this.el<HTMLElement>('section').hidden)this.workspaceScroll=this.el<HTMLElement>('[data-studio-body]').scrollTop;this.setOpen(false);}
  setLibraryOpener(open:()=>void):void {
    this.browseLibrary=open;
    if(this.root.querySelector('[data-workspace-library]'))return;
    const button=document.createElement('button');button.type='button';button.className='chip-btn';button.dataset.workspaceLibrary='';button.textContent='Saved artwork';button.onclick=()=>this.browseLibrary?.();
    const sceneHeadActions = this.root.querySelector('[data-scene-head-actions]');
    if (sceneHeadActions) sceneHeadActions.append(button);
    else this.el('[data-studio-body]').prepend(button);
  }
  setReview(enabled: boolean): void { this.review = enabled; this.el<HTMLInputElement>("[data-review]").checked = enabled; }
  setCursor(cursor: number): void { this.cursor = cursor; }
  private setOpen(open:boolean):void{
    const section=this.el<HTMLElement>('section'),changed=section.hidden===open;
    section.hidden=!open;
    this.host.hidden=!open;
    if(open) this.host.dataset.open='true'; else delete this.host.dataset.open;
    // F15: aria-modal only on the mobile fullscreen layout; desktop keeps the
    // non-modal side panel semantics.
    if(open&&this.mobileLayout())section.setAttribute('aria-modal','true');
    else section.removeAttribute('aria-modal');
    this.el<HTMLButtonElement>('[data-launch]').setAttribute('aria-expanded',String(open));
    if(changed)this.onVisibility?.(open);
  }
  /** Mirrors the @container (max-width:600px) breakpoint in CSS. */
  private mobileLayout():boolean{
    return isMobileWidth(this.host);
  }
  hasDraftForPicture(jobId: string): boolean {
    const hasSavedImage = this.turn?.assets.some(asset => asset.jobId === jobId && asset.imageId && !asset.previousImage);
    return this.drafts.has('job:' + jobId)
      || Boolean(this.turn?.imageRequests?.some(record => record.jobId === jobId
        && (record.state === 'review' || (record.state === 'prepared' && !hasSavedImage) || this.drafts.has(this.draftKey(record)))));
  }

  openPicture(jobId: string, options?: { versionId?: string; imageId?: string }): boolean {
    const asset = this.turn?.assets.find(item => item.jobId === jobId);
    if (!asset) return false;
    this.open();
    if (this.selectedJob !== jobId) {
      this.selectedJob = jobId;
      this.selectedRequest = "";
      this.render();
    }
    const targetVersion = options?.versionId
      ? asset.previousVersions?.find(v => v.versionId === options.versionId)
      : options?.imageId
        ? asset.previousVersions?.find(v => v.imageId === options.imageId)
        : undefined;
    if (targetVersion && this.comparison.selectVersion(targetVersion.versionId)) {
      this.switchTab('picture');
      this.comparison.element.scrollIntoView?.({ block: 'nearest' });
    }
    return true;
  }
  private pendingBatchRegens: Array<Extract<FrontendRequest, { type: "vn_prepare_image" }>> = [];
  prepareDirectedPicture(request: Extract<FrontendRequest, { type: "vn_prepare_image" }>): void {
    this.openPicture(request.jobId);
    if (this.preparing.has(request.jobId)) {
      this.showError('This picture is already preparing. Wait for it to finish before redirecting.');
      return;
    }
    if (this.hasDraftForPicture(request.jobId)) {
      this.switchTab('prompt');
      this.showError('You have an unsaved prompt draft for this picture. Apply or discard it before using Quick Director.');
      return;
    }
    this.beginPreparation(request.jobId);
    this.render();
    try {
      this.send(request);
    } catch (error) {
      this.showError(error instanceof Error ? error.message : String(error));
    }
  }
  open():void{
    if(!this.el<HTMLElement>('section').hidden)return;
    if(!this.host.dataset.vnWorkspaceTool||this.lastOpenCursor!==this.cursor||!this.turn?.assets.some(asset=>asset.jobId===this.selectedJob)){this.workspaceScroll=0;this.selectedJob=this.turn?.assets.filter(asset=>asset.paragraphIndex<=this.cursor).at(-1)?.jobId??this.selectedJob;this.selectedRequest='';}
    this.lastOpenCursor=this.cursor;
    this.render();this.setOpen(true);this.el<HTMLElement>('[data-studio-body]').scrollTop=this.workspaceScroll;this.el<HTMLButtonElement>('[data-close]').focus({preventScroll:true});
    const asset=this.turn?.assets.find(entry=>entry.jobId===this.selectedJob);
    if(asset?.error?.startsWith('No usable appearance was resolved for ')){
      this.el<HTMLDetailsElement>('[data-reply-settings]').open=true;
      this.el<HTMLDetailsElement>('[data-turn-recovery]').open=true;
      const target=this.turn?.cardRoleAvailable?this.el<HTMLDetailsElement>('[data-card-role]'):this.el<HTMLDetailsElement>('[data-recovery]');
      if(!target.hidden){
        this.switchTab(this.turn?.cardRoleAvailable?'history':'picture');
        target.open=true;
        target.scrollIntoView({block:'nearest'});
      }
    }
  }
  private noticeKey(text:string):string {return JSON.stringify([this.turn?.chatId,this.turn?.messageId,this.turn?.swipeId,this.turn?.sourceFingerprint,this.turn?.revision,this.selectedJob,this.selectedRequest,this.records().at(-1)?.requestId,text]);}
  private setNotice(text:string):void {
    const visible=!!text&&!this.dismissedNotices.has(this.noticeKey(text));
    this.el<HTMLElement>('[data-notice]').textContent=visible?text:'';
    this.el<HTMLElement>('[data-notice-row]').hidden=!visible;
  }
  private studioError: string = '';
  private showModelStatus(text: string, tone: 'normal' | 'working' | 'error' | 'success' = 'normal'): void {
    const el = this.root.querySelector<HTMLElement>('[data-model-status]');
    if (!el) return;
    if (!text) { el.style.display = 'none'; el.textContent = ''; return; }
    el.style.display = 'block';
    if (tone === 'error') {
      el.style.background = 'rgba(255, 75, 75, 0.15)';
      el.style.border = '1px solid var(--vn-shell-danger, #ffb4ab)';
      el.style.color = 'var(--vn-shell-danger, #ffb4ab)';
      el.textContent = `⚠️ ${text}`;
    } else if (tone === 'working') {
      el.style.background = 'rgba(124, 156, 255, 0.15)';
      el.style.border = '1px solid var(--accent, #7c9cff)';
      el.style.color = 'var(--accent, #7c9cff)';
      el.textContent = `🔄 ${text}`;
    } else if (tone === 'success') {
      el.style.background = 'rgba(75, 200, 120, 0.15)';
      el.style.border = '1px solid #4bc878';
      el.style.color = '#4bc878';
      el.textContent = `✓ ${text}`;
    } else {
      el.style.background = 'rgba(255, 255, 255, 0.05)';
      el.style.border = '1px solid var(--edge)';
      el.style.color = 'var(--vn-shell-muted, #bbc)';
      el.textContent = text;
    }
  }

  showReviewError(error: string, requestId?: string): void {
    if (this.quickPending && (!requestId || this.quickPending.requestId === requestId)) {
      this.submitted.delete(this.quickPending.requestId);
      this.quickPending = undefined;
      this.quickNotice = error;
      this.render();
      return;
    }
    this.showError(error);
  }

  showRewriteError(error:string,requestId?:string):void {
    if(!requestId){this.showError(error);return;}
    if(!this.rerolling.delete(requestId))return;
    const record=this.turn?.imageRequests?.find(r=>r.requestId===requestId);
    if(!record)return;
    this.rewriteJobs.delete(record.jobId);
    if(this.record()?.requestId!==requestId)return;
    this.render();
    this.setNotice(error);
    this.showModelStatus(error,"error");
  }

  showError(error: string): void {
    this.replanning = false;
    this.recovering = null;
    this.submitted.clear();
    if (this.quickPending) this.submitted.add(this.quickPending.requestId);
    this.preparing.clear();
    this.preparationStarts.clear();
    this.rerolling.clear();
    this.rewriteJobs.clear();
    this.rebuilding.clear();this.pendingCast.clear();
    this.studioError = error;
    this.render();
    this.setNotice(error);
    this.showModelStatus(error, 'error');
  }

  private enrichPrompt(guidance?: string): void {
    if (!this.turn) return;
    const record = this.record();
    if (!record||record.canRegeneratePrompt===false||this.rerolling.has(record.requestId)||this.rebuilding.has(record.requestId)||this.submitted.has(record.requestId)||this.preparing.has(this.selectedJob)) return;
    let edits: ImageRequestEdits | undefined;
    try {
      const parameters: unknown = JSON.parse(this.el<HTMLTextAreaElement>('[data-parameters]').value);
      edits = {
        prompt: this.el<HTMLTextAreaElement>('[data-positive]').value,
        negativePrompt: this.el<HTMLTextAreaElement>('[data-negative]').value,
        parameters: (parameters && typeof parameters === 'object' && !Array.isArray(parameters)) ? parameters as Record<string, unknown> : {}
      };
      if (!edits.prompt?.trim()) throw new Error('Enter a positive prompt before enriching it.');
    } catch (error) {
      this.showError(error instanceof Error ? error.message : String(error));
      return;
    }
    if (this.previousWording.size >= 12) this.previousWording.delete(this.previousWording.keys().next().value!);
    this.previousWording.set(this.selectedJob, {
      requestId: record.requestId,
      sceneEvidence: retainedSceneEvidence(this.el<HTMLTextAreaElement>('[data-positive]').value, record.imagePromptMetadata?.brief),
      prompt: this.el<HTMLTextAreaElement>('[data-positive]').value,
      negative: this.el<HTMLTextAreaElement>('[data-negative]').value,
      parameters: this.el<HTMLTextAreaElement>('[data-parameters]').value
    });
    const pinnedClauses = this.currentPinnedClauseTexts();
    this.rewriteJobs.add(this.selectedJob);
    if (record.state === 'review') {
      this.rerolling.add(record.requestId);
      this.render();
      this.send({
        type: 'vn_enrich_image_prompt',
        chatId: this.turn.chatId,
        messageId: this.turn.messageId,
        sourceFingerprint: this.turn.sourceFingerprint,
        requestId: record.requestId,
        ...(guidance ? { guidance } : {}),
        ...(edits ? { edits } : {}),
        ...(pinnedClauses.length ? { pinnedClauses } : {})
      });
    } else {
      this.beginPreparation(this.selectedJob);
      this.render();
      this.send({
        type: 'vn_prepare_image',
        chatId: this.turn.chatId,
        messageId: this.turn.messageId,
        sourceFingerprint: this.turn.sourceFingerprint,
        jobId: this.selectedJob,
        regeneratePrompt: true,
        promptOperation: 'enrich',
        ...(guidance ? { guidance } : {}),
        ...(pinnedClauses.length ? { pinnedClauses } : {}),
        edits,
        ...(this.el<HTMLSelectElement>('[data-template]').value ? { templateId: this.el<HTMLSelectElement>('[data-template]').value } : {})
      });
    }
    this.setNotice(guidance ? `Enriching prompt with direction: "${guidance}"...` : 'Enriching prompt with cinematic detail & lighting...');
  }

  private softenForFilterRetry():void {
    if(!this.turn||this.el<HTMLButtonElement>('[data-soften-retry]').disabled)return;
    const record=this.record();
    let edits:ImageRequestEdits|undefined;
    if(record)try{
      const parameters:unknown=JSON.parse(this.el<HTMLTextAreaElement>('[data-parameters]').value);
      if(!parameters||typeof parameters!=='object'||Array.isArray(parameters))throw new Error('Parameters must be a valid JSON object before softening the prompt.');
      edits={prompt:this.el<HTMLTextAreaElement>('[data-positive]').value,negativePrompt:this.el<HTMLTextAreaElement>('[data-negative]').value,parameters:parameters as Record<string,unknown>};
    }catch(error){this.showError(error instanceof Error?error.message:String(error));return;}
    const pinnedClauses = this.currentPinnedClauseTexts();
    this.rewriteJobs.add(this.selectedJob);
    this.beginPreparation(this.selectedJob);this.render();
    this.send({type:'vn_prepare_image',chatId:this.turn.chatId,messageId:this.turn.messageId,sourceFingerprint:this.turn.sourceFingerprint,jobId:this.selectedJob,regeneratePrompt:true,softenForFilter:true,...(edits?{edits}:{}),...(pinnedClauses.length?{pinnedClauses}:{}),
      ...(this.el<HTMLSelectElement>('[data-template]').value?{templateId:this.el<HTMLSelectElement>('[data-template]').value}:{})});
  }

  private regeneratePrompt():void {
    if(!this.turn||this.el<HTMLButtonElement>('[data-regenerate-prompt]').disabled)return;
    const record=this.record();
    let edits:ImageRequestEdits|undefined;
    const profile=record?.promptProfile,profileV2=record?.promptProfileV2,isIdeogram=Boolean(record?.model&&/ideogram/i.test(record.model));
    const maxChars=profileV2?.hardMaxCharacters??profile?.maxCharacters??(isIdeogram?10000:IMAGE_PROMPT_MAX_CHARS);
    const isPosOnly=profile?.negativeMode==='positive-only'||profileV2?.negativePolicy==='positive-only'||isIdeogram;
    const posVal=this.el<HTMLTextAreaElement>('[data-positive]').value;
    const negVal=this.el<HTMLTextAreaElement>('[data-negative]').value;
    const total=posVal.length+negVal.length;
    const needsFit=Boolean(record)&&(total>maxChars||isPosOnly&&Boolean(negVal.trim()));
    const pinnedClauses = this.currentPinnedClauseTexts();
    if(needsFit){
      const fitted=fitPromptToBudget(posVal,negVal,maxChars,isPosOnly?'positive-only':profile?.negativeMode,{pinnedClauses});
      this.el<HTMLTextAreaElement>('[data-positive]').value=fitted.prompt;
      this.el<HTMLTextAreaElement>('[data-negative]').value=fitted.negativePrompt;
      if (record) {
        this.drafts.set(this.draftKey(record), {
          prompt: fitted.prompt,
          negative: fitted.negativePrompt,
          parameters: this.el<HTMLTextAreaElement>('[data-parameters]').value
        });
      }
      this.updateCounts();
      this.updateRewriteLabel();
      this.setNotice('Prompt fitted to character budget. Ready to generate.');
      return;
    }
    if(record)try{
      const parameters:unknown=JSON.parse(this.el<HTMLTextAreaElement>('[data-parameters]').value);
      if(!parameters||typeof parameters!=='object'||Array.isArray(parameters))throw new Error('Parameters must be a valid JSON object before repairing the prompt.');
      edits={prompt:this.el<HTMLTextAreaElement>('[data-positive]').value,negativePrompt:this.el<HTMLTextAreaElement>('[data-negative]').value,parameters:parameters as Record<string,unknown>};
      if(!edits.prompt?.trim())throw new Error('Enter a positive prompt before rewriting it.');
    }catch(error){this.showError(error instanceof Error?error.message:String(error));return;}
    if(record){
      if(this.previousWording.size>=12)this.previousWording.delete(this.previousWording.keys().next().value!);
      this.previousWording.set(this.selectedJob,{requestId:record.requestId,sceneEvidence:retainedSceneEvidence(this.el<HTMLTextAreaElement>('[data-positive]').value,record.imagePromptMetadata?.brief),prompt:this.el<HTMLTextAreaElement>('[data-positive]').value,negative:this.el<HTMLTextAreaElement>('[data-negative]').value,parameters:this.el<HTMLTextAreaElement>('[data-parameters]').value});
    }
    this.rewriteJobs.add(this.selectedJob);
    if(record?.state==='review'){
      this.rerolling.add(record.requestId);this.render();
      this.send({type:'vn_regenerate_image_prompt',chatId:this.turn.chatId,messageId:this.turn.messageId,sourceFingerprint:this.turn.sourceFingerprint,requestId:record.requestId,...(edits?{edits}:{}),...(pinnedClauses.length?{pinnedClauses}:{})});
    }else{
      this.beginPreparation(this.selectedJob);this.render();
      this.send({type:'vn_prepare_image',chatId:this.turn.chatId,messageId:this.turn.messageId,sourceFingerprint:this.turn.sourceFingerprint,jobId:this.selectedJob,regeneratePrompt:true,...(edits?{edits}:{}),...(pinnedClauses.length?{pinnedClauses}:{}),
        ...(this.el<HTMLSelectElement>('[data-template]').value?{templateId:this.el<HTMLSelectElement>('[data-template]').value}:{})});
    }
  }

  private updateRewriteLabel():void{
    const record=this.record(),button=this.el<HTMLButtonElement>('[data-regenerate-prompt]');
    const total=this.el<HTMLTextAreaElement>('[data-positive]').value.length+this.el<HTMLTextAreaElement>('[data-negative]').value.length;
    const isIdeo=Boolean(record?.model&&/ideogram/i.test(record.model));
    const maxBudget=record?.promptProfileV2?.hardMaxCharacters??record?.promptProfile?.maxCharacters??(isIdeo?10000:3000);
    const posOnly=record?.promptProfile?.negativeMode==='positive-only'||record?.promptProfileV2?.negativePolicy==='positive-only'||isIdeo;
    const needsFit=Boolean(record)&&(total>maxBudget||posOnly&&Boolean(this.el<HTMLTextAreaElement>('[data-negative]').value.trim()));
    const busy=this.preparing.has(this.selectedJob)||Boolean(record&&this.rerolling.has(record.requestId));
    button.textContent=busy?needsFit?'Fitting prompt…':'Rewriting prompt…':needsFit?'Fit to budget':'Rewrite prompt';
    button.title=needsFit?'Compresses the current edited draft while preserving named subjects and their appearance facts. Uses story-reader text tokens; generation still requires approval.':'Uses the current edited wording to describe the same scene again. Uses story-reader text tokens; generation still requires approval.';
  }

  setImageActivity(chatId:string,activity:unknown):void{const wasWaiting=this.activity.waiting;this.activity.setActivity(chatId,activity);if(this.activity.waiting)this.syncActivityStatus();else if(wasWaiting)this.render();}
  private syncActivityStatus():void{if(this.activity.waiting){this.el('[data-status]').textContent='Waiting · data saver';this.el('[data-state-detail]').textContent='This picture has not been sent. Approve this prepared picture to send one image request.';}}

  private render(): void {
    this.renderQuickReview();
    this.el<HTMLElement>("[data-template-confirm]").hidden = true;
    const waiting=(this.turn?.assets??[]).filter(asset=>this.stateForJob(asset.jobId,this.turn?.imageRequests?.filter(record=>record.jobId===asset.jobId).at(-1)).kind==='held').length;
    const launcher=this.el<HTMLButtonElement>("[data-launch]");launcher.textContent="Image prompts";launcher.dataset.waiting=String(waiting);launcher.setAttribute("aria-label",`Image prompts${waiting?` (${waiting} waiting)`:""}`);
    if (!this.turn?.assets.some((asset) => asset.jobId === this.selectedJob)) { this.selectedJob = this.turn?.assets[0]?.jobId ?? ""; this.selectedRequest = ""; }
    const picker = this.el<HTMLSelectElement>("[data-picture]");
    picker.replaceChildren();
    for (const asset of this.turn?.assets ?? []) {
      const option = document.createElement("option"); option.value = asset.jobId;
      const latest = this.turn?.imageRequests?.filter((record) => record.jobId === asset.jobId).at(-1);
      const role=asset.stageAsset?.role;const label=role==='background'?'Background':role==='portrait'?`Portrait${asset.stageAsset?.character?` · ${asset.stageAsset.character}`:''}`:'Picture';
      option.textContent = `${label} · Paragraph ${asset.paragraphIndex + 1} — ${pictureStateLabel(this.stateForJob(asset.jobId,latest))}`;
      picker.append(option);
    }
    picker.value = this.selectedJob;
    const records = this.records();
    if (!records.some((record) => record.requestId === this.selectedRequest) || records.at(-1)?.state === "review") this.selectedRequest = records.at(-1)?.requestId ?? "";
    const history = this.el<HTMLSelectElement>("[data-request]"); history.replaceChildren();
    records.forEach((record, index) => { const option = document.createElement("option"); option.value = record.requestId; option.textContent = `Attempt ${index + 1} — ${friendlyStatus(record.state)}`; history.append(option); });
    history.value = this.selectedRequest;
    this.el<HTMLElement>("[data-history]").hidden = records.length < 2;
    const record = this.record();
    const clauseKey=record?.jobId??"";
    let clauses=this.clauseStates.get(clauseKey);
    if(!clauses){clauses={pinned:new Set(),muted:new Set()};this.clauseStates.set(clauseKey,clauses);}
    this.pinnedClauses=clauses.pinned;
    this.mutedClauses=clauses.muted;
    this.activity.setContext(this.turn,record);
    const asset = this.turn?.assets.find((entry) => entry.jobId === this.selectedJob);
    const draft = record ? this.drafts.get(this.draftKey(record)) : (this.selectedJob ? this.drafts.get(`job:${this.selectedJob}`) : undefined);
    this.el<HTMLElement>("[data-scene]").textContent = asset ? visualExcerpt(this.turn?.paragraphs[asset.paragraphIndex] ?? "") : '';
    const sourceBadge =
      asset?.source === "cache"
        ? asset.stageAsset?.role === "background"
          ? "Saved background"
          : asset.stageAsset?.role === "portrait"
            ? "Reused portrait"
            : "Scene cache"
        : record?.provider === "native_card"
          ? "Native character card"
          : record?.state === "review"
            ? "Awaiting approval"
            : record
              ? "New request"
              : "";
    this.el<HTMLElement>("[data-meta]").textContent = [
      record ? `${record.provider} · ${record.model}` : "",
      sourceBadge,
    ].filter(Boolean).join(" · ");
    const localEditable=Boolean(asset && asset.source!=='cache' && ['failed','cancelled','generated','browser_ready'].includes(asset.status) && (!record || record.state!=='review') && !this.preparing.has(this.selectedJob) && !this.replanning);
    const editable = localEditable || record?.state === "review" && !this.submitted.has(record.requestId) && !this.rebuilding.has(record.requestId) && !this.rerolling.has(record.requestId);
    const templateSelect = this.el<HTMLSelectElement>("[data-template]");
    const previousTemplate = this.templateRequest === (record?.requestId ?? `job:${this.selectedJob}`) ? templateSelect.value : "";
    this.templateRequest = record?.requestId ?? `job:${this.selectedJob}`;
    templateSelect.replaceChildren();
    const available = [...this.templates];
    const snapshot = record?.imagePromptMetadata?.template;
    if (snapshot && !available.some(t => t.id === snapshot.id)) available.push(snapshot);
    for (const template of available) { const option = document.createElement("option"); option.value = template.id; option.textContent = template.name; templateSelect.append(option); }
    templateSelect.value = available.some(t => t.id === previousTemplate) ? previousTemplate : snapshot?.id ?? this.defaultTemplate;
    templateSelect.disabled = !asset || Boolean(record && (this.rebuilding.has(record.requestId) || this.submitted.has(record.requestId)));
    this.el<HTMLButtonElement>("[data-use-template]").hidden = record?.state !== "review";
    this.el<HTMLButtonElement>("[data-use-template]").disabled = record?.state !== 'review' || !editable || !this.templates.some(t => t.id === templateSelect.value);
    this.el<HTMLElement>('[data-picture-explanation-text]').textContent=describePictureExplanation(asset?.explanation)+(asset?.previousImage?'\nThe previous picture remains visible while its replacement is prepared.':'');
    const metadata = record?.imagePromptMetadata;
    this.el<HTMLElement>("[data-provenance]").textContent = metadata ? `${metadata.template.name} · ${metadata.template.category} · ${metadata.format === "tags" ? "Tags" : "Description"}\n${metadata.selectionReason}\nFraming: ${metadata.brief.framing}; subjects: ${metadata.brief.subjectMode === "none" ? "no people" : metadata.brief.subjectMode === "ensemble" ? "full scene cast, including persona when present" : "one character"}; references: ${metadata.brief.referencePolicy}\nSimTracker: ${metadata.trackerStatus}${metadata.trackerSourceMessageId ? ` (message ${metadata.trackerSourceMessageId})` : ""}\nSources: ${metadata.brief.sources.join(", ") || "Story scene"}${metadata.brief.conflicts.length ? `\nConflicts: ${metadata.brief.conflicts.join("; ")}` : ""}` : "Template and source metadata are unavailable for this older request.";
    if(metadata?.presentationRuleTrace)this.el<HTMLElement>("[data-provenance]").textContent+=`\nTemplate preferences:\n${metadata.presentationRuleTrace.summary}`;
    let initialPos = draft?.prompt ?? record?.prompt ?? "";
    if ((!initialPos || initialPos.startsWith('[{"code"') || initialPos.startsWith('{"code"')) && asset) {
      initialPos = visualExcerpt(this.turn?.paragraphs[asset.paragraphIndex] ?? "");
    }
    for (const [selector, value] of [["[data-positive]", initialPos], ["[data-negative]", draft?.negative ?? record?.negativePrompt ?? ""], ["[data-parameters]", draft?.parameters ?? JSON.stringify(record?.parameters ?? {}, null, 2)]] as const) { const field = this.el<HTMLTextAreaElement>(selector); if(field.value!==value) field.value = value; field.readOnly = !editable; }
    this.updateCounts();
    this.el<HTMLElement>('[data-edit-help]').textContent=localEditable ? 'Edit a local replacement draft below, then Prepare replacement. The recorded request stays unchanged; generation still needs approval.' : record?.state==='review' ? 'Editable preview. Positive and negative share the prepared budget shown below.' : !record ? 'No editable request is saved for this picture. Choose Prepare new preview first; generation still needs approval.' : 'Recorded request — read-only while this picture is running. Finish or skip waiting pictures to prepare a replacement.';
    const refEl = this.el<HTMLElement>("[data-reference]");
    refEl.textContent = record?.referenceSummary ?? "";
    const boundRefs = Array.isArray((record?.parameters as Record<string, unknown> | undefined)?.resolvedReferenceImages)
      ? ((record!.parameters as Record<string, unknown>).resolvedReferenceImages as Array<{ label?: string; role?: string; dataUrl?: string; url?: string }>)
      : [];
    let strip = this.root.querySelector<HTMLElement>("[data-bound-refs]");
    if (boundRefs.length > 0) {
      if (!strip) {
        strip = document.createElement("div");
        strip.dataset.boundRefs = "";
        strip.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;";
        refEl.after(strip);
      }
      strip.replaceChildren(...boundRefs.slice(0, 6).map((ref, idx) => {
        const badge = document.createElement("div");
        badge.style.cssText = "display:inline-flex;align-items:center;gap:6px;padding:3px 8px;border-radius:8px;border:1px solid var(--vn-shell-border,rgba(255,255,255,0.16));background:var(--vn-shell-field,rgba(255,255,255,0.06));font-size:11px;";
        const src = ref.dataUrl || ref.url;
        if (src) {
          const img = document.createElement("img");
          img.src = src;
          img.alt = "";
          img.style.cssText = "width:22px;height:22px;border-radius:4px;object-fit:cover;";
          badge.append(img);
        }
        const lbl = document.createElement("span");
        lbl.textContent = ref.label || ref.role || `Ref ${idx + 1}`;
        badge.append(lbl);
        return badge;
      }));
    } else {
      strip?.remove();
    }
    const modelHelp = this.el<HTMLElement>('[data-model-help]');
    const dialect = record?.promptProfileV2?.dialect;
    const modelIdLower = (record?.model ?? '').toLowerCase();
    const dialectHint = dialect === 'z-image-turbo' || /z-image/i.test(modelIdLower)
      ? 'Z-Image Turbo tip: 8 steps, CFG 1.0, positive-only (1,200 chars).'
      : dialect === 'ideogram-v4' || /ideogram/i.test(modelIdLower)
        ? 'Ideogram v4 tip: Direct JSON mode works best with Magic Prompt off and short quoted text (10,000 chars).'
        : dialect === 'recraft-v4' || /recraft/i.test(modelIdLower)
          ? 'Recraft V4 tip: front-loaded style & cast layout; positive-only up to 10,000 chars.'
          : dialect === 'seedream-5' || /seedream/i.test(modelIdLower)
            ? 'Seedream 5 tip: natural creative brief with quoted lettering (5,000 chars, up to 10 refs).'
            : dialect === 'flux3-klein' || (/flux/i.test(modelIdLower) && /klein/i.test(modelIdLower))
              ? 'FLUX.3 Klein tip: medium-first BFL prose + layout boxes; positive-only (up to 10,000 chars).'
              : /grok/i.test(modelIdLower)
                ? 'Grok Imagine tip: natural descriptive prose with clear lighting & framing (8,000 chars).'
                : /qwen/i.test(modelIdLower)
                  ? 'Qwen Image tip: concise scene-first phrasing within 800 chars.'
                  : /minimax/i.test(modelIdLower)
                    ? 'MiniMax-H3 tip: structured scene & subject brief up to 6,000 chars.'
                    : /krea/i.test(modelIdLower)
                      ? 'Krea 2 Turbo tip: crisp visual focus & material detail (5,000 chars).'
                      : /muse/i.test(modelIdLower)
                        ? 'Muse tip: rich natural-language scene brief up to 10,000 chars.'
                        : '';
    modelHelp.textContent = [modelOutputHelp(record?.provider, record?.model, record?.parameters ?? {}), record?.promptProfile?.outputSummary, dialectHint].filter(Boolean).join(' ');
    modelHelp.hidden = !modelHelp.textContent;
    const hubTipEl = this.root.querySelector<HTMLElement>('[data-hub-dialect-tip]');
    if (hubTipEl) {
      hubTipEl.textContent = dialectHint;
      hubTipEl.hidden = !dialectHint;
    }
    const breakdownEl = this.root.querySelector<HTMLElement>('[data-budget-breakdown]');
    if (breakdownEl) {
      const assets = this.turn?.assets ?? [];
      if (assets.length > 0) {
        let reused = 0, held = 0, generated = 0, skipped = 0;
        const latestReq = new Map(this.turn?.imageRequests?.map(r => [r.jobId, r]));
        for (const a of assets) {
          const r = latestReq.get(a.jobId);
          if (a.source === 'cache') reused += 1;
          else if (a.status === 'generated' || a.status === 'browser_ready') generated += 1;
          else if (r?.state === 'review') held += 1;
          else if (r?.state === 'skipped') skipped += 1;
        }
        const parts = [(this.maxImagesPerTurn ?? 0) > 0 ? `Budget ${this.maxImagesPerTurn}` : 'Budget: Unlimited'];
        if (reused) parts.push(`${reused} reused`);
        if (held) parts.push(`${held} waiting approval`);
        if (generated) parts.push(`${generated} generated`);
        if (skipped) parts.push(`${skipped} skipped`);
        if (this.config?.dataSaverMode) parts.push('Data Saver active');
        breakdownEl.textContent = parts.join(' · ');
        breakdownEl.hidden = false;
      } else {
        breakdownEl.hidden = true;
      }
    }
    for (const selector of ["[data-generate]", "[data-skip]", "[data-reset]"]) { this.el<HTMLButtonElement>(selector).disabled = !editable; this.el<HTMLButtonElement>(selector).hidden = record?.state !== "review"; }
    const enrich=this.el<HTMLButtonElement>('[data-enrich-submit]');enrich.disabled=!editable||record?.canRegeneratePrompt===false||!!record&&this.rerolling.has(record.requestId)||this.preparing.has(this.selectedJob);
    enrich.textContent=!!record&&(this.rerolling.has(record.requestId)||this.preparing.has(this.selectedJob))?'Rewriting…':'Apply direction';
    const auto = this.root.querySelector<HTMLButtonElement>('[data-quick-rewrite-auto]');
    if (auto) auto.disabled = enrich.disabled;
    const direction=this.root.querySelector<HTMLInputElement>('[data-enrich-guidance]');
    if(direction && this.directionJob!==this.selectedJob){
      if(this.directionJob)this.directions.set(this.directionJob,direction.value);
      this.directionJob=this.selectedJob;
      direction.value=this.directions.get(this.selectedJob)??"";
    }
    const cancel=this.root.querySelector<HTMLButtonElement>('[data-cancel-rewrite]');
    const writing=this.preparing.has(this.selectedJob)||Boolean(record&&this.rerolling.has(record.requestId));
    if(!writing)this.rewriteJobs.delete(this.selectedJob);
    if(cancel)cancel.hidden=!writing||!this.rewriteJobs.has(this.selectedJob);
    const busy = this.turn?.assets.some((entry) => entry.status === "queued" || entry.status === "generating");
    const unfinished=(this.turn?.assets??[]).filter(entry=>entry.source!=='cache'&&!['browser_ready','generated'].includes(entry.status));
    const retryable=!!asset&&asset.source!=='cache'&&['failed','cancelled','generated','browser_ready'].includes(asset.status)&&record?.state!=='review';
    const retryButton=this.el<HTMLButtonElement>('[data-retry-image]');retryButton.hidden=!retryable;
    retryButton.textContent=asset&&['generated','browser_ready'].includes(asset.status)?'Regenerate this picture':'Retry this picture';
    retryButton.disabled=!retryable||!!busy||this.replanning||!!this.recovering||this.preparing.has(this.selectedJob);
    retryButton.title='Rebuilds this picture from its saved scene and current settings. Local prompt edits are not applied; the new preview needs approval.';
    const softenButton=this.el<HTMLButtonElement>('[data-soften-retry]');
    const filterErrorText=asset?.error??'';
    const showSoften=Boolean(asset&&asset.source!=='cache'&&asset.status==='failed'&&isContentFilterError(filterErrorText));
    softenButton.hidden=!showSoften;
    softenButton.disabled=!showSoften||!!busy||this.replanning||!!this.recovering||this.preparing.has(this.selectedJob);
    softenButton.title='Uses your story-reader model to reframe filtered wording with editorial lighting and drapery so strict models can render it. Uses text tokens; approval still required.';
    const held=(this.turn?.imageRequests??[]).filter(r=>r.state==='review'&&unfinished.some(a=>a.jobId===r.jobId)).length;
    this.el<HTMLElement>('[data-batch-recovery]').hidden=!busy;
    this.el<HTMLElement>('[data-batch-status]').textContent=`${held} awaiting review; ${Math.max(0,unfinished.filter(a=>['queued','generating'].includes(a.status)).length-held)} waiting or preparing. Finish these pictures, or stop pending pictures before retrying one.`;
    this.el<HTMLButtonElement>('[data-stop-images]').disabled=!!this.recovering||!busy;
    this.el<HTMLButtonElement>('[data-retry-unfinished]').disabled=!unfinished.some(a=>['failed','cancelled'].includes(a.status))||this.replanning||!!this.recovering||this.preparing.size>0;

    const reroll=this.el<HTMLButtonElement>('[data-regenerate-prompt]');
    const rolling=Boolean(record&&this.rerolling.has(record.requestId));
    this.updateRewriteLabel();
    reroll.disabled=!asset||asset.source!=='cache'&&record?.canRegeneratePrompt===false||this.replanning||this.preparing.has(this.selectedJob)||!!this.recovering||rolling||Boolean(record&&(this.submitted.has(record.requestId)||this.rebuilding.has(record.requestId)))||(record?.state==='review'?record.canRegeneratePrompt===false:Boolean(busy));

    const reframe = this.el<HTMLButtonElement>('[data-reframe]');
    reframe.hidden = !asset || asset.source === "cache";
    reframe.disabled = !editable || !asset || asset.source === 'cache' || this.preparing.has(this.selectedJob) || Boolean(record && this.rebuilding.has(record.requestId));

    const fitModel = this.el<HTMLButtonElement>('[data-fit-model]');
    fitModel.hidden = !asset || asset.source === "cache";
    fitModel.disabled = !editable || !asset || asset.source === 'cache' || this.preparing.has(this.selectedJob) || Boolean(record && this.rebuilding.has(record.requestId));

    const styleSelect = this.el<HTMLSelectElement>('[data-style-select]');
    const customPresets = this.config?.promptPresets ?? [];
    const expectedCount = customPresets.length + BUILTIN_SHARED_STYLES.length;
    let actualCount = 0;
    for (let i = 0; i < styleSelect.children.length; i++) {
      const child = styleSelect.children[i];
      if (child && child.tagName === 'OPTGROUP') actualCount += child.children.length;
      else actualCount++;
    }
    if (actualCount !== expectedCount) {
      styleSelect.innerHTML = '';
      if (customPresets.length > 0) {
        const groupCustom = document.createElement('optgroup');
        groupCustom.label = 'Custom Saved Styles';
        for (const p of customPresets) {
          const opt = document.createElement('option');
          opt.value = p.id;
          opt.textContent = p.name;
          groupCustom.append(opt);
        }
        styleSelect.append(groupCustom);
      }
      const groupBuiltin = document.createElement('optgroup');
      groupBuiltin.label = 'Built-in Styles';
      for (const s of BUILTIN_SHARED_STYLES) {
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = s.name;
        groupBuiltin.append(opt);
      }
      styleSelect.append(groupBuiltin);
    }

    const styleMeta = record?.imagePromptMetadata;
    const allStyles = [...customPresets, ...BUILTIN_SHARED_STYLES];
    let matchedStyleId = 'builtin-style:neutral';
    let matchedStyleName = 'Neutral / follow the scene';

    const activePresetId = styleMeta?.sharedStyle?.presetId;
    const activePresetName = styleMeta?.sharedStyle?.presetName;
    if (activePresetId && allStyles.some(s => s.id === activePresetId)) {
      matchedStyleId = activePresetId;
      const found = allStyles.find(s => s.id === matchedStyleId);
      if (found) matchedStyleName = found.name;
    } else if (activePresetName) {
      const found = allStyles.find(s => s.name.toLowerCase() === activePresetName.toLowerCase());
      if (found) {
        matchedStyleId = found.id;
        matchedStyleName = found.name;
      }
    } else if (styleMeta?.styleSnapshot?.medium) {
      const med = styleMeta.styleSnapshot.medium.toLowerCase();
      const match = BUILTIN_SHARED_STYLES.find(s =>
        s.description.toLowerCase().includes(med) ||
        s.name.toLowerCase().includes(med) ||
        s.positive.toLowerCase().includes(med)
      );
      if (match) {
        matchedStyleId = match.id;
        matchedStyleName = match.name;
      }
    }

    styleSelect.value = (this.pendingStyle && this.pendingStyle.key === this.styleSelectionKey() && [...styleSelect.querySelectorAll('option')].some(o => o.value === this.pendingStyle!.id)) ? this.pendingStyle.id : matchedStyleId;
    const styleBadge = this.root.querySelector<HTMLElement>('[data-active-style-name]');
    if (styleBadge) {
      styleBadge.textContent = matchedStyleName;
    }

    const changeStyleBtn = this.el<HTMLButtonElement>('[data-change-style-btn]');
    changeStyleBtn.disabled = !editable || !asset || asset.source === 'cache' || this.preparing.has(this.selectedJob) || Boolean(record && this.rebuilding.has(record.requestId));

    // Active model badge & connection dropdown sync
    const modelBadge = this.root.querySelector<HTMLElement>('[data-active-model-name]');
    const activeModel = record?.model?.trim();
    const connSelect = this.root.querySelector<HTMLSelectElement>('[data-artwork-connection]');
    const matchedConn = this.imageConnections.find(c => (activeModel && c.model === activeModel) || (record?.parameters?.connectionId && c.id === record.parameters.connectionId));

    if (modelBadge) {
      if (matchedConn) {
        modelBadge.textContent = `${matchedConn.name} (${matchedConn.model || activeModel})`;
      } else if (activeModel) {
        modelBadge.textContent = activeModel;
      } else {
        modelBadge.textContent = 'Active Connection Default';
      }
    }

    if (connSelect && matchedConn && !connSelect.value) {
      connSelect.value = matchedConn.id;
    }
    const regenSingle = this.el<HTMLButtonElement>('[data-regenerate-model-single]');
    const isSingleWorking = this.preparing.has(this.selectedJob) || Boolean(record && this.rebuilding.has(record.requestId));
    regenSingle.disabled = !editable || !asset || asset.source === 'cache' || isSingleWorking;
    regenSingle.textContent = isSingleWorking ? 'Regenerating...' : 'Regenerate with selected profile';

    const regenAll = this.el<HTMLButtonElement>('[data-regenerate-model-all]');
    const reviewableCount = (this.turn?.imageRequests ?? []).filter(r => r.state === 'review').length;
    const canRegenAll = reviewableCount > 0 || ((this.turn?.assets ?? []).some(a => a.source !== 'cache') && this.preparing.size === 0);
    regenAll.disabled = !editable || !canRegenAll || this.preparing.size > 0;

    const cameraBlocked = !editable || !asset || asset.source === 'cache' || this.preparing.has(this.selectedJob) || Boolean(record && this.rebuilding.has(record.requestId));
    for (const sel of ['[data-apply-camera]', '[data-camera-reframe]', '[data-camera-relight]']) {
      this.el<HTMLButtonElement>(sel).disabled = cameraBlocked;
    }

    const autoDirector = this.el<HTMLInputElement>('[data-auto-director]');
    const shotSpec = record?.imagePromptMetadata?.shotSpec ?? record?.shotSpec;
    const cameraKey=JSON.stringify([this.selectedJob,record?.requestId]);
    if(this.cameraRequest!==cameraKey){
      this.cameraRequest=cameraKey;
      this.draftFocalPoint={x:50,y:36};
      for(const field of this.root.querySelectorAll<HTMLSelectElement>('[data-manual-camera-controls] select'))field.selectedIndex=0;
    if (shotSpec && shotSpec.source === 'manual') {
      autoDirector.checked = false;
      this.el<HTMLSelectElement>('[data-camera-shot-size]').value = shotSpec.camera.shotSize;
      this.el<HTMLSelectElement>('[data-camera-angle]').value = shotSpec.camera.angle;
      this.el<HTMLSelectElement>('[data-camera-lens]').value = shotSpec.camera.lens;
      this.el<HTMLSelectElement>('[data-camera-composition]').value = shotSpec.composition.mode;
      this.el<HTMLSelectElement>('[data-camera-depth]').value = shotSpec.camera.depthOfField;
      for (const sel of ['[data-camera-shot-size]','[data-camera-angle]','[data-camera-lens]','[data-camera-composition]','[data-camera-depth]','[data-camera-safe-area]']) {
        this.el<HTMLSelectElement>(sel).disabled = false;
      }
    } else {
      autoDirector.checked = true;
      for (const sel of ['[data-camera-shot-size]','[data-camera-angle]','[data-camera-lens]','[data-camera-composition]','[data-camera-depth]','[data-camera-safe-area]']) {
        this.el<HTMLSelectElement>(sel).disabled = true;
      }
    }
    }
    this.el<HTMLButtonElement>('[data-prepare]').textContent = asset?.source === 'cache'
      ? 'Generate fresh'
      : record
        ? 'Prepare edited preview'
        : 'Prepare editable preview';
    this.el<HTMLButtonElement>("[data-prepare]").hidden = record?.state === "review";
    this.el<HTMLButtonElement>("[data-prepare]").disabled = !asset || Boolean(busy) || this.replanning || !!this.recovering || this.preparing.has(this.selectedJob) || !this.templates.some(t => t.id === templateSelect.value);
    this.el<HTMLButtonElement>('[data-prepare]').title=busy
      ? 'Finish or skip the other waiting pictures before preparing a replacement.'
      : asset?.source === 'cache'
        ? 'Bypass automatic reuse and prepare one fresh preview; references stay attached and generation still needs approval.'
        : 'Prepare one edited preview; generation still needs approval.';
    this.el<HTMLButtonElement>('[data-replan]').disabled = !this.turn || Boolean(busy) || this.replanning || !!this.recovering || this.preparing.size > 0;
    this.el<HTMLButtonElement>('[data-replan]').textContent = this.replanning ? 'Replanning…' : 'Replan this reply';
    this.el<HTMLElement>('[data-diagnostic]').textContent = this.diagnosticText();
    this.el<HTMLButtonElement>('[data-copy-diagnostic]').disabled = !asset?.diagnostic;
    const canRecoverHeld = Boolean(record?.state === 'review' && !this.submitted.has(record.requestId) && !this.rebuilding.has(record.requestId) && !this.rerolling.has(record.requestId));
    this.el<HTMLElement>('[data-recovery]').hidden=!asset || asset.source==='cache' || (!canRecoverHeld && Boolean(busy));
    const recoveryVisible = !this.el<HTMLElement>('[data-recovery]').hidden;
    const isEnsemblePicture = record?.imagePromptMetadata?.brief?.subjectMode === 'ensemble'
      || Boolean(record?.imagePromptMetadata?.brief?.ensemblePreparation?.length)
      || this.templates.find(t => t.id === templateSelect.value)?.subjectMode === 'ensemble';
    this.el<HTMLButtonElement>('[data-fix-ensemble-person]').hidden = !(recoveryVisible && isEnsemblePicture);
    const subjectGoalBtn = this.root.querySelector<HTMLButtonElement>('[data-correction-goal="subject"]');
    if (subjectGoalBtn) subjectGoalBtn.textContent = isEnsemblePicture ? 'Fix one person in group shot' : 'Person or outfit';
    this.el<HTMLButtonElement>('[data-correct]').disabled=!asset || (!canRecoverHeld && Boolean(busy)) || this.replanning || !!this.recovering || this.preparing.has(this.selectedJob) || Boolean(record && this.rebuilding.has(record.requestId));
    this.el<HTMLElement>('[data-card-role]').hidden=!this.turn?.cardRoleAvailable;
    this.el<HTMLButtonElement>('[data-save-role]').disabled=Boolean(busy) || this.replanning || !!this.recovering;
    this.el<HTMLSelectElement>('[data-role]').value=this.turn?.cardRole??'auto';
    const recoveryKey = `${this.selectedJob}:${record?.requestId ?? ''}:${record?.imagePromptMetadata?.brief?.subjectMode ?? ''}`;
    if(this.recoveryJob!==recoveryKey){
      this.recoveryJob=recoveryKey;
      const isEnsemble = record?.imagePromptMetadata?.brief?.subjectMode === 'ensemble'
        || this.templates.find(t => t.id === templateSelect.value)?.subjectMode === 'ensemble';
      const slotSelect = this.el<HTMLSelectElement>('[data-subject-slot]');
      const slots = this.ensembleSlotsForRecord(record);
      slotSelect.replaceChildren(...slots.map(s => {
        const opt = document.createElement('option');
        opt.value = String(s.slotIndex);
        opt.textContent = `Slot ${s.slotIndex + 1} · ${s.name} (${s.sourceLabel})`;
        return opt;
      }));
      const rosterSelect = this.el<HTMLSelectElement>('[data-subject-roster]');
      const customOpt = document.createElement('option');
      customOpt.value = '';
      customOpt.textContent = 'Custom name / keep slot name';
      const activeCandidates = this.activeSubjectCandidates();
      rosterSelect.replaceChildren(customOpt, ...activeCandidates.map(c => {
        const opt = document.createElement('option');
        opt.value = c.rosterId ?? `name:${c.name}`;
        opt.textContent = `${c.name}${c.aliases?.length ? ` (${c.aliases.join(', ')})` : ''}${c.source ? ` · ${c.source}` : ''}`;
        return opt;
      }));
      this.el<HTMLInputElement>('[data-save-appearance]').checked=false;
      this.el<HTMLSelectElement>('[data-subject-mode]').value=isEnsemble ? 'ensemble_member' : 'character';
      const candidates=this.el<HTMLElement>('[data-candidates]');candidates.replaceChildren();
      for(const candidate of activeCandidates){const option=document.createElement('option');option.value=candidate.name;candidates.append(option);}
      if (isEnsemble && slots.length > 0) {
        slotSelect.value = '0';
        this.syncEnsembleSlotSelection();
      } else {
        this.el<HTMLInputElement>('[data-subject-name]').value='';
        this.el<HTMLTextAreaElement>('[data-subject-appearance]').value='';
        this.el<HTMLInputElement>('[data-subject-attire]').value='';
      }
    }
    this.renderRecoveryMode();
    this.el<HTMLButtonElement>("[data-copy]").disabled = !record;
    this.historyFor()?.checkpoint(this.editSnapshot());this.updateHistoryButtons();this.scheduleLint();
    const isPosOnlyModel = this.isPositiveOnlyRecord(record);
    const negField = this.el<HTMLTextAreaElement>('[data-negative]');
    const negLabel = negField.closest('label');
    if (negLabel) negLabel.hidden = isPosOnlyModel;
    if (isPosOnlyModel) {
      if (negField.value) negField.value = '';
      if (record) {
        const dk = this.draftKey(record);
        const existingDraft = this.drafts.get(dk);
        if (existingDraft && existingDraft.negative) {
          this.drafts.set(dk, { ...existingDraft, negative: '' });
        }
      }
    }
    this.syncGenerationControls(record);
    this.syncGlobalDefaultModelButton();
    this.renderInspector();
    this.syncActivityStatus();
    this.renderConnectionDropdown();
    this.updateCostEstimate();
    const activeNotice = this.studioError || (this.recovering ? (this.recovering==='stop'?'Stopping pending pictures…':'Preparing unfinished pictures for review…') : rolling ? "Rewriting prompt with the story-reader model… Uses text tokens; image generation still needs approval." : (asset?.error ?? '') || (record && this.rebuilding.has(record.requestId) ? "Rebuilding template… Wait for a new preview before generating." : ''));
    this.setNotice(activeNotice);
    if (this.studioError) {
      this.showModelStatus(this.studioError, 'error');
    } else if (asset?.error) {
      this.showModelStatus(asset.error, 'error');
    } else if (asset?.status === 'generated' && !isSingleWorking) {
      // Clear working status if completed
      const modelStatusEl = this.root.querySelector<HTMLElement>('[data-model-status]');
      if (modelStatusEl && modelStatusEl.textContent?.startsWith('🔄')) {
        this.showModelStatus('Picture regenerated successfully!', 'success');
        if (this.modelStatusTimer) clearTimeout(this.modelStatusTimer);
        this.modelStatusTimer = setTimeout(() => {
          this.modelStatusTimer = undefined;
          if (!this.host.isConnected) return;
          this.showModelStatus('');
        }, 4000);
      }
    }
    this.updateCorrectionNavigation();
    this.publishOperations();
  }
  private publishOperations():void{
    const turn=this.turn;
    const jobs:LocalPictureOperations['jobs']=[];
    for(const asset of turn?.assets??[]){
      const record=turn?.imageRequests?.filter(candidate=>candidate.jobId===asset.jobId).at(-1);
      const kind=record&&this.rerolling.has(record.requestId)?'rewrite':record&&this.rebuilding.has(record.requestId)?'template':this.preparing.has(asset.jobId)?'prepare':null;
      if(kind)jobs.push({jobId:asset.jobId,kind,...(record?{requestId:record.requestId}:{})});
    }
    const snapshot:LocalPictureOperations|null=turn&&jobs.length?{chatId:turn.chatId,messageId:turn.messageId,sourceFingerprint:turn.sourceFingerprint,swipeId:turn.swipeId,revision:turn.revision,jobs}:null;
    const signature=JSON.stringify(snapshot);
    if(signature!==this.operationSignature){this.operationSignature=signature;this.onOperations?.(snapshot);}
  }
  private stateForJob(jobId:string,record?:ImageRequestRecord){
    return inspectorState({asset:this.turn?.assets.find(entry=>entry.jobId===jobId),requestState:record&&this.submitted.has(record.requestId)?'approved':record?.state,
      planning:Boolean(this.planningChat)||this.turn?.status==='planning',preparing:this.preparing.has(jobId),hasTurn:!!this.turn,zeroBudget:this.maxImagesPerTurn===0,
      operation:record&&this.rerolling.has(record.requestId)?'rewrite':record&&this.rebuilding.has(record.requestId)?'template':undefined,
      retryQueued:this.retryQueueJobs.has(jobId),retryRunning:this.retryActive===jobId});
  }
  private currentInspectorState(){return this.stateForJob(this.selectedJob,this.record());}
  private renderPictureStripAndTriage(): void {
    const planning = Boolean(this.planningChat) || this.turn?.status === 'planning';
    const strip = this.el('[data-picture-strip]');
    strip.replaceChildren();
    const assets = this.turn?.assets ?? [];
    strip.hidden = assets.length < 2;
    const stateFor = (jobId: string) => this.stateForJob(jobId, this.turn?.imageRequests?.filter(record => record.jobId === jobId).at(-1));
    const overview = this.el('[data-picture-overview]');
    overview.hidden = planning || assets.length < 2;
    overview.textContent = overview.hidden ? '' : pictureStateSummary(assets.map(entry => stateFor(entry.jobId)));
    const reviewableRecords = this.quickRecords();
    const uneditedReviewRecords = this.uneditedReviewRecords(reviewableRecords);
    const uneditedByJob = new Map(uneditedReviewRecords.map(r => [r.jobId, r]));
    const reviewByJob = new Map(reviewableRecords.map(r => [r.jobId, r]));
    for (const jobId of [...this.selectedBatchJobs]) {
      if (!uneditedByJob.has(jobId)) this.selectedBatchJobs.delete(jobId);
    }
    const attentionJobs = new Set(assets.filter(entry => {
      const st = stateFor(entry.jobId);
      const rec = this.turn?.imageRequests?.filter(r => r.jobId === entry.jobId).at(-1);
      return ['held', 'failed'].includes(st.kind) || Boolean(rec?.promptAdaptationError);
    }).map(entry => entry.jobId));
    const triage = this.root.querySelector<HTMLElement>('[data-picture-triage]');
    if (triage) {
      triage.hidden = planning || assets.length < 2;
      let picks = triage.querySelector<HTMLElement>('[data-batch-picks]');
      if (!picks) {
        picks = document.createElement('div');
        picks.dataset.batchPicks = '';
        picks.className = 'chip-row';
        triage.append(picks);
      }
      picks.replaceChildren();
      assets.forEach((asset,index)=>{
        const id=asset.jobId;
        if (!reviewByJob.has(id)) return;
        const label=document.createElement('label');
        label.style.cssText='display:flex;align-items:center;min-height:44px;gap:6px';
        label.textContent='Picture '+(index+1);
        if (uneditedByJob.has(id)) {
          const check=document.createElement('input');
          check.type='checkbox';
          check.dataset.selectPicture=id;
          check.checked=this.selectedBatchJobs.has(id);
          check.onchange=()=>{
            if(check.checked)this.selectedBatchJobs.add(id);
            else this.selectedBatchJobs.delete(id);
            this.renderPictureStripAndTriage();
            for(const item of triage.querySelectorAll<HTMLInputElement>('[data-select-picture]')){
              if(item.dataset.selectPicture===id)item.focus({preventScroll:true});
            }
          };
          label.prepend(check);
        } else {
          label.dataset.editedExcluded=id;
          label.textContent+=' · Edited, review separately';
        }
        picks.append(label);
      });
      const filterBtn = triage.querySelector<HTMLButtonElement>('[data-filter-attention]')!;
      filterBtn.setAttribute('aria-pressed', String(this.filterAttention));
      filterBtn.textContent = `Needs attention (${attentionJobs.size})`;
      const selectAllBtn = triage.querySelector<HTMLButtonElement>('[data-select-unedited]')!;
      selectAllBtn.hidden = uneditedReviewRecords.length === 0;
      const clearBtn = triage.querySelector<HTMLButtonElement>('[data-clear-selection]')!;
      clearBtn.hidden = this.selectedBatchJobs.size === 0;
      const selectedCount = this.selectedBatchJobs.size;
      const approveSelectedBtn = triage.querySelector<HTMLButtonElement>('[data-approve-selected]')!;
      approveSelectedBtn.hidden = uneditedReviewRecords.length === 0;
      approveSelectedBtn.disabled = planning || selectedCount === 0;
      approveSelectedBtn.textContent = `Approve selected (${selectedCount})`;
      const boundEl = triage.querySelector<HTMLElement>('[data-batch-call-bound]')!;
      boundEl.hidden = uneditedReviewRecords.length === 0;
      boundEl.textContent = selectedCount > 0
        ? `Up to ${selectedCount} new image call${selectedCount === 1 ? '' : 's'}${this.config?.dataSaverMode ? ' · held by Data Saver' : ''}`
        : 'Select unedited held pictures to review & approve together.';
    }
    const visibleAssets = this.filterAttention ? assets.filter(entry => attentionJobs.has(entry.jobId)) : assets;
    if (!strip.hidden) for (const entry of visibleAssets) {
      const index = assets.indexOf(entry);
      const st = stateFor(entry.jobId);
      const label = pictureStateLabel(st);
      const tone = st.kind === 'failed' || st.kind === 'cancelled' ? 'danger' : st.kind === 'held' || st.kind === 'preparing' || st.kind === 'generating' ? 'warn' : 'good';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'film-thumb';
      button.dataset.stripPick = entry.jobId;
      button.setAttribute('aria-pressed', String(entry.jobId === this.selectedJob));
      button.setAttribute('aria-label', `Picture ${index + 1}, paragraph ${entry.paragraphIndex + 1}`);
      button.setAttribute('aria-description', label);
      if (entry.imageUrl) {
        const thumb = document.createElement('img');
        thumb.src = entry.imageUrl;
        thumb.alt = '';
        button.append(thumb);
      } else {
        const num = document.createElement('div');
        num.className = 'film-thumb-num';
        num.textContent = String(index + 1);
        button.append(num);
      }
      const dot = document.createElement('span');
      dot.className = 'film-dot';
      dot.dataset.tone = tone;
      button.append(dot);
      button.onclick = () => { this.selectedJob = entry.jobId; this.selectedRequest = ''; this.render(); };
      strip.append(button);
    }
    const sceneHeading = this.root.querySelector<HTMLElement>('[data-scene-count-heading]');
    if (sceneHeading) sceneHeading.textContent = `${assets.length} picture${assets.length === 1 ? '' : 's'} in this reply`;
    if (!strip.hidden && this.filterAttention && visibleAssets.length === 0) {
      const emptyNote = document.createElement('small');
      emptyNote.dataset.triageEmpty = '';
      emptyNote.textContent = 'No pictures currently need attention.';
      strip.append(emptyNote);
    }
    const record = this.record();
    const nextHeld = record && record.state === 'review' && !this.submitted.has(record.requestId) && !this.quickEdited(record)
      ? reviewableRecords.find(r => r.jobId !== record.jobId)
      : undefined;
    const genNextBtn = this.root.querySelector<HTMLButtonElement>('[data-generate-next]');
    if (genNextBtn) {
      genNextBtn.hidden = !nextHeld;
      genNextBtn.disabled = !nextHeld || this.el<HTMLButtonElement>('[data-generate]').disabled;
    }
  }

  private renderComparison():void {
    const details=this.root.querySelector<HTMLDetailsElement>('[data-picture-comparison]');
    if (!details) return;
    const assets=this.turn?.assets??[];
    details.hidden=assets.length<2;
    const box=this.el('[data-picture-differences]');
    box.replaceChildren();
    if (!details.open || details.hidden || !this.turn) return;
    const select=this.el<HTMLSelectElement>('[data-compare-other]');
    const current=assets.findIndex(a=>a.jobId===this.selectedJob);
    const wanted=select.value;
    select.replaceChildren();
    assets.forEach((a,i)=>{
      if(i===current)return;
      const option=document.createElement('option');
      option.value=a.jobId;
      option.textContent='Picture '+(i+1)+' · Passage '+(a.paragraphIndex+1);
      select.append(option);
    });
    const other=assets.findIndex(a=>a.jobId===wanted && a.jobId!==this.selectedJob);
    const previous=other>=0?other:current>0?current-1:1;
    if(!assets[previous]||!assets[current])return;
    select.value=assets[previous]!.jobId;
    const rows=(index:number)=>{
      const asset=assets[index]!;
      const request=index===current?this.record():this.turn?.imageRequests?.filter(r=>r.jobId===asset.jobId).at(-1);
      return comparisonRows(request,this.turn?.paragraphs[asset.paragraphIndex]??'',request?this.drafts.get(this.draftKey(request))?.prompt:undefined);
    };
    const before=rows(previous);
    const heading=document.createElement('small');
    heading.textContent='Picture '+(previous+1)+' → Picture '+(current+1)+' · Local records only. Provider changes after dispatch are unknown.';
    box.append(heading);
    rows(current).forEach(([label,value],i)=>{
      const old=before[i]![1];
      const row=document.createElement('details');
      const summary=document.createElement('summary');
      summary.textContent=label+(old!==value?' · differs':'');
      const content=document.createElement('div');
      content.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;max-height:16rem;overflow:auto;padding:8px';
      content.tabIndex=0;
      content.textContent=old===value?value:'Picture '+(previous+1)+'\n'+old+'\n\nPicture '+(current+1)+'\n'+value;
      row.append(summary,content);
      box.append(row);
    });
  }

  private renderInspector():void {
    this.renderComparison();
    const asset=this.turn?.assets.find(entry=>entry.jobId===this.selectedJob),record=this.record();
    const planning=Boolean(this.planningChat)||this.turn?.status==='planning';
    const pending=this.preparing.has(this.selectedJob)||Boolean(record&&(this.rebuilding.has(record.requestId)||this.rerolling.has(record.requestId)));
    const state=this.currentInspectorState();
    this.el('section').dataset.state=state.kind;
    const statusEl = this.el('[data-status]');
    statusEl.textContent=state.title;
    statusEl.dataset.tone = state.kind === 'failed' || state.kind === 'cancelled' || state.kind === 'needs-attention' ? 'danger' : state.kind === 'held' || state.kind === 'preparing' || state.kind === 'generating' ? 'warn' : 'good';
    this.el('[data-state-detail]').textContent=state.detail;
    this.renderImagePrerequisite(asset, record, state.kind, planning);
    this.el('[data-paragraph]').textContent=asset&&!planning?`Picture ${(this.turn?.assets.indexOf(asset)??0)+1} of ${this.turn?.assets.length} · ${asset.stageAsset?.role==='background'?'Background':asset.stageAsset?.role==='portrait'?'Portrait':'Scene'} · Paragraph ${asset.paragraphIndex+1}`:'';
    const placeholderTitle = this.root.querySelector<HTMLElement>('[data-placeholder-title]');
    const placeholderSub = this.root.querySelector<HTMLElement>('[data-placeholder-sub]');
    if (placeholderTitle) placeholderTitle.textContent = asset ? `Picture ${(this.turn?.assets.indexOf(asset) ?? 0) + 1} · Paragraph ${asset.paragraphIndex + 1}` : 'No picture selected';
    if (placeholderSub) {
      const tpl = record?.imagePromptMetadata?.template?.name ?? asset?.stageAsset?.role ?? 'Scene';
      const mdl = record?.model?.split('/').at(-1) ?? '';
      const shape = (record?.parameters as Record<string, unknown> | undefined)?.aspectRatio as string | undefined;
      placeholderSub.textContent = [tpl, mdl, shape || 'Auto'].filter(Boolean).join(' · ').toUpperCase();
    }
    this.el('[data-picture-strip]').hidden=!asset||planning||(this.turn?.assets.length??0)<2;
    this.el('[data-scene]').hidden=planning;
    this.el('[data-meta]').hidden=(!record&&asset?.source!=='cache')||planning;
    this.el('[data-prompt-editor]').hidden=(!record && !asset)||planning;
    const recoveryBox = this.root.querySelector<HTMLElement>('[data-inline-recovery-card]');
    if (recoveryBox) {
      const hasProblem = Boolean(!planning && asset && (asset.status === 'failed' || asset.error));
      recoveryBox.hidden = !hasProblem;
      if (hasProblem) {
        const titleEl = recoveryBox.querySelector<HTMLElement>('[data-inline-recovery-title]');
        if (titleEl) titleEl.textContent = asset?.error || 'Picture needs recovery';
        const soloBtn = recoveryBox.querySelector<HTMLButtonElement>('[data-inline-solo]');
        if (soloBtn) soloBtn.hidden = record?.imagePromptMetadata?.brief?.subjectMode !== 'ensemble';
      }
    }
    const thumbnail = this.el<HTMLButtonElement>('[data-thumbnail]');
    thumbnail.hidden = !asset || planning;
    this.el('[data-model-help]').hidden=!record||planning||!this.el('[data-model-help]').textContent;
    this.el('[data-turn-recovery]').hidden=planning||!this.turn;
    const fallback = this.el<HTMLElement>('[data-planner-fallback]');
    fallback.hidden = planning || this.turn?.plannerMode !== 'fallback' || Boolean(this.turn?.historical);
    fallback.querySelector('button')!.disabled = this.el<HTMLButtonElement>('[data-replan]').disabled
      || Boolean(this.turn?.imageRequests?.some(request => request.state === 'review'));
    const origin = this.el<HTMLElement>('[data-picture-origin]');
    const reused = this.turn?.assets.filter(item => item.source === 'cache').length ?? 0;
    const source = asset?.reuseSource === 'native' ? 'Native character card'
      : asset?.reuseSource === 'location' ? 'Saved background'
      : asset?.reuseSource === 'cast' ? 'Saved portrait'
      : asset?.source === 'cache' ? 'Reused image'
      : record?.state === 'review' ? 'Awaiting approval'
      : asset?.status === 'generated' || asset?.status === 'browser_ready' ? 'Generated picture' : '';
    origin.hidden = planning || !asset || (!source && !reused);
    origin.textContent = [source, reused ? String(reused) + ' reused in this reply' : ''].filter(Boolean).join(' · ');
    if(planning)this.el('[data-card-role]').hidden=true;
    const image=this.el<HTMLImageElement>('[data-preview]');
    const candidates=asset?sceneImageCandidatesFor(asset):[];
    const key=JSON.stringify([this.turn?.chatId,this.turn?.messageId,this.turn?.sourceFingerprint,this.turn?.swipeId,this.turn?.revision,asset?.jobId,candidates]);
    if(key!==this.previewKey){
      this.previewLoad?.abort();this.previewKey=key;const controller=new AbortController();this.previewLoad=controller;
      thumbnail.disabled = true;
      image.hidden=true;image.removeAttribute('src');this.el('[data-placeholder]').hidden=false;
      if(candidates.length)void loadVnImageCandidates(candidates,undefined,controller.signal).then(url=>{
        if(controller.signal.aborted||this.previewLoad!==controller)return;
        image.src=url;image.alt=asset?.previousImage?'Previous picture while replacement is pending':'Selected picture';image.hidden=false;thumbnail.disabled=false;this.el('[data-placeholder]').hidden=true;
      }).catch(()=>{if(!controller.signal.aborted){image.hidden=true;this.el('[data-placeholder]').hidden=false;}});
    }
    this.comparison.setContext(JSON.stringify([this.turn?.chatId,this.turn?.messageId,this.turn?.swipeId,this.turn?.sourceFingerprint,this.turn?.revision,this.selectedJob]),asset);
    const assetsList = this.turn?.assets ?? [];
    const currentIndex = asset ? Math.max(0, assetsList.indexOf(asset)) : 0;
    const pagerLabel = this.root.querySelector<HTMLElement>('[data-header-pager-label]');
    if (pagerLabel) pagerLabel.textContent = assetsList.length > 0 ? `${currentIndex + 1} / ${assetsList.length}` : '0 / 0';
    const prevHeaderBtn = this.root.querySelector<HTMLButtonElement>('[data-header-prev]');
    const nextHeaderBtn = this.root.querySelector<HTMLButtonElement>('[data-header-next]');
    if (prevHeaderBtn) prevHeaderBtn.disabled = planning || assetsList.length <= 1;
    if (nextHeaderBtn) nextHeaderBtn.disabled = planning || assetsList.length <= 1;
    const headerReplan = this.root.querySelector<HTMLButtonElement>('[data-header-replan]');
    if (headerReplan) headerReplan.disabled = planning || !this.turn;
    const sceneTabBtn = this.root.querySelector<HTMLButtonElement>('[data-tab="scene"]');
    if (sceneTabBtn) sceneTabBtn.textContent = assetsList.length > 1 ? `Scene (${assetsList.length})` : 'Scene';

    const liveStrip = this.root.querySelector<HTMLElement>('[data-live-prompt-strip]');
    const livePreview = this.root.querySelector<HTMLElement>('[data-live-prompt-preview]');
    const liveDiffBadge = this.root.querySelector<HTMLElement>('[data-live-diff-badge]');
    const liveUndoBtn = this.root.querySelector<HTMLButtonElement>('[data-live-undo]');
    const liveExpandBtn = this.root.querySelector<HTMLButtonElement>('[data-live-expand]');
    const editorWrap = this.root.querySelector<HTMLElement>('[data-live-editor-wrap]');
    const currentPos = this.el<HTMLTextAreaElement>('[data-positive]').value;
    const baselinePos = record?.prompt ?? '';
    const hasPromptDiff = Boolean(record && currentPos !== baselinePos);
    if (liveStrip && livePreview) {
      liveStrip.hidden = (!record && !asset) || planning;
      if (!currentPos.trim()) {
        livePreview.textContent = 'No prompt prepared yet for this picture.';
      } else if (hasPromptDiff && baselinePos) {
        const prefixLen = (() => {
          let i = 0;
          while (i < baselinePos.length && i < currentPos.length && baselinePos[i] === currentPos[i]) i += 1;
          return i;
        })();
        const samePrefix = currentPos.slice(0, prefixLen);
        const removedPart = baselinePos.slice(prefixLen);
        const addedPart = currentPos.slice(prefixLen);
        livePreview.replaceChildren(document.createTextNode(samePrefix));
        if (removedPart) {
          const del = document.createElement('del');
          del.textContent = removedPart.length > 160 ? `${removedPart.slice(0, 159)}…` : removedPart;
          livePreview.append(document.createTextNode(' '), del);
        }
        if (addedPart) {
          const ins = document.createElement('ins');
          ins.textContent = addedPart;
          livePreview.append(document.createTextNode(' '), ins);
        }
      } else {
        livePreview.textContent = currentPos;
      }
      if (liveDiffBadge) liveDiffBadge.hidden = !hasPromptDiff;
      if (liveUndoBtn) liveUndoBtn.hidden = !hasPromptDiff;
      const shouldShowEditor = this.promptEditorExpanded || record?.state === 'review' || Boolean(this.root.querySelector<HTMLElement>('[data-validation]') && !this.root.querySelector<HTMLElement>('[data-validation]')!.hidden);
      if (editorWrap) editorWrap.hidden = !shouldShowEditor || planning || (!record && !asset);
      if (liveExpandBtn) liveExpandBtn.textContent = shouldShowEditor ? 'Collapse' : 'Expand & Edit';
    }

    const sceneGrid = this.root.querySelector<HTMLElement>('[data-studio-scene-grid]');
    if (sceneGrid) {
      sceneGrid.replaceChildren();
      assetsList.forEach((entry, idx) => {
        const rec = this.turn?.imageRequests?.filter(r => r.jobId === entry.jobId).at(-1);
        const st = this.stateForJob(entry.jobId, rec);
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'studio-scene-tile';
        tile.setAttribute('aria-current', entry.jobId === this.selectedJob ? 'true' : 'false');
        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'studio-scene-tile-thumb';
        if (entry.imageUrl) {
          const img = document.createElement('img');
          img.src = entry.imageUrl;
          img.alt = '';
          thumbWrap.append(img);
        } else {
          const ph = document.createElement('div');
          ph.className = 'hero-placeholder';
          ph.style.padding = '8px';
          if (st.kind === 'failed' || st.kind === 'cancelled') {
            ph.style.background = 'linear-gradient(145deg, #27151b, #592832)';
          }
          const pt = document.createElement('div');
          pt.className = 'hero-placeholder-title';
          pt.style.fontSize = '11.5px';
          pt.textContent = `Picture ${idx + 1}`;
          const ps = document.createElement('div');
          ps.className = 'hero-placeholder-sub';
          ps.style.fontSize = '9.5px';
          ps.textContent = (entry.stageAsset?.role ?? 'scene').toUpperCase();
          ph.append(pt, ps);
          thumbWrap.append(ph);
        }
        const titleEl = document.createElement('span');
        titleEl.className = 'studio-scene-tile-title';
        titleEl.textContent = `Picture ${idx + 1} · Passage ${entry.paragraphIndex + 1}`;
        const subEl = document.createElement('span');
        subEl.className = 'studio-scene-tile-sub';
        subEl.textContent = `${st.title} · ${rec?.model?.split('/').at(-1) ?? entry.stageAsset?.role ?? 'scene'}`;
        tile.append(thumbWrap, titleEl, subEl);
        tile.onclick = () => {
          this.selectedJob = entry.jobId;
          this.selectedRequest = '';
          this.switchTab('picture');
          this.render();
        };
        sceneGrid.append(tile);
      });
    }
    this.renderVisibleCastAndQuickControls(asset, record, planning);

    const sec = this.el('section');
    sec.dataset.layoutMode = this.studioLayoutMode;
    sec.dataset.activeTab = this.activeTab;
    const versions = asset?.previousVersions ?? [];
    const styleHubSub = this.root.querySelector<HTMLElement>('[data-hub-sub="style"]');
    const activeStyleText = this.root.querySelector<HTMLElement>('[data-active-style-name]')?.textContent?.trim();
    if (styleHubSub) styleHubSub.textContent = activeStyleText || 'Neutral / scene';
    const modelHubSub = this.root.querySelector<HTMLElement>('[data-hub-sub="model"]');
    const activeModelText = this.root.querySelector<HTMLElement>('[data-active-model-name]')?.textContent?.trim();
    if (modelHubSub) modelHubSub.textContent = activeModelText || 'Active default';
    const container = this.root.querySelector<HTMLElement>('[data-previous-versions-container]');
    const vStrip = this.root.querySelector<HTMLElement>('[data-versions-strip]');
    const countLabel = this.root.querySelector<HTMLElement>('[data-versions-count]');
    if (container && vStrip) {
      if (versions.length > 0 && !planning) {
        container.hidden = false;
        if (countLabel) countLabel.textContent = `${versions.length} version${versions.length > 1 ? 's' : ''}`;
        vStrip.replaceChildren();
        versions.forEach((ver, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px;border-radius:8px;background:var(--vn-shell-field,rgba(0,0,0,0.3));border:1px solid var(--edge);cursor:pointer;flex-shrink:0;width:76px;text-align:center;color:inherit;font-size:10px;';
          btn.disabled=ver.restorable===false;
          btn.title = ver.restoreNotice??`Version ${idx + 1}. Click to restore as active picture.`;
          const thumbnail=document.createElement('img');
          thumbnail.src=`/api/v1/images/${encodeURIComponent(ver.imageId)}`;
          thumbnail.style.cssText='width:64px;height:74px;object-fit:cover;border-radius:6px;display:block';
          thumbnail.alt=`v${idx+1}`;
          const number=document.createElement('span');number.style.fontWeight='700';number.textContent=`v${idx+1}`;
          const restoreLabel=document.createElement('span');restoreLabel.style.cssText='color:var(--accent);font-size:9px';restoreLabel.textContent=ver.restorable===false?'Metadata unavailable':'Restore ↺';
          btn.append(thumbnail,number,restoreLabel);
          const selectedTurn=this.turn,selectedJob=this.selectedJob;
          btn.onclick = () => {
            if (ver.restorable===false||!selectedTurn||this.turn!==selectedTurn||this.selectedJob!==selectedJob) return;
            this.send({
              type: 'vn_restore_previous_image',
              chatId: this.turn.chatId,
              messageId: this.turn.messageId,
              sourceFingerprint: this.turn.sourceFingerprint,
              jobId: this.selectedJob,
              versionId: ver.versionId,
              swipeId: selectedTurn.swipeId,
              revision: selectedTurn.revision
            });
            this.setNotice(`Restoring Version ${idx + 1}...`);
          };
          vStrip.append(btn);
        });
      } else {
        container.hidden = true;
      }
    }
    this.renderPictureStripAndTriage();
    this.syncHostExportRow(planning);
    this.el('[data-picture]').closest('label')!.hidden=(this.turn?.assets.length??0)>=2;
    this.syncDirectorViewfinder();
    this.syncPromptClausePills();
    const qFit=this.root.querySelector<HTMLButtonElement>('[data-quick-fit]');
    const qRef=this.root.querySelector<HTMLButtonElement>('[data-quick-reframe]');
    if(qFit)qFit.disabled=this.el<HTMLButtonElement>('[data-fit-model]').disabled;
    if(qRef)qRef.disabled=this.el<HTMLButtonElement>('[data-reframe]').disabled;
    const qReset=this.root.querySelector<HTMLButtonElement>('[data-quick-reset]');
    const qSkip=this.root.querySelector<HTMLButtonElement>('[data-quick-skip]');
    if(qReset){const r=this.el<HTMLButtonElement>('[data-reset]');qReset.disabled=r.disabled;qReset.hidden=r.hidden;}
    if(qSkip){const s=this.el<HTMLButtonElement>('[data-skip]');qSkip.disabled=s.disabled;qSkip.hidden=s.hidden;}
    this.el('[data-request-history]').hidden=this.records().length<2;
    const previous=this.previousWording.get(this.selectedJob);
    this.el('[data-rewrite-changed]').hidden=record?.state!=='review'||!previous||previous.requestId===record.requestId||pending;
    const selected={generate:'[data-generate]',retry:'[data-retry-image]',prepare:'[data-prepare]'};
    for(const [action,selector] of Object.entries(selected)){
      const button=this.el<HTMLButtonElement>(selector);button.hidden=state.action!==action;
      button.dataset.available=String(!button.disabled);
    }
    const currentAsset = this.turn?.assets.find(entry => entry.jobId === this.selectedJob);
    this.el('[data-generate]').textContent='Generate picture';this.el('[data-retry-image]').textContent='Edit before retry';this.el('[data-prepare]').textContent=currentAsset?.source==='cache'?'Generate fresh':state.kind==='historical'?'Prepare new preview':'Prepare replacement';
    const nextHeld = record && state.action === 'generate' && !this.quickEdited(record)
      ? this.quickRecords().find(r => r.jobId !== record.jobId)
      : undefined;
    const genNextBtn = this.el<HTMLButtonElement>('[data-generate-next]');
    genNextBtn.hidden = !nextHeld;
    genNextBtn.disabled = !nextHeld || this.el<HTMLButtonElement>('[data-generate]').disabled;
    const queued=this.retryQueueJobs.has(this.selectedJob)||this.retryActive===this.selectedJob;
    const quickEligible=!!asset&&!pending&&asset.source!=='cache'&&['failed','cancelled','generated','browser_ready'].includes(asset.status);
    const quick=this.el<HTMLButtonElement>('[data-queue-retry]');quick.hidden=!quickEligible&&!queued;quick.disabled=queued||planning||this.replanning||!!this.recovering;
    quick.dataset.eligible=String(quickEligible||queued);
    quick.textContent=this.retryActive===this.selectedJob?'Retry in progress…':queued?'Retry queued':asset&&['generated','browser_ready'].includes(asset.status)?'Regenerate picture':'Retry picture';
    quick.title='Starts one image attempt without prompt review, using the saved scene and current image settings. Local prompt edits are not applied.';
    this.el('[data-retry-queue]').hidden=!this.turn||planning;
    const assets=this.turn?.assets??[];
    const unfinished=assets.filter(a=>a.source!=='cache'&&!['generated','browser_ready'].includes(a.status));
    this.el<HTMLButtonElement>('[data-queue-unfinished]').disabled=!unfinished.some(a=>!this.retryQueueJobs.has(a.jobId)&&this.retryActive!==a.jobId)||this.replanning||!!this.recovering;
    this.el<HTMLButtonElement>('[data-clear-retries]').hidden=this.retryQueueJobs.size===0;
    this.el('[data-queue-status]').hidden=!this.retryQueueJobs.size&&!this.retryActive&&unfinished.length===0;
    this.el('[data-queue-status]').textContent=this.retryQueueJobs.size||this.retryActive?`${this.retryQueueJobs.size} queued${this.retryActive?' · 1 retry running':''}. ${this.retryActive?'':'Waiting for current image work or held previews. '}Quick retries skip review. Each picture gets one attempt.`:'Quick retry skips review. Uses the saved scene and current image settings; editable previews are available below.';
    const footerRow = this.root.querySelector<HTMLElement>('[data-studio-footer] > .row');
    const noticeHidden = this.el('[data-notice-row]').hidden;
    if (footerRow) footerRow.hidden = this.activeTab !== 'picture';
    this.el('[data-action-help]').hidden = this.activeTab !== 'picture';
    this.el('[data-studio-footer]').hidden=(this.activeTab!=='picture'&&noticeHidden)||(!state.action&&quick.hidden&&noticeHidden);
    this.el('[data-action-help]').textContent=!quick.hidden?'Quick retry starts an image request without review.':state.action==='generate'?'Starts an image request with this prompt.':'Prepares a preview. Generate only after approval.';
    this.updateCounts();
    if(!record)this.el<HTMLButtonElement>('[data-prepare]').disabled=this.el<HTMLButtonElement>('[data-prepare]').dataset.available!=='true';
  }
  private renderVisibleCastAndQuickControls(asset: TurnView['assets'][number] | undefined, record: ImageRequestRecord | undefined, planning: boolean): void {
    const castSection = this.root.querySelector<HTMLElement>('[data-visible-cast-section]');
    const castRow = this.root.querySelector<HTMLElement>('[data-cast-chips]');
    const posField = this.el<HTMLTextAreaElement>('[data-positive]');
    const editable = !posField.readOnly && !planning;
    if (castSection && castRow) {
      const buttonKey=(this.root.activeElement as HTMLElement|null)?.dataset?.castKey;
      castRow.replaceChildren();
      const brief=record?.imagePromptMetadata?.brief;
      const visible=brief?.ensembleCast?.map(m=>m.name) ?? (brief?.subjectPreparation?.name?[brief.subjectPreparation.name]:asset?.stageAsset?.characters??(asset?.stageAsset?.character?[asset.stageAsset.character]:[]));
      const roster=this.activeSubjectCandidates().map(c=>typeof c==='string'?{name:String(c),appearance:''}:c).filter(c=>c?.name);
      const norm=(n:string)=>n.trim().toLowerCase();
      const choices=new Map<string,{name:string;id?:string;active:boolean;aliases:string[]}>();
      const include=(name:string,active:boolean,id?:string)=>{
        const matches=roster.filter(c=>c.rosterId&&(id?c.rosterId===id:[c.name,...c.aliases??[]].some(a=>norm(a)===norm(name))));
        const person=matches.length===1?matches[0]:undefined;
        const key=person?.rosterId??'name:'+norm(name);
        if(!choices.has(key))choices.set(key,{name:person?.name??name,...(person?.rosterId?{id:person.rosterId}:{}),active,aliases:person?.aliases??[]});
      };
      visible.forEach(n=>include(n,true));
      roster.forEach(c=>include(c.name,false,c.rosterId));
      castSection.hidden=planning||!asset||!record||(!choices.size&&!this.castComparisons.has(record.requestId));
      const search=this.el<HTMLInputElement>('[data-cast-search]');
      if(search.dataset.castRequest!==record?.requestId)search.value='';
      search.dataset.castRequest=record?.requestId??'';
      search.hidden=choices.size<=10;
      const comparison=this.el<HTMLDetailsElement>('[data-cast-comparison]');
      const prior=record&&this.castComparisons.get(record.requestId);
      comparison.hidden=!prior;
      if(!prior)this.el('[data-cast-diff]').textContent="";
      if(prior&&record){
        this.el('[data-cast-diff]').textContent=[
          "Positive prompt",changedWording(prior.prompt,posField.value),
          "Negative prompt",changedWording(prior.negative,this.el<HTMLTextAreaElement>('[data-negative]').value),
          ...(prior.pins.length?["Previous pins",...prior.pins]:[])
        ].join("\n");
        const restore=this.el<HTMLButtonElement>('[data-cast-original]');
        restore.disabled=!editable;
        restore.onclick=()=>{
          if(this.record()?.requestId!==record.requestId)return;
          const draft={prompt:prior.prompt,negative:prior.negative,parameters:this.editSnapshot().parametersText};
          this.historyFor()?.checkpoint({prompt:draft.prompt,negativePrompt:draft.negative,parametersText:draft.parameters});
          this.drafts.set(this.draftKey(record),draft);
          this.render();
          this.setNotice("Previous wording restored. Check the cast before approving. Undo returns to the new wording.");
        };
      }
      const pending=record&&this.pendingCast.get(record.requestId);
      for(const [key,person] of choices){
        const btn=document.createElement('button');
        btn.type='button';
        btn.className='chip-btn';
        btn.dataset.castKey=key;
        btn.dataset.search=norm([person.name,...person.aliases].join(' '));
        const active=pending?.key===key?pending.active:person.active;
        btn.setAttribute('aria-pressed',String(active));
        btn.setAttribute('aria-disabled',String(!editable||!!pending));
        btn.textContent=active?person.name+' ×':'+ '+person.name;
        btn.onclick=()=>{
          if(!editable||!record||!this.turn||this.pendingCast.has(record.requestId)||this.record()?.requestId!==record.requestId)return;
          const pins=this.currentPinnedClauseTexts();
          const snapshot=this.editSnapshot();
          const original:CastDraft={jobId:record.jobId,base:{provider:record.provider,model:record.model,parameters:record.parameters},
            prompt:snapshot.prompt,negative:snapshot.negativePrompt,parameters:snapshot.parametersText,
            pins};
          this.pendingCast.set(record.requestId,{key,active:!active,original});
          const review=record.state==='review';
          if(review)this.rebuilding.add(record.requestId);else this.beginPreparation(this.selectedJob);
          this.render();
          this.setNotice(active?'Reframing without '+person.name+'. Check the action before approval.':'Preparing a preview with '+person.name+'…');
          try{
            this.send({type:'vn_correct_image_subject',version:1,...this.recoveryScope(),jobId:this.selectedJob,
              ...(review?{reviewRequestId:record.requestId}:{}),
              subject:{kind:'cast_change',operation:active?'remove':'add',name:person.name,
                ...(person.id?{rosterId:person.id}:{}),revision:this.turn.revision,baseRequestId:record.requestId}});
          }catch(error){this.showError(error instanceof Error?error.message:String(error));}
        };
        castRow.append(btn);
        if(buttonKey===key)btn.focus?.({preventScroll:true});
      }
      const filter=()=>{for(const b of castRow.querySelectorAll<HTMLElement>('[data-cast-key]'))b.hidden=!search.hidden&&!b.dataset.search?.includes(norm(search.value));};
      search.oninput=filter;
      filter();
    }
    const shapeSelect = this.root.querySelector<HTMLSelectElement>('[data-quick-shape]');
    if (shapeSelect) {
      try {
        const params = JSON.parse(this.el<HTMLTextAreaElement>('[data-parameters]').value || '{}');
        const ratio = typeof params?.aspectRatio === 'string' ? params.aspectRatio : 'auto';
        shapeSelect.value = Array.from(shapeSelect.options).some(o => o.value === ratio) ? ratio : 'auto';
      } catch {
        shapeSelect.value = 'auto';
      }
      shapeSelect.disabled = !editable;
    }
    for (const modBtn of this.root.querySelectorAll<HTMLButtonElement>('[data-quick-mod]')) {
      const val = modBtn.dataset.modVal ?? '';
      const draft = record ? this.directorDrafts.get(this.draftKey(record)) : undefined;
      const active = Boolean(draft && draft.choices.get(modBtn.dataset.quickMod??"")===val &&
        [draft.base,...draft.choices.values()].filter(Boolean).join(", ")===posField.value);
      modBtn.setAttribute('aria-pressed', String(active));
      modBtn.disabled = !editable;
    }
    const reset=this.root.querySelector<HTMLButtonElement>('[data-reset-director]');
    if(reset)reset.disabled=!editable;
    const aiRewriteBtn = this.root.querySelector<HTMLButtonElement>('[data-quick-ai-rewrite]');
    if (aiRewriteBtn) aiRewriteBtn.disabled = this.el<HTMLButtonElement>('[data-enrich-submit]').disabled;
  }
  private decide(action: "generate" | "skip"): void {
    const record = this.record(); if (!this.turn || record?.state !== "review" || this.submitted.has(record.requestId) || this.rebuilding.has(record.requestId) || this.rerolling.has(record.requestId)) return;
    if (action === "generate") {
      const selectedConnId = this.root.querySelector<HTMLSelectElement>('[data-artwork-connection]')?.value || '';
      if (selectedConnId && selectedConnId !== (record.connectionId ?? '') && selectedConnId !== record.parameters?.connectionId) {
        this.el<HTMLButtonElement>('[data-regenerate-model-single]').click();
        return;
      }
    }
    try {
      const parameters: unknown = action === "generate" ? JSON.parse(this.el<HTMLTextAreaElement>("[data-parameters]").value) : {};
      if (action === "generate" && (!parameters || typeof parameters !== "object" || Array.isArray(parameters))) throw new Error("Parameters must be a JSON object.");
      const prompt = this.el<HTMLTextAreaElement>("[data-positive]").value;
      const effectiveNeg = this.isPositiveOnlyRecord(record) ? "" : this.el<HTMLTextAreaElement>("[data-negative]").value;
      if (action === "generate") assertPromptLengths(prompt,effectiveNeg,record.promptProfile);
      if (action === "generate" && !prompt.trim()) throw new Error("Enter a positive prompt first.");
      const request: FrontendRequest = { type: "vn_image_review", chatId: this.turn.chatId, messageId: this.turn.messageId, swipeId: this.turn.swipeId, sourceFingerprint: this.turn.sourceFingerprint, jobId: record.jobId, requestId: record.requestId, action, ...(action === "generate" ? { edits: { prompt, negativePrompt: effectiveNeg, parameters: parameters as Record<string, unknown> } } : {}) };
      this.submitted.add(record.requestId); this.render(); this.send(request);
    } catch (error) { this.showError(error instanceof Error ? error.message : String(error)); }
  }
  private async copy(): Promise<void> {
    const text = this.el<HTMLTextAreaElement>("[data-positive]").value;
    try { await navigator.clipboard.writeText(text); this.setNotice("Prompt copied."); }
    catch { const field = this.el<HTMLTextAreaElement>("[data-positive]"); field.focus(); field.select(); this.setNotice("Copy unavailable here. The prompt is selected; use Ctrl+C."); }
  }
  private imageConnections: ConnectionCatalogOption[] = [];
  private activeTab = 'picture';

  setConnectionCatalog(state: { options?: readonly ConnectionCatalogOption[]; status?: string; error?: string }): void {
    this.imageConnections = state.options ? [...state.options] : [];
    if (state.status) this.connectionCatalogStatus = state.status;
    this.renderConnectionDropdown();
    this.updateCostEstimate();
    if (!this.el('section').hidden) this.renderInspector();
  }

  private renderImagePrerequisite(
    asset: TurnView['assets'][number] | undefined,
    record: ImageRequestRecord | undefined,
    stateKind: string,
    planning: boolean,
  ): void {
    const box = this.root.querySelector<HTMLElement>('[data-image-prerequisite]');
    const textEl = this.root.querySelector<HTMLElement>('[data-image-prerequisite-text]');
    const linkBtn = this.root.querySelector<HTMLButtonElement>('[data-image-prerequisite-link]');
    if (!box || !textEl || !linkBtn) return;
    if (planning || !this.turn) {
      box.hidden = true;
      return;
    }
    const cfg = this.config;
    const missingConnection = Boolean(
      cfg &&
      cfg.generateImages &&
      !cfg.useNativeCardImages &&
      this.connectionCatalogStatus === 'ready' &&
      (this.imageConnections.length === 0 || (cfg.imageConnectionId && !this.imageConnections.some((c) => c.id === cfg.imageConnectionId))),
    );
    if (missingConnection) {
      box.hidden = false;
      textEl.textContent = 'Image connection needed · Select an image connection in Settings.';
      linkBtn.hidden = !this.onOpenSettings;
      linkBtn.textContent = 'Open connection settings';
      linkBtn.onclick = () => this.onOpenSettings?.('imageConnectionId', linkBtn);
      return;
    }
    if (cfg?.dataSaverMode) {
      box.hidden = false;
      textEl.textContent = 'Held by Data Saver · Automatic image calls are paused. Approve individual pictures to generate.';
      linkBtn.hidden = !this.onOpenSettings;
      linkBtn.textContent = 'Open Data Saver';
      linkBtn.onclick = () => this.onOpenSettings?.('dataSaverMode', linkBtn);
      return;
    }
    box.hidden = true;
  }

  private switchTab(tabId: string): void {
    const mapped =
      tabId === 'prompt' || tabId === 'camera' || tabId === 'style' || tabId === 'model'
        ? 'picture'
        : tabId === 'history'
          ? 'advanced'
          : tabId;
    if (tabId === 'prompt') this.promptEditorExpanded = true;
    if (tabId === 'camera') this.root.querySelector<HTMLDetailsElement>('[data-camera-tools]')!.open = true;
    if (tabId === 'style') this.root.querySelector<HTMLDetailsElement>('[data-style-tools]')!.open = true;
    if (tabId === 'model') this.root.querySelector<HTMLDetailsElement>('[data-model-tools]')!.open = true;
    this.activeTab = mapped;
    const section = this.el('section');
    section.dataset.activeTab = mapped;
    section.dataset.layoutMode = this.studioLayoutMode;
    this.el<HTMLElement>('[data-prompt-edit-tools]').hidden = mapped !== 'picture' && this.studioLayoutMode === 'tabs';
    const tabBtns = this.root.querySelectorAll<HTMLButtonElement>('.studio-tab-btn');
    for (const btn of tabBtns) {
      btn.setAttribute('aria-selected', String(btn.dataset.tab === mapped));
    }
    const panels = this.root.querySelectorAll<HTMLElement>('.studio-tab-panel');
    if (this.studioLayoutMode === 'tabs') {
      for (const panel of panels) {
        panel.hidden = panel.dataset.tabPanel !== mapped;
      }
      const footer = this.root.querySelector<HTMLElement>('[data-studio-footer]');
      const footerRow = this.root.querySelector<HTMLElement>('[data-studio-footer] > .row');
      const actionHelp = this.root.querySelector<HTMLElement>('[data-action-help]');
      const noticeHidden = this.root.querySelector<HTMLElement>('[data-notice-row]')?.hidden ?? true;
      if (footerRow) footerRow.hidden = mapped !== 'picture';
      if (actionHelp) actionHelp.hidden = mapped !== 'picture';
      if (footer) footer.hidden = mapped !== 'picture' && noticeHidden;
      const body = this.root.querySelector<HTMLElement>('[data-studio-body]');
      if (body) body.scrollTop = 0;
    } else {
      for (const panel of panels) {
        panel.hidden = false;
      }
      const targetPanel = this.root.querySelector<HTMLElement>(`[data-tab-panel="${mapped}"]`);
      if (targetPanel && typeof targetPanel.scrollIntoView === 'function') {
        targetPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  }

  private renderConnectionDropdown(): void {
    const targets = [
      this.root.querySelector<HTMLSelectElement>('[data-artwork-connection]'),
      this.root.querySelector<HTMLSelectElement>('[data-scene-model-select]'),
    ].filter((el): el is HTMLSelectElement => Boolean(el));
    for (const select of targets) {
      const currentVal = select.value;
      select.replaceChildren();

      const defaultOpt = document.createElement('option');
      defaultOpt.value = '';
      defaultOpt.textContent = 'Active Default';
      select.append(defaultOpt);

      for (const conn of this.imageConnections) {
        const opt = document.createElement('option');
        opt.value = conn.id;
        opt.textContent = `${conn.name} (${conn.model})${conn.isDefault ? ' ★' : ''}`;
        select.append(opt);
      }

      if (currentVal && this.imageConnections.some(c => c.id === currentVal)) {
        select.value = currentVal;
      }
    }
  }

  private updateCostEstimate(): void {
    const costEl=this.root.querySelector<HTMLElement>('[data-cost-estimate]');
    if(costEl)costEl.textContent='Price unavailable · The provider has not reported verified pricing. Check your provider before generating.';
  }

  private uneditedReviewRecords(records: readonly ImageRequestRecord[]): ImageRequestRecord[] {
    return records.filter(record => !this.submitted.has(record.requestId) && !this.quickEdited(record));
  }

  private approveAndShowNext(): void {
    const record = this.record();
    const turn = this.turn;
    if (!turn || record?.state !== 'review' || this.submitted.has(record.requestId) || this.rebuilding.has(record.requestId) || this.rerolling.has(record.requestId) || this.quickEdited(record)) return;
    const records = this.quickRecords();
    const currentIndex = records.findIndex(r => r.jobId === record.jobId);
    const nextRecord = records.find((_, idx) => idx > currentIndex) ?? records.find(r => r.jobId !== record.jobId);
    if (!nextRecord) {
      this.decide('generate');
      return;
    }
    this.submitted.add(record.requestId);
    this.selectedBatchJobs.delete(record.jobId);
    this.send({
      type: 'vn_image_review',
      chatId: turn.chatId,
      messageId: turn.messageId,
      swipeId: turn.swipeId,
      sourceFingerprint: turn.sourceFingerprint,
      jobId: record.jobId,
      requestId: record.requestId,
      action: 'generate',
    });
    this.selectedJob = nextRecord.jobId;
    this.selectedRequest = '';
    this.render();
  }

  private submitBatchReview(records: readonly ImageRequestRecord[], action: 'generate' | 'skip'): void {
    const turn = this.turn;
    if (!turn || this.planningChat || turn.status === 'planning') return;
    const uneditedIds = new Set(this.uneditedReviewRecords(this.quickRecords()).map(r => r.requestId));
    for (const record of records) {
      if (!uneditedIds.has(record.requestId) || this.submitted.has(record.requestId)) continue;
      try {
        if (action === 'generate') {
          assertPromptLengths(record.prompt, this.isPositiveOnlyRecord(record) ? '' : record.negativePrompt, record.promptProfile);
          if (!record.prompt.trim()) continue;
        }
        this.submitted.add(record.requestId);
        this.selectedBatchJobs.delete(record.jobId);
        this.send({
          type: 'vn_image_review',
          chatId: turn.chatId,
          messageId: turn.messageId,
          swipeId: turn.swipeId,
          sourceFingerprint: turn.sourceFingerprint,
          jobId: record.jobId,
          requestId: record.requestId,
          action,
        });
      } catch (error) {
        this.submitted.delete(record.requestId);
        this.showReviewError(error instanceof Error ? error.message : String(error), record.requestId);
      }
    }
    this.render();
  }

  private approveUnedited(): void {
    const turn = this.turn;
    if (!turn || this.planningChat || turn.status === 'planning') return;
    for (const record of this.uneditedReviewRecords(this.quickRecords())) {
      try {
        assertPromptLengths(record.prompt, this.isPositiveOnlyRecord(record) ? '' : record.negativePrompt, record.promptProfile);
        if (!record.prompt.trim()) continue;
        this.submitted.add(record.requestId);
        this.selectedBatchJobs.delete(record.jobId);
        this.send({
          type: 'vn_image_review',
          chatId: turn.chatId,
          messageId: turn.messageId,
          swipeId: turn.swipeId,
          sourceFingerprint: turn.sourceFingerprint,
          jobId: record.jobId,
          requestId: record.requestId,
          action: 'generate',
        });
      } catch (error) {
        this.submitted.delete(record.requestId);
        this.showReviewError(error instanceof Error ? error.message : String(error), record.requestId);
      }
    }
    this.render();
  }

  private wireGenerationControls(container: HTMLElement): void {
    const patchParams = (mutate: (p: Record<string, unknown>) => void) => {
      try {
        const paramsEl = this.el<HTMLTextAreaElement>('[data-parameters]');
        const parsed = JSON.parse(paramsEl.value || '{}');
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
        mutate(parsed as Record<string, unknown>);
        paramsEl.value = JSON.stringify(parsed, null, 2);
        paramsEl.dispatchEvent(new Event('input', { bubbles: true }));
      } catch (err) {
        this.showError(err instanceof Error ? err.message : String(err));
      }
    };
    const safety = container.querySelector<HTMLInputElement>('[data-gen-safety]')!;
    const expansion = container.querySelector<HTMLInputElement>('[data-gen-expansion]')!;
    const seed = container.querySelector<HTMLInputElement>('[data-gen-seed]')!;
    const seedClear = container.querySelector<HTMLButtonElement>('[data-gen-seed-clear]')!;
    const ideoMagic = container.querySelector<HTMLSelectElement>('[data-gen-ideogram-magic]')!;
    const ideoStyle = container.querySelector<HTMLSelectElement>('[data-gen-ideogram-style]')!;
    const museThink = container.querySelector<HTMLSelectElement>('[data-gen-muse-thinking]')!;
    const recraftStyle = container.querySelector<HTMLSelectElement>('[data-gen-recraft-style]')!;
    const loraAdd = container.querySelector<HTMLButtonElement>('[data-gen-lora-add]')!;
    safety.onchange = () => patchParams(p => { p.enable_safety_checker = safety.checked; });
    expansion.onchange = () => patchParams(p => { p.enable_prompt_expansion = expansion.checked; });
    seed.onchange = () => patchParams(p => {
      const raw = seed.value.trim();
      if (!raw) delete p.seed;
      else {
        const v = Number(raw);
        if (Number.isInteger(v) && v >= 0) p.seed = v;
      }
    });
    seedClear.onclick = () => { seed.value = ''; patchParams(p => { delete p.seed; }); };
    ideoMagic.onchange = () => patchParams(p => { if (!ideoMagic.value) delete p.magic_prompt_option; else p.magic_prompt_option = ideoMagic.value; });
    ideoStyle.onchange = () => patchParams(p => { if (!ideoStyle.value) delete p.style_type; else p.style_type = ideoStyle.value; });
    museThink.onchange = () => patchParams(p => { if (!museThink.value) delete p.thinking_level; else p.thinking_level = museThink.value; });
    recraftStyle.onchange = () => patchParams(p => { if (!recraftStyle.value) delete p.style; else p.style = recraftStyle.value; });
    loraAdd.onclick = () => {
      const list = container.querySelector<HTMLElement>('[data-gen-loras-list]');
      if (!list || list.querySelectorAll('[data-gen-lora-row]').length >= 3) return;
      this.appendGenLoraRow(list, { path: '', scale: 1 }, patchParams, loraAdd);
    };
  }

  private appendGenLoraRow(
    list: HTMLElement,
    entry: { path: string; scale: number },
    patchParams: (mutate: (p: Record<string, unknown>) => void) => void,
    addBtn: HTMLButtonElement
  ): void {
    const row = document.createElement('div');
    row.dataset.genLoraRow = '';
    row.style.cssText = 'display:grid;grid-template-columns:1fr 74px auto;gap:6px;align-items:center;';
    const commit = () => patchParams(p => {
      const next: Array<{ path: string; scale: number }> = [];
      for (const r of list.querySelectorAll<HTMLElement>('[data-gen-lora-row]')) {
        const path = r.querySelector<HTMLInputElement>('[data-gen-lora-path]')?.value.trim() ?? '';
        const rawScale = Number(r.querySelector<HTMLInputElement>('[data-gen-lora-scale]')?.value ?? 1);
        const scale = Number.isFinite(rawScale) ? Math.min(4, Math.max(0, Math.round(rawScale * 100) / 100)) : 1;
        if (path) next.push({ path, scale });
      }
      if (next.length) p.loras = next;
      else delete p.loras;
      addBtn.disabled = list.querySelectorAll('[data-gen-lora-row]').length >= 3;
    });
    const pathEl = document.createElement('input');
    pathEl.type = 'url';
    pathEl.className = 'select-input';
    pathEl.dataset.genLoraPath = '';
    pathEl.placeholder = 'https://...safetensors';
    pathEl.value = entry.path;
    pathEl.onchange = commit;
    const scaleEl = document.createElement('input');
    scaleEl.type = 'number';
    scaleEl.className = 'select-input';
    scaleEl.dataset.genLoraScale = '';
    scaleEl.min = '0'; scaleEl.max = '4'; scaleEl.step = '0.05';
    scaleEl.value = String(entry.scale);
    scaleEl.onchange = commit;
    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'chip-btn';
    rmBtn.textContent = '×';
    rmBtn.onclick = () => { row.remove(); commit(); };
    row.append(pathEl, scaleEl, rmBtn);
    list.append(row);
    addBtn.disabled = list.querySelectorAll('[data-gen-lora-row]').length >= 3;
  }

  private syncGenerationControls(record?: ImageRequestRecord): void {
    const container = this.root.querySelector<HTMLElement>('[data-studio-gen-controls]');
    if (!container) return;
    let params: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(this.el<HTMLTextAreaElement>('[data-parameters]').value || '{}');
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) params = parsed as Record<string, unknown>;
    } catch { params = (record?.parameters ?? {}) as Record<string, unknown>; }
    const editable = record?.state === 'review' && !this.rebuilding.has(record.requestId) && !this.submitted.has(record.requestId) && !this.rerolling.has(record.requestId);
    const safety = container.querySelector<HTMLInputElement>('[data-gen-safety]');
    const expansion = container.querySelector<HTMLInputElement>('[data-gen-expansion]');
    const seed = container.querySelector<HTMLInputElement>('[data-gen-seed]');
    const seedClear = container.querySelector<HTMLButtonElement>('[data-gen-seed-clear]');
    const ideoMagic = container.querySelector<HTMLSelectElement>('[data-gen-ideogram-magic]');
    const ideoStyle = container.querySelector<HTMLSelectElement>('[data-gen-ideogram-style]');
    const museThink = container.querySelector<HTMLSelectElement>('[data-gen-muse-thinking]');
    const recraftStyle = container.querySelector<HTMLSelectElement>('[data-gen-recraft-style]');
    const loraAdd = container.querySelector<HTMLButtonElement>('[data-gen-lora-add]');
    const list = container.querySelector<HTMLElement>('[data-gen-loras-list]');
    if (safety) { safety.checked = params.enable_safety_checker === true; safety.disabled = !editable; }
    if (expansion) { expansion.checked = params.enable_prompt_expansion === true; expansion.disabled = !editable; }
    if (seed) { seed.value = typeof params.seed === 'number' ? String(params.seed) : ''; seed.disabled = !editable; }
    if (seedClear) seedClear.disabled = !editable;
    if (ideoMagic) { ideoMagic.value = typeof params.magic_prompt_option === 'string' ? params.magic_prompt_option : ''; ideoMagic.disabled = !editable; }
    if (ideoStyle) { ideoStyle.value = typeof params.style_type === 'string' ? params.style_type : ''; ideoStyle.disabled = !editable; }
    if (museThink) { museThink.value = typeof params.thinking_level === 'string' ? params.thinking_level : ''; museThink.disabled = !editable; }
    if (recraftStyle) { recraftStyle.value = typeof params.style === 'string' ? params.style : ''; recraftStyle.disabled = !editable; }

    // Show only controls relevant to the active image model.
    const dialect = record?.promptProfileV2?.dialect ?? '';
    const modelName = record?.model ?? this.config?.imageModel ?? '';
    const isFlux = dialect === 'flux3-klein' || dialect === 'flux3' || /\bflux\b/i.test(modelName);
    const isSeedream = dialect === 'seedream-5' || /seedream/i.test(modelName);
    const isIdeogram = dialect === 'ideogram-v4' || /ideogram/i.test(modelName);
    const isMuse = dialect === 'muse' || /\bmuse\b/i.test(modelName);
    const isRecraft = dialect === 'recraft-v4' || /recraft/i.test(modelName);
    const showSafety = isFlux || isSeedream;
    const showExpansion = isFlux;
    const showLoras = isFlux;
    const setHidden = (sel: string, hide: boolean) => { const el = container.querySelector<HTMLElement>(sel); if (el) el.hidden = hide; };
    setHidden('[data-gen-safety-wrap]', !showSafety);
    setHidden('[data-gen-expansion-wrap]', !showExpansion);
    setHidden('[data-gen-group="safety-expansion"]', !showSafety && !showExpansion);
    setHidden('[data-gen-loras-wrap]', !showLoras);
    setHidden('[data-gen-ideogram-wrap]', !isIdeogram);
    setHidden('[data-gen-ideogram-style-wrap]', !isIdeogram);
    setHidden('[data-gen-muse-wrap]', !isMuse);
    setHidden('[data-gen-recraft-wrap]', !isRecraft);
    setHidden('[data-gen-group="model-extras"]', !isIdeogram && !isMuse && !isRecraft);
    const caption = container.querySelector<HTMLElement>('[data-gen-model-caption]');
    if (caption) {
      caption.textContent = modelName
        ? `Showing controls for ${modelName.split('/').at(-1) || modelName}`
        : 'Showing model generation controls';
    }
    if (list && loraAdd) {
      const loras = Array.isArray(params.loras) ? params.loras : [];
      list.replaceChildren();
      for (const item of loras.slice(0, 3)) {
        if (item && typeof item === 'object' && typeof (item as any).path === 'string') {
          this.appendGenLoraRow(list, { path: (item as any).path, scale: typeof (item as any).scale === 'number' ? (item as any).scale : 1 }, (mutate) => {
            try {
              const pEl = this.el<HTMLTextAreaElement>('[data-parameters]');
              const p = JSON.parse(pEl.value || '{}');
              if (p && typeof p === 'object' && !Array.isArray(p)) {
                mutate(p as Record<string, unknown>);
                pEl.value = JSON.stringify(p, null, 2);
                pEl.dispatchEvent(new Event('input', { bubbles: true }));
              }
            } catch {}
          }, loraAdd);
        }
      }
      loraAdd.disabled = !editable || list.querySelectorAll('[data-gen-lora-row]').length >= 3;
    }
  }

  private isPositiveOnlyRecord(record?: ImageRequestRecord | null): boolean {
    if (record?.promptProfile?.negativeMode === 'positive-only') return true;
    if (record?.promptProfileV2?.negativePolicy === 'positive-only') return true;
    return isPositiveOnlyModel(record?.model ?? this.config?.imageModel);
  }

  private syncGlobalDefaultModelButton(): void {
    const btn = this.root.querySelector<HTMLButtonElement>('[data-set-global-model]');
    const select = this.root.querySelector<HTMLSelectElement>('[data-artwork-connection]');
    if (!btn || !select) return;
    const selectedId = select.value || '';
    const isCurrentDefault = Boolean(selectedId && this.config?.imageConnectionId === selectedId);
    btn.disabled = !selectedId || isCurrentDefault;
    btn.textContent = isCurrentDefault ? 'Global default ★' : 'Set as global default';
  }

  setPresentationRules(chat:string,id:string,catalog:PresentationRuleCatalog){return this.preferences.receive(chat,id,catalog);}
  presentationRulesError(error:string,id?:string){this.preferences.error(error,id);}
  destroy(): void { this.quickReview.destroy(); this.batchReview.destroy(); this.tabObserver?.disconnect(); this.tabObserver=null; this.comparison.destroy();if(this.lintTimer)clearTimeout(this.lintTimer);if(this.renderHeavyTimeout)clearTimeout(this.renderHeavyTimeout);if(this.focusOutTimer)clearTimeout(this.focusOutTimer);if(this.modelStatusTimer)clearTimeout(this.modelStatusTimer);this.focusOutTimer=undefined;this.modelStatusTimer=undefined;this.renderHeavyTimeout=undefined;this.editHistories.clear();this.previewLoad?.abort();this.previewLoad=null;this.setOpen(false);this.preferences.destroy(); this.drafts.clear(); this.host.remove(); }
}

function friendlyStatus(status: string): string { return ({ browser_ready: "Ready", generated: "Ready", queued: "Waiting", generating: "Generating", review: "Awaiting review", approved: "Approved", cancelled: "Cancelled", skipped: "Skipped", failed: "Failed" } as Record<string, string>)[status] ?? status; }
