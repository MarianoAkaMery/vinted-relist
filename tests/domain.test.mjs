import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import { memberId,itemId,photoAllowed,uniquePhotos,euro,nativeLabel,unavailable,isNew,formAmount,sameText } from '../dist/live/domain.js';
test('manifest loads only the Italian site and does not request cookie access',()=>{
  const data=JSON.parse(readFileSync('dist/manifest.json'));
  assert.equal(data.manifest_version,3);
  assert.deepEqual(data.permissions,['storage']);
  assert.deepEqual(data.content_scripts[0].matches,['https://www.vinted.it/*']);
  for(const path of [data.background.service_worker,data.action.default_popup,...data.content_scripts[0].js])assert.ok(existsSync('dist/'+path));
});
test('URL identity remains a string, and the slug is optional',()=>{
  assert.equal(itemId('/items/1234567890-posters?test=1'),'1234567890');
  assert.equal(itemId('/items/1234567891'),'1234567891');
  assert.equal(memberId('/member/123456789'),'123456789');
  assert.equal(itemId('/items/1234567890/edit'),'');
  assert.equal(memberId('/member/signup/select_type'),'');
  assert.equal(itemId('https://www.vinted.it.example.com/items/1234567890'),'');
  assert.equal(itemId('https://attacker@www.vinted.it/items/1234567890'),'');
  assert.equal(isNew('/items/new'),true);
  assert.equal(isNew('https://example.com/items/new'),false);
});
test('seller price is parsed without mixing in a buyer fee',()=>{
  for (const [s,v] of [['45,00 €','45.00'],['€45.00','45.00'],['1.234,25 €','1234.25'],['€1,234.25','1234.25'],['€45.00 €47.95',''],['0 €',''],['30.001,00 €',''],['45 USD','']]) assert.equal(euro(s),v,s);
});
test('photo index and origin are validated',()=>{
  const a='https://images1.vinted.net/a',b='https://images2.vinted.net/b';
  assert.deepEqual(uniquePhotos([{index:2,src:b},{index:1,src:a}]),[a,b]);
  assert.deepEqual(uniquePhotos([{index:2,src:b}]),[]);
  assert.deepEqual(uniquePhotos([{index:1,src:a},{index:1,src:b}]),[]);
  assert.equal(photoAllowed('https://images1.vinted.net.other.test/a'),false);
  assert.equal(photoAllowed('http://images1.vinted.net/a'),false);
  assert.equal(photoAllowed('data:text/plain,hi'),false);
});
test('paid actions, removal, partial labels and unavailable items stay excluded',()=>{
  for(const word of ['Boost','Buy now','Conferma','Vendi subito','Ripubblica · 1 €','Elimina','Report item'])assert.ok(!nativeLabel(word));
  for(const word of ['Ripubblica','Rimetti in vendita','Relist item'])assert.ok(nativeLabel(word));
  for(const word of ['Sold','Reserved','Venduto','Nascosto','Bozza'])assert.ok(unavailable(word));
  assert.ok(!unavailable('Non venduto'));
});
test('form values accept equivalent decimal displays with no money rounding',()=>{
  for (const raw of ['45','45.00','45.0','45,0','45,00 €','€ 45,00','45 EUR','045,00','45 euro','45\u00a0€','\u200e45\u202f€'])
    assert.equal(formAmount(raw),'45.00',raw);
  for (const raw of ['45.05','45,05','EUR 45,05'])
    assert.equal(formAmount(raw),'45.05',raw);
  for (const raw of ['1.245,25 €','1,245.25','1\u202f245,25']) assert.equal(formAmount(raw),'1245.25',raw);
});
test('NaN and altered prices are never equivalent to the original',()=>{
  for(const raw of ['NaN €','NaN euro','45.5.0','5 0','€ 45 €','-45','45 USD','Infinity','','45,0x']) assert.equal(formAmount(raw),'',raw);
  for(const raw of ['0.45','4500','45,01','47,95 €','4.500,00 €']) assert.notEqual(formAmount(raw),'45.00',raw);
});
test('text tolerates presentation whitespace while guarding meaningful changes',()=>{
  assert.equal(sameText('  Due\r\nrighe\u00a0qui ','Due righe qui'),true);
  assert.equal(sameText('Poke\u0301mon','Pokémon'),true);
  assert.equal(sameText('Set completo','Set incompleto'),false);
  assert.equal(sameText('Carta #3','Carta #2'),false);
  assert.equal(sameText('',''),false);
});
