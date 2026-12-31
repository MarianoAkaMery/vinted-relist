import { memberId, itemId, localPath, isNew, nativeLabel, unavailable, euro, uniquePhotos } from './domain';
import type { Draft } from './domain';

export function visible(el: Element) {
  const css = getComputedStyle(el);
  const rect=el.getBoundingClientRect();
  return rect.width>1 && rect.height>1 && css.visibility!=='hidden' && css.display!=='none' &&
    css.opacity!=='0' && !el.closest('[hidden],[inert],[aria-hidden=true],.u-visually-hidden');
}
export function all(sel:string, root:ParentNode=document) {
  return Array.from(root.querySelectorAll<HTMLElement>(sel)).filter(visible);
}
export function label(el:HTMLElement) {
  return (el.innerText?.trim() || el.getAttribute('aria-label') || el.title || '').trim();
}
function text(sel:string) { return all(sel)[0]?.innerText.trim() || ''; }
export function loggedOut() {
  return !!all('[data-testid="header--login-button"],a[href*="/member/signup/select_type"]').length;
}
export function headerOwner() {
  // Menus rendered in a portal may be siblings of the header. Inspect only
  // account links, never seller names, cards or generic numeric links in the page.
  const ids=new Set<string>();
  for (const a of document.querySelectorAll<HTMLAnchorElement>('a[href*="/member/"]')) {
    if (a.closest('footer,[data-testid="grid-item"],[itemprop="description"],[data-testid="item-page-summary-plugin"]')) continue;
    const id=memberId(a.href);
    if (!id) continue;
    const inAccountMenu=!!a.closest('header,[role=banner],[role=menu],[data-testid*="header"],[data-testid*="profile-menu"],[data-testid*="user-menu"],[data-testid*="account-menu"]');
    const profileLink=/^(il mio profilo|profilo|vedi profilo|visualizza profilo|visualizza il mio profilo|my profile|profile|view profile|view my profile)$/i.test(label(a));
    const named=/^(?:user-menu|profile-menu|account-menu).*profile|^(?:my-profile|user-menu-profile|profile-link)$/.test(a.dataset.testid||'');
    if ((inAccountMenu || profileLink || named) && visible(a)) ids.add(id);
  }
  return ids.size>1 ? 'ambiguous' : [...ids][0] || '';
}

/** A same-tab handoff can recheck ownership against the original item page.
 * Parse an inert template: no scripts, embedded documents or images are loaded.
 * A public page, a login prompt or a redirect cannot authorise the transfer.
 */
