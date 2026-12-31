import {exportActor,normalizeFolder,snapshotFilename,downloadFilename} from './exporter.mjs';
const ID='atlas-actor-export';
const DOWNLOAD='Atlas: Descargar personaje (JSON)',FOLDER='Atlas: Exportar a carpeta compartida',ENABLE='Atlas: Activar sincronización de este personaje',DISABLE='Atlas: Desactivar sincronización de este personaje';
const allowed=a=>game.user?.isGM===true&&game.system.id==='dnd5e'&&a?.type==='character';
const actorEntry=e=>game.actors.get(e?.dataset?.entryId??e?.dataset?.documentId??e?.[0]?.dataset?.entryId??e?.[0]?.dataset?.documentId);
const setting=key=>game.settings.get(ID,key);
const selected=a=>setting('autoActors').includes(a?.id);
const activeGM=()=>game.user?.isGM&&(game.users.activeGM?.id===game.user.id);
const showError=e=>ui.notifications.error('Atlas: '+(e?.message??'No se pudo exportar.'));
function payload(actor,{manual=false}={}){
  if(!allowed(actor))throw Error('Solo el DM puede exportar personajes D&D 5e.');
  const data=exportActor(actor,{worldId:game.world.id});
  return {filename:manual?downloadFilename(data.actor.name):snapshotFilename(data.world_id,data.actor.id,data.actor.name),json:JSON.stringify(data,null,2)+'\n'};
}
function download(actor){
  try{
    const {filename,json}=payload(actor,{manual:true});
    if(typeof foundry.utils.saveDataToFile!=='function')throw Error('La descarga de Foundry no está disponible.');
    foundry.utils.saveDataToFile(json,'application/json',filename);
  }catch(err){showError(err);}
}
async function ensurePrivateFolder(picker,path){
  const targets=path.split('/');
  for(let i=0;i<targets.length;i++){
    const target=targets.slice(0,i+1).join('/');
    try{await picker.browse('data',target);}
    catch{try{await picker.createDirectory('data',target);}catch{/* race; confirm below */}await picker.browse('data',target);}
    const result=await picker.browse('data',target);
    if(!result.private){
      await picker.configurePath('data',target,{private:true});
      if(!(await picker.browse('data',target)).private)throw Error('No se pudo verificar la privacidad de la carpeta.');
    }
  }
}
let queue=Promise.resolve();
function toFolder(actor,{quiet=false}={}){
  const run=async()=>{
    if(!setting('sharedEnabled'))throw Error('Habilita la carpeta compartida en los ajustes del módulo.');
    if(quiet&&(!setting('autoEnabled')||!selected(actor)||!activeGM()))return;
    const path=normalizeFolder(setting('sharedFolder'));
    const {filename,json}=payload(actor);
    const picker=foundry.applications.apps.FilePicker.implementation;
    await ensurePrivateFolder(picker,path);
    const result=await picker.upload('data',path,new File([json],filename,{type:'application/json'}),{}, {notify:false});
    if(!result?.path)throw Error('Foundry no confirmó la exportación. Puedes usar la descarga manual.');
    if(!quiet)ui.notifications.info('Atlas: exportado en Data/'+path+'/'+filename);
  };
  queue=queue.then(run).catch(err=>{showError(err);});
  return queue;
}
const pending=new Map();
function schedule(actor){
  if(!actor?.id||actor.isToken||!activeGM()||!allowed(actor)||!setting('sharedEnabled')||!setting('autoEnabled')||!selected(actor))return;
  if(pending.has(actor.id))clearTimeout(pending.get(actor.id));
  pending.set(actor.id,setTimeout(()=>{
    pending.delete(actor.id);const current=game.actors.get(actor.id);
    if(current&&allowed(current)&&activeGM()&&setting('autoEnabled')&&selected(current))void toFolder(current,{quiet:true});
  },1800));
}
async function toggle(actor,on){
  try{
    if(!allowed(actor))return;
    if(on&&(!setting('sharedEnabled')||!setting('autoEnabled')))throw Error('Habilita carpeta compartida y sincronización automática en los ajustes del módulo.');
    const ids=new Set(setting('autoActors'));
    on?ids.add(actor.id):ids.delete(actor.id);
    await game.settings.set(ID,'autoActors',Array.from(ids));
    if(on){ui.notifications.info('Atlas: sincronización activada para '+actor.name);void toFolder(actor);}
    else {if(pending.has(actor.id))clearTimeout(pending.get(actor.id));pending.delete(actor.id);ui.notifications.info('Atlas: sincronización desactivada para '+actor.name);}
  }catch(err){showError(err);}
}
Hooks.once('init',()=>{
  game.settings.register(ID,'sharedEnabled',{name:'Habilitar carpeta compartida',hint:'Permite al DM guardar JSON en una carpeta oculta de Foundry Data. Descarga manual siempre disponible.',scope:'world',config:true,type:Boolean,default:false});
  game.settings.register(ID,'sharedFolder',{name:'Ruta compartida (relativa a Data)',hint:'Debe comenzar con punto, p. ej. .atlas-exports. No exponer mediante el proxy inverso.',scope:'world',config:true,type:String,default:'.atlas-exports'});
  game.settings.register(ID,'autoEnabled',{name:'Habilitar sincronización automática',hint:'Solo exporta actores seleccionados expresamente desde su menú, tras cambios de ficha/objetos. Requiere carpeta compartida y un DM conectado.',scope:'world',config:true,type:Boolean,default:false});
  game.settings.register(ID,'autoActors',{scope:'world',config:false,type:Array,default:[]});
});
Hooks.on('getActorContextOptions',(app,options)=>{
  if(!game.user?.isGM||game.system.id!=='dnd5e')return;
  options.push(
    {label:DOWNLOAD,icon:'fa-solid fa-file-arrow-down',visible:e=>allowed(actorEntry(e)),onClick:(ev,e)=>download(actorEntry(e))},
    {label:FOLDER,icon:'fa-solid fa-folder-open',visible:e=>setting('sharedEnabled')&&allowed(actorEntry(e)),onClick:(ev,e)=>void toFolder(actorEntry(e))},
    {label:ENABLE,icon:'fa-solid fa-sync',visible:e=>setting('sharedEnabled')&&setting('autoEnabled')&&allowed(actorEntry(e))&&!selected(actorEntry(e)),onClick:(ev,e)=>void toggle(actorEntry(e),true)},
    {label:DISABLE,icon:'fa-solid fa-ban',visible:e=>allowed(actorEntry(e))&&selected(actorEntry(e)),onClick:(ev,e)=>void toggle(actorEntry(e),false)}
  );
});
Hooks.on('getActorDirectoryEntryContext',(html,options)=>{
  if(!game.user?.isGM||game.system.id!=='dnd5e'||options.some(o=>o.name===DOWNLOAD||o.label===DOWNLOAD))return;
  options.push(
    {name:DOWNLOAD,icon:'<i class="fas fa-file-download"></i>',condition:e=>allowed(actorEntry(e)),callback:e=>download(actorEntry(e))},
    {name:FOLDER,icon:'<i class="fas fa-folder-open"></i>',condition:e=>setting('sharedEnabled')&&allowed(actorEntry(e)),callback:e=>void toFolder(actorEntry(e))},
    {name:ENABLE,icon:'<i class="fas fa-sync"></i>',condition:e=>setting('sharedEnabled')&&setting('autoEnabled')&&allowed(actorEntry(e))&&!selected(actorEntry(e)),callback:e=>void toggle(actorEntry(e),true)},
    {name:DISABLE,icon:'<i class="fas fa-ban"></i>',condition:e=>allowed(actorEntry(e))&&selected(actorEntry(e)),callback:e=>void toggle(actorEntry(e),false)}
  );
});
Hooks.on('updateActor',actor=>schedule(actor));
for(const event of ['createItem','updateItem','deleteItem'])Hooks.on(event,item=>schedule(item.actor??item.parent));
