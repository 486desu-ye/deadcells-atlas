// Test the desktop page against a synthetic WebView2 bridge, without a real game save.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
(async () => {
  const browser = await chromium.launch({channel:'msedge'});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      const bridge = new EventTarget();
      bridge.postMessage = () => {};
      window.chrome.webview = bridge;
      window.emit = data => bridge.dispatchEvent(new MessageEvent('message',{data}));
    });
    await page.goto(pathToFileURL(path.resolve(process.argv[2] || '.', 'index.html')).href);
    await page.evaluate(() => window.emit({type:'save-state',meta:{savePath:'A'},state:{ok:true,hasRun:true,bossCells:4}}));
    assert.deepEqual(errors,[]);
    assert.equal(await page.isVisible('#liveContent'),true);
    assert.equal(await page.evaluate(()=>window.DCWeb.getBC()),4);
    for (const savePath of ['A','B']) {
      await page.evaluate(savePath=>window.emit({type:'save-state',state:null,meta:{savePath,error:'busy'}}),savePath);
      assert.equal(await page.isVisible('#liveContent'),savePath==='A', 'fallback for '+savePath);
    }
    await page.evaluate(()=>window.emit({type:'host-settings',miniMode:true}));
    assert.equal(await page.isVisible('#library'),false);
    assert.equal(await page.isVisible('#live'),true);
    assert.deepEqual(errors,[]);
    console.log('PASS desktop same-slot fallback, failed switch, BC, mini mode');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
