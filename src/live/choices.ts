import { visible } from './dom';
import { getFields } from './form';
import { order, names, clean, wanted, splitCategory, sameChoice, captions, fieldHint, namedField, sizeLabel } from './details';
import type { Field } from './details';
import type { Draft } from './domain';

type State='ok'|'gia_presente'|'diverso'|'senza_origine'|'non_supportato'|'assente'|'ambiguo'|
  'menu_assente'|'opzione_assente'|'non_confermato'|'interrotto'|'attende_categoria'|'da_controllare';
export type Result=Record<Field,State>;
type Guard=()=>boolean;
const excluded='header,nav,footer,[role=search],[data-testid*="search-bar"],[hidden],[inert],[aria-hidden=true],[aria-disabled=true],a[href]';
const selector='select,input:not([type]),input[type=text],button,[role=combobox],[role=button],[aria-haspopup=listbox]';
const toggles='input[type=radio],[role=radio],button[aria-pressed]';
const nativeChoice='input[type=checkbox],input[type=radio],[role=radio],[role=checkbox]';
const delay=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));

function permitted(el:HTMLElement) {
  if(el.closest(excluded) || el.matches(':disabled'))return false;
  const button=el.closest('button');
  const action=[el.id,el.dataset.testid,el.getAttribute('name'),el.getAttribute('aria-label')].join(' ');
  if(/(?:^|[-_ ])(?:cancel|submit|publish|boost|buy|delete|reset|clear|remove|checkout|payment|promote|elimina|pubblica|paga|cancella|rimuovi)(?:$|[-_ ])/i.test(action))return false;
  if(button && button.type!=='button' && (button.form || button.hasAttribute('form') || button.hasAttribute('type')))return false;
  return !el.closest('input[type=submit],input[type=image],input[type=reset]');
}
function shown(el:HTMLElement) {
  return visible(el) || (el instanceof HTMLInputElement &&
    Array.from(el.labels||[]).some(l=>visible(l) && !l.closest(excluded)));
}
function selected(el:HTMLElement) {
  return (el instanceof HTMLInputElement && el.checked) ||
    el.matches('[aria-checked=true],[aria-selected=true],[aria-pressed=true]');
}
function uniqueInner(list:HTMLElement[]) {
  return list.filter(a=>!list.some(b=>a!==b && a.contains(b)));
}
type Widget={kind:'assente'|'ambiguo'|'scelta'|'menu'|'radio';els:HTMLElement[]};

function primaryEditor(k:'categoria'|'condizioni',el:HTMLElement) {
  if(!el.matches('select,input,[role=combobox],[aria-haspopup=listbox]'))return false;
  const pattern=k==='categoria'?/^(?:catalog(?:ue)?|category|categoria)$/:/^(?:status|condition|condizioni)$/;
  const hints=[el.id,el.getAttribute('name'),el.dataset.testid,el.getAttribute('aria-label')];
  return hints.some(h=>pattern.test(clean(h||'').replace(/_+/g,'-')
    .replace(/^(?:item-upload-|item-)/,'').replace(/(?:-id|-select-dropdown-input|-dropdown-input|--?input)$/,'')));
}

