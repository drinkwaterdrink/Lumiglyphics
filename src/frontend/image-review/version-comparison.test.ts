import {expect,test} from 'bun:test';
import {comparisonVersions} from './version-comparison.js';
import {compareImageVersions} from '../../shared/image-version-history.js';
const valid={versionId:'v',imageId:'i',imageUrl:'/api/v1/images/i',timestamp:'2026-11-02T00:00:00Z'};
test('comparison only accepts validated saved images and bounds history',()=>{expect(comparisonVersions([valid,{...valid,versionId:'bad',imageUrl:'javascript:evil()'}])).toEqual([valid]);expect(comparisonVersions(Array.from({length:80},(_,i)=>({...valid,versionId:String(i),imageId:String(i)}))).length).toBe(50);});
test('compareImageVersions labels missing legacy provenance fields Unrecorded and reports only real differences',()=>{
 const current={model:'flux-pro',route:'fal · default',output:'16:9',references:'No extension reference',camera:'wide · eye-level',cast:'Mira: silver hair',wardrobe:'blue coat'};
 const legacy=compareImageVersions(current,undefined);
 expect(legacy.changedCount).toBe(0);
 expect(legacy.hasUnrecorded).toBe(true);
 expect(legacy.rows.every(r=>r.saved==='Unrecorded')).toBe(true);
 const diff=compareImageVersions(current,{model:'sdxl',route:'fal · default',output:'9:16',cast:'Mira: black hair',wardrobe:'blue coat'});
 expect(diff.changedCount).toBe(3);
 expect(diff.rows.find(r=>r.field==='Model')).toMatchObject({saved:'sdxl',current:'flux-pro',changed:true});
 expect(diff.rows.find(r=>r.field==='Route')).toMatchObject({changed:false});
 expect(diff.rows.find(r=>r.field==='References')).toMatchObject({saved:'Unrecorded',unrecorded:true,changed:false});
});
