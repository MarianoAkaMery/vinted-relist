const styles=`
  :host{all:initial;font:14px/1.45 Arial,sans-serif;color:#102f29}
  *{box-sizing:border-box}
  button,h2,header{font:bold 13px/1.35 Consolas,"Liberation Mono",monospace}
  button{cursor:pointer;border:2px solid #102f29;color:#f7ffd0;background:#20533e;padding:8px 11px;box-shadow:0 3px #102f29,inset 0 2px #428155}
  button:focus-visible{outline:2px dashed currentColor;outline-offset:-4px}
  button:hover{background:#286444}button:active{transform:translateY(2px);box-shadow:none}
  button:disabled{opacity:.65;cursor:progress}
  .secondary,.card{color:#102f29;background:#cce787;box-shadow:0 2px #102f29,inset 0 2px #f7ffd0}
  .secondary:hover,.card:hover{background:#e9f9af}
  .card{position:absolute;z-index:5;right:9px;top:9px;padding:6px 9px;display:flex;align-items:center}
  .card:before{content:"";margin-right:7px;width:8px;height:10px;background:currentColor;clip-path:polygon(0 0,25% 0,25% 20%,60% 20%,60% 40%,100% 40%,100% 60%,60% 60%,60% 80%,25% 80%,25% 100%,0 100%)}
  aside{position:fixed;top:12px;left:12px;z-index:2147483640;padding:0 16px 16px;width:min(380px,calc(100vw - 32px));max-height:46vh;overflow:auto;background:#e9f9af;border:3px solid #102f29;box-shadow:4px 4px #102f29,0 6px 26px #102f2938}
  header,footer{display:flex;align-items:center}
  header{position:sticky;top:0;z-index:1;justify-content:space-between;background:#20533e;color:#f7ffd0;margin:0 -16px 14px;padding:7px 10px 8px 15px;border-bottom:3px solid #102f29;letter-spacing:1px}
  header:after{content:"";flex:1;height:8px;background:repeating-linear-gradient(115deg,transparent 0 4px,#a8cc70 4px 6px);margin:0 12px}
  header button{order:1;padding:0 6px;font-size:17px}
  h2{font-size:18px;margin:0 0 7px}
  p{white-space:pre-line;margin:0;overflow-wrap:anywhere}
  footer{flex-wrap:wrap;gap:8px}
  footer:not(:empty){margin:14px 0 3px}
  aside.mini{width:auto;padding:0;max-height:none}
  .mini header{margin:0;border-bottom:0}
  .mini header:after,.mini>:not(header){display:none}
  .mini header span{margin-right:12px}
  header button+button{margin-left:7px}
  @media(max-width:600px){aside{max-height:38vh;font-size:13px}}
`;
function root() {
  const host=document.createElement('span');
  const shadow=host.attachShadow({mode:'closed'});
  const css=document.createElement('style');css.textContent=styles;
  shadow.append(css);
  return {host,shadow};
}
function action(text:string,fn:()=>void,cls='') {
  const b=document.createElement('button');b.type='button';b.textContent=text;b.className=cls;
  b.addEventListener('click',e=>{
    e.preventDefault();e.stopPropagation();
    if (e.isTrusted && !b.disabled) fn();
  });
  return b;
}
export function cardButton(label:string,id:string,run:()=>void) {
  const {host,shadow}=root();
  const b=action(label,run,'card');
  b.setAttribute('aria-label', label+' · articolo '+id);
  shadow.append(b);
  return {host,b};
}
let displayed:HTMLElement|undefined;
let collapsed=false;
export function closePanel() {displayed?.remove();displayed=undefined;}
export function panel(heading:string,body:string,actions:[string,()=>void][]=[],
  onClose?:()=>void) {
  closePanel();
  const {host,shadow}=root();
  const box=document.createElement('aside');
  const header=document.createElement('header');
  const brand=document.createElement('span');
  const close=action('×',()=>{closePanel();onClose?.();},'secondary');
  close.setAttribute('aria-label','Chiudi');
  const toggle=action('',()=>{collapsed=!collapsed;resize();},'secondary');
  function resize(){
    box.classList.toggle('mini',collapsed);
    toggle.textContent=collapsed?'+':'−';
    toggle.setAttribute('aria-expanded',String(!collapsed));
    toggle.setAttribute('aria-label',collapsed?'Espandi':'Riduci');
    brand.textContent=collapsed?'RELIST':'RELIST / VINTED IT';
  }
  // Keep the user's choice across progress updates, reveal actionable prompts.
  if(actions.length || !onClose || heading==='Apri il menu del profilo')collapsed=false;
  resize();
  header.append(brand,toggle,close);
  const title=document.createElement('h2');title.textContent=heading;
  const message=document.createElement('p');message.textContent=body;message.setAttribute('role','status');
  box.append(header,title,message);
  const buttons=document.createElement('footer');
  for(const [name,fn] of actions) buttons.append(action(name,fn));
  if(actions.length)box.append(buttons);
  shadow.append(box);document.body.append(host);displayed=host;
}