/** Re-discover each control after each dependent change. Never rely on DOM order. */
function widget(k:Field):Widget {
  const title=getFields().title;
  if(!title)return {kind:'assente',els:[]};
  const scope=title.form||title.closest('main')||document.body;
  const relevant=(el:HTMLElement)=>permitted(el) && namedField(k,el) && shown(el) &&
    !el.closest('[role=listbox],[role=option],[role=menu]') &&
    (!('form' in el) || !el.form || el.form===title.form);
  if(k==='pacco') {
    const radios=uniqueInner(Array.from(scope.querySelectorAll<HTMLElement>(toggles)).filter(relevant));
    if(radios.length)return {kind:'radio',els:radios};
  }
  const matches=uniqueInner(Array.from(scope.querySelectorAll<HTMLElement>(selector))
    .filter(el=>relevant(el) && !el.matches('[role=radio],[aria-pressed],'+nativeChoice) &&
      !el.closest('[data-testid*="dropdown-row"],[data-testid*="dropdown-content"]') &&
      (el instanceof HTMLSelectElement || el instanceof HTMLInputElement ||
       el.hasAttribute('aria-haspopup') || el.matches('[role=combobox]') || fieldHint(k,el))));
  // The category can acquire suggestions, search and attribute controls
  // after selection. Prefer exact identifiers over inherited catalog-* hints.
  if((k==='categoria'||k==='condizioni') && matches.length>1) {
    const primary=matches.filter(el=>primaryEditor(k,el));
    if(primary.length===1)return {kind:primary[0] instanceof HTMLSelectElement?'scelta':'menu',els:primary};
  }
  if(matches.length!==1)return {kind:matches.length?'ambiguo':'assente',els:matches};
  return {kind:matches[0] instanceof HTMLSelectElement?'scelta':'menu',els:matches};
}
export function controlsReport() {
  return Object.fromEntries(order.map(k=>[k,widget(k).kind]));
}
function placeholder(s:string,k:Field) {
  const v=clean(s);
  return !v || v===clean(names[k]) || /^(?:scegli|seleziona|select|choose)(?: |$)/.test(v);
}
function current(w:Widget,k:Field):string {
  const el=w.els[0];
  if(!el)return '';
  if(w.kind==='radio') {
    const checked=w.els.filter(selected);
    return checked.length===0?'':checked.length===1 ? sizeLabel(captions(checked[0]))||'?' : '?';
  }
  if(el instanceof HTMLSelectElement) {
    return Array.from(el.selectedOptions).filter(o=>o.value && !o.disabled)
      .map(o=>o.label).filter(t=>!placeholder(t,k)).join(', ');
  }
  const val=el instanceof HTMLInputElement ? el.value :
    el.getAttribute('aria-valuetext') || el.innerText.split('\n').filter(t=>!placeholder(t,k)).join(' ');
  return placeholder(val,k)?'':val.trim();
}
// Re-read the visible size cell after Vinted replaces its radio. The input
// can be transparent or disabled after selection. Never use a badge or number
// as evidence of the size, and never click this read-only fallback.
export function parcelSelection():string {
  const title=getFields().title;
  if(!title)return '';
  const scope=title.form||title.closest('main')||document.body;
  const cells=Array.from(scope.querySelectorAll<HTMLElement>('[data-testid$="-package-size--cell"]'))
    .filter(cell=>visible(cell) && !cell.closest('header,nav,[role=dialog]'));
  if(!cells.length)return '';
  const chosen=cells.filter(cell=>cell.matches('[aria-checked=true]') ||
    !!cell.querySelector('input[type=radio]:checked,[role=radio][aria-checked=true]'));
  if(!chosen.length)return '';
  if(chosen.length!==1)return '?';
  const heading=chosen[0].querySelector('[data-testid$="--title"]');
  if(!heading)return '?';
  const labels=[heading.textContent||'',...Array.from(heading.querySelectorAll('span,strong,b,[class*="Text__title"]'))
    .filter(el=>!el.closest('[data-testid*="badge"]')).map(el=>el.textContent||'')];
  return sizeLabel(labels)||'?';
}

export function readback(k:Field,target:string):State {
  if(k==='pacco'){
    const actual=parcelSelection();
    if(actual)return sameChoice(k,actual,target)?'ok':'diverso';
  }
  const found=widget(k);
  // Duplicate visible editors may only be read, never chosen arbitrarily.
  if(k==='categoria' && found.kind==='ambiguo') {
    const editors=found.els.filter(el=>el.matches('input,select,[role=combobox]'));
    const values=editors.map(el=>current({kind:'menu',els:[el]},k)).filter(Boolean);
    if(values.length && values.every(value=>sameChoice(k,value,target)))return 'ok';
  }
  if(found.kind==='assente'||found.kind==='ambiguo')return found.kind;
  const val=current(found,k);
  return val ? sameChoice(k,val,target)?'ok':'diverso' : 'non_confermato';
}

function nativeSelect(el:HTMLSelectElement,k:Field,target:string,guard:Guard):State|undefined {
  const opts=Array.from(el.options).filter(o=>o.value && !o.matches(':disabled') && !o.hidden && sameChoice(k,o.label,target));
  if(opts.length!==1)return opts.length?'ambiguo':'opzione_assente';
  if(!guard() || !el.isConnected)return 'interrotto';
  const setter=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'selectedIndex')?.set;
  if(!setter)return 'non_supportato';
  setter.call(el,opts[0].index);
  el.dispatchEvent(new Event('input',{bubbles:true}));
  if(guard() && el.isConnected)el.dispatchEvent(new Event('change',{bubbles:true}));
}

/** Prefer the actual ARIA relation. Otherwise bind only to a newly visible,
 * unambiguous dropdown, never to the page or a pre-existing dialog. */
