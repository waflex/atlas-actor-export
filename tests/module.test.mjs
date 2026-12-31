import test from 'node:test';
import assert from 'node:assert/strict';
const callbacks=new Map(),settings=new Map(),stored=[],downloads=[],calls=[],errors=[];
let visiblePrivate=false;
globalThis.Hooks={on:(event,fn)=>callbacks.set(event,fn),once:(event,fn)=>callbacks.set(event,fn)};
const actor={id:'ABC',name:'Probador',type:'character',system:{attributes:{hp:{max:10,value:8}}},items:[]};
globalThis.game={user:{isGM:true,id:'GM'},users:{activeGM:{id:'GM'}},system:{id:'dnd5e'},world:{id:'world'},actors:new Map([[actor.id,actor]]),settings:{
 register:(id,key,data)=>settings.set(key,data.default),get:(id,key)=>settings.get(key),set:async(id,key,value)=>{settings.set(key,value);}
}};
globalThis.ui={notifications:{error:m=>errors.push(m),info:()=>{}}};
globalThis.foundry={utils:{saveDataToFile:(json,type,name)=>downloads.push({json,type,name})},applications:{apps:{FilePicker:{implementation:{
 browse:async(source,path)=>{calls.push(['browse',source,path]);return {private:visiblePrivate};},
 createDirectory:async()=>{throw Error('unexpected directory creation');},
 configurePath:async(source,path,opts)=>{calls.push(['configure',source,path]);visiblePrivate=!!opts.private;},
 upload:async(source,path,file)=>{calls.push(['upload',source,path]);stored.push({name:file.name,data:JSON.parse(await file.text())});return {path:path+'/'+file.name};}
}}}}};
await import('../scripts/module.mjs');
callbacks.get('init')();
const entry={dataset:{entryId:'ABC'}};
const options=()=>{const opts=[];callbacks.get('getActorContextOptions')({},opts);return opts;};
const settle=()=>new Promise(resolve=>setTimeout(resolve,30));
test('DM-only manual export, world identity, and shared export disabled by default',()=>{
  let opts=options();assert.equal(opts.length,4);assert.equal(opts[0].visible(entry),true);assert.equal(opts[1].visible(entry),false);assert.equal(opts[2].visible(entry),false);opts[0].onClick(null,entry);
  assert.equal(downloads.length,1);assert.equal(JSON.parse(downloads[0].json).world_id,'world');assert.equal(downloads[0].name,"Probador - Atlas.json");assert.equal(JSON.parse(downloads[0].json).actor.id,"ABC");
  game.user.isGM=false;assert.equal(options().length,0);game.user.isGM=true;
});
test('opt-in sync creates private shared folder, debounces actor and item changes, and stops after disable',async()=>{
  settings.set('sharedEnabled',true);settings.set('autoEnabled',true);let opts=options();assert.equal(opts[2].visible(entry),true);opts[2].onClick(null,entry);await settle();
  assert.equal(stored.length,1);assert.ok(calls.some(c=>c[0]==='configure'&&c[2]==='.atlas-exports'));assert.equal(stored[0].data.actor.id,'ABC');assert.match(stored[0].name,/^Probador - atlas-actor-world-ABC-/);assert.equal(settings.get('autoActors')[0],'ABC');
  callbacks.get('updateActor')(actor);callbacks.get('updateItem')({parent:actor});callbacks.get('createItem')({actor});await new Promise(r=>setTimeout(r,2000));
  assert.equal(stored.length,2);
  game.users.activeGM.id='OTHER';callbacks.get('updateActor')(actor);await settle();assert.equal(stored.length,2);game.users.activeGM.id='GM';
  opts=options();assert.equal(opts[3].visible(entry),true);callbacks.get('updateActor')(actor);opts[3].onClick(null,entry);await new Promise(r=>setTimeout(r,1900));assert.equal(stored.length,2);assert.deepEqual(errors,[]);
});
