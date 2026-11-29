import {archiveImageVersion,ImageVersionSummarySchema,normalizeImageVersionHistory,type ImageVersion,type ImageVersionSummary} from '../../shared/image-version-history.js';
import type {StoredTurnRecord} from './storage.js';
import type {AssetJob,VisualCue} from '../../shared/contracts.js';
import type {ImageRequestRecord} from '../../shared/image-review.js';
import {turnKeyEquals} from '../core/guards.js';
import {generateBackendUuidSync} from '../core/uuid.js';

export function summarizeImageVersionData(
  request: Pick<ImageRequestRecord, 'model' | 'provider' | 'connectionId' | 'parameters' | 'referenceSummary' | 'imagePromptMetadata'> | undefined,
  cue: VisualCue | undefined,
): ImageVersionSummary | undefined {
  if (!request && !cue) return undefined;
  const meta = request?.imagePromptMetadata;
  const brief = meta?.brief;
  const params = request?.parameters as Record<string, unknown> | undefined;
  const ratio = typeof params?.aspectRatio === 'string' ? params.aspectRatio
    : typeof params?.aspect_ratio === 'string' ? params.aspect_ratio : undefined;
  const size = typeof params?.size === 'string' ? params.size
    : (typeof params?.width === 'number' && typeof params?.height === 'number') ? `${params.width}x${params.height}` : undefined;
  const output = meta?.outputPlan
    ? [meta.outputPlan.actualRatio ?? meta.outputPlan.requestedRatio, meta.outputPlan.size].filter(Boolean).join(' · ') || meta.outputPlan.summary
    : [ratio, size].filter(Boolean).join(' · ') || meta?.template?.framing || cue?.imageTemplate?.framing;
  const shot = meta?.shotSpec;
  const camera = shot
    ? [shot.camera.shotSize, shot.camera.angle, shot.camera.lens, shot.composition.mode].filter(Boolean).join(' · ')
    : brief?.composition || [cue?.shotHint?.preferredShotSize, cue?.shotHint?.preferredAngle, cue?.shotHint?.preferredCompositionMode].filter(Boolean).join(' · ') || undefined;
  const cast = brief?.ensemblePreparation?.length
    ? brief.ensemblePreparation.map(m => `${m.name}: ${m.appearance || 'unrecorded'}`).join('; ')
    : brief?.ensembleCast?.length
      ? brief.ensembleCast.map(m => `${m.name}: ${m.appearance || 'unrecorded'}`).join('; ')
      : brief?.subjectPreparation?.name
        ? `${brief.subjectPreparation.name}${brief.subjectPreparation.identity ? `: ${brief.subjectPreparation.identity}` : ''}`
        : cue?.character || (cue?.ensembleSubjects?.length ? cue.ensembleSubjects.map(m => m.name).join(', ') : undefined);
  const wardrobe = brief?.ensemblePreparation?.length
    ? brief.ensemblePreparation.map(m => `${m.name}: ${m.attire || 'none'}`).join('; ')
    : brief?.ensembleCast?.length
      ? brief.ensembleCast.map(m => `${m.name}: ${m.attire || 'none'}`).join('; ')
      : brief?.subjectPreparation?.attire || cue?.resolvedAttire || cue?.attire || undefined;
  const route = request ? [request.provider, request.connectionId].filter(Boolean).join(' · ') : undefined;
  const parsed = ImageVersionSummarySchema.safeParse({
    ...(request?.model ? { model: request.model.slice(0, 256) } : {}),
    ...(request?.provider ? { provider: request.provider.slice(0, 256) } : {}),
    ...(route ? { route: route.slice(0, 256) } : {}),
    ...(output ? { output: output.slice(0, 256) } : {}),
    ...(request?.referenceSummary ? { references: request.referenceSummary.slice(0, 1000) } : {}),
    ...(camera ? { camera: camera.slice(0, 1000) } : {}),
    ...(cast ? { cast: cast.slice(0, 2000) } : {}),
    ...(wardrobe ? { wardrobe: String(wardrobe).slice(0, 1000) } : {}),
  });
  return parsed.success && Object.keys(parsed.data).length > 0 ? parsed.data : undefined;
}

/** Capture only a completed image and its immutable approved request. No provider/storage effects. */
export function archiveCurrentImageVersion(record:StoredTurnRecord,job:AssetJob,history:unknown){
 if(!job.imageId||!job.imageUrl)return normalizeImageVersionHistory(history);
 const cue=[...record.plan.visualCues,...(record.plan.cacheCues??[])].find(cue=>cue.assetJobId===job.jobId);
 const request=record.imageRequests?.filter(request=>request.jobId===job.jobId&&request.state==='approved').at(-1);
 const summary=summarizeImageVersionData(request,cue);
 return archiveImageVersion(history,job.jobId,{versionId:generateBackendUuidSync(),imageId:job.imageId,imageUrl:job.imageUrl,timestamp:job.generatedAt??new Date().toISOString(),
  ...(request?{prompt:request.prompt,negativePrompt:request.negativePrompt}:{}),
  ...(summary?{summary}:{}),
  ...(cue&&request&&['generated','browser_ready'].includes(job.status)?{provenance:{version:1 as const,job,cue,requestId:request.requestId}}:{})});
}
export function resolveImageVersion(record:StoredTurnRecord,job:AssetJob,version:ImageVersion){
 const saved=version.provenance;
 if(!saved)return {notice:'Legacy version: subject, template and prompt provenance are unavailable. Restore is disabled.'};
 if(!turnKeyEquals(record.plan.key,saved.job.ownerTurnKey)||saved.job.jobId!==job.jobId||saved.job.sceneId!==job.sceneId||saved.job.sceneRevision!==job.sceneRevision||saved.job.paragraphIndex!==job.paragraphIndex||saved.job.imageId!==version.imageId||saved.job.imageUrl!==version.imageUrl||saved.cue.assetJobId!==job.jobId||saved.cue.sceneId!==job.sceneId||saved.cue.sceneRevision!==job.sceneRevision||saved.cue.paragraphIndex!==job.paragraphIndex)return {notice:'This version belongs to a different source, scene or picture.'};
 const request=record.imageRequests?.find(request=>request.requestId===saved.requestId&&request.jobId===job.jobId&&request.state==='approved'&&request.prompt===version.prompt&&request.negativePrompt===version.negativePrompt);
 if(!request)return {notice:'This version’s approved prompt metadata is no longer available. Restore is disabled.'};
 return {value:{job:saved.job,cue:saved.cue,request}};
}
/** Internal cue/job snapshots never cross the frontend boundary. */
export function imageVersionView(record:StoredTurnRecord,job:AssetJob,version:ImageVersion){
 const {provenance:_,...visible}=version,result=resolveImageVersion(record,job,version);
 const summary=visible.summary??(result.value?summarizeImageVersionData(result.value.request,result.value.cue):undefined);
 return {...visible,...(summary?{summary}:{}),restorable:Boolean(result.value),...(result.notice?{restoreNotice:result.notice}:{})};
}
