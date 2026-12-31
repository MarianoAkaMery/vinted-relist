import test from 'node:test';
import assert from 'node:assert/strict';
import {record,level,plain,parseCommand} from '../dist/live/log.js';

test('structured events exclude raw text, objects and arbitrary numbers',()=>{
  for(const key of ['__proto__','constructor','toString',{},'info',''])assert.equal(record(key),null);
  for(const value of ['token',12345,'https://example.org/',null,{},'ok\nsecret',2])
    assert.equal(record('profile',value).value,undefined);
  for(const value of [-1,21,0.2,NaN,Infinity,'2'])assert.equal(record('photo',value).value,undefined);
  assert.equal(record('source',20).value,20);
});
test('plain text has one row per event with a severity and a local time',()=>{
  const events=[record('item'),record('delivered',2),record('pacco','senza_origine'),record('fail','profilo')];
  assert.deepEqual(events.map(level),['INFO','OK','WARN','ERR']);
  const rows=plain(events).split('\n');
  assert.equal(rows.length,4);
  assert.match(rows[1],/^\d\d:\d\d:\d\d \[OK\] Foto passate al modulo · 2$/);
  assert.ok(rows[2].endsWith('senza origine'));
});
test('only local console commands and bounded tail arguments are recognized',()=>{
  for(const cmd of ['help','on','off','copy','export','clear','live','errors','status'])
    assert.equal(parseCommand(' '+cmd.toUpperCase()).cmd,cmd);
  assert.equal(parseCommand('tail').limit,10);
  assert.equal(parseCommand('tail 200').limit,200);
  for(const input of ['tail 201','tail -1','tail 0','on || off','eval','open x','clear;export'])
    assert.equal(parseCommand(input).cmd,'unknown');
});
