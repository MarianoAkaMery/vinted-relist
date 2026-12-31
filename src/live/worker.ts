import { record, capacity } from './log';
import type { Journal } from './log';
import { origin, lifetime, memberId, itemId, isNew, photoAllowed } from './domain';
import type { Job, Draft } from './domain';

/** Serialise short storage transitions even when two windows start at once. */
let tail = Promise.resolve();
function exclusive<T>(fn: () => Promise<T>) {
  const next = tail.then(fn, fn);
  tail = next.then(() => undefined, () => undefined);
  return next;
}
type Message = {
  kind: string; automatic?:boolean; nonce?: string; owner?: string; item?: string;
  draft?: Draft; index?: number; code?:unknown; value?:unknown; op?:unknown;
};
const session = chrome.storage.session;
/** Serialize log writes separately from jobs. A failed log must never block
 * listing work. The toggle and records expire with the browser session. */
let journalTail=Promise.resolve();
function journal(operation:'append'|'on'|'off'|'clear',code?:unknown,value?:unknown){
  const task=journalTail.then(async()=>{
    const previous=(await session.get('journal')).journal as Journal|undefined;
    const enabled=operation==='on'||(operation!=='off' && previous?.enabled===true);
    if(operation==='append' && !enabled)return;
    const events=operation==='append' || (operation==='on' && previous?.enabled)
      ?previous?.events.slice(1-capacity)||[]:[];
    const event=operation==='on'?record('recording'):operation==='append'?record(code,value):null;
    if(operation==='append' && !event)return;
    if(event)events.push(event);
    await session.set({journal:{enabled,events}});
  });
  journalTail=task.catch(()=>{});
  return task;
}

const expired = 'Operazione scaduta o scheda diversa. Torna al tuo armadio.';
async function current(): Promise<Job | undefined> {
  const job = (await session.get('job')).job as Job | undefined;
  if (job && job.expires <= Date.now()) {
    await session.remove('job');
    return;
  }
  return job;
}
function assertDraft(job: Job, draft?: Draft): asserts draft is Draft {
  if (!draft || job.owner !== draft.owner || job.item !== draft.id ||
      !draft.title || !draft.description || !/^\d+\.\d{2}$/.test(draft.price) ||
      !Array.isArray(draft.photos) || !draft.photos.length || draft.photos.length>20 ||
      !draft.photos.every(photoAllowed) || JSON.stringify(draft).length>100000)
    throw Error('Scheda incompleta. Nessun caricamento.');
}
async function transition(msg: Message, tab: number, url: string) {
  const settings = await chrome.storage.local.get(['preferences','profile','liveMode']);
  const job = await current();
  if (msg.kind === 'cancel' && job?.tab === tab && job?.nonce === msg.nonce) {
    await session.remove('job');
    return {};
  }
  if (settings.preferences?.enabled === false) throw Error('Estensione in pausa.');
  const mode=settings.liveMode;
  if(mode!=='repost' && mode!=='full')throw Error('Scegli una modalità in ReList.');
  if (msg.kind === 'start') {
    if((msg.automatic===true)!==(mode==='full'))throw Error('Modalità cambiata. Riapri ReList.');
    if (job) throw Error('Operazione già in corso. Chiudila o attendi due minuti.');
    if (!msg.item || !/^\d+$/.test(msg.item) || !msg.owner ||
        (memberId(url) !== msg.owner && itemId(url) !== msg.item) ||
        (settings.profile && settings.profile !== msg.owner) || !/^\d+$/.test(msg.owner))
      throw Error('Articolo o profilo errato.');
    if(mode==='full' && (await session.get('sent:'+msg.item))['sent:'+msg.item])
      throw Error('Comando già inviato per questo articolo. Controlla Vinted.');
    if (!settings.profile) await chrome.storage.local.set({profile:msg.owner});
    const newJob: Job = {tab, owner:msg.owner, item:msg.item, nonce:crypto.randomUUID(),
      expires:Date.now()+lifetime, mode, phase:'inspect'};
    await session.set({job:newJob});
    return {job:newJob};
  }
  if (!job || job.tab!==tab) {
    if (msg.kind==='resume') return {};
    throw Error(expired);
  }
  const routeOk = job.phase==='inspect' ? itemId(url)===job.item : isNew(url);
  if (!routeOk || mode !== job.mode || job.owner!==settings.profile) {
    if (msg.kind==='resume') { await session.remove('job'); return {}; }
    throw Error(expired);
  }
  if (msg.kind === 'resume') {
    // A reload cannot replay an upload that already started.
    if (job.phase==='fill') { await session.remove('job'); return {}; }
    return {job};
  }
  if (msg.nonce !== job.nonce) throw Error(expired);
  if ((msg.kind==='native' && job.phase==='inspect') ||
      (msg.kind==='publish' && job.mode==='full' && job.phase==='fill' && job.draft)) {
    // Consume this intent BEFORE handing control to the site. Never retry a click.
    const key='sent:'+job.item;
    if ((await session.get(key))[key]) throw Error('Comando già inviato. Verifica prima l’esito su Vinted.');
    await session.set({[key]:true});
    await session.remove('job');
    return {ok:true};
  }
  if (msg.kind==='prepare' && job.phase==='inspect') {
    assertDraft(job,msg.draft);
    await session.set({job:{...job,phase:'draft',draft:msg.draft,expires:Date.now()+lifetime}});
    return {ok:true};
  }
  if (msg.kind==='fill' && job.phase==='draft') {
    await session.set({job:{...job,phase:'fill'}});
    return {ok:true};
  }
  if (msg.kind==='photo' && job.phase==='fill' && Number.isInteger(msg.index)) {
    const source=job.draft?.photos[msg.index!];
    if (source && photoAllowed(source)) return {source};
  }
  throw Error(expired);
}

