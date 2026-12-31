import { element } from '../components/dom';
import { format, plain, parseCommand, capacity, level } from '../live/log';
import type { Journal } from '../live/log';

const field=(id:string)=>element('#'+id,HTMLInputElement);
const button=(id:string)=>element('#'+id,HTMLButtonElement);
const get=(id:string)=>element('#'+id,HTMLElement);
const text=(id:string,s:string)=>{get(id).textContent=s;};
const status=(s:string)=>text('status',s);
const small=field('small'), ask=field('confirm');
const modes=element('#mode',HTMLFieldSetElement);
const picks=Array.from(document.querySelectorAll<HTMLInputElement>('input[name=mode]'));
const wide=location.hash==='#terminal';
let tabId:number|undefined,mode='pause',lastMode='repost';
let eligible=false, busy=false;
const version=chrome.runtime.getManifest().version;
text('version','RELIST v'+version);
function controls() {
  const repost=mode==='repost'||mode==='full', paused=mode==='pause';
  for(const p of picks)p.checked=p.value===mode;
  small.disabled=!repost;ask.disabled=mode!=='repost';
  button('run').hidden=!eligible || paused;
  text('run',mode==='full'?'Repost · automatico':'Repost');
  text('hint',paused?'I pulsanti sono nascosti. Scegli una modalità per riattivarli.':
    mode==='full'?'Carica automatico dopo 3 secondi. Per modificare la bozza scegli Repost.':
    'Controlla o modifica la bozza in Vendi. Premi tu Carica.');
  text('connection',paused?'IN PAUSA':busy?'IN CORSO':'ATTIVA');
}
async function tabMessage(kind:string,target?:string) {
  if(tabId===undefined)throw Error();
  return await chrome.tabs.sendMessage(tabId,{kind,target});
}
async function start(){
  const cfg=await chrome.storage.local.get(['preferences','liveMode','autoDraft','profile']);
  // A legacy autoDraft preference never authorizes a real publication.
  lastMode=cfg.liveMode==='full'?'full':'repost';
  mode=cfg.preferences?.enabled===false || !['repost','full'].includes(cfg.liveMode)?'pause':lastMode;
  small.checked=cfg.preferences?.smallFallback!==false;
  ask.checked=cfg.preferences?.confirmRepost!==false;
  const linked=/^\d+$/.test(cfg.profile||'');
  text('profile',linked?'Profilo collegato':'Collega il tuo profilo');
  button('reset').hidden=!linked;
  const link=element('#armadio',HTMLAnchorElement);
  if(linked) {
    link.href='https://www.vinted.it/member/'+cfg.profile;
    link.textContent='Apri il mio armadio';
  }
  modes.disabled=false;controls();
  tabId=(await chrome.tabs.query({currentWindow:true,active:true}))[0]?.id;
  try{
    const page=await tabMessage('info');
    const r=page.report;
    eligible=page.eligible;busy=page.busy;
    controls();
    const bind=!!page.bindable&&!linked;
    text('page',page.loggedOut?'Offline':r.pagina==='altra'?'Vinted':r.pagina);
    status(page.loggedOut?'Accedi a Vinted Italia.':r.pagina==='armadio'?
      (bind?'Conferma questo armadio.':!r.proprioArmadio?'Apri il tuo armadio.':r.schede+' annunci rilevati'):
      r.pagina==='vendi'?(busy?'Compilazione in corso.':'Controlla le anteprime.'):
      eligible?'Articolo di tua proprietà.':linked?'Apri il tuo armadio.':'Apri il tuo profilo su Vinted.');
    button('bind').hidden=!bind;
    button('bind').onclick=async()=>{
      try{
        const now=await tabMessage('info');
        if(!now.bindable || now.member!==page.member || !/^\d+$/.test(page.member))throw Error();
        if(!confirm('Confermi che il profilo '+page.member+' è il tuo armadio?'))return;
        await chrome.storage.local.set({profile:page.member});location.reload();
      }catch{status('Riapri il tuo profilo e riprova.');}
    };
    button('review').hidden=!page.canReview;
    button('complete').hidden=!page.canComplete;
    if(page.conditionAction){
      button('condition').hidden=false;
      text('condition','Applica '+page.conditionAction);
      button('condition').onclick=()=>void send('condition',page.conditionAction);
    }
    link.hidden=!!(bind||eligible||busy||page.canReview||page.canComplete);
  }catch{
    text('page','Locale');
    status(linked?'Apri o aggiorna la scheda Vinted.':'Apri Vinted e vai al tuo profilo.');
  }
}
async function send(kind:string,target?:string){
  button(kind).disabled=true;
  try{await tabMessage(kind,target);window.close();}
  catch{button(kind).disabled=false;status('Ricarica la scheda Vinted e riprova.');}
}
button('run').onclick=()=>void send('run',mode);
for(const kind of ['review','complete'])button(kind).onclick=()=>void send(kind);
async function save(){
  const requested=picks.find(p=>p.checked)?.value||'pause';
  const notice=requested==='full'
    ?'Full Process può pubblicare davvero. Ogni clic su Repost attiva Ripubblica oppure preme Carica dopo 3 secondi. L’originale non viene rimosso. Vinted consente un solo annuncio per articolo. Controlla la misura del pacco nelle impostazioni. Attivare?'
    :'Repost può attivare un comando reale di Vinted. Attivare?';
  if((requested==='repost'||requested==='full') && mode!==requested && !confirm(notice)){
    controls();return;
  }
  if(requested!=='pause')lastMode=requested;
  mode=requested;controls();
  try{
    await chrome.storage.local.set({preferences:{enabled:mode!=='pause',confirmRepost:ask.checked,smallFallback:small.checked},
      liveMode:lastMode});
    if(busy)location.reload();
  }catch{status('Salvataggio non riuscito. Riapri ReList.');}
}
modes.onchange=()=>void save();
small.onchange=()=>void save();
ask.onchange=()=>void save();
button('reset').onclick=async()=>{
  if(!confirm('Scollegare il profilo, interrompere le operazioni e cancellare i log?'))return;
  await chrome.storage.local.remove(['profile','liveMode','autoDraft','preferences']);
  await chrome.storage.session.remove(['job','journal','view']);
  location.reload();
};
get('settings').addEventListener('toggle',()=>{
  if(element('#settings',HTMLDetailsElement).open)get('settings').scrollIntoView({block:'end'});
});

