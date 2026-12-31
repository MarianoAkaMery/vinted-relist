import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
let dispatch,removed,changed;
const memory={};
const state={liveMode:'repost',profile:'101'};
const storage=s=>({
  async get(args){return structuredClone(Object.fromEntries([args].flat().map(k=>[k,s[k]])));},
  async set(v){Object.assign(s,structuredClone(v));},
  async remove(key){delete s[key];}
});
globalThis.chrome={
  storage:{local:storage(state),session:storage(memory),onChanged:{addListener:fn=>changed=fn}},
  runtime:{id:'localtest',getURL:path=>'chrome-extension://localtest/'+path,onMessage:{addListener:fn=>dispatch=fn}},
  tabs:{onRemoved:{addListener:fn=>removed=fn}}
};
await import('../dist/live/worker.js');
const root='https://www.vinted.it';
function call(kind,url,extra={},id=1) {
  return new Promise(resolve=>{
    const accepted=dispatch({kind,...extra},{id:'localtest',tab:{id},url:root+url,frameId:0},resolve);
    if(!accepted)resolve('refused');
  });
}
const start=(item='400',tab=1)=>call('start','/member/101',{item,owner:'101'},tab);
const view='/items/400-test';
const draft={owner:'101',id:'400',title:'Poster',description:'Original print',price:'45.00',photos:['https://images1.vinted.net/1'],details:{}};
test.beforeEach(()=>{for(const key of Object.keys(memory))delete memory[key];state.liveMode='repost';state.profile='101';});
test('two simultaneous tab starts have exactly one winner',async()=>{
  const runs=await Promise.all([start('400',1),start('401',2)]);
  assert.equal(runs.filter(r=>r.job).length,1);
  assert.equal(runs.filter(r=>r.error).length,1);
});
test('the removed check mode is paused and a stale intent cannot enable publishing',async()=>{
  state.liveMode='check';
  assert.ok((await start()).error);
  state.liveMode='full';
  assert.ok((await start()).error);
  assert.equal(memory.job,undefined);
});
test('Full Process grants one click only for the same filled job, tab and profile',async()=>{
  state.liveMode='full';
  const launch=()=>call('start','/member/101',{item:'400',owner:'101',automatic:true});
  const {job:{nonce}}=await launch();
  const publish=(tab=1)=>call('publish','/items/new',{nonce},tab);
  assert.ok((await call('prepare',view,{nonce,draft})).ok);
  assert.ok((await publish()).error);
  assert.ok((await call('fill','/items/new',{nonce})).ok);
  assert.ok((await publish(2)).error);
  assert.ok((await call('publish','/items/new',{nonce:'other'})).error);
  const runs=await Promise.all([publish(),publish()]);
  assert.equal(runs.filter(r=>r.ok).length,1);
  assert.equal(memory.job,undefined);
  assert.ok((await launch()).error);
});
test('no publication in manual mode, even after upgrading from autoDraft',async()=>{
  state.autoDraft=true;
  const {job:{nonce}}=await start();
  await call('prepare',view,{nonce,draft});
  await call('fill','/items/new',{nonce});
  assert.ok((await call('publish','/items/new',{nonce})).error);
  delete state.autoDraft;
});
test('a different account, tab, item or stale nonce cannot consume a job',async()=>{
  const {job}=await start();
  for(const args of [[view,{nonce:job.nonce},2],['/items/401',{nonce:job.nonce}],[view,{nonce:'bad'}]])
    assert.ok((await call('native',...args)).error);
  state.profile='123';
  assert.ok((await call('native',view,{nonce:job.nonce})).error);
});
test('resuming a different route cancels the job',async()=>{
  await start();
  assert.deepEqual(await call('resume','/items/401'),{});
  assert.equal(memory.job,undefined);
});
test('a native click cannot replay after a reload or second operation',async()=>{
  const {job}=await start();
  assert.ok((await call('native',view,{nonce:job.nonce})).ok);
  assert.equal(memory.job,undefined);
  const next=await start();
  assert.ok((await call('native',view,{nonce:next.job.nonce})).error);
});
test('a form handoff cannot fetch arbitrary or out of range photos or run twice',async()=>{
  const {job:{nonce}}=await start();
  assert.ok((await call('prepare',view,{nonce,draft:{...draft,photos:['https://bad.example/x']}})).error);
  assert.ok((await call('prepare',view,{nonce,draft})).ok);
  const form='/items/new';
  assert.deepEqual((await call('resume',form)).job.draft,draft);
  assert.ok((await call('photo',form,{nonce,index:0})).error);
  assert.ok((await call('fill',form,{nonce})).ok);
  assert.ok((await call('fill',form,{nonce})).error);
  assert.ok((await call('photo',form,{nonce,index:2})).error);
  assert.deepEqual(await call('resume',form),{});
  assert.equal(memory.job,undefined);
});
test('closed tabs, account changes and timeouts invalidate the job',async()=>{
  await start();removed(1);
  assert.deepEqual(await call('resume',view),{});
  await start();changed({profile:{oldValue:'101'}},'local');
  assert.deepEqual(await call('resume',view),{});
  await start();memory.job.expires=Date.now()-1;
  assert.deepEqual(await call('resume',view),{});
});
test('worker retrieves only the selected image, with no credentials or redirects',async()=>{
  const {job:{nonce}}=await start();
  await call('prepare',view,{nonce,draft});
  await call('fill','/items/new',{nonce});
  let observed;
  const previousFetch=globalThis.fetch;
  globalThis.fetch=async (url,options)=>{
    observed={url,options};return new Response('synthetic',{status:200,headers:{'Content-Type':'image/jpeg'}});
  };
  globalThis.createImageBitmap=async()=>({close(){}});
  try {
    const photo=await call('photo','/items/new',{nonce,index:0,source:'https://bad.example/x'});
    assert.equal(observed.url,draft.photos[0]);
    assert.equal(observed.options.credentials,'omit');
    assert.equal(observed.options.redirect,'error');
    assert.equal(atob(photo.data),'synthetic');
  } finally {globalThis.fetch=previousFetch;delete globalThis.createImageBitmap;}
});

