const assert = require('node:assert/strict');
global.window = {};
require('../data.js');
require('../route-engine.js');
const {DATA:data, AtlasRoutes:{plan,edges}} = window;
const ids = new Set(data.biomes.map(b=>b.id));
for(const [id,links] of edges){
  assert(ids.has(id));
  for(const link of links)assert(ids.has(link.to));
}
const runs = opts=>plan(data,{start:'prisoners-quarters',goal:'throne',bc:5,...opts});
const path = r=>r.steps.map(s=>s.b.id);
for(const r of data.routes){
  assert(runs({goal:r.ids.at(-1)}).some(p=>path(p).join()===r.ids.join()),r.id);
}
assert(!runs({bc:4,goal:'observatory'}).length);
assert(runs({goal:'observatory'}).length);
assert(!runs({bc:2,start:'ramparts',goal:'crypt'}).length);
assert(runs({bc:3,start:'ramparts',goal:'crypt'}).length);
assert(!runs({via:'dracula-castle',goal:'masters-keep'}).some(r=>path(r).includes('dracula-castle-late')));
assert(!runs({goal:'masters-keep',early:true}).some(r=>path(r).includes('dracula-castle-late')));
assert(!runs({goal:'crown',dlcs:[]}).length);
assert(!runs({via:'toxic-sewers',missing:['藤蔓符文']}).length);
assert(!runs({via:'clock-tower',avoid:['clock-tower']}).length);
for(const bc of [0,1,2,3,4,5])for(const priority of ['short','power','scrolls']){
  const pool=runs({bc,priority});
  const picks=window.AtlasRoutes.choices(pool,priority);
  assert.equal(picks[0].route,pool[0]);
  assert.equal(new Set(picks.map(c=>path(c.route).join())).size,3);
  assert.equal(window.AtlasRoutes.choices(pool.slice(0,1),priority).length,1);
}
const short = runs({start:'guardians-haven',priority:'short',skipStart:true})[0];
assert.deepEqual(path(short),['guardians-haven','throne']);
assert.equal(short.power,2);
assert.equal(short.fragments,0);
let total=0;
for(let bc=0;bc<=5;bc++) {
  for (const boss of data.bosses){
    const routes=runs({bc,goal:boss.biome});
    if (boss.biome!=='observatory'||bc===5) assert(routes.length,boss.zh);
    for(const [i,r] of routes.entries()){
      if(i)assert(r.scrolls<=routes[i-1].scrolls);
      assert.equal(r.scrolls,r.power+r.dual+Math.floor(r.fragments/4));
      assert(r.steps.every(s=>!s.edge||s.edge.bc<=bc));
      assert.equal(path(r).length,new Set(path(r)).size);
      assert(!(path(r).includes('dracula-castle')&&path(r).includes('dracula-castle-late')));
      total++;
    }
  }
}
console.log('PASS',total,'routes across 6 difficulties and 12 boss targets');
