// Feed a local page to the assembled content script. "location" and "chrome"
// are function arguments in the test wrapper. No request goes to Vinted.
export async function testRoutes(launch) {
  const tests=[];
  const base='https://www.vinted.it';
  const user='101';
  const view=base+'/items/400';
  const sell=base+'/items/new';
  const wardrobe=base+'/member/'+user;
  const header='<header><a href="'+wardrobe+'">Profilo</a><a href="'+sell+'" data-testid="header-upload-item-button">Vendi</a></header>';
  const job={nonce:'xyz',tab:11,owner:user,item:'400',mode:'repost',expires:Date.now()+120000,phase:'inspect'};
  const listing=header+`<div data-testid="item-page-summary-plugin">
    <h1>Poster</h1><div data-testid="item-price">45,00 €</div><div itemprop="description">Esempio</div>
    <a href="${view}/edit">Modifica annuncio</a>
    <button id="native">Ripubblica</button><button id="delete">Elimina</button>
    </div><a href="${wardrobe}"><span data-testid="profile-username">Test</span></a>
    <img data-testid="item-photo-1--img" src="https://images1.vinted.net/first">`;
  const form=header+`<form><input id="title"><textarea name="description"></textarea><input id="price">
    <input type="file" multiple accept="image/*"><button type="submit">Vendi</button></form>`;
  function check(condition,name){if(!condition)throw Error('FAILED '+name);tests.push(name);}
  const pause=()=>new Promise(resolve=>setTimeout(resolve,240));
  let current=job;
  let native=0,deleted=0,submitted=0,uploads=0,route='',prepared,info;
  const calls=[],events=[];
  let smallFallback=true;
  const api={
    storage:{local:{get:async()=>({profile:user,preferences:{enabled:true,confirmRepost:false,smallFallback},liveMode:current?.mode||'repost',autoDraft:true})},onChanged:{addListener(){}}},
    runtime:{
      id:'test',getURL:s=>s,onMessage:{addListener(fn){info=fn;}},
      sendMessage:async msg=>{
        calls.push(msg.kind);
        if(msg.kind==='log'){events.push(msg);return {ok:true};}
        if(msg.kind==='resume')return {job:current};
        if(msg.kind==='prepare')prepared=msg.draft;
        if(msg.kind==='photo')return {data:btoa('local'),type:'image/jpeg'};
        return {ok:true};
      }
    }
  };
  function inject(href,markup,fetcher){
    document.body.innerHTML=markup;
    if(document.getElementById('native'))document.getElementById('native').onclick=()=>native++;
    if(document.getElementById('delete'))document.getElementById('delete').onclick=()=>deleted++;
    if(document.querySelector('form')){
      document.querySelector('form').onsubmit=e=>{submitted++;e.preventDefault();};
      const chooser=document.querySelector('form input[type=file]'); if(chooser) chooser.onchange=()=>uploads++;
    }
    const loc={href,origin:base,pathname:new URL(href).pathname,assign:url=>{route=url;}};
    launch(api,loc,fetcher);
  }
  current={...job,mode:'check'};
  inject(view,listing);await pause();
  check(!native&&!deleted&&!calls.includes('prepare')&&!calls.includes('resume'),'legacy check stays paused');
  current={...job};inject(view,listing);await pause();
  check(native===1&&!deleted&&calls.includes('native'),'one exact native handoff');
  current={...job,mode:'full'};inject(view,listing.replace('Ripubblica','Boost'));await pause();
  check(native===1 && !deleted && prepared?.price==='45.00' && route===sell,'no native -> prepare');
  current={...job,phase:'draft',draft:prepared};inject(sell,form);await pause();
  check(uploads===1&&!submitted&&!deleted&&document.getElementById('title').value==='Poster','fill without submit');
  current={...job,phase:'draft',draft:prepared};
  inject(sell,form.replace('accept="image/*"','hidden').replace('</header>','<input type="file" accept="image/*"></header>'));
  await pause();
  check(document.querySelector('form input[type=file]').files.length===1 && !document.querySelector('header input[type=file]').files.length,
    'upload only to seller form when header has search');
  const before=uploads;
  current={...job,phase:'draft',draft:prepared};
  inject(sell,form.replace(header,'').replace('<input type="file" multiple accept="image/*">',''));
  await pause();
  check(document.getElementById('title').value==='','waiting for profile does not modify form');
  document.body.insertAdjacentHTML('beforeend','<div id="account"><a href="'+wardrobe+'">Profilo</a></div>');
  await pause();
  check(document.getElementById('title').value==='Poster' && uploads===before,'text before control mounts');
  document.getElementById('account').remove();
  document.querySelector('form').insertAdjacentHTML('beforeend','<input type="file" hidden multiple name="photos">');
  document.querySelector('input[type=file]').onchange=()=>uploads++;
  await pause();
  check(uploads===before+1 && !submitted,'menu can close before delayed file input');
  current={...job,phase:'draft',draft:prepared};
  inject(sell,form.replace(wardrobe,base+'/member/222'));
  await pause();
  check(!document.getElementById('title').value && uploads===before+1,'different account on Vendi always stops');
  current={...job,phase:'draft',draft:prepared};
  inject(sell,form.replace('id="title"','id="title" value="Do not change"'));
  await pause();
  check(document.getElementById('title').value==='Do not change' && uploads===before+1,'do not overwrite populated form');
  // A new-document navigation from a verified listing can be checked without
  // requiring the avatar menu. All responses are synthetic and local.
  Object.defineProperty(document,'referrer',{configurable:true,value:view+'?irrelevant=true'});
  let requested;
  const html='<a href="/member/101"><span data-testid="profile-username"></span></a><a href="/items/400/edit">Edit item</a>';
  const fetcher=async (url,options)=>{
    requested={url,options};
    return {ok:true,redirected:false,url,headers:{get:()=> 'text/html'},text:async()=>html};
  };
  current={...job,phase:'draft',draft:prepared};
  inject(sell,form.replace(header,''),fetcher);
  await pause();
  check(requested?.url===view && requested.options.method==='GET' && requested.options.credentials==='same-origin' &&
    requested.options.redirect==='error','referrer query removed and redirects refused');
  check(uploads===before+2 && !submitted && !deleted,'same owner can complete the form without a visible menu');
  delete document.referrer;
  const originalCount=uploads;
  const two={...prepared,photos:[base.replace('www.vinted.it','images1.vinted.net')+'/first','https://images1.vinted.net/second']};
  current={...job,phase:'draft',draft:two};
  const twoInputs=form.replace('<input type="file" multiple','<div data-testid="photo-upload-dropzone">Trascina le foto</div><input type="file" accept="image/*"><input type="file" multiple');
  inject(sell,twoInputs);
  const p=document.getElementById('price');
  p.oninput=()=>{p.value='NaN €';};
  const count=()=>calls.filter(x=>x==='photo').length;
  const requestsBefore=count();
  const cmd=kind=>{
    let result;
    info({kind},{id:'test',url:'popup.html'},v=>result=v);
    return result;
  };
  document.querySelector('input[multiple]').onchange=()=>uploads++;
  await pause();
  const blocked=cmd('info');
  check(blocked.canReview && blocked.report.statoPrezzo==='non_numerico' &&
    blocked.report.fotoAttese===2 && blocked.report.campiFile===2 && blocked.report.areaTrascinamento &&
    blocked.report.foto && blocked.report.multiple && blocked.report.verifica==='menu' &&
    blocked.report.fotoScaricate===0 && count()===requestsBefore,'matching two-input diagnostic pauses before photo fetch');
  p.value='4500';
  cmd('review');await pause();
  check(cmd('info').report.statoPrezzo==='diverso' && uploads===originalCount && count()===requestsBefore,
    'reject wrong amount during retry');
  p.value='45,00 €';
  cmd('review');cmd('review');await pause();
  check(count()===requestsBefore+2 && uploads===originalCount+1 &&
    document.querySelector('input[multiple]').files.length===2 &&
    document.getElementById('title').value==='Poster' && !cmd('info').canReview,
    'two rapid retries transfer two ordered photos once without rewriting fields');
  current={...job,phase:'draft',draft:two};
  inject(sell,twoInputs.replace(header,'<header><button aria-expanded="false" aria-label="Profilo">A</button></header>'));
  let openings=0;
  document.querySelector('header button').onclick=e=>{
    openings++;
    e.target.setAttribute('aria-expanded','true');
    e.target.insertAdjacentHTML('afterend','<a href="'+wardrobe+'">Profilo</a>');
  };
  document.querySelector('input[multiple]').onchange=()=>uploads++;
  const amount=document.getElementById('price');
  amount.oninput=()=>{amount.value=Number(amount.value).toFixed(2).replace('.',',')+' €';};
  await pause();
  check(openings===1 && amount.value==='45,00 €' && uploads===originalCount+2 && !submitted && !deleted,
     'single account toggle, price mask and two photos, no publish');
  // New listing flow with the four missing fields and a visible seller edit link.
  const sourceEdit='<form><input id="title" value="Poster"><input name="price" value="45">'+
    '<label><input type="radio" name="package_size_id" checked>Medio</label></form>';
  const trail=['Casa','Accessori per la casa','Decorazioni da parete','Poster e stampe'];
  const original=listing.replace('Ripubblica','Boost').replace('/edit"','/edit?irrelevant=true"')+
    trail.map(t=>'<a data-testid="breadcrumb" href="/catalog">'+t+'</a>').join(' ')+
    '<div data-testid="item-attributes-color">Colore<br>Multi</div>'+
    '<div data-testid="item-attributes-status">Condizioni<br>Ottime</div>'+
    '<img data-testid="item-photo-2--img" src="https://images1.vinted.net/second">';
  let editRead;
  const getEditor=async(url,options)=>{
    editRead={url,options};
    return {ok:true,redirected:false,url,headers:{get:()=> 'text/html'},text:async()=>sourceEdit};
  };
  current={...job,mode:'full'};prepared=null;
  inject(view,original,getEditor);await pause();
  check(editRead?.url===view+'/edit' && editRead.options.method==='GET' && editRead.options.redirect==='error' &&
    editRead.options.mode==='same-origin','size read is restricted to this seller edit link');
  check(prepared?.details.Pacco==='Medio' && prepared.details.Categoria===trail.join(' › ') &&
    prepared.details.Colore==='Multi' && prepared.details.Condizioni==='Ottime','edit field appended to seller attributes');
  const selection=(key,text)=>'<select id="'+key+'"><option value="">Scegli</option><option value="1">'+text+'</option></select>';
  const attributes=selection('catalog_id','Poster e stampe')+selection('status_id','Ottime')+
    selection('color_ids','Multi')+'<label><input type=radio name="package_size" id="med">Medio</label>';
  const detailedForm=form.replace('</form>',attributes+'</form>');
  const uploadMark=uploads,downloadMark=count();
  const filled=()=>['catalog_id','status_id','color_ids'].every(k=>document.getElementById(k).value==='1') &&
    document.getElementById('med').checked;
  current={...job,phase:'draft',draft:prepared};
  inject(sell,detailedForm);
  await pause();await pause();await pause();
  check(filled() && count()===downloadMark+2 && uploads===uploadMark+1 &&
    !submitted && !deleted && !cmd('info').canComplete,'full listing -> two photos -> four exact choices without submission');
  check(events.some(e=>e.code==='delivered' && e.value===2) && events.some(e=>e.code==='review'),'photo handoff and review events');
  check(events.every(e=>Object.keys(e).every(k=>['code','kind','value'].includes(k))),'no raw page or listing payloads sent to journal');
  current={...job,phase:'draft',draft:prepared};
  inject(sell,detailedForm.replace('Poster e stampe','Categoria non disponibile'));
  await pause();
  const review=cmd('info');
  check(review.canComplete && !review.canReview && review.report.dettagli.categoria==='opzione_assente' &&
    review.report.dettagli.colore==='attende_categoria' && review.report.fotoPassateAlModulo===2 &&
    review.report.controlli.pacco==='radio','one metadata retry point after delivery, dependent fields wait');
  const diagnostic=JSON.stringify(review.report);
  check(!/Poster|Ottime|Medio|images1|\/member\//.test(diagnostic),'detail diagnostics contain no item data or URLs');
  const fixed=document.getElementById('catalog_id');
  fixed.options[1].text='Poster e stampe';
  fixed.selectedIndex=1;
  let additional=0;
  document.querySelector('form').addEventListener('change',()=>additional++);
  cmd('complete');cmd('complete');cmd('review');
  await pause();await pause();await pause();
  check(filled() && additional===3 && !cmd('info').canComplete && !cmd('info').canReview &&
    count()===downloadMark+4 && uploads===uploadMark+2 && !submitted && !deleted,
    'double detail retry after manual category does not repeat photos or change category');
  current={...job,mode:'full'};prepared=null;
  inject(view,original,async(url)=>({ok:true,redirected:true,url,headers:{get:()=> 'text/html'},text:async()=>sourceEdit}));
  await pause();
  check(prepared && !prepared.details.Pacco && prepared.photos.length===2,'unverified edit response leaves source data untouched');
  // The badge is a separate node. Never infer the original size from it.
  const small='<div class="web_ui__Cell__cell" data-testid="1-package-size--cell">'+
    '<div data-testid="1-package-size--cell--title"><span>Consigliato</span><span class="web_ui__Text__title">Piccola</span></div>'+
    '<label><input id="package_type_selector_1" type="radio"></label></div>';
  const last='<button type="button" data-testid="upload-form-save-button">Carica</button>';
  const missing=detailedForm.replace('</form>',small+last+'</form>');
  current={...job,phase:'draft',draft:prepared};
  inject(sell,missing);
  let presses=0;
  document.querySelector('[data-testid="upload-form-save-button"]').onclick=()=>presses++;
  await pause();await pause();await pause();
  check(document.getElementById('package_type_selector_1').checked && !document.getElementById('med').checked &&
    !prepared.details.Pacco && events.some(e=>e.code==='fallback'),'Piccola as default without changing original snapshot');
  check(!calls.includes('publish') && !presses && !submitted && !deleted,'manual mode never publishes');
  smallFallback=false;
  current={...job,phase:'draft',draft:prepared};
  inject(sell,missing);
  await pause();await pause();await pause();
  check(!document.getElementById('package_type_selector_1').checked,'optional package fallback can be disabled');
  smallFallback=true;
  // Explicit action is independent of category consent and does not replay the photo batch.
  const cnt042=count(),up042=uploads;
  current={...job,phase:'draft',draft:prepared};
  inject(sell,detailedForm.replace('Poster e stampe','Altra categoria').replace('id="status_id"><option value="">Scegli',
    'id="status_id"><option value="old" selected>Nuovo con cartellino'));
  await pause();
  const action042=cmd('info');
  check(action042.conditionAction==='Ottime' && !JSON.stringify(action042.report).includes('Ottime'),
    'one original target offered outside the shareable diagnostic');
  const apply042=target=>info({kind:'condition',target},{id:'test',url:'popup.html'},()=>{});
  apply042('Buone');await pause();
  check(document.getElementById('status_id').value==='old','stale popup target ignored');
  apply042('Ottime');apply042('Ottime');await pause();
  check(document.getElementById('status_id').value==='1' && !document.getElementById('color_ids').value &&
    !document.getElementById('catalog_id').value && uploads===up042+1 && count()===cnt042+2 &&
    !cmd('info').conditionAction && !submitted && !deleted,'only condition changed with no second upload');
  cmd('complete');await pause();
  // Full route with local preview images, a one-shot grant and inert Vinted controls.
  const gridHTML='<div data-testid="media-upload-grid">'+[0,1].map(i=>
    '<img width="40" height="40" data-testid="media-select-photo-'+i+'--img" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==#'+i+'">').join('')+'</div>';
  const autoForm=missing.replace('</form>','<input type="checkbox" name="bump"><button data-testid="upload-form-save-draft-button" type="button">Salva bozza</button></form>');
  function startFull(paid=false) {
    current={...job,mode:'full',phase:'draft',draft:prepared};
    inject(sell,autoForm);
    document.querySelector('[data-testid="upload-form-save-button"]').onclick=()=>presses++;
    document.querySelector('[data-testid="upload-form-save-draft-button"]').onclick=()=>deleted++;
    document.querySelector('[name=bump]').checked=paid;
    const input=document.querySelector('[type=file]');
    input.onchange=()=>{
      input.insertAdjacentHTML('afterend',gridHTML);
      const radio=document.getElementById('package_type_selector_1');
      radio.onchange=()=>{radio.disabled=true;radio.style.display='none';};
    };
  }
  startFull(true);
  for(let i=0;i<5;i++)await pause();
  check(!presses && !calls.includes('publish') && events.some(e=>e.code==='blocked'&&e.value==='promozione'),'promotion blocks final click');
  startFull();
  for(let i=0;i<5;i++)await pause();
  document.querySelector('#price').value='777';
  await pause();await pause();
  check(!presses && !calls.includes('publish') && events.some(e=>e.code==='blocked'&&e.value==='campi'),'edited price aborts countdown');
  startFull();
  for(let i=0;i<22 && !presses;i++)await pause();
  await pause();
  check(presses===1 && calls.filter(k=>k==='publish').length===1 && !deleted && !submitted &&
    events.some(e=>e.code==='clicked'),'one Carica activation, no generic submission, paid action or draft click');
  current=undefined;
  const grid=id=>`<div data-testid="grid-item"><div style="position:relative"><a data-testid="product-item-id-${id}--overlay-link" href="${base}/items/${id}">Poster</a></div></div>`;
  inject(wardrobe,header+grid('400'));await pause();
  let status;
  const read=()=>info({kind:'info'},{id:'test',url:'popup.html'},x=>status=x);
  read();check(status.report.pulsanti===1,'first render');
  document.body.insertAdjacentHTML('beforeend',grid('401'));await pause();
  read();check(status.report.pulsanti===2,'second dynamic card');
  document.querySelector('header a').setAttribute('href',base+'/member/222');await pause();
  read();check(status.report.pulsanti===0,'account switch');
  return tests;
}