const surfaces='[role=radiogroup],[role=listbox],[role=menu],[role=dialog],[data-testid*="dropdown-content"],[data-testid*="dropdown-list"],[data-testid*="select-list"],[data-testid*="select-modal"],[data-testid*="condition-options"],[data-testid*="status-options"],[class*="Dropdown__content"],[class*="Dropdown__menu"]';
function menus() {
  return Array.from(document.querySelectorAll<HTMLElement>(surfaces)).filter(el=>visible(el) && permitted(el));
}
function menuFor(el:HTMLElement, k:Field, before:Set<HTMLElement>) {
  const ids=(el.getAttribute('aria-controls')||el.getAttribute('aria-owns')||'').trim().split(/\s+/);
  const controlled=ids.map(id=>id?document.getElementById(id):null).filter((n):n is HTMLElement=>
    !!n && !before.has(n) && !n.contains(el) && visible(n) && permitted(n) &&
    !n.matches('body,main,form') && !n.querySelector('form,input#price,input#title'));
  if(controlled.length)return controlled.length===1?controlled[0]:undefined;
  const added=menus().filter(n=>!before.has(n) && !n.contains(el) && !n.querySelector('form,input#price,input#title'));
  const named=added.filter(n=>fieldHint(k,n) || (k==='condizioni' &&
    !!n.querySelector('[data-testid*="condition-select-dropdown-row"],[data-testid*="status-select-dropdown-row"]')));
  const options=uniqueInner(named.length?named:added.filter(n=>n.getAttribute('role')!=='dialog'));
  return options.length===1?options[0]:undefined;
}

const rows='[role=option],[role=menuitem],[role=button],button,'+nativeChoice+
  ',[data-testid*="dropdown-row"],[data-testid*="select-option"],[class*="Cell__clickable"]';
function candidates(root:HTMLElement) {
  const enabled=Array.from(root.querySelectorAll<HTMLElement>(rows)).filter(el=>
    permitted(el) && shown(el) && !el.querySelector('a[href],button[type=submit],input[type=submit]'));
  return uniqueInner(enabled);
}
function matchOption(root:HTMLElement,k:Field,target:string) {
  return candidates(root).filter(el=>{
    const labels=captions(el);
    const paths=k==='categoria'?labels.filter(c=>splitCategory(c).length>1):[];
    return (paths.length?paths:labels).some(c=>sameChoice(k,c,target));
  });
}
function press(el:HTMLElement,guard:Guard) {
  if(!guard() || !el.isConnected || !shown(el) || !permitted(el))return false;
  el.click();
  return true;
}
async function waitFor<T>(read:()=>T|undefined,guard:Guard,ms=850) {
  const end=Date.now()+ms;
  do {
    if(!guard())return;
    const value=read();
    if(value!==undefined)return value;
    await delay(65);
  }while(Date.now()<end);
}

/** Some pages render titles and descriptions beside unlabelled radio inputs,
 * without a listbox or aria-controls. Require multiple known Italian condition
 * titles within one compact group, with exactly one radio per option.
 * Never match descriptive text, position, numeric IDs or a global button. */
const conditionTitles=new Set(['nuovo con cartellino','nuovo senza cartellino','ottime','buone','discrete']);
const radioSelector='input[type=radio],[role=radio]';
type ConditionRow={node:HTMLElement;radio:HTMLElement;title:string};
/** The Vendi single-choice picker renders a clickable role=radio row
 * containing an aria-hidden input. Count the outer row once. Its title
 * is identified relative to the row, not by a fixed condition number. */
const conditionTrigger='input[data-testid="category-condition-single-list-input"]';
const conditionContent='[data-testid="category-condition-single-list-content"]';
type MenuTrace={
  fase:string; righe:number; corrispondenze:number; clicRiga:boolean; arresto:string;
};
function freshTrace():MenuTrace {
  return {fase:'non_avviata',righe:0,corrispondenze:0,clicRiga:false,arresto:''};
}
let menuTrace=freshTrace();

