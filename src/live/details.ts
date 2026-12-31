import { formAmount, localPath, sameText } from './domain';
import type { Draft } from './domain';
import { all } from './dom';

export const order=['categoria','condizioni','colore','pacco'] as const;
export type Field=typeof order[number];
export const names={categoria:'Categoria',condizioni:'Condizioni',colore:'Colore',pacco:'Pacco'};
const keys={
  categoria:/^(categoria|category)$/,
  condizioni:/^(condizioni|condizione|stato|condition)$/,
  colore:/^(color[ei]|colou?rs?)$/,
  pacco:/^(pacco|dimension[ei] (?:del )?pacco|formato (?:del )?pacco|parcel size|package size)$/
};

export function clean(s:string) {
  return s.normalize('NFC').replace(/[\u200B\uFEFF]/gu,'').trim()
    .replace(/\s+/gu,' ').replace(/[:*]+$/,'').trim().toLowerCase();
}
export function splitCategory(s:string) {
  return s.split(/\s*(?:›|»|>)\s*/u).map(clean).filter(Boolean);
}
export function valueKey(k:Field,s:string) {
  const value=clean(s);
  if(k==='colore' && ['multi','multicolore','multicolor','multicolour'].includes(value)) return 'multi';
  if(k==='pacco') {
    const size=/^(?:pacco )?(piccol[oa]|medi[oa]|grande|small|medium|large)(?:\s+[\(–-].*)?$/.exec(value)?.[1];
    if(size) return ({piccola:'piccolo',media:'medio',small:'piccolo',medium:'medio',large:'grande'} as Record<string,string>)[size]||size;
  }
  return value;
}
export function wanted(details:Draft['details'], k:Field) {
  const matches=Object.entries(details).filter(([name])=>keys[k].test(clean(name))).map(([,s])=>s.trim());
  if(matches.length!==1 || !matches[0] || matches[0].length>300) return '';
  return matches[0];
}
export function sameChoice(k:Field, actual:string, expected:string) {
  if(!clean(actual) || !clean(expected))return false;
  if(k==='categoria') {
    const from=splitCategory(actual), to=splitCategory(expected);
    return from.length>0 && from.length<=to.length && from.join(' › ')===to.slice(-from.length).join(' › ');
  }
  return valueKey(k,actual)===valueKey(k,expected);
}

/** Identify the field by its control, associated label or explicit widget name.
 * A generic form row or the surrounding form is never a field identifier. */
const tokens={
  categoria:/(?:^| )(?:categoria|category|catalog|catalogue)(?: |$)/,
  condizioni:/(?:^| )(?:condizione|condizioni|condition|status|stato)(?: |$)/,
  colore:/(?:^| )(?:colore|colori|colou?rs?)(?: |$)/,
  pacco:/(?:^| )(?:(?:parcel|package)(?: size)?|pacco)(?: |$)/
};
export function fieldHint(k:Field,el:Element) {
  const hint=['name','id','data-testid','aria-label','placeholder'].map(attr=>el.getAttribute(attr)||'').join(' ');
  return tokens[k].test(clean(hint.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[_-]+/g,' ')));
}
export function namedField(k:Field,el:HTMLElement) {
  if(fieldHint(k,el))return true;
  if(el instanceof HTMLInputElement || el instanceof HTMLSelectElement) {
    if(Array.from(el.labels||[]).some(l=>keys[k].test(clean(l.innerText))))return true;
  }
  const group=el.parentElement?.closest('[data-testid],fieldset,[role="radiogroup"]');
  return !!group && (fieldHint(k,group) || keys[k].test(clean(group.querySelector(':scope > legend')?.textContent||'')));
}

