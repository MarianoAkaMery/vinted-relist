import { itemId, isNew, memberId } from './domain';
import type { Code } from './log';
import type { Job } from './domain';
import { gridCards, ownsWardrobe, inspectItem, headerOwner, loggedOut, sellLink, until, verifyFromItem, accountToggle } from './dom';
import { assertEmpty, getFields, formReport, fillText, photoRoute, deliverPhotos, compareForm, mismatchMessage, goToField, uploadButton } from './form';
import { order, names, wanted, readSize } from './details';
import { controlsReport, fillChoices, confirmed, canApplyCondition, detailReport } from './choices';
import type { Result } from './choices';
import { closePanel, panel, cardButton } from './panel';
import { publishOnce } from './finish';
import type { Block } from './finish';

// Logging is fire-and-forget and only ever sends a fixed code and optional
// controlled value. The worker revalidates both before storing anything.
function log(code:Code,value?:string|number) {
  try {void chrome.runtime.sendMessage({kind:'log',code,value}).catch(()=>{});}
  catch { /* Extension reload during navigation. */ }
}

let profile='', enabled=false, live=false, busy=false;
let revision=0;
let full=false, smallFallback=true;
let pending:Job|undefined;
let resumeReview:(()=>void)|undefined;
let resumeChoices:((conditionOnly?:boolean)=>void)|undefined;
type Layer = ReturnType<typeof cardButton> & {id:string;href:string};
const controls=new Map<HTMLElement,Layer>();
function report() {
  const id=itemId(location.href), member=memberId(location.href);
  if (id) return inspectItem(id,profile).diagnostic;
  if (isNew(location.href)) return formDetails();
  return {pagina:member?'armadio':'altra', accessoRichiesto:loggedOut(),
    proprioArmadio:ownsWardrobe(member,profile),profiloAssociato:!!profile,
    profiloCoincide:!!member && member===profile,profiloInTestata:!!headerOwner(),
    vendi:!!sellLink(),schede:member?gridCards().size:0,pulsanti:controls.size};
}
async function request(kind:string, args:object={}) {
  const result=await chrome.runtime.sendMessage({kind,...args}) as
    {error?:string;job?:Job;type?:string;data?:string;ok?:boolean};
  if(result?.error) throw Error(result.error);
  if(!result) throw Error('Ricarica la pagina dopo aver aggiornato ReList.');
  return result;
}
async function stop() {
  releaseGuard?.();
  const job=pending;pending=undefined;resumeReview=undefined;resumeChoices=undefined;
  releaseIdentity?.();releaseIdentity=undefined;
  busy=false; queue();
  if(job) await request('cancel',{nonce:job.nonce}).catch(()=>undefined);
}
function fail(err:unknown) {
  log('fail',isNew(location.href)?progress.fase:itemId(location.href)?'articolo':'armadio');
  void stop();
  panel('Operazione interrotta',err instanceof Error ? err.message : 'Ricarica la pagina.');
}
function valid(job:Job) {
  return enabled && pending===job && job.expires>Date.now() && job.owner===profile &&
    live && job.mode===(full?'full':'repost') && !loggedOut() && (!headerOwner() || headerOwner()===profile);
}
async function begin(item:string,owner:string,href?:string) {
  if (!enabled || busy || loggedOut()) return;
  log(full?'full':'start');
  closePanel();busy=true;queue();
  const before=location.href;
  try {
    const job=(await request('start',{item,owner,automatic:full})).job;
    if (!job) throw Error('Avvio non riuscito.');
    pending=job;profile=job.owner;
    if (!valid(job) || before!==location.href) throw Error('Pagina o account cambiati.');
    if (href && itemId(href)===job.item) { location.assign(href);return; }
    await inspect(job);
  } catch(e) {fail(e);}
}
function syncCards() {
  const me=memberId(location.href);
  const allowed=enabled && me && ownsWardrobe(me,profile);
  const cards=allowed ? gridCards() : new Map<HTMLElement,{id:string;href:string}>();
  const caption=full?'Repost · AUTO':'Repost';
  for(const [parent,layer] of controls) {
    if(layer.host.parentElement!==parent || cards.get(parent)?.id!==layer.id ||
      cards.get(parent)?.href!==layer.href || layer.b.textContent!==caption) {
      layer.host.remove();controls.delete(parent);
    }
  }
  for(const [parent,{id,href}] of cards) {
    if(!controls.has(parent)) {
      const ui=cardButton(caption,id,()=>{
        if (me!==memberId(location.href) || !ownsWardrobe(me,profile) || gridCards().get(parent)?.id!==id) return;
        void begin(id,me,href);
      });
      controls.set(parent,{...ui,id,href});parent.append(ui.host);
    }
    controls.get(parent)!.b.disabled=busy;
  }
}
let frame=0;
function queue(){if(!frame) frame=requestAnimationFrame(()=>{frame=0;syncCards();});}

