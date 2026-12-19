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
      const slots = p.locator('#kitGear select');
      await slots.nth(0).selectOption('w010');
      await slots.nth(2).selectOption('w005');
      assert.doesNotMatch(await p.innerText('#kitReport'),/需要中毒/);
      await slots.nth(0).selectOption('baseball-bat');
      await slots.nth(4).selectOption('wolf-trap');
      assert.match(await p.innerText('#kitReport'),/提供定身/);
      await p.click('#kitDemo');
      assert.match(await p.innerText('#kitReport'), /提供流血/);
      assert.equal(await count('#kitReport article'),3);
      await p.selectOption('#kitScene','boss');
      assert.doesNotMatch(await p.innerText('#kitReport'),/连击/);
      await p.click('#kitSave'); await p.click('#kitClear'); await p.click('#kitRestore');
      assert.equal(await p.inputValue('#kitGear select:first-of-type >> nth=0'),'w005');
      await slots.nth(0).selectOption('w010');
      await p.check('#kitCompare');
      assert.equal(await count('.kit-compare > div'),2);
      assert.match(await p.innerText('.kit-compare'),/施虐者匕首/);
      await p.uncheck('#kitCompare');
      await p.selectOption('#kitSlot','1');
      await p.click('#kitSave');
      await p.selectOption('#kitSlot','0');
      await p.click('#kitRestore');
      assert.equal(await slots.nth(0).inputValue(),'w005');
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
      await nav('dynamic');
      assert.equal(await count('.route-choice'),3);
      assert.equal(await count('.route-tree > .branch > .branch-line'),1);
      await p.locator('.route-choice').nth(1).click();
      const routeIds=()=>p.locator('#planResult li').evaluateAll(ns=>ns.map(n=>n.dataset.area));
      const favorite=await routeIds();
      await p.click('#bookmarkPlan');
      assert.equal(await p.innerText('#savedCount'),'1');
      await p.selectOption('#planVia','clock-tower');
      await p.click('#planShelf summary');
      await p.locator('.saved-row button').first().click();
      assert.deepEqual(await routeIds(),favorite);
      assert.equal(await p.getAttribute('#bookmarkPlan','aria-pressed'),'true');
      await p.click('#planShelf summary');
      await p.click('#planReset');
      await p.selectOption('#planDrop',{label:'第 5 个起源细胞（4 BC） · 巨人'});
      assert.match(await p.innerText('#planResult'),/需要在 4 BC/);
      await p.evaluate(()=>DCWeb.setBC(4));
      assert.ok(await count('#planResult [data-area=guardians-haven]'));
      await p.click('#planReset');
      await p.evaluate(()=>DCWeb.setBC(5));
      await p.selectOption('#planGoal','observatory');
      assert.equal(await p.locator('#planResult li').last().getAttribute('data-area'),'observatory');
      await p.evaluate(()=>DCWeb.setBC(4));
      assert.match(await p.innerText('#planResult'),/需要 5 BC/);
      await p.evaluate(()=>DCWeb.setBC(5));
      await p.click('#planReset');
      await p.selectOption('#planVia','clock-tower');
      assert.equal(await count('#planResult [data-area=clock-tower]'),1);
      await p.click('#planOptions summary');
      await p.check('#planAvoid input[value=clock-tower]');
      assert.match(await p.innerText('#planResult'),/没有符合/);
      await p.click('#planReset');
      await p.selectOption('#planDrop',{label:'连射弩 · 黑暗追踪者'});
      assert.match(await p.innerText('#planResult'),/◆ /);
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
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
      assert.equal(await p.textContent('#savedCount'),'1');
      await p.locator('.saved-row button').last().evaluate(b=>b.click());
      assert.equal(await p.textContent('#savedCount'),'0');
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