/** Read the textual label, never a site-specific numeric ID or a weight estimate. */
export function captions(el:HTMLElement, root:ParentNode=document) {
  const nodes=[el];
  if(el instanceof HTMLInputElement) {
    const container=el.closest('label');
    if(container)nodes.push(container);
    // Vinted-style cells can place their heading beside the small radio control.
    // Avoid reading neighbouring options in a shared container.
    const cell=el.closest<HTMLElement>('[role=option],[data-testid*="dropdown-row"],[class*="Cell__cell"],[class*="Cell__clickable"]');
    if(cell && cell.querySelectorAll('input').length===1)nodes.push(cell);
    if(el.id) {
      for(const l of root.querySelectorAll<HTMLLabelElement>('label[for]'))
        if(l.htmlFor===el.id)nodes.push(l);
    }
  }
  const values:string[]=[];
  if(el.getAttribute('aria-labelledby')) {
    const ids=el.getAttribute('aria-labelledby')!.split(/\s+/);
    const labelled=Array.from(root.querySelectorAll<HTMLElement>('[id]')).filter(n=>ids.includes(n.id));
    if(labelled.length===1)values.push(labelled[0].textContent||'');
  }
  for(const node of nodes) {
    // The recommended badge shares a wrapper with the package heading.
    // Read only the heading, never infer a size from the badge or numeric ID.
    if(node.matches('[data-testid$="-package-size--cell"]')) {
      const headings=node.querySelectorAll('[class*="Text__title"]');
      if(headings.length===1)values.push(headings[0].textContent||'');
    }
    const title=node.querySelector('[data-testid$="--title"],[class*="__title"],strong,b,h3,h4');
    const text=node.innerText||node.textContent||'';
    values.push(node.getAttribute('aria-label')||'',title?.textContent||'',text,text.split('\n')[0]);
    const first=node.firstElementChild;
    if(first?.tagName==='SPAN')values.push(first.textContent||'');
  }
  return [...new Set(values.map(s=>s.trim()).filter(Boolean))];
}
const sizes=['Piccolo','Medio','Grande'];
export function sizeLabel(labels:string[]) {
  const found=sizes.filter(s=>labels.some(l=>sameChoice('pacco',l,s)));
  return found.length===1 ? found[0] : '';
}

/** The seller's edit page is parsed as inert HTML. Require the exact item title
 * and seller price in the same form before accepting one explicitly checked size.
 * A client-only or incomplete response supplies no original value. The form
 * can then use the optional fallback, identified separately in the UI. */
export function editSize(html:string,draft:Draft) {
  const template=document.createElement('template');
  template.innerHTML=html;
  const root=template.content;
  if(root.querySelector('[data-testid="header--login-button"],input[type=password]'))return '';
  const titles=root.querySelectorAll<HTMLInputElement>('input#title,input[name="title"],input[data-testid="title--input"]');
  if(titles.length!==1 || !sameText(titles[0].value,draft.title))return '';
  const scope=titles[0].closest('form')||root;
  const prices=scope.querySelectorAll<HTMLInputElement>('input#price,input[name="price"],input[data-testid="price--input"]');
  if(prices.length!==1 || !formAmount(draft.price) || formAmount(prices[0].value)!==formAmount(draft.price))return '';
  const options=Array.from(scope.querySelectorAll<HTMLElement>(
    'input[type=radio][checked],[role=radio][aria-checked=true],select option[selected]'
  )).filter(el=>namedField('pacco',el.closest('select')||el));
  if(options.length!==1)return '';
  return sizeLabel(captions(options[0],scope));
}

export async function readSize(draft:Draft) {
  if(wanted(draft.details,'pacco') || !/^\d+$/.test(draft.id))return '';
  const edit=new RegExp('^/items/'+draft.id+'(?:-[^/]*)?/edit/?$');
  const links=all('a[href*="/edit"]').filter((el):el is HTMLAnchorElement=>
    el instanceof HTMLAnchorElement && !el.closest('header,nav,footer,[itemprop=description],[data-testid="grid-item"]') &&
    edit.test(localPath(el.href)));
  const paths=new Set(links.map(a=>a.pathname));
  if(paths.size!==1)return '';
  const url=links[0].origin+links[0].pathname;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),2500);
  try {
    const response=await fetch(url,{method:'GET',mode:'same-origin',credentials:'same-origin',redirect:'error',
      referrerPolicy:'no-referrer',cache:'no-store',signal:controller.signal});
    if(!response.ok || response.redirected || response.url!==url ||
       !response.headers.get('content-type')?.toLowerCase().startsWith('text/html'))return '';
    return editSize(await response.text(),draft);
  } catch {return '';} finally {clearTimeout(timer);}
}