async function inspect(job:Job) {
  log('item');
  const read=()=>inspectItem(job.item,profile);
  if (!valid(job) || itemId(location.href)!==job.item) throw Error('Articolo diverso da quello scelto.');
  const result=await until(()=>{
    const r=read();
    return r.diagnostic.accessoRichiesto || r.diagnostic.azioniAcquirente ||
      (r.own && (r.ready || r.native.length===1)) ? r : undefined;
  },5500) || read();
  if(!valid(job) || itemId(location.href)!==job.item) throw Error('Sessione o indirizzo cambiati.');
  const {draft,own,native,ready}=result;
  const line=draft.title+'\nArticolo '+job.item+' · '+(draft.price||'—')+' € · '+draft.photos.length+' foto';
  if(!own || draft.owner!==job.owner) {
    log('denied');
    await stop();
    panel('Proprietà non verificata','Controlla il profilo e riapri la scheda dal tuo armadio.');return;
  }
  log('owner');log('source',draft.photos.length);
  if(native.length>1) throw Error('Più comandi di ripubblicazione. Selezione ambigua.');
  if(native.length===1) {
    const settings=await chrome.storage.local.get('preferences');
    if(!full && settings.preferences?.confirmRepost!==false &&
      !confirm('Attivare il comando di Vinted per questo articolo?\n'+line)) {log('cancel');await stop();return;}
    await request('native',{nonce:job.nonce});
    const last=read();
    if(!valid(job) || itemId(location.href)!==job.item || !last.own || last.draft.owner!==job.owner ||
       last.native.length!==1 || last.native[0]!==native[0] || !native[0].isConnected)
      throw Error('La pagina è cambiata. Nessun comando ripetuto.');
    native[0].click();log('native');
    pending=undefined;busy=false;
    panel('Comando attivato','Verifica l’esito e le eventuali conferme su Vinted. ReList non ripeterà il comando nella stessa sessione.');
    return;
  }
  const sell=sellLink();
  if(!ready || !sell) {
    log('incomplete');
    await stop();panel('Dati insufficienti',line+'\nApri la descrizione completa, verifica le foto e riprova dall’icona di ReList.');return;
  }
  const proceed=async()=>{
    const current=read();
    if(!valid(job) || itemId(location.href)!==job.item || JSON.stringify(current.draft)!==JSON.stringify(draft) ||
      !current.ready || !current.own || current.native.length || sellLink()!==sell) throw Error('Scheda modificata durante il controllo.');
    // Optional, read-only enrichment. Failure never blocks the original transfer.
    const size=await readSize(draft);
    if(pending!==job)return;
    const final=read();
    if(!valid(job) || itemId(location.href)!==job.item || !final.own || !final.ready || final.native.length ||
       JSON.stringify(final.draft)!==JSON.stringify(draft) || sellLink()!==sell) throw Error('Scheda cambiata prima del trasferimento.');
    const payload=size?{...draft,details:{...draft.details,Pacco:size}}:draft;
    await request('prepare',{nonce:job.nonce,draft:payload});
    if(!valid(job) || itemId(location.href)!==job.item) throw Error('Operazione annullata.');
    log('prepare');location.assign(sell);
  };
  if (full) { await proceed(); return; }
  log('waiting');
  panel('Prepara in Vendi',line+'\n\nNessun comando nativo visibile. Puoi trasferire testo, prezzo, foto e dettagli riconosciuti nel modulo di Vinted. Il sito può caricare le foto e salvare una bozza. L’originale resta attivo.',
    [['Apri e compila',()=>{closePanel();void proceed().catch(fail);}]],()=>{log('cancel');void stop();});
}

