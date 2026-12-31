import test from 'node:test';
import assert from 'node:assert/strict';
import {sameChoice,wanted,sizeLabel,splitCategory} from '../dist/live/details.js';

test('seller breadcrumb accepts only the right leaf or an exact trailing path',()=>{
  const trail='Casa › Accessori per la casa › Decorazioni da parete › Poster e stampe';
  assert.equal(splitCategory(trail).length,4);
  assert.ok(sameChoice('categoria','Poster e stampe',trail));
  assert.ok(sameChoice('categoria','Decorazioni da parete > Poster e stampe',trail));
  for(const s of ['Altri poster e stampe','Decorazioni da parete','Altro › Poster e stampe','Poster',''])
    assert.equal(sameChoice('categoria',s,trail),false);
});
test('explicit condition aliases and multi colour',()=>{
  const d={Condizioni:'Ottime',Colore:'Multi'};
  assert.equal(wanted(d,'condizioni'),'Ottime');
  assert.equal(wanted({Condizione:'Buone'},'condizioni'),'Buone');
  assert.equal(wanted({...d,Condizione:'Buone'},'condizioni'),'');
  assert.ok(sameChoice('colore','Multicolore',d.Colore));
  assert.ok(!sameChoice('colore','Multicolore, verde',d.Colore));
  assert.ok(!sameChoice('condizioni','Ottime condizioni',d.Condizioni));
});
test('parcel size requires an explicit recognised choice',()=>{
  assert.equal(wanted({Peso:'2 kg'},'pacco'),'');
  assert.equal(wanted({'Dimensioni del pacco':'Medio'},'pacco'),'Medio');
  assert.equal(sizeLabel(['Medio','Piccolo']),'');
  assert.equal(sizeLabel(['0.5 kg']),'');
  assert.equal(sizeLabel(['Pacco grande']),'Grande');
  assert.equal(sizeLabel(['2']),'');
});

test('accept exact Italian package headings with either gender but never infer from a badge',()=>{
  assert.equal(sizeLabel(['Piccola']),'Piccolo');
  assert.equal(sizeLabel(['Media']),'Medio');
  assert.equal(sizeLabel(['Consigliato']),'');
  assert.equal(sizeLabel(['Piccola','Media']),'');
  assert.equal(sizeLabel(['Voluminoso e pesante']),'');
});
