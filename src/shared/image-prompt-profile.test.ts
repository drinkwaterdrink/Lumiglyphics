import {expect,test} from 'bun:test';
import {resolveImagePromptProfile,parsePromptCapabilities,promptBudgetTargets} from './image-prompt-profile.js';
import {assertPromptLengths} from './prompt-length.js';

test('automatic detail target stays useful while large ceilings and explicit manual targets remain available',()=>{
 const large=resolveImagePromptProfile('nanogpt','unknown',{},new Map([['unknown',32000]]));
 expect(promptBudgetTargets(large)).toEqual({low:2750,high:2900});
 expect(promptBudgetTargets({...large,source:'manual',manualBudget:6000,maxCharacters:6000})).toEqual({low:5750,high:5900});
 expect(promptBudgetTargets(resolveImagePromptProfile('nanogpt','z-image-turbo'))).toEqual({low:1020,high:1140});
});

test('only verified NanoGPT Z-Image Turbo routes use automatic positive-only guidance',()=>{
 for(const id of ['z-image-turbo','z-image-turbo-lora','z-image-turbo-image-to-image'])expect(resolveImagePromptProfile('nanogpt',id).negativeMode).toBe('positive-only');
 for(const [provider,id,settings] of [['nanogpt','z-image-base',{}],['other','z-image-turbo',{}],['nanogpt','z-image-turbo-custom',{}],['nanogpt','z-image-turbo',{automaticImagePromptSettings:false}]] as const)expect(resolveImagePromptProfile(provider,id,settings).negativeMode).toBe('supported-or-unknown');
});

test('provider routes have exact limits and family detection never invents limits',()=>{
 expect(resolveImagePromptProfile('nanogpt','animagine-xl-31').family).not.toBe('grok');
 expect(resolveImagePromptProfile('nanogpt','z-image-turbo').maxCharacters).toBe(1200);
 expect(resolveImagePromptProfile('nanogpt','qwen-image').maxCharacters).toBe(3000);
 expect(resolveImagePromptProfile('other','z-image-turbo').source).toBe('fallback');
 for(const id of ['flux-dev','qwen-image-2.1-turbo','anima/text-to-image','grok-imagine','gpt-image-1','nano-banana','seedream','minimax-h3','muse'])expect(resolveImagePromptProfile('nanogpt',id).family).not.toBe('generic');
 expect(resolveImagePromptProfile('nanogpt','anima/text-to-image').source).toBe('fallback');
});
test('manual ceiling can expand unknown models but cannot bypass verified provider limits',()=>{
 expect(resolveImagePromptProfile('nanogpt','unknown',{imagePromptBudgetOverride:true,imagePromptBudget:8000}).maxCharacters).toBe(8000);
 expect(resolveImagePromptProfile('nanogpt','z-image-turbo',{imagePromptBudgetOverride:true,imagePromptBudget:8000}).maxCharacters).toBe(1200);
 expect(resolveImagePromptProfile('nanogpt','z-image-turbo',{imagePromptBudgetOverride:true,imagePromptBudget:700}).maxCharacters).toBe(700);
});
test('metadata is bounded, exact and does not interpret unknown or token limits as characters',()=>{
 const parse=(max:unknown,status='known',unit='utf16_code_units')=>parsePromptCapabilities({data:[{id:'example',supported_parameters:{max_prompt_characters:max,prompt_length:{status,unit}}}]});
 expect(parse(8000).get('example')).toBe(8000);
 expect(parse(8000,'unknown').size).toBe(0);expect(parse(8000,'known','tokens').size).toBe(0);
 expect(parse(-5).size).toBe(0);expect(parse(1e9).size).toBe(0);
});
test('validator uses the frozen profile for smaller and larger combined budgets',()=>{
 const small=resolveImagePromptProfile('nanogpt','z-image-turbo');
 expect(()=>assertPromptLengths('x'.repeat(1150),'y'.repeat(51),small)).toThrow('1,200');
 const large=resolveImagePromptProfile('nanogpt','unknown',{imagePromptBudgetOverride:true,imagePromptBudget:6000});
 expect(()=>assertPromptLengths('x'.repeat(5000),'',large)).not.toThrow();
 expect(()=>assertPromptLengths('x'.repeat(5900),'y'.repeat(101),large)).toThrow('6,000');
});


test('known Flux routes get positive-only guidance without treating unrelated providers as equivalent',()=>{
 for(const id of ['flux-2-dev','flux-2-klein-4b','black-forest-labs/flux-3/text-to-image','blackforestlabs/flux-3/klein/text-to-image'])expect(resolveImagePromptProfile('nanogpt',id).negativeMode).toBe('positive-only');
 expect(resolveImagePromptProfile('other','flux-2-dev').negativeMode).toBe('supported-or-unknown');
 expect(resolveImagePromptProfile('nanogpt','flux-2-mystery').negativeMode).toBe('supported-or-unknown');
 expect(resolveImagePromptProfile('nanogpt','flux-2-dev',{automaticImagePromptSettings:false}).output).toBeUndefined();
});

test('user-requested image models resolve optimal budgets, families, and V2 dialects',async()=>{
 const { resolveImagePromptProfileV2 } = await import('./image-prompt-profile-v2.js');
 expect(resolveImagePromptProfile('nanogpt','recraft-v4.1-flash-v2')).toMatchObject({family:'recraft',maxCharacters:10000,negativeMode:'positive-only'});
 expect(resolveImagePromptProfileV2('nanogpt','recraft-v4.1-flash-v2')).toMatchObject({dialect:'recraft-v4',hardMaxCharacters:10000,negativePolicy:'positive-only'});
 expect(resolveImagePromptProfileV2('nanogpt','seedream-v5-flash')).toMatchObject({dialect:'seedream-5',hardMaxCharacters:5000,negativePolicy:'positive-only'});
 expect(resolveImagePromptProfileV2('nanogpt','krea-2-turbo')).toMatchObject({dialect:'krea-2-turbo',hardMaxCharacters:5000,negativePolicy:'positive-only'});
 expect(resolveImagePromptProfileV2('nanogpt','minimax-h3')).toMatchObject({dialect:'minimax-h3',hardMaxCharacters:6000,negativePolicy:'positive-only'});
 expect(resolveImagePromptProfileV2('nanogpt','muse')).toMatchObject({dialect:'muse',hardMaxCharacters:10000,negativePolicy:'positive-only'});
 expect(resolveImagePromptProfileV2('nanogpt','z-image-turbo')).toMatchObject({dialect:'z-image-turbo',hardMaxCharacters:1200,negativePolicy:'positive-only'});
 expect(resolveImagePromptProfileV2('nanogpt','ideogram/v4/fast')).toMatchObject({dialect:'ideogram-v4',hardMaxCharacters:10000,negativePolicy:'positive-only'});
 expect(resolveImagePromptProfileV2('nanogpt','xai/grok-imagine-image/v2.0/text-to-image')).toMatchObject({dialect:'grok-imagine-2',hardMaxCharacters:8000,negativePolicy:'positive-only'});
 expect(resolveImagePromptProfileV2('nanogpt','qwen-image-3')).toMatchObject({dialect:'qwen-image-3',hardMaxCharacters:800,negativePolicy:'native'});
 expect(resolveImagePromptProfileV2('nanogpt','blackforestlabs/flux-3/klein/text-to-image')).toMatchObject({dialect:'flux3-klein',hardMaxCharacters:10000,negativePolicy:'positive-only'});
});
