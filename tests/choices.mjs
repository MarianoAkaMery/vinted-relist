import { editSize } from '../dist/live/details.js';
import { fillChoices, controlsReport, detailReport } from '../dist/live/choices.js';
export async function testChoices() {
  const tests=[];
  const check=(v,name)=>{if(!v)throw Error('FAILED '+name);tests.push(name);};
  const details={Categoria:'Casa › Accessori per la casa › Decorazioni da parete › Poster e stampe',
    Colore:'Multi',Condizioni:'Ottime',Pacco:'Medio'};
  const radios='<input type="radio" name="package_size_id" id="r1"><label for="r1">Piccolo</label>'+
    '<input type="radio" name="package_size_id" id="r2"><label for="r2"><strong>Medio</strong><br>fino a 1 kg</label>';
  const source='<form><input id="title" value="Poster"><input name="price" value="45,00 €">'+
    radios.replace('id="r2"','id="r2" checked')+'</form>';
  const draft={title:'Poster',price:'45.00'};
  check(editSize(source,draft)==='Medio','read the selected parcel, ignore other sizes');
  check(editSize(source.replace(' checked',''),draft)==='','no package guess from the first radio');
  check(editSize(source.replace('id="r1"','id="r1" checked'),draft)==='','ambiguous package');
  check(!editSize(source,{...draft,title:'Different'}) && !editSize(source,{...draft,price:'48.00'}),'editor title and price must match');
  check(!editSize(source+'<input type="password">',draft),'login form ignored');
  const select=(name,label)=>'<select name="'+name+'"><option value="">Scegli</option><option value="1">'+label+'</option></select>';
  const category=select('catalog_id','Poster e stampe');
  const rest=select('status_id','Ottime')+select('color_ids','Multicolore')+radios;
  let submits=0;
  function show(html) {
    document.body.innerHTML='<header><button>Categoria</button></header><form><input id="title">'+html+
      '<button type="submit" name="category">Poster e stampe</button></form>';
    document.querySelector('form').onsubmit=e=>{e.preventDefault();submits++;};
  }
  const always=()=>true;
  show(category+rest);
  check(Object.values(controlsReport()).join(',')==='scelta,scelta,scelta,radio','four distinct controls detected');
  let result=await fillChoices(details,always);
  check(Object.values(result).every(v=>v==='ok') && document.getElementById('r2').checked,'category, condition, multi and parcel after readback');
  let changed=0;
  document.querySelector('form').onchange=()=>changed++;
  result=await fillChoices(details,always);
  check(Object.values(result).every(v=>v==='gia_presente') && !changed,'recheck makes no extra changes');
  document.getElementById('r1').checked=true;
  result=await fillChoices(details,always);
  check(result.pacco==='diverso' && document.getElementById('r1').checked && !changed,'preserve different package size');
  show(category.replace('</select>','<option value="2">Poster e stampe</option></select>')+rest);
  result=await fillChoices(details,always);
  check(result.categoria==='ambiguo' && result.colore==='attende_categoria' && !document.querySelector(':checked[value="1"]'),'duplicate categories stop dependent selection');
  show(category+rest);
  result=await fillChoices({...details,Pacco:'',Colore:'Verde, Rosso'},always);
  check(result.pacco==='senza_origine' && !document.querySelector('input:checked') && result.colore==='non_supportato','unseen size and composite colour remain manual');
  show(category+rest);
  let profile=true;
  document.querySelector('select').onchange=()=>{profile=false;};
  result=await fillChoices(details,()=>profile);
  check(result.categoria==='interrotto' && !document.querySelector('[name=status_id]').value,'account change stops subsequent choices');
  show('<input readonly id="catalog_id" aria-controls="dyn" aria-expanded="false">');
  const steps=details.Categoria.split(' › ');
  const path=[];
  const control=document.getElementById('catalog_id');
  const open=(i)=>{
    const dialog=document.createElement('div');dialog.id='dyn';dialog.setAttribute('role','listbox');
    dialog.innerHTML='<button type="button" role="option"><span>'+steps[i]+'</span></button>';
    dialog.querySelector('button').onclick=()=>{
      path.push(steps[i]);dialog.remove();
      if(i+1<steps.length){setTimeout(()=>open(i+1),25);return;}
      control.value=steps[i];control.setAttribute('aria-expanded','false');
      setTimeout(()=>control.insertAdjacentHTML('afterend',
        '<input readonly data-testid="condition-select-dropdown-input" id="status_id">'+
        '<input readonly data-testid="color-select-dropdown-input" id="color_ids">'+radios),120);
    };
    document.body.append(dialog);
  };
  control.onclick=()=>{control.setAttribute('aria-expanded','true');open(0);};
  document.querySelector('form').onclick=e=>{
    if(e.target.id==='status_id') {
      const area=document.createElement('div');area.dataset.testid='condition-select-dropdown-content';
      area.innerHTML='<button type="button" data-testid="condition-select-dropdown-row"><strong>Ottime</strong><br>Pochi segni di usura</button>';
      area.firstChild.onclick=()=>{e.target.value='Ottime';area.remove();};
      document.body.append(area);
    }
    if(e.target.id==='color_ids') {
      const area=document.createElement('div');area.dataset.testid='color-select-dropdown-content';
      area.innerHTML='<label><input type="checkbox">Multi</label><button type="button">Fatto</button>';
      area.lastChild.onclick=()=>{if(area.querySelector('input').checked)e.target.value='Multi';area.remove();};
      document.body.append(area);
    }
  };
  result=await fillChoices(details,always);
  check(path.join(' › ')===details.Categoria && result.categoria==='ok','follow all four category levels across re-renders');
  check(result.condizioni==='ok','newly mounted condition with explanatory text');
  check(result.colore==='ok','local colour checkbox with scoped confirmation');
  check(result.pacco==='ok','dynamically rendered parcel options');
  show('<input readonly id="catalog_id">');
  const menu=document.getElementById('catalog_id');
  let attempted=0;
  menu.onclick=()=>{
    document.body.insertAdjacentHTML('beforeend','<div role="listbox"><div role="option">Poster e stampe</div><div role="option">Poster e stampe</div></div>');
    document.querySelector('[role=listbox]').onclick=()=>attempted++;
  };
  result=await fillChoices(details,always);
  check(result.categoria==='ambiguo' && !attempted,'ambiguous custom options never clicked');
  show(category+'<input readonly name="color_ids">'+
    '<button type="button" data-testid="clear-color" aria-label="Rimuovi colore"></button>');
  document.querySelector('[data-testid="clear-color"]').onclick=()=>attempted++;
  document.querySelector('[name="color_ids"]').onclick=()=>{
    document.body.insertAdjacentHTML('beforeend','<div role="listbox"><label><input type="checkbox" checked>Verde</label>'+
      '<label><input type="checkbox" id="multi">Multi</label></div>');
  };
  result=await fillChoices({Categoria:details.Categoria,Colore:'Multi'},always);
  check(result.colore==='diverso' && !document.getElementById('multi').checked && !attempted,
    'preserve an existing colour hidden from the trigger and ignore its clear action');
  show(category+'<input readonly id="status_id">');
  document.getElementById('status_id').onclick=e=>{
    const row=document.createElement('div');row.dataset.testid='status-select-dropdown-content';
    row.innerHTML='<div data-testid="status-select-dropdown-row"><strong>Ottime</strong><input type="radio"></div>';
    row.querySelector('input').onchange=()=>{e.target.value='Ottime';row.remove();};
    document.body.append(row);
  };
  result=await fillChoices({Categoria:details.Categoria,Condizioni:details.Condizioni},always);
  check(result.condizioni==='ok','single radio and sibling heading in a labelled row');
  show('<input id="category" readonly>');
  document.getElementById('category').onclick=()=>{
    document.querySelector('form').insertAdjacentHTML('beforeend','<div role="listbox">'+
      '<button role="option">Poster e stampe</button><button type="submit">Poster e stampe</button>'+
      '<a href="#invalid" role="option">Poster e stampe</a><button type="button" data-testid="publish">Poster e stampe</button>'+
      '<button role="option" type="button" disabled>Poster e stampe</button></div>');
    document.querySelector('[role=listbox]').onclick=()=>attempted++;
  };
  result=await fillChoices(details,always);
  check(result.categoria==='opzione_assente' && !attempted,'submit, implicit submit, publish, disabled and link controls skipped');
  // Vendi 0.4.0: the condition trigger mounts after the old 700 ms deadline.
  // A second category control and the default parcel appear during the update.
  const lateDetails={...details,Pacco:''};
  show(category+radios+'<input id="color_ids" readonly>');
  const ownerForm=document.querySelector('form');
  let conditionClicks=0,unexpected=0;
  document.getElementById('r1').checked=true;
  document.getElementById('r1').onchange=()=>unexpected++;
  document.getElementById('color_ids').onclick=e=>{e.target.value='Multi';};
  document.querySelector('[name=catalog_id]').onchange=()=>{
    setTimeout(()=>{
      ownerForm.insertAdjacentHTML('beforeend','<button type="button" data-testid="category-info">Info categoria</button>'+
        '<input id="status_id" readonly data-testid="condition-select-dropdown-input">');
      ownerForm.querySelector('[data-testid="category-info"]').onclick=()=>unexpected++;
      const status=document.getElementById('status_id');
      status.onclick=()=>{
        setTimeout(()=>{
          const dropdown=document.createElement('div');
          dropdown.dataset.testid='condition-options';
          dropdown.setAttribute('role','radiogroup');
          dropdown.innerHTML='<label><input type="radio" name="status">Buone</label>'+
            '<label><input type="radio" name="status" id="exact"><strong>Ottime</strong><br>Pochi segni di usura</label>';
          dropdown.querySelector('#exact').onclick=()=>{
            conditionClicks++;status.value='Ottime';dropdown.remove();
          };
          dropdown.querySelector('input').onclick=()=>unexpected++;
          document.body.append(dropdown);
        },950);
      };
    },1050);
  };
  result=await fillChoices(lateDetails,always);
  check(result.condizioni==='ok' && conditionClicks===1 && !unexpected,'late Conditions field and options select Ottime once');
  check(result.categoria==='ok' && controlsReport().categoria==='scelta','secondary category info button is not a second editor');
  check(result.colore==='ok' && result.pacco==='senza_origine' && document.getElementById('r1').checked,'read back fast colour selection and leave default parcel untouched');
  const openCondition='<input id="status_id" readonly aria-expanded="true" aria-controls="opened">'+
    '<div role="listbox" id="opened"><button type="button" role="option">Ottime</button></div>';
  show('<input id="category" readonly value="Poster e stampe">'+openCondition);
  const existing=document.getElementById('status_id');
  document.getElementById('category').onclick=()=>unexpected++;
  existing.onclick=()=>unexpected++;
  document.querySelector('#opened button').onclick=()=>{existing.value='Ottime';document.getElementById('opened').remove();};
  result=await fillChoices({Categoria:lateDetails.Categoria,Condizioni:'Ottime'},always);
  check(result.condizioni==='ok' && !unexpected,'recheck uses an explicitly linked open Conditions menu');
  existing.value='Buone';
  result=await fillChoices({Categoria:lateDetails.Categoria,Condizioni:'Ottime'},always);
  check(result.condizioni==='diverso' && existing.value==='Buone' && !unexpected,'never replace a manual condition');
  show('<input name="category" value="Poster e stampe"><input name="catalog_id" value="Altro">'+openCondition);
  document.querySelector('#opened button').onclick=()=>unexpected++;
  result=await fillChoices(lateDetails,always);
  check(result.categoria==='ambiguo' && result.condizioni==='attende_categoria' && !unexpected,'conflicting category editors still block Conditions');
  show('<input name="category" value="Poster e stampe">');
  setTimeout(()=>document.querySelector('[name="category"]').value='Altro',140);
  result=await fillChoices(lateDetails,always);
  check(result.condizioni==='interrotto' && result.categoria==='da_controllare','changed category aborts delayed selection');
  // Conditions appear together with other controls carrying the catalog prefix.
  // Titles and descriptions sit next to the circles with no role=listbox.
  const source042={Categoria:details.Categoria,Condizioni:'Ottime',Colore:'Multi'};
  const visibleChoices=['Nuovo con cartellino','Nuovo senza cartellino','Ottime','Buone'];
  const mount=(trigger,extra=false)=>{
    const panel=document.createElement('div');
    for(const text of extra?[...visibleChoices,'Ottime']:visibleChoices) {
      const row=document.createElement('div');
      row.innerHTML='<div><div>'+text+'</div><div>Testo illustrativo con la parola Ottime</div></div>'+
        '<div><input type="radio" name="condition-radio" style="opacity:0"></div>';
      const radio=row.querySelector('input');
      radio.checked=trigger.value===text;
      radio.onchange=()=>{conditionClicks++;trigger.value=text;panel.remove();};
      panel.append(row);
    }
    document.body.append(panel);
    return panel;
  };
  const editor='<input id="status_id" readonly><input id="color_ids" readonly value="Multi">';
  show(category);
  const primary=document.querySelector('[name=catalog_id]');
  primary.onchange=()=>setTimeout(()=>{
    primary.insertAdjacentHTML('afterend',
      '<input data-testid="catalog-brand-dropdown-input" id="brand" value="Pokémon" readonly>'+
      '<input data-testid="catalog-material-dropdown-input" id="material" readonly>'+editor);
    const trigger=document.getElementById('status_id');
    trigger.onclick=()=>mount(trigger);
  },220);
  conditionClicks=0;
  result=await fillChoices(source042,always);
  check(result.categoria==='ok' && result.condizioni==='ok' && document.getElementById('status_id').value==='Ottime',
    'delayed catalog prefixed widgets do not cancel the original condition');
  check(conditionClicks===1 && result.colore==='gia_presente' && document.getElementById('brand').value==='Pokémon',
    'only exact radio title is selected, not text in descriptions');
  show('<input id="category" value="Originale"><input name="catalog_id" value="Altro">'+editor);
  const manual=document.getElementById('status_id');
  manual.value='Nuovo con cartellino';
  mount(manual);
  const guardClicks=conditionClicks;
  result=await fillChoices(source042,always);
  check(result.categoria==='ambiguo' && manual.value==='Nuovo con cartellino' && conditionClicks===guardClicks,
    'conflicting category leaves manual condition alone');
  result=await fillChoices(source042,always,true);
  check(result.condizioni==='ok' && conditionClicks===guardClicks+1 && manual.value==='Ottime' &&
    document.getElementById('category').value==='Originale' && document.getElementById('color_ids').value==='Multi',
    'specific gesture can apply the source condition alone');
  result=await fillChoices(source042,always,true);
  check(result.condizioni==='gia_presente' && conditionClicks===guardClicks+1,'condition retry is idempotent');
  manual.value='';
  const duplicate=mount(manual,true);
  result=await fillChoices(source042,always,true);
  check(result.condizioni==='ambiguo' && !manual.value,'duplicate condition titles blocked');
  duplicate.remove();
  mount(manual);
  result=await fillChoices(source042,()=>false,true);
  check(result.condizioni==='interrotto' && !manual.value,'specific action cannot skip session guard');
  result=await fillChoices({...source042,Condizioni:'Ottime o buone'},always,true);
  check(result.condizioni==='non_supportato' && !manual.value,'no guess for unknown condition');
  // Italian single-list widget with a visible ARIA row and a hidden radio.
  // Synthetic IDs deliberately differ from the site's numeric values.
  const source043={Categoria:'Poster e stampe',Condizioni:'Ottime'};
  const singleInput='<input id="category" value="Poster e stampe" readonly>'+
    '<div><input id="condition" data-testid="category-condition-single-list-input" readonly>'+
    '<div data-testid="category-condition-single-list-content"><div role="group" aria-label="Condizioni"></div></div></div>';
  function makeSingle(values,initiallyOpen,commit=true) {
    show(singleInput);
    const input=document.getElementById('condition'),popup=input.nextElementSibling;
    const tally={opens:0,inner:0,rows:0};
    popup.hidden=!initiallyOpen;
    input.onclick=()=>{tally.opens++;popup.hidden=!popup.hidden;};
    values.forEach((v,i)=>{
      const row=document.createElement('div'),id='condition-'+(70-i);
      row.setAttribute('role','radio');row.dataset.testid=id;row.setAttribute('aria-checked','false');
      row.innerHTML='<div data-testid="'+id+'--title">'+v+'</div><div>Nota con Ottime nel testo</div>'+
        '<label><input type="radio" aria-hidden="true" tabindex="-1"></label>';
      row.querySelector('input').onclick=()=>tally.inner++;
      row.onclick=e=>{
        tally.rows++;
        if(commit && e.target===row){input.value=v;popup.hidden=true;}
      };
      popup.firstElementChild.append(row);
    });
    return {input,popup,tally};
  }
  let example=makeSingle(['Buone','Ottime','Discrete'],false);
  result=await fillChoices(source043,always);
  const trace043=detailReport(source043).tentativoCondizioni;
  check(result.condizioni==='ok' && example.input.value==='Ottime' && example.tally.opens===1 &&
    example.tally.rows===1 && !example.tally.inner,'single-list presses the outer row exactly once');
  check(trace043.righe===3 && trace043.corrispondenze===1 && trace043.clicRiga &&
    trace043.fase==='confermata' && !JSON.stringify(trace043).includes('Ottime'),'counts survive menu unmount without listing data');
  example=makeSingle(['Ottime','Buone'],true);
  result=await fillChoices(source043,always,true);
  check(result.condizioni==='ok' && !example.tally.opens && example.tally.rows===1,'already open single-list stays open until selection');
  example=makeSingle(['Buone','Ottime','Ottime'],true);
  result=await fillChoices(source043,always,true);
  check(result.condizioni==='ambiguo' && !example.tally.rows,'ambiguous single-list stopped');
  example=makeSingle(['Ottime','Buone'],true,false);
  result=await fillChoices(source043,always,true);
  check(result.condizioni==='non_confermato' && example.tally.rows===1 && !example.popup.hidden,
    'an ignored click is not a successful selection and is not replayed');
  example=makeSingle(['Ottime','Buone'],false);
  result=await fillChoices(source043,()=>!example.tally.opens,true);
  check(result.condizioni==='interrotto' && !example.tally.rows,'session check between single-list opening and row selection');
  check(!submits,'no form submitted during detail selection');
  return tests;
}
