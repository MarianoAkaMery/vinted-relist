// Produce a self-contained offline harness. The fixture never contacts a website.
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const read=path=>readFileSync(path,'utf8');
const js=read('dist/vinted.js');
const modules=js.split('// live/content.js')[0];
if (modules===js) throw Error('Run npm run build first.');
const tests=read('tests/dom.mjs').replace(/^import .*$/gm,'').replace('export async function','async function');
const choices=read('tests/choices.mjs').replace(/^import .*$/gm,'').replace('export async function','async function');
const routes=read('tests/routes.mjs').replace('export async function','async function');
const popupJS=['components/dom','live/log','popup/main'].map(name=>
  read('dist/'+name+'.js').replace(/^import .*$/gm,'').replace(/^export /gm,'')).join('\n');
const markup=read('dist/popup.html').split('<body>')[1].split('</body>')[0].replace(/<img[^>]*>/g,'');
const popupTest=read('tests/popup.mjs').replace('export async function','async function');
const testHTML=`<!doctype html><html lang="it"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; img-src data:">
<title>ReList · Test locale</title><style>body{width:860px;min-width:300px;margin:44px auto;color:#16473e;font:16px/1.6 system-ui}h1{font-size:30px}</style>
</head><body><script>
// Offscreen test runners can suspend painting. Bound only the fixture's
// animation clock, preserving a real frame when the renderer supplies it.
const nativeFrame=window.requestAnimationFrame.bind(window);
window.requestAnimationFrame=callback=>{
  let pending=true;
  const once=time=>{if(pending){pending=false;callback(time);}};
  const id=nativeFrame(once);
  setTimeout(()=>{if(pending){cancelAnimationFrame(id);once(performance.now());}},25);
  return id;
};
window.onerror=(msg,s,line)=>document.title='FAIL '+msg+' at '+line;
function launch(chrome,location,fetch){${js}}
${modules}
const {inspectItem,ownsWardrobe,gridCards,headerOwner,ownerProof,accountToggle}=module1;
const {fillText,deliverPhotos,assertEmpty,getFields,formReport,photoRoute,compareForm,uploadButton,goToField}=module2;
const {editSize}=module3;
const {fillChoices,controlsReport,detailReport}=module4;
const {cardButton,panel,closePanel}=module5;
${choices}
${tests}
${routes}
function launchPopup(chrome,location){${popupJS}}
${popupTest}
(async()=>{
  const results=[...await testPage(),...await testChoices(),...await testRoutes(launch),...await testPopup(launchPopup,${JSON.stringify(markup)})];
  document.title='PASS '+results.length;
  document.body.textContent="";
  const h=document.createElement('h1'); h.innerText='ReList · '+results.length+' checks passed'; document.body.append(h);
  for(const name of results){const row=document.createElement('div');row.innerText='✓ '+name;document.body.append(row);}
})().catch(err=>{document.title='FAIL '+err;document.body.innerText=err.stack});
})();
</script></body></html>`;
writeFileSync('tests/offline.html',testHTML);