function control(op,hash=''){
  return new Promise(resolve=>{
    const url=chrome.runtime.getURL('popup.html')+hash;
    if(!dispatch({kind:'journal',op},{id:'localtest',url},resolve))resolve('refused');
  });
}
const log=(code,value)=>call('log',view,{code,value});
test('session logging is opt-in and only the extension UI can control it',async()=>{
  await log('photo',1);
  assert.equal(memory.journal,undefined);
  assert.equal(await call('journal',view,{op:'on'}),'refused');
  assert.equal(await control('delete'),'refused');
  assert.deepEqual(await control('on','#terminal'),{ok:true});
  await log('text','sensitive');
  await log('untrusted');
  assert.deepEqual(memory.journal.events.map(e=>e.code),['recording','text']);
  assert.equal(JSON.stringify(memory.journal).includes('sensitive'),false);
});
test('concurrent log writes stay ordered and capped, clearing leaves a job intact',async()=>{
  const {job}=await start();
  await control('on');
  await Promise.all(Array.from({length:211},(_,i)=>log('photo',i%20+1)));
  assert.deepEqual(memory.journal.events.map(e=>e.value),Array.from({length:200},(_,i)=>(i+11)%20+1));
  await control('clear');
  assert.deepEqual(memory.journal,{enabled:true,events:[]});
  await log('profile','menu');
  await control('off');
  assert.deepEqual(memory.journal,{enabled:false,events:[]});
  assert.deepEqual(memory.job,job);
});
test('disconnecting the profile clears the journal and invalidates the job',async()=>{
  await start();
  await control('on');
  changed({profile:{oldValue:'101'}},'local');
  await log('review');
  assert.deepEqual(memory.journal,{enabled:false,events:[]});
  assert.deepEqual(await call('resume',view),{});
});