interface Progress {
  fase:'profilo'|'compilazione'|'controllo'|'selettore'|'download'|'consegna'|'consegnate'|'dettagli'|'riepilogo';
  dettagli?:Result;
  metodo?:string;
  fotoScaricate:number;
  fotoPassateAlModulo:number;
  formati:string[];
  menuAutomatico:boolean;
}
function initialProgress():Progress {
  return {fase:'profilo',fotoScaricate:0,fotoPassateAlModulo:0,formati:[],menuAutomatico:false};
}
let progress=initialProgress();
function formDetails() {
  const account=headerOwner();
  const draft=pending?.draft;
  const compare=draft && !progress.fotoPassateAlModulo && !['profilo','compilazione'].includes(progress.fase);
  return {...formReport(), accessoRichiesto:loggedOut(),
    profiloVisibile:!!account, profiloDiscordante:!!account && !!profile && account!==profile,
    verifica:identity, fotoAttese:draft?.photos.length||0,
    ...(draft ? {...progress,formati:[...progress.formati]} : {}),
    ...(!draft || progress.fotoPassateAlModulo ? {controlli:controlsReport()} : {}),
    ...(compare && draft ? compareForm(draft) : {})};
}

type Proof = 'attesa' | 'menu' | 'annuncio';
let identity:Proof='attesa';
let releaseIdentity:(()=>void)|undefined;

/** Keep proof scoped to this form operation. Closing a menu is not a logout.
 * A conflicting identity invalidates the proof, even if the menu closes again.
 */
