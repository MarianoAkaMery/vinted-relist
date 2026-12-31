import { formAmount, sameText } from './domain';
import { visible } from './dom';
import type { Draft } from './domain';

type Input = HTMLInputElement | HTMLTextAreaElement;
const unrelated = 'header,nav,footer,[role="search"],[data-testid*="search"],[data-testid*="avatar"],[data-testid*="profile-photo"]';
const uploadZone = '[data-testid*="photo-picker"],[data-testid*="photos-uploader"],[data-testid*="drop-zone"],[data-testid*="photo-upload"],[data-testid*="image-upload"],[data-testid*="upload-photo"],[data-testid*="upload-image"],[data-testid*="item-photos"],[data-testid*="photo-drop"],[data-testid*="dropzone"],[data-dropzone],[class*="photo-upload"],[class*="dropzone"]';

function find(sel:string) {
  const choices = Array.from(document.querySelectorAll<Input>(sel))
    .filter(el => visible(el) && !el.matches(':disabled') && !el.readOnly && el.type!=='hidden');
  return choices.length===1 ? choices[0] : undefined;
}

/** Only collect control characteristics, never file paths, names or form contents. */
function describe(el:HTMLInputElement, form:HTMLFormElement|null|undefined) {
  const hint = [el.name,el.id,el.getAttribute('aria-label'),el.dataset.testid].join(' ');
  const excluded = !!el.closest(unrelated) || /search|avatar|profile|allegato|document|attachment|video/i.test(hint) ||
    !!(form && el.form && form!==el.form);
  const photo = /photo|foto|image|immagin|picture/i.test(hint) || !!el.closest(uploadZone);
  const accepts = el.accept.toLowerCase().split(',').map(x=>x.trim()).filter(Boolean);
  const image = accepts.some(s=>s.startsWith('image/') || /^\.(?:png|jpe?g|webp|heic|heif|avif|gif)$/.test(s));
  const open = !accepts.length || accepts.includes('*/*');
  const disabled = el.matches(':disabled') || !!el.closest('[inert],[aria-disabled="true"]');
  const sameForm = !!form && form===el.form;
  const eligible = !excluded && !disabled && !el.hasAttribute('webkitdirectory') &&
    (image || (open && (photo || el.multiple)));
  return {el, excluded, disabled, photo, image, open, multiple:el.multiple, sameForm, eligible};
}

function photoInput(form:HTMLFormElement|null|undefined) {
  const all = Array.from(document.querySelectorAll<HTMLInputElement>('input[type=file]'))
    .map(el=>describe(el,form));
  let options = all.filter(x=>x.eligible);
  // A camera, avatar chooser or visual search can exist on the same screen.
  // Never resolve equally plausible controls by their incidental DOM order.
  for (const key of ['photo','multiple','sameForm'] as const) {
    const matches=options.filter(x=>x[key]);
    if (matches.length) options=matches;
  }
  const images=options.length===1 ? options[0].el : undefined;
  const details = {
    campiFile: all.length,
    esclusi: all.filter(x=>x.excluded).length,
    disabilitati: all.filter(x=>x.disabled).length,
    senzaFiltro: all.filter(x=>x.open).length,
    multipli: all.filter(x=>x.multiple).length,
    candidati: options.length
  };
  return {images,details};
}

/** Recognise one explicit photo drop target. A generic container is not sufficient. */
function dropTarget(form:HTMLFormElement|null|undefined) {
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(uploadZone+', [class*="drop-area"], [class*="drop-zone"]'))
    .filter(el=>{
      if(!visible(el) || el.closest(unrelated+', [inert],[aria-disabled="true"]')) return false;
      const owner=el.closest('form');
      if(form && owner && form!==owner) return false;
      const area=[el.dataset.testid,el.className,el.getAttribute('aria-label'),el.innerText].join(' ');
      return /foto|photo|immagin|image|picture/i.test(area) && /drop|trascin|drag/i.test(area);
    });
  const targets=candidates.filter(outer=>!candidates.some(inner=>inner!==outer && outer.contains(inner)));
  return targets.length===1 ? targets[0] : undefined;
}

export function getFields() {
  const title=find('input#title,input[name="title"],input[data-testid="title--input"],input[data-testid="item-title--input"]');
  const description=find('textarea#description,textarea[name="description"],textarea[data-testid="description--input"],textarea[data-testid="item-description--input"]');
  const price=find('input#price,input[name="price"],input[data-testid="price--input"],input[data-testid="item-price--input"]');
  const {images,details}=photoInput(title?.form);
  const drop=details.candidati>1 ? undefined : dropTarget(title?.form);
  return {title,description,price,images,drop,details};
}

