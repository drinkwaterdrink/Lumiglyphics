import {test,expect} from 'bun:test';
import {interactionCast} from './ensemble-cast.js';
import {visualExcerpt} from '../../shared/visual-excerpt.js';
const people=[{name:'Valentina Vasconcelos',aliases:['Valentina']},{name:'Aleister Crowley',aliases:['Aleister']}];
test('rainy window interaction binds a possessive to exactly one roster member',()=>{
 const line='Valentina cups Aleister’s chin.';
 expect(interactionCast(['Valentina'],line,people)).toEqual(people.map(p=>p.name));
 expect(interactionCast(['Valentina','Aleister','Aleister Crowley'],line,people)).toEqual(people.map(p=>p.name));
 expect(interactionCast(['Valentina'],line,[...people,{name:'Aleister Jones',aliases:['Aleister']}])).toEqual([people[0]!.name]);
 for(const text of ['A letter from Aleister.','“Valentina cups Aleister’s chin.”','Valentina might cup Aleister’s chin.','The key shines.','Valentina remembers cupping Aleister’s chin.']){
  expect(interactionCast(['Valentina'],text,people)).toEqual([people[0]!.name]);
 }
 expect(visualExcerpt('[orchid:bite]“Stay.”[/orchid:bite]')).toBe('“Stay.”');
});