async function verifyFormOwner(job:Job) {
  const controller=new AbortController();
  const validPage=()=>valid(job) && isNew(location.href);
  let conflict=false;
  let wake:(()=>void)|undefined;
  const inspectAccount=()=>{
    if(!validPage()) conflict=true;
    const account=headerOwner();
    if(account && account!==job.owner) conflict=true;
    if(conflict || account===job.owner) wake?.();
  };
  const observer=new MutationObserver(inspectAccount);
  observer.observe(document.documentElement,{subtree:true,childList:true,attributes:true,
    attributeFilter:['href','aria-expanded','aria-hidden','class','style','hidden']});
  const expiry=setTimeout(()=>{
    if (pending!==job) return;
    log('expiry');void stop();
    if(progress.fotoPassateAlModulo>0) {
      panel('Controlla il modulo','È terminato il tempo per il completamento automatico. Controlla le anteprime e i campi rimasti.\n\n'+draftAdvice(job));
      return;
    }
    panel('Tempo scaduto','Controlla i dati già presenti nel modulo. ReList non farà altri tentativi. L’annuncio originale resta attivo.');
  },Math.max(0,job.expires-Date.now()));
  releaseIdentity=()=>{
    clearTimeout(expiry);
    observer.disconnect();
    controller.abort();
    conflict=true;wake?.();
    identity='attesa';
  };
  if(!validPage()) throw Error('Verifica il profilo attivo.');
  if(headerOwner()===job.owner) identity='menu';
  else {
    panel('Controllo del profilo','Verifico che il tuo account possa modificare l’annuncio di partenza.',[],()=>{log('cancel');void stop();});
    // A verified, freshly fetched seller view can replace an absent header link.
    const waitForProof=new Promise<void>(resolve=>{
      let finished=false;
      const finish=()=>{
        if(finished) return;
        finished=true;clearTimeout(timer);wake=undefined;controller.abort();resolve();
      };
      const timer=setTimeout(finish,4200);
      wake=finish;
      void verifyFromItem(job.item,job.owner,controller.signal).then(ok=>{
        if(finished) return;
        if(ok && validPage()) identity='annuncio';
        finish();
      });
      inspectAccount();
    });
    await waitForProof;
    if(!conflict && validPage() && headerOwner()===job.owner) identity='menu';
    if (!conflict && validPage() && identity==='attesa') {
      const toggle=accountToggle();
      if(toggle) {
        progress.menuAutomatico=true;
        toggle.click();
        if(validPage() && headerOwner()===job.owner) identity='menu';
      }
    }
    if(!conflict && validPage() && identity==='attesa') {
      panel('Apri il menu del profilo',
        'Premi l’avatar di Vinted in alto a destra, senza selezionare una voce. Attendo il link al profilo per 60 secondi. Poi potrai chiudere il menu.',
        [],()=>{log('cancel');void stop();});
      await new Promise<void>(resolve=>{
        const finish=()=>{clearTimeout(timer);wake=undefined;resolve();};
        const timer=setTimeout(finish,60000);
        wake=()=>{
          if(!conflict && headerOwner()===job.owner) identity='menu';
          finish();
        };
        inspectAccount();
      });
    }
  }
  const check=()=>!conflict && identity!=='attesa' && validPage();
  if(!check()) throw Error(conflict?'Profilo diverso, sessione terminata o pagina cambiata. Nessun trasferimento.':
    'Non ho trovato il link al profilo. Torna all’armadio, premi Repost e apri il menu dell’avatar nella pagina Vendi.');
  return check;
}

function draftAdvice(job:Job) {
  const details=Object.entries(job.draft?.details||{}).map(([k,v])=>k+' · '+v).join('\n');
  return (details?details+'\n\n':'')+'Controlla categoria, condizioni, pacco e campi richiesti. L’originale è ancora attivo. Non pubblicare un duplicato.';
}

async function transferPhotos(job:Job,check:()=>boolean) {
  const draft=job.draft!;
  progress.fase='download';
  progress.fotoScaricate=0;
  progress.formati=[];
  const files:File[]=[];
  let bytes=0;
  for(let i=0;i<draft.photos.length;i++) {
    if(!check()) throw Error('Operazione scaduta o account cambiato.');
    panel('Preparazione foto',String(i+1)+' di '+draft.photos.length+' · '+draft.title,[],()=>{log('cancel');void stop();});
    const {type,data}=await request('photo',{nonce:job.nonce,index:i});
    if(!type || !data) throw Error('Foto incompleta.');
    if (!check()) throw Error('Sessione cambiata durante il recupero delle foto.');
    const raw=atob(data);
    bytes+=raw.length;
    if(bytes>32*1024*1024) throw Error('Le foto superano 32 MiB.');
    const u8=Uint8Array.from(raw,c=>c.charCodeAt(0));
    const ext=type==='image/jpeg'?'jpg':type.split('/')[1];
    files.push(new File([u8],String(i+1).padStart(2,'0')+'.'+ext,{type}));
    progress.fotoScaricate=files.length;log('photo',files.length);
    if(!progress.formati.includes(type)) progress.formati.push(type);
  }
  progress.fase='consegna';
  const method=deliverPhotos(draft,files,check);
  progress.fase='consegnate';
  progress.fotoPassateAlModulo=files.length;
  progress.metodo=method;log('delivered',files.length);
  // No metadata retry has a path back to the file input.
  if(pending!==job)return;
  await completeDetails(job,check);
}