export function formReport() {
  const {title,description,price,images,drop,details}=getFields();
  return {pagina:'vendi',titolo:!!title,descrizione:!!description,prezzo:!!price,foto:!!images,
    multiple:!!images?.multiple, areaTrascinamento:!!drop, ...details,
    titoloCompilato:!!title?.value.trim(), descrizioneCompilata:!!description?.value.trim(),
    prezzoCompilato:!!price?.value.trim()};
}

export function photoRoute(fields:ReturnType<typeof getFields>, n:number) {
  if(fields.images && (n===1 || fields.images.multiple)) return 'input';
  if(fields.drop && !fields.images && !fields.details.disabilitati) return 'drop';
  return '';
}

function existingPhotos(fields:ReturnType<typeof getFields>) {
  return !!fields.images?.files?.length ||
    !!document.querySelector('[data-testid="media-upload-grid"] img[data-testid^="media-select-photo-"], [data-testid*="photo-preview"] img,[data-testid*="uploaded-photo"],[data-testid*="photo-item"] img') ||
    Array.from(document.querySelectorAll<HTMLInputElement>('input[type=file]')).some(el=>
      !!el.files?.length && !el.closest(unrelated) && describe(el,fields.title?.form).eligible);
}

export function assertEmpty(fields:ReturnType<typeof getFields>) {
  const {title,description,price}=fields;
  if (!title || !description || !price) throw Error('Non trovo tutti i campi del modulo. Riapri Vendi e controlla i campi.');
  if (new Set([title.form,description.form,price.form].filter(Boolean)).size>1)
    throw Error('Campi appartenenti a moduli diversi.');
  if (title.value.trim() || description.value.trim() || price.value.trim() || existingPhotos(fields))
    throw Error('Il modulo contiene già dei dati. Non li ho sovrascritti.');
  return {title,description,price};
}

function write(el:Input,value:string) {
  if (!el.isConnected || el.value.trim()) throw Error('Il modulo è cambiato. Controlla i campi.');
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto,'value')?.set;
  if (!setter) throw Error('Impossibile impostare il campo.');
  setter.call(el,value);
  el.dispatchEvent(new Event('input',{bubbles:true}));
  el.dispatchEvent(new Event('change',{bubbles:true}));
}

type Fields=ReturnType<typeof getFields>;
type PriceState='assente'|'vuoto'|'non_numerico'|'formato'|'diverso'|'ok';
function priceState(price:Input|undefined, expected:string):PriceState {
  if (!price) return 'assente';
  const raw=price.value.trim();
  if (/nan|infinity/i.test(raw) || price.validity.badInput) return 'non_numerico';
  if (!raw) return 'vuoto';
  const parsed=formAmount(raw);
  if (!parsed) return 'formato';
  return parsed===formAmount(expected) ? 'ok' : 'diverso';
}

/** Return only classifications. Never include a seller's text in diagnostics. */
export function compareForm(draft:Draft, f:Fields=getFields()) {
  const title=!!f.title && sameText(f.title.value,draft.title);
  const description=!!f.description && sameText(f.description.value,draft.description);
  const price=priceState(f.price,draft.price);
  const already=existingPhotos(f);
  const blocked:string[]=[];
  if (!title) blocked.push('titolo');
  if (!description) blocked.push('descrizione');
  if (price!=='ok') blocked.push('prezzo');
  if (already) blocked.push('foto_presenti');
  return {
    titoloCoincide:title, descrizioneCoincide:description, statoPrezzo:price,
    fotoPresenti:already, blocchi:blocked
  };
}

export function mismatchMessage(draft:Draft, state:ReturnType<typeof compareForm>) {
  const messages:string[]=[];
  if (state.fotoPresenti) messages.push('Ci sono già foto nel modulo. Non ne aggiungo altre.');
  if (state.statoPrezzo!=='ok') {
    const reason = state.statoPrezzo==='non_numerico'?'Il prezzo non è un numero valido (NaN).':
      state.statoPrezzo==='diverso'?'Il prezzo è diverso da quello di partenza.':
      'Il prezzo è vuoto o non leggibile.';
    const amount=draft.price.replace(/\.00$/,'').replace('.',',');
    messages.push(reason+' Scrivi '+amount+' nella casella Prezzo, senza il simbolo €, poi clicca fuori dal campo.');
  }
  if (!state.titoloCoincide) messages.push('Il titolo non corrisponde a quello di partenza.');
  if (!state.descrizioneCoincide) messages.push('La descrizione non corrisponde a quella di partenza.');
  return messages.join('\n');
}

