import { inspectItem, ownsWardrobe, gridCards, headerOwner, ownerProof, accountToggle } from '../dist/live/dom.js';
import { uploadButton, goToField, fillText, deliverPhotos, assertEmpty, getFields, formReport, photoRoute, compareForm } from '../dist/live/form.js';
import { cardButton, panel, closePanel } from '../dist/live/panel.js';

// Standalone, synthetic document only. All controls are inert except for counters.
export async function testPage() {
  const tests=[];
  function check(condition, name) {
    if(!condition)throw Error('FAILED '+name);
    tests.push(name);
  }
  const header='<header><a href="https://www.vinted.it/member/101">Profilo</a><a href="https://www.vinted.it/items/new" data-testid="header-upload-item-button">Vendi</a></header>';
  const grid=(id,flag='')=>`<div data-testid="grid-item"><div data-testid="product-item-id-${id}"><div style="position:relative">
    <a data-testid="product-item-id-${id}--overlay-link" href="https://www.vinted.it/items/${id}">Stesso titolo</a>
    </div><span>${flag}</span></div></div>`;
  document.body.innerHTML=header+grid(400)+grid(401)+grid(402,'Venduto');
  check(ownsWardrobe('101','101') && !ownsWardrobe('101','102') && !ownsWardrobe('102',''),'profile');
  const cards=gridCards();
  check(cards.size===2 && [...cards.values()][1].id==='401','dedup & status');
  const {host,b}=cardButton('Verifica','400',()=>{throw Error('synthetic click');});
  [...cards.keys()][0].append(host);
  check(b.textContent==='Verifica' && gridCards().size===2,'button');
  b.click();
  const status=document.createElement('a');status.href='https://www.vinted.it/member/signup/select_type';status.innerText='Accedi';
  document.body.append(status);
  check(!ownsWardrobe('101','101'),'guest');
  document.body.innerHTML=header+`<div data-testid="item-page-summary-plugin">
  <h1>Locandina per test</h1><div data-testid="item-price">45,00 €</div><span data-testid="total-combined-price">47,95 €</span>
  <div data-testid="item-attributes-status">Condizione<br>Ottime</div><div itemprop="description">Esempio<br>Due righe</div>
  <button>Boost</button><button>Elimina</button><button>Rimetti in vendita</button>
  <a id="edit" href="https://www.vinted.it/items/400/edit">Modifica annuncio</a>
  </div><a href="https://www.vinted.it/member/101"><span data-testid="profile-username">Test</span></a>
  <img loading="lazy" data-testid="item-photo-2--img" src="https://images1.vinted.net/second">
  <img loading="lazy" data-testid="item-photo-1--img" src="https://images1.vinted.net/first">
  <div data-testid="grid-item"><button>Ripubblica</button></div>`;
  const item=inspectItem('400','101');
  check(item.own && item.ready && item.native.length===1,'native action');
  check(item.draft.title==='Locandina per test' && item.draft.description==='Esempio\nDue righe','description');
  check(item.draft.price==='45.00' && item.draft.photos[0].endsWith('first'),'seller price & cover');
  check(!inspectItem('400','105').own && !inspectItem('401','101').own,'ownership');
  document.getElementById('edit').remove();
  check(!inspectItem('400','101').own,'guest cannot use native button');
  // Inspect the closed shadow root only in this offline test.
  const attach=Element.prototype.attachShadow;
  let ui;
  try {
    Element.prototype.attachShadow=function(options){ui=attach.call(this,options);return ui;};
    panel('Controlla la bozza','Verifica le foto',[['Modifica prezzo',()=>{}]]);
    const box=ui.querySelector('aside').getBoundingClientRect();
    check(box.top<20 && box.left<20 && box.bottom<innerHeight*0.65,'upper left panel leaves bottom controls free');
    check(!ui.querySelector('pre,details') && ui.querySelector('button[aria-label="Riduci"]'),'no JSON view and a minimize control');
  } finally {Element.prototype.attachShadow=attach;closePanel();}
  document.body.innerHTML=header+`<form><input id="title"><textarea name="description"></textarea><input id="price">
  <input type="file" multiple accept="image/*"><button type="submit">Vendi</button></form>`;
  let uploads=0,submits=0;
  document.querySelector('form').onsubmit=e=>{submits++;e.preventDefault();};
  const fields=getFields();
  fields.images.onchange=()=>uploads++;
  const files=['01.jpg','02.jpg'].map(n=>new File(['test'],n,{type:'image/jpeg'}));
  await fillText(item.draft,()=>true);
  deliverPhotos(item.draft,files,()=>true);
  check(fields.title.value===item.draft.title && fields.description.value===item.draft.description,'form data');
  check(fields.price.value==='45' && fields.images.files[1].name==='02.jpg','photo order');
  check(uploads===1 && submits===0,'no publication');
  let refused=false;
  try {assertEmpty(fields,2);}catch{refused=true;}
  check(refused,'existing draft');
  // Account menus are often portalled outside the main navigation tree.
  document.body.innerHTML='<div><a href="https://www.vinted.it/member/101">Il mio profilo</a></div>';
  check(headerOwner()==='101','portal profile link');
  document.body.innerHTML='<div><a href="https://www.vinted.it/member/101">Venditore</a></div>';
  check(!headerOwner(),'seller link is not proof of login');
  const sellerHtml='<a href="/member/101"><span data-testid="profile-username"></span></a><a href="/items/400/edit">Modifica</a>';
  check(ownerProof(sellerHtml,'400','101'),'matching seller view');
  check(!ownerProof(sellerHtml,'401','101')&&!ownerProof(sellerHtml,'400','102'),'wrong item or seller');
  check(!ownerProof(sellerHtml+'<button data-testid="item-buy-button"></button>','400','101'),'buyer markup denied');
  check(!ownerProof(sellerHtml.replace('/items/400/edit','https://invalid.example/items/400/edit'),'400','101'),'other site denied');

  function blank(upload='') {
    document.body.innerHTML=header+'<form><input id="title"><textarea name="description"></textarea><input id="price">'+upload+'</form>';
  }
  blank('<input type="file" hidden multiple>');
  check(getFields().images?.multiple && formReport().senzaFiltro===1,'multiple without accept');
  blank('<input type="file" name="photos" style="display:none" multiple accept=".JPG,.PNG">');
  document.querySelector('header').insertAdjacentHTML('beforeend','<input type="file" accept="image/*">');
  check(getFields().images?.name==='photos' && formReport().esclusi===1,'ignore header visual search');
  blank('<input type="file" accept="image/*"><input type="file" multiple accept="image/*">');
  check(getFields().images?.multiple,'prefer multi input over single camera');
  blank('<input multiple type="file" accept="image/*"><input multiple type="file" accept="image/*">');
  check(!getFields().images && formReport().candidati===2,'ambiguous controls blocked');
  blank('<input type="file" multiple accept="application/pdf"><input type="file" multiple name="attachment"><input type="file" disabled multiple accept="image/*">');
  check(!getFields().images && formReport().disabilitati===1,'reject documents and disabled controls');
  blank('<input type="file" accept="image/*">');
  check(!photoRoute(getFields(),2) && photoRoute(getFields(),1)==='input','no partial one-file upload');
  blank();
  await fillText(item.draft,()=>true);
  check(getFields().title.value===item.draft.title && getFields().price.value==='45' &&
    getFields().description.value===item.draft.description && !formReport().foto,'text survives missing upload');
  document.querySelector('form').insertAdjacentHTML('beforeend','<input type="file" multiple hidden>');
  let sent=0;
  getFields().images.onchange=()=>sent++;
  deliverPhotos(item.draft,files,()=>true);
  check(sent===1 && getFields().images.files[0].name==='01.jpg','late chooser');
  let denied=false;
  try {deliverPhotos(item.draft,files,()=>true);}catch{denied=true;}
  check(denied && sent===1,'do not replay across an existing selection');
  blank('<div class="dropzone">Trascina le foto qui</div>');
  const drop=getFields().drop;
  let received=0;
  drop.ondrop=e=>{received=e.dataTransfer.files.length;e.preventDefault();};
  await fillText(item.draft,()=>true);
  check(deliverPhotos(item.draft,files,()=>true)==='drop' && received===2,'explicit photo drop target');
  blank('<div data-testid="dropzone">Trascina i documenti qui</div>');
  check(!photoRoute(getFields(),2),'unrelated drop area ignored');
  blank('<input type="file" multiple accept="image/*">');
  await fillText(item.draft,()=>true);
  getFields().description.value='manual edit';
  denied=false;
  try {deliverPhotos(item.draft,files,()=>true);}catch{denied=true;}
  check(denied && !getFields().images.files.length,'user edits preserved');
  blank('<input type="file" multiple accept="image/*">');
  await fillText(item.draft,()=>true);
  denied=false;
  try {deliverPhotos(item.draft,files,()=>false);}catch{denied=true;}
  check(denied && !getFields().images.files.length,'account change stops images');
  check(!JSON.stringify(formReport()).includes(item.draft.title),'no listing text in diagnosis');
  // Italian price fixture: interpret programmatic input as a numeric value
  // before applying a localised display. The old "45,00" produced "NaN €".
  blank('<input type="file" multiple accept="image/*">');
  const rawPrices=[];
  const numeric=document.getElementById('price');
  numeric.oninput=()=>{
    rawPrices.push(numeric.value);
    numeric.value=Number(numeric.value).toFixed(2).replace('.',',')+' €';
  };
  numeric.value='45,00'; numeric.dispatchEvent(new Event('input'));
  check(numeric.value==='NaN €','reproduce 0.3.1 NaN');
  numeric.value='';
  await fillText(item.draft,()=>true);
  check(rawPrices[1]==='45' && numeric.value==='45,00 €' && !compareForm(item.draft).blocchi.length,
    'whole euros entered numerically and checked after formatting');
  const sample={...item.draft,price:'45.05'};
  blank('<input type="file" multiple accept="image/*">');
  const decimal=document.getElementById('price');
  decimal.oninput=()=>{decimal.value=Number(decimal.value).toFixed(2).replace('.',',')+' €';};
  await fillText(sample,()=>true);
  check(decimal.value==='45,05 €' && compareForm(sample).statoPrezzo==='ok','cents retained in localised mask');
  decimal.value='NaN €';
  const nan=compareForm(sample);
  check(nan.statoPrezzo==='non_numerico' && nan.blocchi.join(',')==='prezzo' && nan.titoloCoincide &&
     nan.descrizioneCoincide && !nan.fotoPresenti, 'precise price diagnosis');
  check(!JSON.stringify(nan).includes('45.05') && !JSON.stringify(nan).includes(sample.title),'no raw price or text copied');
  denied=false;
  try {deliverPhotos(sample,files,()=>true);} catch {denied=true;}
  check(denied && !getFields().images.files.length,'no files for NaN');
  decimal.value='45,50 €';
  denied=false;
  try {deliverPhotos(sample,files,()=>true);} catch {denied=true;}
  check(denied && !getFields().images.files.length && compareForm(sample).statoPrezzo==='diverso',
     'different cents prevent delivery');
  decimal.value='45,05 €';
  deliverPhotos(sample,files,()=>true);
  check(getFields().images.files.length===2,'correction resumes same form');
  blank('<input type="file" multiple accept="image/*">');
  document.getElementById('price').type='number';
  await fillText(sample,()=>true);
  check(getFields().price.value==='45.05' && compareForm(sample).statoPrezzo==='ok','native number control');
  document.body.innerHTML='<header><button aria-haspopup="menu" aria-label="Profilo">P</button></header>';
  check(accountToggle()===document.querySelector('button'),'unique avatar button');
  document.querySelector('header').insertAdjacentHTML('beforeend','<button aria-label="User menu" aria-expanded="false">U</button>');
  check(!accountToggle(),'multiple ambiguous menus ignored');
  document.body.innerHTML='<header><button aria-expanded="false" aria-label="Menu">Altro</button></header>';
  check(!accountToggle(),'unrelated menu ignored');
  document.body.innerHTML='<main><input id="title"><textarea id="description"></textarea><input id="price">'+
    '<div data-testid="media-upload-grid"><img data-testid="media-select-photo-0--img"></div></main>';
  let protectedPhoto=false;
  try{assertEmpty(getFields());}catch{protectedPhoto=true;}
  check(protectedPhoto,'existing Vendi grid preview blocks duplicate transfer');
  const final='<button type="button" data-testid="upload-form-save-button">Carica</button>';
  document.body.innerHTML='<main><input id="title"><input id="price" value="10"><button data-testid="upload-form-save-draft-button">Salva bozza</button>'+final+'</main>';
  let pressed=0;
  document.querySelectorAll('button').forEach(el=>el.onclick=()=>pressed++);
  check(uploadButton()?.innerText==='Carica' && goToField('upload') && pressed===0,'Carica navigation cannot submit or press Save draft');
  check(goToField('price') && document.activeElement.id==='price' && document.activeElement.value==='10','price editing keeps previous value');
  document.querySelector('main').insertAdjacentHTML('beforeend',final);
  check(!goToField('upload') && !pressed,'ambiguous final buttons are ignored');
  return tests;
}
