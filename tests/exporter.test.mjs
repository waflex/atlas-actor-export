import test from 'node:test';
import assert from 'node:assert/strict';
import {exportActor,normalizeFolder,snapshotFilename,downloadFilename,visibleDescription} from '../scripts/exporter.mjs';
const actor={id:'A123',name:'Quebramar',type:'character',flags:{secret:'DM-ONLY'},
system:{abilities:{str:{value:14,mod:2,proficient:1,secret:'DM-ONLY'},dex:{value:17,mod:3}},attributes:{ac:{value:15,formula:'DM-ONLY'},hp:{value:30,max:40},prof:3,spellcasting:'int',spell:{dc:15,attack:7}},skills:{acr:{value:1,total:6},foo:{value:3}},details:{level:5,biography:{public:'Historia conocida.',value:'DM-ONLY',gm:'DM-ONLY'},race:{name:'Elfo',system:{secret:'DM-ONLY'}},background:{name:'Sabio',notes:'DM-ONLY'}},spells:{spell1:{value:3,max:4},pact:{value:1,max:2}},traits:{di:{value:new Set(['fire']),custom:'',note:'DM-ONLY'}}},
items:{contents:[
{id:'s1',name:'Luz',type:'spell',flags:{secret:'DM-ONLY'},system:{level:0,school:'evo',properties:new Set(['vocal','material']),description:{value:'Texto del hechizo',chat:'DM-ONLY',gm:'DM-ONLY'},activation:{type:'action',value:1},range:{value:30,units:'ft'},duration:{value:'1',units:'hour'},activities:new Map([['a',{id:'a',type:'save',name:'Salvar',activation:{type:'action'},range:{units:'self'},duration:{concentration:true},description:{chatFlavor:'DM-ONLY'},flags:{secret:'DM-ONLY'}}]])}},
{id:'cls',name:'Mago',type:'class',system:{levels:5,identifier:'wizard',spellcasting:{ability:'int',progression:'full'}}},{id:'sub',name:'Evocador',type:'subclass',system:{classIdentifier:'wizard'}},{id:'f',name:'Dote',type:'feat',system:{description:{value:'Dote pública',gm:'DM-ONLY'}}},{id:'w',name:'Objeto oculto',type:'equipment',system:{identified:false}},{id:'unknown',name:'Objeto escondido',type:'secret',system:{description:'DM-ONLY'}}]}};
test('mechanics only',()=>{
const r=exportActor(actor,{worldId:'griegos'});assert.equal(r.format,'atlas-foundry-actor');assert.equal(r.version,1);assert.equal(r.world_id,'griegos');assert.equal(r.actor.system.abilities.str.value,14);assert.equal(r.actor.system.attributes.ac.value,15);assert.equal(r.actor.system.attributes.hp.max,40);assert.equal(r.actor.system.details.race,'Elfo');assert.equal(r.actor.system.attributes.spell.dc,15);assert.equal(r.actor.items.length,4);assert.equal(r.actor.items[0].system.description.value,'Texto del hechizo');assert.equal(r.actor.items[0].system.activities.a.duration.concentration,true);assert.equal(r.actor.items[2].system.classIdentifier,'wizard');assert.equal(r.actor.items[3].system.description.value,'Dote pública');assert.equal(r.actor.system.spells.spell1.max,4);assert.equal(r.actor.system.skills.acr.total,6);assert.equal(JSON.stringify(r).includes('DM-ONLY'),false);assert.equal(JSON.stringify(r).includes('Objeto oculto'),false);
});
test('reject NPC or unsafe identity',()=>{assert.throws(()=>exportActor({type:'npc'},{worldId:'griegos'}));assert.throws(()=>exportActor(actor,{worldId:'../escape'}));});
test('shared folder hidden and contained',()=>{assert.equal(normalizeFolder('.atlas-exports/nueva'),'.atlas-exports/nueva');for(const x of ['../outside','/root','.atlas-exports/../outside','C:\\escape','atlas-exports','.abc//sub','.abc/%2e%2e','.','.abc/.hidden'])assert.throws(()=>normalizeFolder(x));});
test('unique files, stable world/actor identity',()=>{const now=new Date('2026-12-31T12:30:00Z');const a=snapshotFilename('world','abc','Juana',now,'one'),b=snapshotFilename('world','abc','Juana',now,'two');assert.equal(a,'Juana - atlas-actor-world-abc-20261231T123000000Z-one.json');assert.notEqual(a,b);assert.throws(()=>snapshotFilename('a/b','abc','Juana',now,'one'));});
test('without browser parser HTML fails closed',()=>{assert.equal(visibleDescription('<section class="secret">DM-ONLY</section><p>Public</p>',null),'');assert.equal(visibleDescription('Public',null),'Public');});