function singleList(el:HTMLElement) {
  if(!el.matches(conditionTrigger) || !el.isConnected || !el.parentElement)return [];
  const panels=Array.from(el.parentElement.querySelectorAll<HTMLElement>(conditionContent))
    .filter(p=>p.parentElement===el.parentElement && visible(p) && permitted(p));
  if(panels.length!==1)return [];
  const groups=panels[0].querySelectorAll<HTMLElement>('[role="group"][aria-label="Condizioni"]');
  if(groups.length!==1)return [];
  const rows:ConditionRow[]=[];
  for(const row of groups[0].querySelectorAll<HTMLElement>('[role="radio"][data-testid^="condition-"]')) {
    if(!visible(row) || !permitted(row) || row.closest(conditionContent)!==panels[0] ||
      row.querySelector('a[href],button,input[type=submit],input[type=image],form'))continue;
    const id=row.dataset.testid||'';
    if(!/^condition-\d+$/.test(id))continue;
    const labels=row.querySelectorAll<HTMLElement>('[data-testid="'+id+'--title"]');
    if(labels.length!==1 || !visible(labels[0]))continue;
    const title=clean(labels[0].innerText);
    if(conditionTitles.has(title))rows.push({node:row,radio:row,title});
  }
  return rows;
}

/** One opening, one matching row click at most. Do not send Escape or
 * click the trigger again while the site is committing the selection. */
async function chooseSingleList(el:HTMLElement,target:string,guard:Guard,replace:boolean):Promise<State|undefined> {
  const trace=menuTrace;
  const read=()=>{
    const trigger=el.isConnected?el:widget('condizioni').els[0];
    if(!trigger?.matches(conditionTrigger))return;
    const list=singleList(trigger);
    const matches=list.filter(r=>r.title===clean(target));
    trace.righe=Math.max(trace.righe,list.length);
    trace.corrispondenze=Math.max(trace.corrispondenze,matches.length);
    if(!matches.length)return;
    return {list,matches};
  };
  trace.fase='apertura';
  const open=el.parentElement?.querySelector<HTMLElement>(conditionContent);
  if(!(open && visible(open)) && el.getAttribute('aria-expanded')!=='true') {
    if(!press(el,guard))return 'interrotto';
  }
  trace.fase='ricerca_riga';
  const hit=await waitFor(read,guard,2500);
  if(!guard())return 'interrotto';
  if(!hit)return trace.righe?'opzione_assente':'menu_assente';
  if(hit.matches.length!==1)return 'ambiguo';
  // Re-resolve the exact row after the await in case React replaced it.
  const currentList=read();
  if(!currentList || currentList.matches.length!==1)return 'da_controllare';
  const row=currentList.matches[0].node;
  if(selected(row))return;
  if(!replace && currentList.list.some(r=>selected(r.node)))return 'diverso';
  trace.fase='selezione';
  if(!press(row,guard))return 'interrotto';
  trace.clicRiga=true;
  trace.fase='rilettura';
}

function conditionRow(radio:HTMLElement):ConditionRow|undefined {
  if(!permitted(radio))return;
  let node=radio.parentElement;
  for(let i=0;node && i<7;i++,node=node.parentElement) {
    if(node.matches('form,body,main,section,fieldset') || node.querySelectorAll(radioSelector).length!==1)return;
    if(!visible(node) || node.querySelector('a[href],input[type=submit],button[type=submit]'))continue;
    const title=clean(node.innerText.trim().split('\n')[0]);
    if(conditionTitles.has(title))return {node,radio,title};
  }
}
function conditionRows() {
  const title=getFields().title;
  if(!title)return [];
  const scope=title.form||title.closest('main')||document.body;
  const triggers=Array.from(scope.querySelectorAll<HTMLElement>(conditionTrigger)).filter(visible);
  if(triggers.length===1)return singleList(triggers[0]);
  const rows:ConditionRow[]=[];
  for(const radio of document.querySelectorAll<HTMLElement>(radioSelector)) {
    const form=radio.closest('form');
    if(form && form!==title.form)continue;
    const row=conditionRow(radio);
    if(row)rows.push(row);
  }
  if(new Set(rows.map(r=>r.title)).size<2)return [];
  let group=rows[0].node.parentElement;
  while(group && !rows.every(r=>group!.contains(r.node)))group=group.parentElement;
  if(!group || group.matches('body,main,form') || group.querySelector('form,input#price,input#title') ||
     group.querySelectorAll(radioSelector).length!==rows.length)return [];
  return rows;
}
function chooseConditionRadio(list:ConditionRow[],target:string,guard:Guard,replace:boolean):State|undefined {
  const matches=list.filter(r=>r.title===clean(target));
  if(matches.length!==1)return matches.length?'ambiguo':'opzione_assente';
  const {radio,node}=matches[0];
  if(selected(radio))return;
  if(!replace && list.some(r=>selected(r.radio)))return 'diverso';
  if(!guard() || !radio.isConnected || !visible(node) || !permitted(radio) ||
      conditionRow(radio)?.title!==clean(target))return 'interrotto';
  // The actual radio can be visually hidden behind its styled circle.
  radio.click();
}

