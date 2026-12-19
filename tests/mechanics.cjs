const assert = require('node:assert/strict');
global.window={};
require('../data.js');
require('../mechanics.js');
const {provides,critical,conditions,inspect}=window.KitMechanics;
const items = new Map(window.DATA.weapons.map(w=>[w.id,w]));
for (const id of [...provides.keys(),...Object.keys(critical),...Object.keys(conditions)]) assert(items.has(id),id);
function check(id,helper,scene='regular',condition='') {
  const entries=[{w:items.get(id),condition},{w:items.get(helper)}];
  return inspect(entries,scene).checks.filter(c=>c.name===entries[0].w.zh);
}
assert.deepEqual(check('w010','w005')[0].matched,['流血']);
assert.deepEqual(check('w010','w067')[0].matched,['中毒']);
assert.equal(check('w010','w001')[0].status,'缺来源');
assert.equal(check('w010','w005','regular','中毒')[1].status,'缺来源');
assert.equal(check('w069','w001')[0].status,'有来源');
assert.equal(check('w039','w067')[0].status,'条件生效');
assert.equal(check('baseball-bat','wolf-trap')[0].status,'有来源');
assert.equal(check('baseball-bat','root-grenade','boss')[0].status,'条件生效');
assert.equal(check('baseball-bat','stun-grenade')[0].status,'有来源');
assert.equal(check('w031','ice-grenade')[0].status,'有来源');
assert.equal(check('w078','oil-grenade')[0].status,'有来源');
assert.equal(check('w004','w005')[0].status,'看场景');
assert.equal(check('w077','w001')[0].status,'看场景');
for (const w of items.values()) inspect([{w}],'regular');
console.log('PASS mechanic rules,',items.size,'items,',provides.size,'status sources');