function detailSummary(draft:Draft,results:Result,fallback:boolean) {
  const rows=order.map(k=>{
    const status=results[k], target=wanted(draft.details,k);
    if(k==='pacco' && fallback)return confirmed(status)?'✓ Pacco · Piccolo (predefinito, verifica la misura)':'• Pacco · verifica la misura selezionata';
    if(!target)return '• '+names[k]+' · verifica sul sito, dato originale non disponibile';
    if(confirmed(status))return '✓ '+names[k]+' · '+target;
    const hint=status==='diverso'?'valore diverso, controlla':status==='ambiguo'?'più opzioni':'da verificare';
    return '• '+names[k]+' · '+target+' ('+hint+')';
  });
  for(const [name,value] of Object.entries(draft.details)) {
    if(!order.some(k=>wanted({[name]:value},k)))rows.push('• '+name+' · '+value);
  }
  return rows.join('\n');
}

/** Scope interaction cancellation to the current document and job. Once the
 * seller takes over, retries remain manual until a fresh wardrobe intent. */
let releaseGuard:(()=>void)|undefined;
let manual=true;
function watchSeller(){
  releaseGuard?.();
  manual=document.visibilityState!=='visible';
  const interrupt=(e:Event)=>{
    if(e.isTrusted)manual=true;
  };
  const events=['pointerdown','keydown','paste','drop','visibilitychange','pagehide'];
  for(const name of events)window.addEventListener(name,interrupt,true);
  releaseGuard=()=>{
    for(const name of events)window.removeEventListener(name,interrupt,true);
    manual=true;releaseGuard=undefined;
  };
}

async function finish(job:Job,draft:Draft,check:()=>boolean){
  const guard=():Block|undefined=>{
    if(pending!==job || !full || job.mode!=='full' || !check())return 'sessione';
    if(manual || document.visibilityState!=='visible')return 'interazione';
    if(progress.fotoPassateAlModulo!==draft.photos.length)return 'foto';
  };
  const cancel=()=>{manual=true;};
  const edit=()=>{cancel();goToField('price');};
  const show=(title:string)=>panel(title,
    'Full Process · '+draft.price.replace('.',',')+' € · '+draft.photos.length+' foto. L’originale non viene rimosso.',
    [['Modifica prezzo',edit],['Annulla invio',cancel]],cancel);
  log('preflight');
  show('Verifico foto e pulsante Carica');
  let outcome:Block|'clicked';
  try {
    outcome=await publishOnce(draft,guard,
      async()=> (await request('publish',{nonce:job.nonce})).ok===true,
      seconds=>show('Carica tra '+seconds+' s'));
  } catch { outcome='sessione'; }
  if(outcome==='clicked') {
    log('clicked');
    if(pending===job) {
      void stop();
      if(isNew(location.href))panel('Carica premuto','Attendi la risposta di Vinted. Controlla eventuali richieste o errori sul sito. ReList non ripeterà il clic.');
    }
    return;
  }
  if(pending!==job)return;
  log('blocked',outcome);
  const reason:Record<Block,string>={
    foto:'Le anteprime non sono pronte o sono cambiate.',
    dettagli:'Non ho potuto confermare i quattro dettagli.',
    campi:'Titolo, descrizione o prezzo sono cambiati.',
    promozione:'È selezionata una promozione. Controlla i costi sul sito.',
    pulsante:'Non trovo un unico pulsante Carica attivo.',
    modulo:'Vinted sta elaborando il modulo o segnala un campo da correggere.',
    interazione:'Hai interagito con il modulo o cambiato scheda.',
    sessione:'Operazione scaduta, cambiata o già utilizzata.'
  };
  void stop();
  panel('Invio automatico fermato',reason[outcome]+' Puoi continuare a mano. Nessun altro tentativo automatico.');
}