/** Walk only exact path components or an exact leaf. Never use a search
 * suggestion by rank. A duplicate label stops the operation. */
async function chooseMenu(el:HTMLElement,k:Field,target:string,guard:Guard,replace:boolean):Promise<State|undefined> {
  if(k==='condizioni' && el.matches(conditionTrigger) && conditionTitles.has(clean(target)))
    return chooseSingleList(el,target,guard,replace);
  const condition=k==='condizioni' && conditionTitles.has(clean(target));
  if(condition) {
    const list=conditionRows();
    if(list.length)return chooseConditionRadio(list,target,guard,replace);
  }
  const before=new Set(menus());
  const open=el.getAttribute('aria-expanded')==='true';
  if(open) {
    // When the seller opens Conditions before retrying, use only a menu
    // explicitly owned by this control. Don't toggle it closed or scan the page.
    if(k!=='condizioni')return 'interrotto';
    const id=el.getAttribute('aria-controls')||el.getAttribute('aria-owns');
    const owned=id?document.getElementById(id):null;
    if(!owned || !visible(owned) || !permitted(owned) || !owned.matches(surfaces) ||
       owned.contains(el) || owned.matches('body,main,form') || owned.querySelector('form,input#price,input#title'))
      return 'menu_assente';
    before.delete(owned);
  } else if(!press(el,guard))return 'interrotto';
  const scope=()=>menuFor(el,k,before);
  const path=k==='categoria'?splitCategory(target):[target];
  let depth=0;
  try {
    while(depth<path.length) {
      const match=await waitFor(()=>{
        if(condition) {
          const radios=conditionRows();
          if(radios.some(r=>r.title===clean(target)))return {radios,list:[],leaf:true};
        }
        const root=scope();
        if(!root)return;
        const level=matchOption(root,k,path[depth]);
        if(level.length)return {list:level,leaf:depth===path.length-1};
        if(k==='categoria') {
          const leaf=matchOption(root,k,target);
          if(leaf.length)return {list:leaf,leaf:true};
        }
      },guard,k==='condizioni'?2200:850);
      if(!guard())return 'interrotto';
      if(!match)return scope()?'opzione_assente':'menu_assente';
      if('radios' in match && match.radios)return chooseConditionRadio(match.radios,target,guard,replace);
      if(match.list.length!==1)return 'ambiguo';
      const item=match.list[0];
      const active=scope();
      if(!active?.contains(item))return 'interrotto';
      if(k!=='categoria' && !replace && candidates(active).some(n=>n!==item && selected(n)))return 'diverso';
      if(!selected(item) && !press(item,guard))return 'interrotto';
      await delay(100);
      if(match.leaf)break;
      depth++;
    }
    const root=scope();
    if(root && k==='colore') {
      // Some colour pickers buffer a checkbox until the local "Fatto" button.
      const checked=candidates(root).filter(selected);
      const done=Array.from(root.querySelectorAll<HTMLElement>('button[type=button]'))
        .filter(b=>visible(b) && /^(fatto|conferma|applica|done|apply)$/.test(clean(b.innerText)));
      if(checked.length===1 && checked[0]===matchOption(root,k,target)[0] && done.length===1)
        press(done[0],guard);
    }
  } finally {
    if(!open && guard() && el.isConnected && scope()) {
      el.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true}));
      await delay(70);
      if(guard() && scope() && el.getAttribute('aria-expanded')==='true')press(el,guard);
    }
  }
}

