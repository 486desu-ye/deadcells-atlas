// Requires Playwright and Microsoft Edge. Run from the repository root.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({channel:'msedge'});
  try {
    for (const width of [1440, 375]) {
      const p = await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce'});
      p.setDefaultTimeout(5000);
      const errors = [];
      p.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
      p.on('requestfailed', r => errors.push(r.url()));
      await p.goto(pathToFileURL(path.resolve(process.argv[2] || '.', 'index.html')).href);

      const count = selector => p.locator(selector).count();
      const close = async () => {
        await p.keyboard.press('Escape');
        await p.waitForSelector('#drawer',{state:'hidden'});
      };
      const nav = async id => {
        await p.click('.hudnav a[href="#'+id+'"]');
        await p.waitForFunction(id=>document.getElementById(id).getBoundingClientRect().top < innerHeight, id);
      };
      console.log(width,'initial nodes',await count('*'));
      assert.equal(await count('#wpnGrid > *'),0);
      await p.click('.hudnav a[href="#weapons"]');
      await p.waitForFunction(() => {
        const top = document.getElementById('weapons').getBoundingClientRect().top;
        return top > -10 && top < 160;
      });
      await p.addStyleTag({content:'html{scroll-behavior:auto!important}.drawer-panel{transition:none!important}'});
      await nav('buildAssistant');
      await p.click('#kitDemo');
      assert.match(await p.innerText('#kitReport'), /提供流血/);
      assert.equal(await count('#kitReport article'),3);
      await p.selectOption('#kitScene','boss');
      assert.doesNotMatch(await p.innerText('#kitReport'),/连击/);
      await p.click('#kitSave'); await p.click('#kitClear'); await p.click('#kitRestore');
      assert.equal(await p.inputValue('#kitGear select:first-of-type >> nth=0'),'w005');
      await p.keyboard.press('/');
      assert.equal(await p.evaluate(()=>document.activeElement.id),'atlasSearch');
      for (const [q,name] of [['王手','国王之手'],['chuncuiguding','纯粹骨钉'],['ccgd','纯粹骨钉']]) {
        await p.fill('#atlasSearch',q);
        assert.ok((await p.locator('#shelfResults button').first().innerText()).includes(name));
      }
      await p.keyboard.press('Enter');
      assert.equal(await p.innerText('#drawerTitle'),'纯粹骨钉');
      await p.click('#drawerPin'); await close();
      await p.click('[data-mode=favorites]');
      assert.equal(await count('#shelfResults button'),1);
      await p.evaluate(()=>DCWeb.setBC(5));
      await nav('routes');
      await p.locator('.route-btn').first().click();
      await nav('weapons');
      await p.waitForSelector('#wpnGrid > *');
      assert.equal(await count('#wpnGrid > *'),40);
      await p.click('#wpnMore');
      assert.equal(await count('#wpnGrid > *'),80);
      await p.fill('#wpnSearch','ccgd');
      assert.equal(await p.innerText('#wpnCount'),'1 / 200');
      await p.fill('#wpnSearch','剑');
      assert.equal(await p.innerText('#wpnCount'),'11 / 200');
      await p.fill('#wpnSearch','');
      await p.click('[data-view=table]');
      assert.equal(await count('#wpnTbody tr'),200);
      assert.equal(await count('#wpnGrid > *'),0);
      await p.locator('#wpnTbody tr').nth(1).click(); await close();
      await p.reload();
      await p.addStyleTag({content:'html{scroll-behavior:auto!important}'});
      assert.equal(await p.evaluate(()=>DCWeb.getBC()),5);
      assert.match(await p.innerText('#kitReport'),/血之刃/);
      assert.equal(await p.isVisible('#routeInfo'),true);
      assert.equal(await count('#wpnTbody tr'),200);
      await p.click('[data-view=card]');
      assert.equal(await count('#wpnTbody tr'),0);
      await nav('library');
      await p.click('[data-mode=history]');
      assert.equal(await count('#shelfResults button'),2);
      await p.click('#clearRecent'); await p.click('[data-mode=favorites]');
      assert.equal(await count('#shelfResults button'),1);
      await p.click('#shelfResults button'); await p.click('#drawerPin'); await close();
      assert.equal(await count('#shelfResults button'),0);
      for(const [id,grid,n] of [['mutations','mutGrid',59],['enemies','mobGrid',69],['bosses','bossGrid',12],['achievements','achGrid',75]]) {
        await nav(id);
        assert.equal(await count('#'+grid+' > *'),n);
        await p.locator('#'+grid+(id==='achievements'?' .ach-open':' > *')).first().click();
        await p.waitForSelector('#drawerPin'); await close();
      }
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
      assert.deepEqual(errors,[]);
      console.log(width,'PASS');
      await p.close();
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