export function ownerProof(html:string, id:string, owner:string) {
  if (!/^\d+$/.test(id) || !/^\d+$/.test(owner)) return false;
  const template=document.createElement('template');
  template.innerHTML=html;
  const root=template.content;
  if (root.querySelector('[data-testid="header--login-button"],[data-testid="item-buy-button"],[data-testid="ask-seller-button"]')) return false;
  const seller=root.querySelector('[data-testid="profile-username"]')?.closest('a');
  if (memberId(seller?.getAttribute('href')||'')!==owner) return false;
  const validEdit=new RegExp('^/items/'+id+'(?:-[^/]*)?/edit/?$');
  return Array.from(root.querySelectorAll<HTMLAnchorElement>('a[href*="/edit"]'))
    .some(a=>!a.closest('[data-testid="grid-item"],[itemprop="description"],nav,header,footer') &&
      validEdit.test(localPath(a.getAttribute('href')||'')));
}
export async function verifyFromItem(id:string, owner:string, signal:AbortSignal) {
  if (!document.referrer || itemId(document.referrer)!==id || loggedOut()) return false;
  const url = new URL(document.referrer);
  if (url.origin!==location.origin) return false;
  url.search='';url.hash='';
  try {
    const response=await fetch(url.href,{method:'GET',mode:'same-origin',credentials:'same-origin',
      cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal});
    if(!response.ok || response.redirected || itemId(response.url)!==id ||
      !response.headers.get('content-type')?.toLowerCase().startsWith('text/html')) return false;
    return ownerProof(await response.text(),id,owner);
  } catch { return false; }
}
export function sellLink() {
  const a=all('a[data-testid="header-upload-item-button"],a[href*="/items/new"]')
    .find(el=>isNew((el as HTMLAnchorElement).href)) as HTMLAnchorElement | undefined;
  return a?.href || '';
}
export function ownsWardrobe(profile: string, bound: string) {
  if (!profile || loggedOut() || (bound && profile!==bound) ||
    all('[data-testid="profile-info-follow-button"],[data-testid="profile-info-unfollow-button"]').length)
    return false;
  const header = headerOwner();
  if (header) return header===profile;
  return all('a[href*="/settings/profile"],[data-testid*="edit-profile"],[data-testid*="profile-edit"],button,a')
    .some(e=> /^(modifica profilo|modifica il profilo|edit profile|edit my profile)$/i.test(label(e)) ||
      /profile-info-edit|edit-profile-button/.test(e.dataset.testid||'') ||
      (e instanceof HTMLAnchorElement && /^\/settings\/profile\/?$/.test(localPath(e.href)))) ||
    (!!sellLink() && bound===profile);
}
export function gridCards() {
  const result = new Map<HTMLElement, {id:string;href:string}>();
  for (const link of all('a[data-testid^="product-item-id-"][data-testid$="--overlay-link"],[data-testid="grid-item"] a[href*="/items/"]')) {
    if (!(link instanceof HTMLAnchorElement)) continue;
    const id = itemId(link.href);
    const card = link.closest('[data-testid="grid-item"]') || link.closest('[data-testid="product-item-id-'+id+'"]');
    if (!id || !card || !link.parentElement || unavailable((card as HTMLElement).innerText)) continue;
    const test=link.dataset.testid || '';
    if (test.startsWith('product-item-id-') && test!=='product-item-id-'+id+'--overlay-link') continue;
    if (card.querySelector('[data-testid*="--sold"],[data-testid*="--reserved"],[data-testid*="--hidden"]')) continue;
    result.set(link.parentElement,{id,href:link.href});
  }
  return result;
}
function getActions() {
  return all('button, a[href], [role="menuitem"], [role="button"]').filter(el =>
    !el.closest('header,footer,nav,[data-testid="grid-item"],[itemprop="description"],[data-testid*="similar_items"],[data-testid*="other_user_items"]') &&
    !el.matches(':disabled,[aria-disabled=true]'));
}
function isEdit(el:HTMLElement,id:string) {
  if (el instanceof HTMLAnchorElement) {
    const match=/^\/items\/(\d+)(?:-[^/]*)?\/edit\/?$/.exec(localPath(el.href));
    if(match) return match[1]===id;
    if(!localPath(el.href)) return false;
  }
  return /^(modifica annuncio|modifica articolo|edit item|edit listing)$/i.test(label(el)) ||
    /^(item-edit-button|item-owner-edit-button|edit-item-button)$/.test(el.dataset.testid||'');
}
/** Never infer a native action from generic uploads, boosts or description text. */
function nativeAction(el:HTMLElement, id:string) {
  if (!nativeLabel(label(el)) || el.closest('form') || /boost|bump|promot|payment|checkout|delete/i.test(el.dataset.testid||'')) return false;
  if (el instanceof HTMLAnchorElement) {
    const path=localPath(el.href);
    if (!new RegExp('^/items/'+id+'(?:-[^/]*)?/(?:relist|repost|reupload)/?$').test(path)) return false;
  }
  return el.matches('button,a,[role=menuitem]') &&
    !!el.closest('[data-testid*="item-"],[itemprop="offers"],[role="menu"],#sidebar,aside,[class*="item-sidebar"]');
}
export function inspectItem(id: string, bound: string) {
  const seller = document.querySelector('[data-testid="profile-username"]')?.closest('a');
  const owner = seller ? memberId(seller.href) : '';
  const account=headerOwner();
  const actions=getActions();
  const edit = !!id && actions.some(el=>isEdit(el,id));
  const buyer = all('[data-testid="item-buy-button"],[data-testid="ask-seller-button"]').length>0;
  const guest=loggedOut();
  const blocked = all('[data-testid*="item-status"],[data-testid*="item-badge"],[data-testid*="item-state"],[role="status"],[data-testid="item-page-summary-plugin"]')
    .some(e=>unavailable(e.innerText)) || actions.some(e=>/^(unreserve|unhide|rimuovi prenotazione|mostra annuncio|annulla prenotazione)$/i.test(label(e)));
  const native=actions.filter(el=>nativeAction(el,id));
  const sellerId=owner || (edit && /^\d+$/.test(account) ? account : '');
  const own=!!id && !!sellerId && !guest && !buyer && edit && !blocked &&
    (!account || account===sellerId) && (!bound || bound===sellerId);
  const photos=Array.from(document.querySelectorAll<HTMLImageElement>('img[data-testid^="item-photo-"]'))
    .map(img=>({index:Number(/^item-photo-(\d+)--img$/.exec(img.dataset.testid||'')?.[1]),src:img.currentSrc||img.src}))
    .filter(p=>p.index>0);
  const details: Record<string,string>={};
  const category=all('a[data-testid="breadcrumb"]').filter(e=>!(e as HTMLAnchorElement).pathname.includes('/brand/')).map(label);
  if (category.length) details.Categoria=category.join(' › ');
  const brand=text('[data-testid="item-page-summary-plugin"] a[href*="/brand/"], [itemprop="brand"]');
  if (brand) details.Marca=brand;
  for (const field of all('div[data-testid^="item-attributes-"]')) {
    const [key,...values]=field.innerText.split('\n').map(s=>s.trim()).filter(Boolean);
    if (key && values.length && field.dataset.testid!=='item-attributes-upload_date') details[key]=values.join(', ');
  }
  const draft:Draft={id,owner:sellerId,title:text('[data-testid="item-page-summary-plugin"] h1,h1'),
    description:text('[itemprop="description"]'),price:euro(text('[data-testid="item-price"]')),
    photos:uniquePhotos(photos),details};
  const partialDescription=all('[itemprop="description"] button,[itemprop="description"] [role="button"]').some(
    el=>/mostra di più|leggi di più|vedi di più|see more|read more/i.test(label(el)));
  const partialGallery=all('[data-testid^="item-photo-"],[data-testid*="more-photos"]').some(
    el=>/^\+\s*\d+$/.test(label(el)) || /more-photos/.test(el.dataset.testid||''));
  const ready=!!(draft.title && draft.description && draft.price && draft.photos.length &&
    !partialGallery && !partialDescription);
  const diagnostic = {
    pagina:'articolo', accessoRichiesto:guest, azioniAcquirente:buyer, modifica:edit,
    venditoreRilevato:!!owner, profiloInTestata:!!account, proprietarioVerificato:own,
    statoBloccato:blocked, comandiRipubblica:native.length, vendi:!!sellLink(),
    titolo:!!draft.title, descrizione:!!draft.description, prezzo:!!draft.price,
    fotoNumerate:photos.length, fotoRiconosciute:draft.photos.length,
    descrizioneRidotta:partialDescription, galleriaRidotta:partialGallery,
    menu:actions.filter(e=>/^(modifica annuncio|modifica articolo|edit item|edit listing|ripubblica|rimetti in vendita|relist|nascondi|cancella|elimina|boost|hide|delete|mark as sold|segna come venduto)$/i.test(label(e))).map(label)
  };
  return {draft,own,ready,native,diagnostic};
}
/** Observe late React mounts. No periodic polling and no clicks during discovery. */
export function until<T>(read:()=>T|undefined, timeout=8000):Promise<T|undefined> {
  return new Promise(resolve=>{
    const observer=new MutationObserver(check);
    const timer=setTimeout(()=>finish(undefined),timeout);
    function finish(value?:T) { observer.disconnect(); clearTimeout(timer); resolve(value); }
    function check() { const hit=read(); if(hit!==undefined) finish(hit); }
    observer.observe(document.documentElement,{subtree:true,childList:true,attributes:true,
      attributeFilter:['href','src','data-testid','aria-hidden','class','style','hidden','disabled','accept','multiple','type','aria-expanded']});
    check();
  });
}