test('allowlisted owner narrative fields and public preference',()=>{
  const clone=structuredClone(actor);
  clone.system.details={
    biography:{public:'Historia conocida.',value:'OWNER-ONLY',gm:'DM-ONLY'},
    trait:'Paciente.',ideals:'Justicia',bond:'Mi grupo',flaw:'Orgullo',goal:'Aprender',gmNotes:'DM-ONLY',notes:'DM-ONLY',
  };
  const out=exportActor(clone,{worldId:'griegos'}).actor.system.details;
  assert.deepEqual(out.biography,{value:'Historia conocida.'});
  assert.equal(out.trait,'Paciente.');assert.equal(out.ideal,'Justicia');assert.equal(out.bond,'Mi grupo');assert.equal(out.flaw,'Orgullo');assert.equal(out.goals,'Aprender');
  assert.equal(JSON.stringify(out).includes('DM-ONLY'),false);
  assert.equal(JSON.stringify(out).includes('OWNER-ONLY'),false);
  clone.system.details={biography:{public:'',value:'Mi historia'},goals:'Aprender'};
  const owner=exportActor(clone,{worldId:'griegos'}).actor.system.details;
  assert.deepEqual(owner.biography,{value:'Mi historia'});assert.equal(owner.goals,'Aprender');assert.equal(owner.trait,undefined);
});
test('DOM filter removes hidden and secret content before flattening',()=>{
  const text=value=>({nodeType:3,nodeValue:value});
  const all=[];
  const tree={nodeType:11,nodeName:'#document-fragment',childNodes:[],querySelectorAll:()=>all};
  function element(name,attrs={},value=''){
    const n={nodeType:1,nodeName:name,childNodes:[text(value)],getAttribute:key=>attrs[key]??null,hasAttribute:key=>key in attrs,classList:(attrs.class??'').split(' ').filter(Boolean),remove(){tree.childNodes=tree.childNodes.filter(x=>x!==n);}};
    all.push(n);tree.childNodes.push(n);
  }
  element('P',{},'Public');element('SECTION',{class:'secret revealed'},'SECRET');
  element('P',{class:'GM'},'GM SECRET');element('P',{'data-visibility':'private'},'PRIVATE SECRET');
  element('P',{style:'display: none;'},'CSS SECRET');element('P',{style:'visibility : hidden'},'CSS SECRET');
  element('P',{'aria-hidden':'true'},'ARIA SECRET');element('DIV',{class:'unrevealed'},'UNREVEALED SECRET');
  element('SVG',{},'SVG SECRET');element('P',{},'More');
  const documentRef={createElement:()=>({content:tree})};
  assert.equal(visibleDescription('html',documentRef),'Public\nMore');
});
test('race, species, background descriptions and base damage types survive',()=>{
  const clone=structuredClone(actor);
  clone.items.contents.push({id:'r',name:'Elfo',type:'race',system:{description:{value:'Especie.'}}},{id:'bg',name:'Sabio',type:'background',system:{description:{value:'Trasfondo.'}}},{id:'weapon',name:'Espada',type:'weapon',system:{damage:{base:{number:1,denomination:8,types:new Set(['slashing']),custom:{enabled:true,formula:'1d8+@mod'}}}}});
  const items=exportActor(clone,{worldId:'griegos'}).actor.items;
  assert.equal(items.find(i=>i.id==='r').system.description.value,'Especie.');
  assert.equal(items.find(i=>i.id==='bg').system.description.value,'Trasfondo.');
  assert.deepEqual(items.find(i=>i.id==='weapon').system.damage.base.types,['slashing']);assert.equal(items.find(i=>i.id==='weapon').system.damage.base.custom.formula,'1d8+@mod');
});


test('exports only the dedicated weapon magicalBonus and magic property',()=>{
  const clone=structuredClone(actor);
  clone.items.contents.push(
    {id:'ench',name:'Espada',type:'weapon',system:{properties:new Set(['mgc']),magicalBonus:'+2',attack:{bonus:'9'},armor:{magicalBonus:'4'}}},
    {id:'formula',name:'Daga +3',type:'weapon',system:{properties:{mgc:true},magicalBonus:'@mod + 1'}},
    {id:'legacy',name:'Arco',type:'weapon',system:{magicalBonus:'1'}},
    {id:'armor',name:'Armadura',type:'equipment',system:{properties:new Set(['mgc']),magicalBonus:'3',armor:{magicalBonus:'3'}}}
  );
  const items=exportActor(clone,{worldId:'griegos'}).actor.items;
  const ench=items.find(i=>i.id==='ench').system;
  assert.equal(ench.magicalBonus,'+2');assert.deepEqual(ench.properties,['mgc']);assert.equal(ench.attack,undefined);assert.equal(ench.armor,undefined);
  const formula=items.find(i=>i.id==='formula').system;assert.equal(formula.magicalBonus,'@mod + 1');assert.deepEqual(formula.properties,['mgc']);
  assert.equal(items.find(i=>i.id==='legacy').system.properties,undefined);
  assert.equal(items.find(i=>i.id==='armor').system.magicalBonus,undefined);
});


