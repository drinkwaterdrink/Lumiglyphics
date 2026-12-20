import {NANOGPT_OUTPUT_CAPABILITIES} from "./model-output-catalogue.js";
import {ModelOutputCapabilitiesSchema} from "./model-output-capabilities.js";
import {expect,test} from 'bun:test';
import {parseOutputCapabilities,chooseModelOutput,assertCapabilityOutput} from './model-output-capabilities.js';

test('output metadata validates enumerated sizes and rejects unbounded or malformed values',()=>{
 expect(parseOutputCapabilities({resolutions:['1024*1024','720*1280'],aspect_ratio:['auto','9:16']})).toEqual({sizes:['1024*1024','720*1280'],ratios:['auto','9:16']});
 expect(parseOutputCapabilities({resolutions:['bad','0x1024','999999x999999']})).toBeUndefined();
 expect(parseOutputCapabilities({resolutions:Array(100).fill('1024x1024')})).toBeUndefined();
});
test('pixel enums use closest supported framing and never request arbitrary dimensions',()=>{
 const output={sizes:['1024*1024','1280*720','720*1280','1024*1536']};
 const chosen=chooseModelOutput(output,{size:'864x1536'},'9:16');
 expect(chosen.parameters.size).toBe('720*1280');expect(chosen.summary).toContain('9:16');
 expect(chooseModelOutput({sizes:['1024x1024']},{size:'864x1536'},'9:16').summary).toContain('1:1');
});
test('ratio-valued size fields and resolution tiers retain the actual API format',()=>{
 expect(chooseModelOutput({sizes:['1:1','9:16','16:9']},{size:'864x1536'},'9:16').parameters.size).toBe('9:16');
 const chosen=chooseModelOutput({sizes:['1k','2k','4k'],ratios:['auto','1:1','9:16']},{size:'864x1536'},'9:16');
 expect(chosen.parameters).toMatchObject({size:'1k',aspectRatio:'9:16',rawRequestOverride:{aspect_ratio:'9:16'}});
 expect(chooseModelOutput({sizes:['1k','2k'],ratios:['1:1','9:16']},{size:'2k'},'9:16').parameters.size).toBe('2k');
 const highChosen=chooseModelOutput({sizes:['1k','2k','4k'],ratios:['auto','1:1','9:16']},{size:'864x1536'},'9:16','high');
 expect(highChosen.parameters.size).toBe('2k');
 const ultraChosen=chooseModelOutput({sizes:['1k','2k','4k'],ratios:['auto','1:1','9:16']},{size:'864x1536'},'9:16','ultra');
 expect(ultraChosen.parameters.size).toBe('4k');
 const highPixels=chooseModelOutput({sizes:['1024x1024','2048x2048']},{size:'1024x1024'},'1:1','high');
 expect(highPixels.parameters.size).toBe('2048x2048');
});
test('custom raw overrides are preserved and unsupported outgoing values block locally',()=>{
 const capabilities={sizes:['1k','2k'],ratios:['1:1','9:16']};
 const parameters={size:'1k',rawRequestOverride:'{"size":"8k"}'};
 expect(chooseModelOutput(capabilities,parameters,'9:16').parameters).toEqual(parameters);
 expect(()=>assertCapabilityOutput(capabilities,parameters)).toThrow('8k');
 expect(()=>assertCapabilityOutput(capabilities,{size:'1k',rawRequestOverride:{aspect_ratio:'4:1'}})).toThrow('ratio');
 expect(()=>assertCapabilityOutput(capabilities,{size:'1k',rawRequestOverride:{resolution:'8k'}})).toThrow('8k');
 expect(()=>assertCapabilityOutput(capabilities,{size:'2k',rawRequestOverride:'{"aspect_ratio":"9:16"}'})).not.toThrow();
});
test('inherited shapes and unknown formats are explained rather than fabricated',()=>{
 const chosen=chooseModelOutput({sizes:['auto']},{size:'864x1536'},'9:16');
 expect(chosen.parameters.size).toBe('auto');expect(chosen.summary).toContain('controls the shape');
});


