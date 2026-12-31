/** Copy only allowlisted mechanics and player-facing text; never serialize complete documents. */
export const FORMAT='atlas-foundry-actor';
const ABILITIES=['str','dex','con','int','wis','cha'];
const SKILLS=['acr','ani','arc','ath','dec','his','ins','itm','inv','med','nat','prc','prf','per','rel','slt','ste','sur'];
const TYPES=new Set(['class','subclass','race','species','background','spell','feat','weapon','equipment','consumable','tool','loot','container','backpack']);
const obj=x=>!!x && typeof x==='object';
const val=x=>typeof x==='string'?x.replace(/\u0000/g,'').slice(0,500):typeof x==='number'&&Number.isFinite(x)||typeof x==='boolean'?x:undefined;
const fields=(x,keys)=>Object.fromEntries(keys.map(k=>[k,val(x?.[k])]).filter(([,v])=>v!==undefined));
const named=x=>typeof x==='string'?val(x):val(x?.name);
const list=x=>(Array.isArray(x)||x instanceof Set?Array.from(x):[]).map(val).filter(v=>v!==undefined).slice(0,200);
const mapKnown=(x,keys,keys2)=>Object.fromEntries(keys.filter(k=>obj(x?.[k])).map(k=>[k,fields(x[k],keys2)]));
export function safeId(value) {
  if(typeof value!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(value))throw Error('Identificador de mundo o actor inválido.');
  return value;
}
/** Inert HTML parsing, stripping private Foundry sections before obtaining text. */
export function visibleDescription(html,doc=globalThis.document) {
  if(typeof html!=='string')return '';
  if(!doc?.createElement)return /[<>]/.test(html)?'':html.slice(0,20000);
  const template=doc.createElement('template');template.innerHTML=html;
  // Foundry marks GM text with secret sections; also reject private/hidden variants.
  const forbiddenClasses=new Set(['secret','gm','gm-only','gmonly','hidden','private','unrevealed']);
  const forbiddenVisibility=new Set(['gm','private','secret','hidden']);
  const forbiddenTags=new Set(['SCRIPT','STYLE','IFRAME','IMG','VIDEO','AUDIO','OBJECT','EMBED','TEMPLATE','SVG','MATH','NOSCRIPT','HEAD','FORM']);
  template.content.querySelectorAll('*').forEach(n=>{
    const style=(n.getAttribute('style')??'').toLowerCase().replace(/\s+/g,'');
    const visibility=(n.getAttribute('data-visibility')??'').toLowerCase().trim();
    if(forbiddenTags.has(n.nodeName)||Array.from(n.classList).some(c=>forbiddenClasses.has(c.toLowerCase()))||
      n.hasAttribute('data-secret')||n.hasAttribute('data-gm-only')||n.hasAttribute('hidden')||
      (n.getAttribute('aria-hidden')??'').toLowerCase()==='true'||forbiddenVisibility.has(visibility)||
      style.includes('display:none')||style.includes('visibility:hidden'))n.remove();
  });
  const blocks=new Set(['P','DIV','SECTION','ARTICLE','LI','BR','UL','OL','H1','H2','H3','H4','H5','H6','TR','BLOCKQUOTE']);
  function read(n){
    if(n.nodeType===3)return n.nodeValue??'';
    if(n.nodeType!==1&&n.nodeType!==11)return '';
    const text=Array.from(n.childNodes).map(read).join('');
    return blocks.has(n.nodeName)?text+'\n':text;
  }
  return read(template.content).replace(/@(?:UUID|Compendium|Item|Actor)\[[^\]]+\]\{([^}]+)\}/g,'$1').replace(/@(?:UUID|Compendium|Item|Actor)\[[^\]]+\]/g,'').replace(/\n[ \t]+/g,'\n').replace(/\n{3,}/g,'\n\n').trim().slice(0,20000);
}
const activation=x=>fields(x,['type','value','condition','override']);
const range=x=>fields(x,['value','units','special','long','reach','override']);
const duration=x=>fields(x,['value','units','special','concentration','override']);
const target=x=>({...fields(x,['value','type','units','override']),template:fields(x?.template,['count','type','size','width','height','units','contiguous','stationary']),affects:fields(x?.affects,['count','type','choice','special'])});
function damagePart(p){
  if(typeof p==='string')return val(p);
  return Array.isArray(p)?list(p):{
    ...fields(p,['number','denomination','bonus','formula','type']),types:list(p?.types),custom:fields(p?.custom,['enabled','formula']),scaling:fields(p?.scaling,['mode','number','formula'])
  };
}
function damage(d) {
  const parts=Array.isArray(d?.parts)?d.parts.slice(0,20):[];
  return {...fields(d,['includeBase','onSave']),parts:parts.map(damagePart),base:damagePart(d?.base),versatile:damagePart(d?.versatile)};
}
function derivedAttack(activity){
  const labels=activity?.labels;
  if(!labels)return {};
  const candidate=labels.modifier??labels.toHit;
  if(candidate===undefined||candidate===null)return {};
  const match=String(candidate).trim().match(/^[+-]?\d{1,5}$/);
  return {derivedAttackKnown:true,derivedAttackBonus:match?Number(match[0]):null};
}
function derivedDamage(activity){
  const labels=activity?.labels;
  const source=labels?.damages??labels?.damage;
  return Array.isArray(source)?source.slice(0,30).map(row=>fields(row,['formula','damageType'])).filter(row=>row.formula):[];
}
function activities(x){
  const entries=!x?[]:Array.isArray(x)?x.map((v,i)=>[String(i),v]):typeof x.entries==='function'?Array.from(x.entries()):obj(x)?Object.entries(x):[];
  return Object.fromEntries(entries.slice(0,100).filter(([k,v])=>/^[A-Za-z0-9_-]{1,100}$/.test(String(k))&&!['__proto__','constructor','prototype'].includes(String(k))&&obj(v)).map(([k,a])=>[String(k),{
    ...fields(a,['id','_id','type','name']),...derivedAttack(a),derivedDamage:derivedDamage(a),
    resolvedAbility:val(a.ability),attack:{...fields(a.attack,['ability','bonus','flat']),type:fields(a.attack?.type,['value','classification'])},
    activation:activation(a.activation),range:range(a.range),duration:duration(a.duration),target:target(a.target),uses:fields(a.uses,['value','spent','max']),
    save:{ability:list(a.save?.ability).length?list(a.save.ability):val(a.save?.ability),dc:fields(a.save?.dc,['value','calculation','formula'])},damage:damage(a.damage),properties:list(a.properties)
  }]));
}
function itemData(i,describe){
  const type=i?.type,s=i?.system??{};
  if(!TYPES.has(type)||s.identified===false||s.identification?.status===false||s.identification?.status==='unidentified')return null;
  const id=val(i.id??i._id),name=val(i.name);
  if(typeof id!=='string'||!id||typeof name!=='string'||!name)return null;
  const system={...fields(s,['identifier','classIdentifier','levels','quantity','equipped','attuned','attunement','weight','rarity','ability','level','school','method','prepared','proficient']),properties:list(s.properties)};
  if(type==='weapon'){
    // dnd5e 5.3.3 has a dedicated magicalBonus FormulaField on WeaponData.
    // Copy the bounded scalar, never evaluate formulas or copy total attack rolls.
    const bonus=val(s.magicalBonus);if(bonus!==undefined)system.magicalBonus=bonus;
    system.weaponType=val(s.type?.value);system.baseItem=val(s.type?.baseItem);
    system.proficiencyMultiplier=val(s.proficiencyMultiplier??s.prof?.multiplier);
    system.proficiencyBonus=val(s.prof?.flat);
    system.magicAvailable=val(s.magicAvailable);system.damageBonus=val(s.damageBonus);
    if(typeof s.magical==='boolean')system.magical=s.magical;
    // Actual 5e DataModels use Set; older snapshots can represent properties as flags.
    if(!Array.isArray(s.properties)&&!(s.properties instanceof Set)){
      if(obj(s.properties))system.properties=Object.keys(s.properties).filter(k=>s.properties[k]===true).slice(0,200);
      else delete system.properties;
    }
  }
  if(type==='class'||type==='subclass'){
    system.spellcasting=fields(s.spellcasting,['ability','progression','preparation','type']);system.hd=fields(s.hd,['denomination','spent','max','value']);
    if(typeof s.hitDice==='string')system.hitDice=val(s.hitDice);if(typeof s.hitDiceUsed==='number')system.hitDiceUsed=val(s.hitDiceUsed);
  }
  if(['spell','feat','race','species','background'].includes(type))system.description={value:describe(s.description?.value??'')};
  if(['spell','feat','weapon','equipment','consumable','tool'].includes(type)){
    system.activation=activation(s.activation);system.range=range(s.range);system.duration=duration(s.duration);system.target=target(s.target);
    system.activities=activities(s.activities);system.uses=fields(s.uses,['value','spent','max','per']);system.damage=damage(s.damage);
  }
  if(type==='spell'){
    system.materials=fields(s.materials,['value','consumed','cost','supply']);system.components=fields(s.components,['vocal','somatic','material','ritual','concentration']);system.preparation=fields(s.preparation,['mode','prepared']);
  }
  return {id,name,type,system};
}
// Actor biography is an editable character field. Prefer explicit public text;
// if that is empty, accept the owner's own value. No arbitrary notes or flags.
function narrativeValue(value,describe){
  if(typeof value==='string')return describe(value);
  if(!obj(value))return '';
  const chosen=typeof value.public==='string'&&value.public.trim()?value.public:value.value;
  return typeof chosen==='string'?describe(chosen):'';
}
function firstNarrative(source,keys,describe){
  for(const key of keys){
    const text=narrativeValue(source?.[key],describe);
    if(text)return text;
  }
  return '';
}
export function exportActor(actor,{worldId,describe=visibleDescription}={}){
  if(actor?.type!=='character')throw Error('Selecciona un personaje jugador de D&D 5e.');
  const id=safeId(actor.id??actor._id),name=val(actor.name);safeId(worldId);
  if(typeof name!=='string'||!name)throw Error('Actor inválido.');
  const s=actor.system??{},a=s.attributes??{},d=s.details??{},traits=s.traits??{};
  const attrs={...fields(a,['prof','spellcasting','spelldc','exhaustion','inspiration']),
    ac:fields(a.ac,['value','flat','calc']),hp:fields(a.hp,['value','max','temp','tempmax']),init:fields(a.init,['total','mod','value','bonus']),
    movement:fields(a.movement,['walk','fly','swim','burrow','climb','units','hover']),senses:fields(a.senses,['darkvision','blindsight','tremorsense','truesight','units']),
    spell:fields(a.spell,['dc','mod','attack']),death:fields(a.death,['success','failure']),attunement:fields(a.attunement,['max','value'])
  };
  const details=fields(d,['level','alignment','originalClass']);
  const race=named(d.race??d.species),background=named(d.background);
  if(race)details.race=race;if(background)details.background=background;
  details.xp=fields(d.xp,['value','max','pct']);
  const biography=narrativeValue(d.biography,describe);
  if(biography)details.biography={value:biography};
  for(const [key,aliases] of Object.entries({trait:['trait','personalityTraits','personality_traits','personality'],ideal:['ideal','ideals'],bond:['bond','bonds'],flaw:['flaw','flaws'],goals:['goals','goal','objectives']})){
    const text=firstNarrative(d,aliases,describe);if(text)details[key]=text;
  }
  const safeTraits=fields(traits,['size']);
  for(const key of ['di','dr','dv','ci','languages','weaponProf','armorProf']){
    if(obj(traits[key]))safeTraits[key]={value:list(traits[key].value),...fields(traits[key],['custom']),bypasses:list(traits[key].bypasses)};
  }
  const sourceItems=actor.items?.contents??actor.items??[];
  const items=Array.from(sourceItems).slice(0,500).map(i=>itemData(i,describe)).filter(Boolean);
  return {format:FORMAT,version:1,system:'dnd5e',world_id:worldId,actor:{id,name,type:'character',system:{
    abilities:Object.fromEntries(ABILITIES.filter(k=>obj(s.abilities?.[k])).map(k=>{const ability=s.abilities[k];return [k,{...fields(ability,['value','mod','proficient','save','max','check','dc','attack']),save:val(ability.save?.value??ability.save)}];})),
    attributes:attrs,skills:mapKnown(s.skills,SKILLS,['value','ability','mod','total','passive','prof']),details,traits:safeTraits,bonuses:mapKnown(s.bonuses,['mwak','rwak','msak','rsak'],['attack','damage']),
    spells:mapKnown(s.spells,['spell1','spell2','spell3','spell4','spell5','spell6','spell7','spell8','spell9','pact'],['value','max','override','level'])
  },items}};
}
export function normalizeFolder(path){
  if(typeof path!=='string')throw Error('Carpeta compartida inválida.');
  const p=path.trim().replace(/\/+$/,'');
  if(p.length>180||!/^\.[A-Za-z0-9][A-Za-z0-9_-]*(?:\/[A-Za-z0-9][A-Za-z0-9_-]*)*$/.test(p))throw Error('Usa una ruta oculta relativa a Data, p. ej. .atlas-exports (sin rutas absolutas ni ../).');
  return p;
}
export function snapshotFilename(world,actor,name,now=new Date(),nonce=globalThis.crypto?.randomUUID?.()??Math.random().toString(36).slice(2)){
  // Exact machine suffix is stable across actor renames and old/new versions.
  const suffix=' - atlas-actor-'+safeId(world)+'-'+safeId(actor)+'-'+now.toISOString().replace(/[-:.]/g,'')+'-'+safeId(nonce).slice(0,12)+'.json';
  const encoder=new TextEncoder(),maxChars=240-suffix.length,maxBytes=255-encoder.encode(suffix).length;
  // Preserve Unicode code points, but remove filesystem/hidden control characters.
  const clean=String(name??"").normalize("NFC").replace(/[\x00-\x1f\x7f<>:"/\\|?*\p{Cf}]/gu," ").replace(/\s+/g," ").trim().replace(/^[. ]+|[. ]+$/g,"")||"Personaje";
  let prefix="",used=0;
  for(const c of clean){
    const size=encoder.encode(c).length;
    if(prefix.length+c.length>maxChars||used+size>maxBytes)break;
    prefix+=c;used+=size;
  }
  prefix=prefix.trim().replace(/^[. ]+|[. ]+$/g,"");
  // Safe identifiers are restricted to 80 ASCII characters, so this fallback
  // always fits; never shorten or alter the identity/timestamp suffix.
  return (prefix||"Personaje")+suffix;
}

export function downloadFilename(name){
  // Manual download display names stay independent of snapshot identity.
  const clean=Array.from(String(name??"").normalize("NFC").replace(/[\x00-\x1f\x7f<>:"/\\|?*]/g," ").replace(/\s+/g," ").trim().replace(/^[. ]+|[. ]+$/g,"")).slice(0,120).join("").trim();
  return (clean||"Personaje")+" - Atlas.json";
}