async function completeDetails(job:Job,check:()=>boolean,conditionOnly=false) {
  // Keep the original snapshot unchanged. A fallback is not a seller attribute.
  const source=job.draft!;
  const fallback=smallFallback && !wanted(source.details,'pacco');
  const draft=fallback?{...source,details:{...source.details,Pacco:'Piccolo'}}:source;
  resumeChoices=undefined;
  progress.fase='dettagli';log(conditionOnly?'apply':'details');
  const condition=wanted(draft.details,'condizioni');
  panel(conditionOnly?'Applico le condizioni':'Completo i dettagli',conditionOnly?'Seleziono solo “'+condition+'”.':'Foto passate al modulo. Cerco categoria, condizioni, colore e misura del pacco. Puoi interrompere con ×.',
    [],()=>{log('cancel');void stop();});
  const ready=()=>{
    if(!check() || !progress.fotoPassateAlModulo)return false;
    const state=compareForm(draft);
    return state.titoloCoincide && state.descrizioneCoincide && state.statoPrezzo==='ok';
  };
  let result:Result;
  try { result=await fillChoices(draft.details,ready,conditionOnly); }
  catch {
    // Metadata controls vary. Do not turn a layout change into a second upload.
    result={categoria:'da_controllare',condizioni:'da_controllare',colore:'da_controllare',pacco:'da_controllare'};
  }
  if(pending!==job)return;
  progress.fase='riepilogo';progress.dettagli=result;
  const verification=detailReport(draft.details);
  if(verification.tentativoCondizioni.clicRiga)log('row');
  if(fallback && confirmed(result.pacco))log('fallback');
  for(const key of order)log(key,result[key]);
  const n=order.filter(k=>confirmed(result[k])).length;
  const stable=ready();
  if(full && job.mode==='full' && !conditionOnly && stable && !manual &&
    order.every(k=>wanted(draft.details,k) && (confirmed(result[k]) || k==='pacco'))) {
    await finish(job,draft,check);
    return;
  }
  // Corrections and explicit retries must never implicitly re-arm a submission.
  manual=true;
  log('review');
  const retry=stable && order.some(k=>wanted(draft.details,k) && !confirmed(result[k]) && result[k]!=='non_supportato');
  const specific=canApplyCondition(condition) && !confirmed(result.condizioni);
  const deadline=new Date(job.expires).toLocaleTimeString('it-IT');
  const next=specific
    ? '“Applica '+condition+'” sostituisce solo le condizioni. Se necessario, apri prima il menu Condizioni.'
    : confirmed(result.categoria)?'Verifica i dettagli rimasti.':'Controlla prima la categoria.';
  const summary=progress.fotoPassateAlModulo+' foto trasferite. Verifica anteprime e copertina.\n\n'+
    detailSummary(draft,result,fallback)+'\n\n'+
    (retry?next+' Puoi riprovare fino alle '+deadline+' senza reinviare le foto.\n\n':'')+
    'L’originale resta attivo. Evita duplicati. Il clic su Carica è manuale.';
  const actions:[string,()=>void][]=[];
  if(retry) {
    const again=(single=false)=>{
      if(resumeChoices!==again || pending!==job || (single && !specific))return;
      resumeChoices=undefined;
      void completeDetails(job,check,single).catch(err=>{if(pending===job)fail(err);});
    };
    resumeChoices=again;
    if(specific)actions.push(['Applica '+condition,()=>again(true)]);
    actions.push(['Ricontrolla dettagli',()=>again(false)]);
  } else {
    void stop();
  }
  // Jump only after all choices have settled. The seller keeps control of Vendi.
  const navigate=(target:'price'|'upload')=>{
    if(!isNew(location.href) || !goToField(target))return;
    if(retry && pending===job)void stop();
    closePanel();
    log(target==='price'?'priceEdit':'finalView');
  };
  if(getFields().price)actions.push(['Modifica prezzo',()=>navigate('price')]);
  const final=uploadButton();
  if(final)actions.push(['Vai a Carica',()=>navigate('upload')]);

  panel(n===order.length?'Controlla la bozza · 4 su 4':'Dettagli verificati · '+n+' su 4',summary,actions,
    retry?()=>{log('cancel');void stop();}:undefined);
}

