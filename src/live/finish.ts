import { visible } from './dom';
import { getFields, uploadButton, compareForm } from './form';
import { order, wanted } from './details';
import { readback } from './choices';
import type { Draft } from './domain';

export type Block = 'foto'|'dettagli'|'campi'|'promozione'|'pulsante'|'modulo'|'interazione'|'sessione';
type FinalCheck = {blocked:Block} | {button:HTMLButtonElement; sources:string[]};

/** Read the page from scratch, including React replacements. A click on a
 * different button or on a selected promotion is never a fallback. */
export function finalCheck(draft:Draft):FinalCheck {
  const f=getFields();
  const values=compareForm(draft,f);
  if(!values.titoloCoincide || !values.descrizioneCoincide || values.statoPrezzo!=='ok')return {blocked:'campi'};
  if(!order.every(k=>{
    const expected=wanted(draft.details,k);
    return !!expected && readback(k,expected)==='ok';
  }))return {blocked:'dettagli'};
  const scope=f.title?.form||f.title?.closest('main')||document.body;
  const paid='[data-testid*="bump"],[data-testid*="boost"],[data-testid*="promot"],[data-testid*="highlight"],[name="bump"]';
  for(const el of scope.querySelectorAll<HTMLElement>(paid)) {
    const active=':checked,[aria-checked="true"],[aria-pressed="true"],[aria-selected="true"]';
    if(el.matches(active) || el.querySelector(active))return {blocked:'promozione'};
  }
  if(Array.from(scope.querySelectorAll(':invalid,[aria-invalid=true],[role=alert],[aria-busy=true],[role=progressbar]'))
    .some(el=>visible(el) && (!el.matches('[role=alert]') || !!el.textContent?.trim())) ||
    Array.from(document.querySelectorAll('dialog[open],[aria-modal=true]')).some(visible))return {blocked:'modulo'};
  const grids=scope.querySelectorAll('[data-testid="media-upload-grid"]');
  if(grids.length!==1)return {blocked:'foto'};
  const images=Array.from(grids[0].querySelectorAll<HTMLImageElement>('img[data-testid^="media-select-photo-"][data-testid$="--img"]'));
  if(images.length!==draft.photos.length || !images.length ||
    images.some((img,i)=>img.dataset.testid!=='media-select-photo-'+i+'--img' ||
      !img.complete || !img.naturalWidth || !img.naturalHeight || !visible(img)))return {blocked:'foto'};
  const sources=images.map(img=>img.currentSrc||img.src);
  if(new Set(sources).size!==sources.length)return {blocked:'foto'};
  const button=uploadButton();
  if(!button || button.type!=='button' || button.matches(':disabled') ||
      button.closest('[aria-disabled=true],[aria-busy=true],[inert]') ||
      getComputedStyle(button).pointerEvents==='none')return {blocked:'pulsante'};
  return {button,sources};
}

/** Wait for a stable preview, then leave three seconds to cancel. All reads,
 * the one-shot worker grant and the final dispatch are bound to one job. */
export async function publishOnce(draft:Draft,guard:()=>Block|undefined,
  grant:()=>Promise<boolean>,tick:(seconds:number)=>void):Promise<Block|'clicked'> {
  const wait=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
  let check=finalCheck(draft);
  for(let i=0;i<60 && 'blocked' in check;i++){
    const reason=guard();
    if(reason)return reason;
    if(check.blocked==='promozione'||check.blocked==='campi')return check.blocked;
    await wait(200);
    check=finalCheck(draft);
  }
  if('blocked' in check)return check.blocked;
  const initial=check;
  const verify=():Block|undefined=>{
    const reason=guard();
    if(reason)return reason;
    const now=finalCheck(draft);
    if('blocked' in now)return now.blocked;
    if(now.button!==initial.button || !initial.button.isConnected)return 'pulsante';
    if(now.sources.some((src,i)=>src!==initial.sources[i]))return 'foto';
  };
  for(let i=0;i<15;i++){
    const reason=verify();
    if(reason)return reason;
    if(i%5===0)tick(3-i/5);
    await wait(200);
  }
  const reason=verify();
  if(reason)return reason;
  if(!await grant())return 'sessione';
  const last=verify();
  if(last)return last;
  initial.button.click();
  return 'clicked';
}