async function choose(k:Field,target:string,guard:Guard,replace=false):Promise<State> {
  if(!target)return 'senza_origine';
  if((k==='pacco' && !sizeLabel([target])) || (k==='colore' && /[,;/]/.test(target)) ||
     (k==='categoria' && (!splitCategory(target).length || splitCategory(target).length>10)))return 'non_supportato';
  if(k==='pacco' && parcelSelection())return readback(k,target)==='ok'?'gia_presente':'diverso';
  // Vinted mounts Conditions after the category. Its first placeholder
  // can be detached before the real menu is interactive.
  const w=await waitFor(()=>{
    const w=widget(k);
    if(w.kind==='assente' || (k==='condizioni' && w.kind==='ambiguo'))return;
    return w;
  },guard,k==='condizioni'?4500:700);
  if(!guard())return 'interrotto';
  if(!w || w.kind==='ambiguo') {
    const seen=readback(k,target);
    return seen==='ok'?'gia_presente':seen;
  }

  if(k==='pacco' && parcelSelection())return readback(k,target)==='ok'?'gia_presente':'diverso';
  const value=current(w,k);
  if(value && sameChoice(k,value,target))return 'gia_presente';
  if(value && !replace)return 'diverso';
  const el=w.els[0];
  let failure:State|undefined;
  if(el instanceof HTMLSelectElement)failure=nativeSelect(el,k,target,guard);
  else if(w.kind==='radio') {
    const hits=w.els.filter(n=>sizeLabel(captions(n))===sizeLabel([target]));
    if(hits.length!==1)return hits.length?'ambiguo':'opzione_assente';
    if(!press(hits[0],guard))return 'interrotto';
  } else failure=await chooseMenu(el,k,target,guard,replace);
  if(failure==='menu_assente' || failure==='opzione_assente') {
    // Some menus update the trigger directly and immediately unmount.
    if(guard() && readback(k,target)==='ok')return 'ok';
  }
  if(failure)return failure;
  await delay(100);
  await waitFor(()=>readback(k,target)==='ok'?true:undefined,guard,k==='condizioni'?1500:k==='pacco'?2000:500);
  return guard()?readback(k,target):'interrotto';
}
export function detailReport(details:Draft['details']) {
  const cat=widget('categoria');
  return {
    candidatiCategoria:cat.els.length,
    categoriaRiletta:readback('categoria',wanted(details,'categoria')),
    condizioniRilette:readback('condizioni',wanted(details,'condizioni')),
    menuCondizioni:conditionRows().length,
    condizioniSupportate:canApplyCondition(wanted(details,'condizioni')),
    tentativoCondizioni:{...menuTrace}
  };
}
export function canApplyCondition(target:string) {
  return conditionTitles.has(clean(target));
}
export function confirmed(state:State) {
  return state==='ok'||state==='gia_presente';
}

/** Keep photo delivery separate. This function can only operate on metadata.
 * A trusted gesture yields immediately to the seller. No values are persisted. */
export async function fillChoices(details:Draft['details'],check:Guard,onlyCondition=false):Promise<Result> {
  const trace=menuTrace=freshTrace();
  let interrupted=false;
  const interaction=(e:Event)=>{
    if(!e.isTrusted)return;
    interrupted=true;
    if(!trace.arresto)trace.arresto='interazione_'+e.type;
  };
  const guard=()=>{
    const ok=!interrupted && check();
    if(!ok && !trace.arresto)trace.arresto='sessione_o_campi';
    return ok;
  };
  const result:Result={categoria:'interrotto',condizioni:'interrotto',colore:'interrotto',pacco:'interrotto'};
  const category=wanted(details,'categoria');
  const events=['pointerdown','keydown','paste'];
  for(const name of events) document.addEventListener(name,interaction,true);
  try {
    const sameCategory=()=>{
      if(!guard())return false;
      const ok=readback('categoria',category)==='ok';
      if(!ok && !trace.arresto)trace.arresto='categoria';
      return ok;
    };
    for(const k of order) {
      if(!guard())break;
      const expected=wanted(details,k);
      if(onlyCondition && k!=='condizioni') {
        result[k]=expected?readback(k,expected):'senza_origine';
        continue;
      }
      if(onlyCondition) {
        // The separate, explicitly labelled action may replace a manual
        // selection. It cannot change category, photos, price or any other field.
        result.condizioni=conditionTitles.has(clean(expected))
          ?await choose(k,expected,guard,true):'non_supportato';
        continue;
      }
      if(k!=='categoria' && (!confirmed(result.categoria) || !sameCategory())) {
        result[k]=expected?'attende_categoria':'senza_origine';
        continue;
      }
      result[k]=await choose(k,expected,k==='categoria'?guard:sameCategory);
      if(result[k]==='interrotto' && !guard())break;
    }
    // Only an absent control implies no click was dispatched.
    if(!onlyCondition && result.condizioni==='assente' && sameCategory() && widget('condizioni').kind!=='assente')
      result.condizioni=await choose('condizioni',wanted(details,'condizioni'),sameCategory);
    for(const k of order) {
      const expected=wanted(details,k);
      const matches=guard() && !!expected && readback(k,expected)==='ok';
      if(confirmed(result[k]) && !matches)result[k]='da_controllare';
      else if(matches && !confirmed(result[k]))result[k]='gia_presente';
    }
    if(confirmed(result.condizioni))trace.fase='confermata';
    return result;
  } finally {
    for(const name of events)document.removeEventListener(name,interaction,true);
  }
}