async function populate(job:Job) {
  const draft=job.draft;
  if (!draft || !valid(job) || !isNew(location.href)) throw Error('Bozza non disponibile.');
  progress=initialProgress();log('form');
  panel('Apertura del modulo','Attendo i campi di vendita e verifico il profilo.',[],()=>{log('cancel');void stop();});
  await until(()=>{
    const fields=getFields();
    return fields.title && fields.description && fields.price ? true : undefined;
  },8000);
  if(pending!==job) return;
  const check=await verifyFormOwner(job);log('profile',identity);
  if(job.mode==='full')watchSeller();
  assertEmpty(getFields());
  await request('fill',{nonce:job.nonce});
  progress.fase='compilazione';
  panel('Compilazione','Inserisco titolo, descrizione e prezzo.',[],()=>{log('cancel');void stop();});
  await fillText(draft,check);
  if(pending!==job) return;
  const available=()=>photoRoute(getFields(),draft.photos.length) || undefined;
  let sending=false;
  let waited=false;

  // A local formatting problem must not destroy the authorised handoff. Keep the
  // same job until correction, cancellation or expiry. Never re-send a file event.
  function review():boolean {
    if(!check()) throw Error('Verifica del profilo scaduta o account cambiato. Nessuna foto inviata.');
    progress.fase='controllo';
    const state=compareForm(draft!);
    if(!state.blocchi.length) return true;
    for(const field of state.blocchi)log('correction',field);
    const message=mismatchMessage(draft!,state);
    const heading=state.fotoPresenti?'Foto già presenti':
      state.statoPrezzo!=='ok'?'Controlla il prezzo':'Controlla il testo';
    manual=true;resumeReview=retry;
    panel(heading,message+'\n\nDopo la correzione puoi continuare qui entro due minuti dall’apertura del modulo.',
      [['Ricontrolla e carica foto',retry]],()=>{log('cancel');void stop();});
    return false;
  }
  function retry() {
    log('retry');
    void continueTransfer().catch(error=>{ if(pending===job) fail(error); });
  }
  async function continueTransfer() {
    if(sending || pending!==job) return;
    sending=true;
    resumeReview=undefined;
    if (!review()) { sending=false; return; }
    progress.fase='selettore';
    if(!available() && !waited) {
      waited=true;
      panel('Testo e prezzo compilati','Cerco il selettore per '+draft!.photos.length+' foto. Non premere Pubblica.',
        [],()=>{log('cancel');void stop();});
      await until(()=>!check() ? 'stop' : available(),5000);
    }
    if(pending!==job) return;
    if(!review()) { sending=false; return; }
    if(!available()) {
      progress.fase='selettore';
      sending=false;
      manual=true;resumeReview=retry;
      log('picker');panel('Mancano le foto',
        'Premi “Aggiungi foto” su Vinted, chiudi la finestra senza scegliere nulla e premi “Riprova foto”. In alternativa aggiungi le foto a mano.\n\n'+draftAdvice(job),
        [['Riprova foto',retry]],()=>{log('cancel');void stop();});
      return;
    }
    log('text','ok');
    try { await transferPhotos(job,check); }
    catch(error) {
      if(pending!==job) return;
      // The final identity and field guard runs before the delivery event.
      // Let the user correct a changed amount without reloading the page.
      if(check() && progress.fotoPassateAlModulo===0 && compareForm(draft!).blocchi.length && !review()) {
        sending=false; return;
      }
      await stop();
      log('photoError',progress.fase);
      const reason=error instanceof Error?error.message:'Trasferimento non completato.';
      panel('Controlla le foto',reason+'\nTitolo, descrizione e prezzo sono già stati compilati. Controlla le anteprime prima di aggiungere foto a mano.\n\n'+draftAdvice(job));
    }
  }
  await continueTransfer();
}

