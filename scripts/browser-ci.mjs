// Use a fresh browser profile. No real Vinted pages, user data or accounts.
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const unpacked=resolve('releases/unpacked');
const context=await chromium.launchPersistentContext('', {
  channel:'chromium',headless:true,
  args:['--disable-extensions-except='+unpacked,'--load-extension='+unpacked]
});
try {
  const worker=context.serviceWorkers()[0] || await context.waitForEvent('serviceworker',{timeout:15000});
  const base=new URL(worker.url());
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('/popup.html',base).href);
  await page.locator('#console').click();
  for(const [command,label] of [['on','ON'],['off','OFF']]){
    await page.locator('#cmd').fill(command);
    await page.locator('#cmd').press('Enter');
    await page.waitForFunction(expected=>document.querySelector('#powerLabel').textContent===expected,label);
  }
  await page.goto(pathToFileURL(resolve('tests/offline.html')).href);
  await page.waitForFunction(()=>/^(PASS|FAIL)/.test(document.title),null,{timeout:90000});
  const result=await page.title();
  assert.match(result,/^PASS [1-9]\d*$/);
  assert.deepEqual(errors,[]);
  console.log(result);
} finally {
  await context.close();
}