test('preserves prepared attack, damage and save DC without rolling',()=>{
  const clone=structuredClone(actor);
  clone.items.contents.push(
    {id:'live-w',name:'Espada',type:'weapon',system:{type:{value:'martialM',baseItem:'longsword'},properties:new Set(['mgc']),magicalBonus:'+2',proficiencyMultiplier:1,prof:{flat:3},magicAvailable:true,activities:new Map([['a',{type:'attack',ability:'str',attack:{ability:'str',bonus:'2',flat:false,type:{value:'melee',classification:'weapon'}},labels:{modifier:'+10',damages:[{formula:'1d8 + 5',damageType:'slashing',label:'secret-label'}]}}]])}},
    {id:'live-s',name:'Acid Splash',type:'spell',system:{level:0,activities:new Map([['a',{type:'save',save:{ability:new Set(['dex']),dc:{value:15,calculation:'spellcasting'}},labels:{damages:[{formula:'2d6',damageType:'acid'}]}}]])}},
    {id:'complex',name:'Mace',type:'weapon',system:{activities:new Map([['a',{type:'attack',labels:{modifier:'+5+1d4'}}]])}}
  );
  const items=exportActor(clone,{worldId:'griegos'}).actor.items;
  const w=items.find(i=>i.id==='live-w').system;assert.equal(w.weaponType,'martialM');assert.equal(w.proficiencyBonus,3);assert.equal(w.magicAvailable,true);
  const activity=w.activities.a;assert.equal(activity.resolvedAbility,'str');assert.equal(activity.derivedAttackBonus,10);assert.equal(activity.derivedAttackKnown,true);
  assert.deepEqual(activity.derivedDamage,[{formula:'1d8 + 5',damageType:'slashing'}]);assert.equal(activity.attack.bonus,'2');assert.equal(activity.attack.type.value,'melee');
  const s=items.find(i=>i.id==='live-s').system.activities.a;
  assert.equal(s.save.dc.value,15);assert.deepEqual(s.save.ability,['dex']);assert.deepEqual(s.derivedDamage,[{formula:'2d6',damageType:'acid'}]);assert.equal(s.derivedAttackBonus,undefined);
  const complex=items.find(i=>i.id==='complex').system.activities.a;assert.equal(complex.derivedAttackKnown,true);assert.equal(complex.derivedAttackBonus,null);
});


test("manual filename keeps the character name and removes invalid path characters",()=>{assert.equal(downloadFilename("Caelyra Élfica"),"Caelyra Élfica - Atlas.json");assert.equal(downloadFilename(" .. / Ka:yi?ras.* "),"Ka yi ras - Atlas.json");assert.equal(downloadFilename("   "),"Personaje - Atlas.json");assert.equal(downloadFilename("CON"),"CON - Atlas.json");});

test('snapshot name is readable Unicode, safe, bounded and identity-stable',()=>{
 const now=new Date('2026-12-31T12:30:00Z'),suffix=' - atlas-actor-mundo-ABC-20261231T123000000Z-token.json';
 assert.equal(snapshotFilename('mundo','ABC','Ágata Ñ ⚔',now,'token'),'Ágata Ñ ⚔'+suffix);
 assert.equal(snapshotFilename('mundo','ABC',' ../Nombre:*? / con|barra. ',now,'token'),'Nombre con barra'+suffix);
 assert.equal(snapshotFilename('mundo','ABC','...',now,'token'),'Personaje'+suffix);
 assert.equal(snapshotFilename('mundo','ABC','Renombrado',now,'token'),'Renombrado'+suffix);
 const long=snapshotFilename('m'.repeat(80),'A'.repeat(80),'é🪄'.repeat(200),now,'token');
 assert(long.length<=240);assert(new TextEncoder().encode(long).length<=255);
 assert(long.endsWith(' - atlas-actor-'+'m'.repeat(80)+'-'+'A'.repeat(80)+'-20261231T123000000Z-token.json'));
 assert(!long.includes('�'));
});