async function init() {
  const rev=++revision;
  const state=await chrome.storage.local.get(['profile','preferences','liveMode','autoDraft']);
  if(rev!==revision) return;
  full=state.liveMode==='full';smallFallback=state.preferences?.smallFallback!==false;
  profile=state.profile||'';live=full || state.liveMode==='repost';enabled=live && state.preferences?.enabled!==false;
  queue();
  if(!enabled) return;
  if(memberId(location.href))log('wardrobe');
  const {job}=await request('resume');
  if (job && rev===revision) {
    pending=job;busy=true;
    if(job.phase==='inspect') await inspect(job);
    else if(job.phase==='draft') {
      try { await populate(job); }
      catch(error) { if(pending===job) fail(error); }
    }
  }
}
let path=location.pathname;
function changePage() {
  if(location.pathname!==path) {
    path=location.pathname;revision++;closePanel();void stop();
  }
  if(memberId(location.href) || controls.size) queue();
}
const watch=new MutationObserver(changePage);
watch.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['data-testid','href','aria-selected']});
window.addEventListener('popstate',changePage);
window.addEventListener('pageshow',e=>{if(e.persisted){releaseGuard?.();releaseIdentity?.();releaseIdentity=undefined;resumeReview=undefined;resumeChoices=undefined;pending=undefined;busy=false;closePanel();void init().catch(fail);}});
(window as Window & {navigation?:EventTarget}).navigation?.addEventListener('currententrychange',changePage);
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area!=='local') return;
  if(changes.profile) profile=changes.profile.newValue||'';
  if(changes.liveMode) {
    full=changes.liveMode.newValue==='full';
    live=full || changes.liveMode.newValue==='repost';
  }
  if(changes.preferences) {
    enabled=live && changes.preferences.newValue?.enabled!==false;
    smallFallback=changes.preferences.newValue?.smallFallback!==false;
  }
  if(changes.preferences || changes.autoDraft || changes.liveMode || changes.profile?.oldValue) {
    revision++; closePanel();void stop();
  }
  queue();
});
chrome.runtime.onMessage.addListener((m,sender,send)=>{
  if(sender.id!==chrome.runtime.id || sender.url!==chrome.runtime.getURL('popup.html')) return false;
  const member=memberId(location.href),id=itemId(location.href);
  const item=id?inspectItem(id,profile):undefined;
  const bindable=!!member && !loggedOut() && !document.querySelector('[data-testid="profile-info-follow-button"],[data-testid="profile-info-unfollow-button"]') &&
    (!headerOwner() || headerOwner()===member) && (!!sellLink() || ownsWardrobe(member,profile));
  if(m.kind==='run' && (m.target==='full')===full && item?.own && !busy) void begin(id,item.draft.owner);
  const canReview=!!resumeReview && !!pending && busy && isNew(location.href) &&
    valid(pending) && pending.phase==='draft' && !progress.fotoPassateAlModulo;
  if(m.kind==='review' && canReview) resumeReview?.();
  const canComplete=!!resumeChoices && !!pending && busy && isNew(location.href) &&
    valid(pending) && progress.fotoPassateAlModulo>0;
  const condition=canComplete && pending?.draft ? wanted(pending.draft.details,'condizioni'):'';
  const conditionAction=canApplyCondition(condition) && progress.dettagli && !confirmed(progress.dettagli.condizioni)?condition:'';
  if(m.kind==='condition' && conditionAction && m.target===conditionAction)resumeChoices?.(true);
  if(m.kind==='complete' && canComplete)resumeChoices?.();
  send({member,bindable,conditionAction,busy,report:report(),eligible:!!item?.own&&!busy,canReview,canComplete,loggedOut:loggedOut()});
  return false;
});
void init().catch(fail);