test('bundled model outputs survive request-history validation without weakening the schema',()=>{
 for(const [id,value] of Object.entries(NANOGPT_OUTPUT_CAPABILITIES))expect(ModelOutputCapabilitiesSchema.safeParse(value).success,id).toBe(true);
});

test('raw nulls cannot hide unsupported outgoing fields behind valid visible values',()=>{
 const caps={sizes:['1k'],ratios:['9:16']};
 expect(()=>assertCapabilityOutput(caps,{size:'1k',rawRequestOverride:{size:null}})).toThrow('null');
 expect(()=>assertCapabilityOutput(caps,{size:'1k',aspectRatio:'9:16',rawRequestOverride:{aspect_ratio:null}})).toThrow('null');
});


test('FLUX.3 Klein supports 1K/2K/4K square sizes while legacy FLUX.2 Klein remains at standard 1K',()=>{
 const flux3Caps=parseOutputCapabilities({resolutions:['768x768','1024x1024','1536x1536','2048x2048','4096x4096']})!;
 expect(chooseModelOutput(flux3Caps,{size:'864x1536'},'9:16','standard').parameters.size).toBe('1024x1024');
 expect(chooseModelOutput(flux3Caps,{size:'864x1536'},'9:16','high').parameters.size).toBe('2048x2048');
 expect(chooseModelOutput(flux3Caps,{size:'1536x1536'},'1:1','ultra').parameters.size).toBe('4096x4096');
 expect(chooseModelOutput(flux3Caps,{size:'1536x1536'},'9:16','standard').parameters.size).toBe('1536x1536');

 const flux2Caps=parseOutputCapabilities({resolutions:['1024*1024','1280*720','720*1280','1536*1536']})!;
 expect(chooseModelOutput(flux2Caps,{size:'1536*1536'},'9:16','high').parameters.size).toBe('720*1280');
 expect(chooseModelOutput(flux2Caps,{size:'1536*1536'},'16:9','ultra').parameters.size).toBe('1280*720');
 expect(chooseModelOutput(flux2Caps,{size:'1536*1536'},'1:1','high').parameters.size).toBe('1024*1024');

 const flux3KleinCaps=parseOutputCapabilities({resolutions:['768x768','1024x1024','1536x1536','2048x2048','4096x4096']})!;
 expect(chooseModelOutput(flux3KleinCaps,{},'9:16','standard').parameters.size).toBe('1024x1024');
 expect(chooseModelOutput(flux3KleinCaps,{},'9:16','high').parameters.size).toBe('2048x2048');
 expect(chooseModelOutput(flux3KleinCaps,{},'1:1','ultra').parameters.size).toBe('4096x4096');
});

test('resolveImageOutputPlan unlocks 2K and 4K for FLUX.3 Klein while keeping legacy FLUX.2 Klein at standard',async()=>{
 const {resolveImageOutputPlan}=await import('./image-output-plan.js');
 const caps=parseOutputCapabilities({resolutions:['768x768','1024x1024','1536x1536','2048x2048','4096x4096']})!;
 const highPlan=resolveImageOutputPlan({capabilities:caps,requestedRatio:'1:1',resolutionPreference:'high',modelId:'blackforestlabs/flux-3/klein/text-to-image'});
 expect(highPlan.size).toBe('2048x2048');
 expect(highPlan.warnings.some(w=>w.includes('2048x2048'))).toBe(true);
 const ultraPlan=resolveImageOutputPlan({capabilities:caps,requestedRatio:'1:1',resolutionPreference:'ultra',modelId:'blackforestlabs/flux-3/klein/text-to-image'});
 expect(ultraPlan.size).toBe('4096x4096');
 const flux2Caps=parseOutputCapabilities({resolutions:['1024*1024','1280*720','720*1280','1536*1536']})!;
 const legacyPlan=resolveImageOutputPlan({capabilities:flux2Caps,requestedRatio:'1:1',resolutionPreference:'high',modelId:'flux-2-klein-4b'});
 expect(legacyPlan.size).toBe('1024*1024');
});