/** Only consider a single unambiguous account menu toggle, never a link,
 * form button or generic dropdown. An optional surface may be missing. */
export function accountToggle() {
  const options=all('button[aria-expanded="false"],button[aria-haspopup="menu"],button[aria-haspopup="true"],button[data-testid*="user-menu"],button[data-testid*="profile-menu"]')
    .filter((el):el is HTMLButtonElement=>{
      if (!(el instanceof HTMLButtonElement) || el.form || el.matches(':disabled,[aria-disabled=true],[aria-expanded=true]') ||
          el.closest('a,form,[role="dialog"]')) return false;
      const test=el.dataset.testid||'';
      const known=/^(?:header[-_]+)?(?:user|account|profile|avatar)[-_]+(?:menu[-_]+)?(?:button|trigger|toggle)$/.test(test);
      const popup=el.getAttribute('aria-haspopup');
      const menu=popup==='menu' || popup==='true' || el.hasAttribute('aria-expanded');
      const named=/^(?:il mio profilo|menu (?:del )?profilo|menù (?:del )?profilo|menu (?:utente|account)|profilo|profile|profile menu|my profile|user menu|account menu)$/i.test(el.getAttribute('aria-label')||el.title||'');
      return !!el.closest('header,[role=banner],[data-testid*="header"]') &&
        ((known && /menu/.test(test)) || (menu && (known || named)));
    });
  return options.length===1 ? options[0] : undefined;
}