// Session console. Never pass a command to the page, a shell, or an evaluator.
const stream=get('stream'),cmd=field('cmd'),logging=field('logging');
let journal:Journal={enabled:false,events:[]};
let filter='live',limit=10;
function show(dark:boolean) {
  document.body.classList.toggle('dark',dark);
  document.body.classList.toggle('wide',wide);
  get('terminal').hidden=!dark;get('home').hidden=dark;
  button('dashboard').setAttribute('aria-pressed',String(!dark));
  button('console').setAttribute('aria-pressed',String(dark));
  if(!wide)void chrome.storage.session.set({view:dark?'console':'home'});
  if(dark){render(true);cmd.focus();}
}
button('dashboard').onclick=()=>show(false);
button('console').onclick=()=>show(true);
button('expand').onclick=()=>void chrome.tabs.create({url:chrome.runtime.getURL('popup.html#terminal')});
function visibleEntries(){
  if(filter==='tail')return journal.events.slice(-limit);
  if(filter==='errors')return journal.events.filter(e=>['WARN','ERR'].includes(level(e)));
  return journal.events;
}
function render(force=false){
  const atBottom=stream.scrollHeight-stream.scrollTop-stream.clientHeight<24;
  const pos=stream.scrollTop;
  logging.checked=journal.enabled;
  text('powerLabel',journal.enabled?'ON':'OFF');
  text('count',journal.events.length+'/'+capacity);
  get('rec').hidden=!journal.enabled;
  text('terminalTitle',filter==='errors'?'WARN + ERR':filter==='tail'?'TAIL '+limit:'LOG MODE');
  const data=visibleEntries();
  button('copy').disabled=button('save').disabled=!data.length;
  button('clear').disabled=!journal.events.length;
  stream.textContent='';
  const note=(s:string)=>{
    const line=document.createElement('div');line.className='note';line.textContent=s;stream.append(line);
  };
  if(filter==='help'){
    note('Comandi locali\non / off   attiva o spegni e svuota\nstatus     stato del registro\nlive       mostra tutti gli eventi\ntail 10    ultimi 10 eventi\nerrors     avvisi ed errori\ncopy       copia la vista\nexport     salva la vista in TXT\nclear      cancella il registro\nhelp       elenco comandi');
  } else if(!journal.enabled){
    note('> Registro disattivato\\n\\nAttiva LOG MODE per seguire Repost.\\nGli eventi restano in questa sessione.\\nDisattivando il registro li cancelli.\\n\\nDigita help per i comandi.'.replace(/\\n/g,'\n'));
  } else if(!data.length)note(filter==='errors'?'Nessun avviso o errore.':'In attesa di eventi…');
  else for(const event of data){
    const row=document.createElement('div'),time=document.createElement('time'),tag=document.createElement('b');
    const f=format(event);
    row.className=f.tag.toLowerCase();time.textContent=f.time;tag.textContent=' ['+f.tag+'] ';
    row.append(time,tag,f.line);stream.append(row);
  }
  stream.scrollTop=atBottom||force?stream.scrollHeight:pos;
}
async function operate(op:string){
  const response=await chrome.runtime.sendMessage({kind:'journal',op});
  if(!response?.ok)throw Error();
  journal=(await chrome.storage.session.get('journal')).journal||{enabled:false,events:[]};
  filter='live';render(true);
  text('notice',op==='clear'?'Registro svuotato.':op==='on'?'In ascolto · Solo eventi locali':'Registro spento e svuotato.');
}
async function execute(raw:string){
  const arg=parseCommand(raw);
  const action=arg.cmd;
  const output=plain(visibleEntries());
  try{
    if(['on','off','clear'].includes(action))return await operate(action);
    if(['help','errors','live','tail'].includes(action)){
      filter=action;limit=arg.limit||10;render(true);text('notice','Solo sessione · '+visibleEntries().length+' eventi');return;
    }
    if(action==='status'){text('notice',(journal.enabled?'ON':'OFF')+' · '+journal.events.length+' eventi · v'+version);return;}
    if(action==='copy'||action==='export'){
      if(!output){text('notice','Nessun evento da esportare.');return;}
      if(action==='copy'){await navigator.clipboard.writeText(output);text('notice','Log copiato.');return;}
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([output+'\n'],{type:'text/plain;charset=utf-8'}));
      a.download='relist-'+new Date().toISOString().replace(/\D/g,'').slice(0,14)+'.txt';
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
      text('notice','Esportazione TXT avviata.');return;
    }
    text('notice','Comando sconosciuto. Digita help.');
  }catch{logging.checked=journal.enabled;text('notice','Operazione non riuscita. Riprova.');}
}
logging.onchange=()=>void execute(logging.checked?'on':'off');
for(const [id,op] of [['copy','copy'],['save','export'],['clear','clear']])button(id).onclick=()=>void execute(op);
element('#command',HTMLFormElement).onsubmit=e=>{
  e.preventDefault();const input=cmd.value;cmd.value='';void execute(input);
};
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='session' && changes.journal){
    journal=changes.journal.newValue||{enabled:false,events:[]};render();
  }
});
void chrome.storage.session.get(['view','journal']).then(data=>{
  if(data.journal)journal=data.journal;
  logging.disabled=false;render();show(wide||data.view==='console');
}).catch(()=>text('notice','Registro non disponibile.'));
if(!wide)void start().catch(()=>status('Impossibile leggere le preferenze.'));
