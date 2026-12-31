// Runs at the end of the network-isolated browser checks with synthetic data.
export async function testPopup(launchPopup, markup) {
  const results=[];
  function check(ok,label){if(!ok)throw Error(label);results.push(label);}
  const session={},local={profile:'101',liveMode:'repost',autoDraft:true};
  let notify;
  const chrome={
    runtime:{getManifest:()=>({version:'test'}),sendMessage:async msg=>{
      if(msg.kind!=='journal')throw Error('unexpected command');
      session.journal={enabled:msg.op!=='off',events:[]};
      notify({journal:{newValue:session.journal}},'session');
      return {ok:true};
    }},
    tabs:{query:async()=>[{id:1}],sendMessage:async()=>({report:{pagina:'armadio',schede:2,proprioArmadio:true}})},
    storage:{onChanged:{addListener:fn=>notify=fn},
      local:{get:async()=>local,set:async obj=>Object.assign(local,obj)},
      session:{get:async()=>session,set:async obj=>Object.assign(session,obj)}}
  };
  document.body.innerHTML=markup;
  const id=name=>document.getElementById(name);
  const tick=()=>new Promise(resolve=>setTimeout(resolve,1));
  async function type(command){
    id('cmd').value=command;
    id('command').dispatchEvent(new Event('submit',{cancelable:true}));
    await tick();
  }
  launchPopup(chrome,{hash:''});
  await tick();
  check(id('status').textContent==='2 annunci rilevati' && id('terminal').hidden,'popup shows wardrobe');
  check(!document.querySelector('[value=check]') && document.querySelector('[value=repost]').checked,'legacy autoDraft maps to manual Repost');
  document.querySelector('[value=pause]').click();
  await tick();
  check(!local.preferences.enabled && id('run').hidden,'pause from popup');
  const previous=window.confirm;
  try {
    window.confirm=()=>true;
    document.querySelector('[value=full]').click();
    await tick();
    check(local.liveMode==='full' && local.preferences.smallFallback,'Full Process enables automatic preparation and small fallback');
    document.querySelector('[value=repost]').click();
    await tick();
    check(local.liveMode==='repost','ordinary Repost retains the confirmation');
  } finally {window.confirm=previous;}
  id('console').click();
  check(id('home').hidden && !id('logging').checked && !session.journal,'viewing the console does not start recording');
  await type('on');
  check(id('logging').checked && session.journal.enabled,'start logging');
  session.journal.events=[{at:0,code:'item'},{at:1,code:'fail'},{at:2,code:'review'}];
  notify({journal:{newValue:session.journal}},'session');
  check(id('stream').children.length===3,'live updates');
  await type('errors');
  check(id('stream').children.length===1 && id('stream').textContent.includes('ERR'),'filter errors');
  await type('tail 2');
  check(id('stream').children.length===2,'bounded tail');
  await type('help');
  check(id('stream').textContent.includes('export'),'local help');
  await type('live');
  check(id('stream').children.length===3,'return to live');
  await type('clear');
  check(!session.journal.events.length && session.journal.enabled,'clear without disabling');
  await type('off');
  check(!session.journal.enabled && !id('logging').checked,'stop logging');
  id('dashboard').click();
  check(!id('home').hidden && id('terminal').hidden,'return to wardrobe');
  return results;
}
