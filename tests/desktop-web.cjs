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
      window.sent = []; bridge.postMessage = msg => window.sent.push(msg);
      window.chrome.webview = bridge;
      window.emit = data => bridge.dispatchEvent(new MessageEvent('message',{data}));
    });
    await page.goto(pathToFileURL(path.resolve(process.argv[2] || '.', 'index.html')).href);
    await page.evaluate(() => window.emit({type:'save-state',meta:{savePath:'A'},state:{ok:true,hasRun:true,bossCells:4,level:{id:"AncientTemple"},stats:{brutality:10},equipment:[{itemId:"Bleeder",category:"weapon",slot:0,affixes:["Equipped"]}]}}));
    assert.deepEqual(errors,[]);
    assert.equal(await page.isVisible('#liveContent'),true);
    assert.equal(await page.evaluate(()=>window.DCWeb.getBC()),4);
    await page.check('#planLive');
    assert.equal(await page.locator('.route-stop.here').count(),1);
    assert.equal(await page.locator('#planResult li').first().getAttribute('data-area'),'sanctuary');
    assert.equal(await page.inputValue('#planStart'),'sanctuary');
    assert.equal(await page.evaluate(()=>sent.filter(m=>m.type==='set-bc').length),1);
    await page.getByRole('button',{name:'下一条',exact:true}).click();
    const chosen=await page.locator('#planResult li').evaluateAll(nodes=>nodes.map(n=>n.dataset.area));
    await page.evaluate(()=>emit({type:'save-state',meta:{savePath:'A',updatedAt:'new'}}));
    assert.deepEqual(await page.locator('#planResult li').evaluateAll(nodes=>nodes.map(n=>n.dataset.area)),chosen);
    await page.selectOption('#planGoal','observatory');
    await page.uncheck('#planLive');
    assert.equal(await page.isEnabled('#skipStart'),true);
    assert.equal(await page.inputValue('#planStart'),'prisoners-quarters');
    await page.selectOption('#planGoal','throne');
    await page.check('#planLive');
    await page.check('#kitLive');
    assert.match(await page.innerText('#kitReport'),/血之刃/);
    for (const savePath of ['A','B']) {
      await page.evaluate(savePath=>window.emit({type:'save-state',state:null,meta:{savePath,error:'busy'}}),savePath);
      assert.equal(await page.isVisible('#liveContent'),savePath==='A', 'fallback for '+savePath);
    }
    assert.match(await page.innerText('#planResult'),/没有可定位/);
    assert.doesNotMatch(await page.innerText('#kitReport'),/血之刃/);
    await page.evaluate(()=>window.emit({type:'host-settings',miniMode:true}));
    assert.equal(await page.isVisible('#library'),false);
    assert.equal(await page.isVisible('#live'),true);
    await page.evaluate(()=>window.emit({type:'host-settings',miniMode:true,overlay:{
      scale:120, opacity:70, stats:true, equipment:false, mutations:false, passKey:false, toggleKey:true
    }}));
    assert.equal(await page.isDisabled('[data-pref=pass]'), true);
    assert.equal(await page.inputValue('[data-pref=opacity]'), '70');
    assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('omit-equipment')),true);
    await page.click('#overlaySettings summary');
    await page.check('[data-pref=follow]');
    assert.deepEqual(await page.evaluate(()=>window.sent.at(-1)),{type:'overlay',key:'follow',value:true});
    assert.deepEqual(errors,[]);
    console.log('PASS desktop same-slot fallback, failed switch, BC, mini mode');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