/** Fetch only indexed photos from this tab's verified listing, never arbitrary URLs. */
async function photo(source: string) {
  const res = await fetch(source, {credentials:'omit', referrerPolicy:'no-referrer',
    redirect:'error', signal:AbortSignal.timeout(12000)});
  const type = res.headers.get('content-type')?.split(';')[0] || '';
  if (!res.ok || !/^image\/(?:jpeg|png|webp|avif)$/.test(type) || !res.body)
    throw Error('Foto non disponibile nel formato atteso.');
  const reader = res.body.getReader();
  const parts: Uint8Array<ArrayBuffer>[]=[];
  let size=0;
  while (true) {
    const {value,done}=await reader.read();
    if (done) break;
    size+=value.length;
    if (size>8*1024*1024) { await reader.cancel(); throw Error('Foto oltre 8 MiB.'); }
    parts.push(new Uint8Array(value));
  }
  const blob = new Blob(parts,{type});
  const image = await createImageBitmap(blob);
  image.close();
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let raw='';
  for(let i=0;i<bytes.length;i+=16384) raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return {type,data:btoa(raw)};
}
chrome.runtime.onMessage.addListener((msg: Message, sender, reply) => {
  if(sender.id!==chrome.runtime.id || !sender.url)return false;
  if(msg.kind==='journal') {
    if(sender.url.split('#')[0]!==chrome.runtime.getURL('popup.html') ||
      (msg.op!=='on' && msg.op!=='off' && msg.op!=='clear'))return false;
    void journal(msg.op).then(()=>reply({ok:true}),()=>reply({error:'Registro non disponibile.'}));
    return true;
  }
  const tab = sender.tab?.id;
  if (sender.id !== chrome.runtime.id || tab === undefined || sender.frameId!==0 ||
      !sender.url || new URL(sender.url).origin!==origin) return false;
  if(msg.kind==='log') {
    void journal('append',msg.code,msg.value).then(()=>reply({ok:true}),()=>reply({ok:false}));
    return true;
  }
  void exclusive(()=>transition(msg,tab,sender.url!)).then(async result => {
    if ('source' in result && result.source) return await photo(result.source);
    return result;
  }).then(reply).catch((err:unknown)=>reply({
    error:err instanceof Error && err.name==='Error' ? err.message : 'Operazione interrotta. Verifica la pagina.'
  }));
  return true;
});
chrome.tabs.onRemoved.addListener(tab => {
  void exclusive(async()=>{ if((await current())?.tab===tab) { await session.remove('job');void journal('append','archive'); } });
});
chrome.storage.onChanged.addListener((changes, area) => {
  if(area==='local' && changes.profile?.oldValue)void journal('off');
  else if(area==='local' && changes.preferences)void journal('append',changes.preferences.newValue?.enabled===false?'pause':'settings');
  if(area==='local' && (changes.liveMode || changes.autoDraft || changes.preferences || changes.profile?.oldValue))
    void exclusive(()=>session.remove('job'));
});