function assertUnchanged(draft:Draft,check:()=>boolean) {
  if (!check()) throw Error('La verifica del profilo non è più valida. Nessuna foto inviata.');
  const fields=getFields();
  const state=compareForm(draft,fields);
  if (state.blocchi.length) throw Error(mismatchMessage(draft,state));
  return fields;
}

function frame() {
  return new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
}

/** The currency widget owns localisation. Feeding it "45,00" can result
 * in Number("45,00") === NaN. Send "45" or a decimal with a dot first.
 * After focus and blur, re-read the rendered control, which can be replaced.
 */
async function writePrice(price:Input, amount:string, check:()=>boolean) {
  const canonical=formAmount(amount);
  if (!canonical) throw Error('Il prezzo di partenza non è valido.');
  const raw=canonical.replace(/\.00$/,'');
  if (!price.isConnected || price.value.trim() || !check()) throw Error('Prezzo o profilo cambiati.');
  price.focus({preventScroll:true});
  if (!check() || !price.isConnected || price.value.trim()) {
    if (document.activeElement===price) price.blur();
    return;
  }
  const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set;
  if (!setter || !(price instanceof HTMLInputElement)) throw Error('Campo prezzo non riconosciuto.');
  setter.call(price,raw);
  price.dispatchEvent(new InputEvent('input',{bubbles:true,composed:true,inputType:'insertText',data:raw}));
  // A controlled input may rerender synchronously. Do not write to its successor.
  if (price.isConnected && check()) price.dispatchEvent(new Event('change',{bubbles:true}));
  if (document.activeElement===price) price.blur();
  await frame();
  await frame();
}

/** Fill once, without rewriting the user's own changes. Monetary readback is
 * checked separately so a bad value can be corrected in this very form. */
export async function fillText(draft:Draft,check:()=>boolean) {
  if (!check()) throw Error('Profilo non confermato.');
  const {title}=assertEmpty(getFields());
  write(title,draft.title);
  await frame();
  if (!check()) throw Error('Profilo cambiato. Controlla il titolo.');
  const {description}=getFields();
  if (!description) throw Error('Il campo descrizione non è più disponibile.');
  write(description,draft.description);
  await frame();
  if (!check()) throw Error('Profilo cambiato. Controlla i campi.');
  const {price}=getFields();
  if (price) await writePrice(price,draft.price,check);
}

/** Check the MIME/extension hint without relabelling or changing source bytes. */
function accepted(input:HTMLInputElement,file:File) {
  const list=input.accept.toLowerCase().split(',').map(s=>s.trim()).filter(Boolean);
  return !list.length || list.some(s=>s==='*/*' || s==='image/*' || s===file.type ||
    (s.startsWith('.') && file.name.toLowerCase().endsWith(s)) ||
    (file.type==='image/jpeg' && ['.jpg','.jpeg','image/jpg'].includes(s)));
}

/** Deliver exactly once. A change or drop event is not evidence of upload success. */
export function deliverPhotos(draft:Draft,files:File[],check:()=>boolean) {
  if (files.length!==draft.photos.length || !files.length) throw Error('Foto incomplete.');
  const fields=assertUnchanged(draft,check);
  const route=photoRoute(fields,files.length);
  const transfer=new DataTransfer();
  for (const file of files) transfer.items.add(file);
  if (route==='input' && fields.images) {
    const target=fields.images;
    if (!files.every(f=>accepted(target,f)))
      throw Error('Il selettore non accetta il formato delle foto. Usa i file originali.');
    target.files=transfer.files;
    target.dispatchEvent(new Event('change',{bubbles:true}));
    return 'input';
  }
  if (route==='drop' && fields.drop) {
    // No OS picker, repeated drops or simulated publish action.
    fields.drop.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer}));
    return 'drop';
  }
  throw Error('Il selettore delle foto non è disponibile. Aggiungile a mano.');
}

/** Navigation only. Never invoke a submit handler or activate a paid option. */
export function uploadButton() {
  const title=getFields().title;
  if(!title)return;
  const scope=title.form || title.closest('main') || document.body;
  const buttons=Array.from(scope.querySelectorAll<HTMLButtonElement>(
    'button[data-testid="upload-form-save-button"]'
  )).filter(b=>visible(b) && /^carica$/i.test(b.innerText.trim()) &&
    !b.closest('header,nav,[role=dialog]') && b.form===title.form);
  return buttons.length===1 ? buttons[0] : undefined;
}
export function goToField(target:'price'|'upload'){
  const el=target==='price'?getFields().price:uploadButton();
  if(!el)return false;
  el.scrollIntoView({block:'center',inline:'nearest'});
  // Focus the price only. Pressing Enter must not be primed to publish.
  if(target==='price')el.focus({preventScroll:true});
  return true;
}
