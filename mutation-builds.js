/* 3.5 装备变异分析：常规通关优先；双色装备按主属性分别列出。 */
(() => {
  'use strict';
  const d = window.DATA;
  if (!d) return;
  const mut = Object.fromEntries(d.mutations.map(m => [m.id, m]));
  const explanations = {
    'combo':'造成伤害后短时间增伤，适合保持输出；再次造成伤害可刷新。',
    'open-wounds':'近战命中附加流血，可触发流血增伤词条；需近战武器命中。',
    'melee':'近战命中减速，方便追击和维持安全距离；对 Boss 控制有抗性。',
    'predator':'近战击杀后隐身，清图安全；单体 Boss 战通常换掉。',
    'killer-instinct':'近战击杀缩短技能冷却，适合依赖技能的清图；Boss 战通常换掉。',
    'initiative':'对每名敌人的首次近战命中增加伤害，适合先手爆发。',
    'scheme':'使用技能后强化下一次近战攻击，需要主动使用技能。',
    'vengeance':'受伤后短时间增伤并减伤；面孔药瓶可主动触发，勿故意承受危险伤害。',
    'adrenaline':'极限闪避后近战命中回血，需要熟练闪避并持续近战输出。',
    'frenzy':'有速度增益时近战攻击回血，需连续击杀或其他可靠加速来源。',
    'instinct':'暴击缩短技能冷却；需要稳定暴击和有价值的技能循环。',
    'no-mercy':'处决低生命值敌人；对 Boss 的处决阈值减半。',
    'disengagement':'生命危险时提供保护；触发受冷却限制。',
    'ammo':'增加有限弹药，适合容易打空的武器；具体装备的特殊弹药规则可能不同。',
    'velocity':'延长连续击杀获得的移速增益，清图更实用；Boss 战可替换。',
    'networking':'远程伤害标记敌人，多名标记目标间共享部分伤害；单体战收益低。',
    'point-blank':'靠近目标时提高远程伤害；需要承担近距离风险。',
    'tranquility':'附近没有敌人时增伤；与贴身攻击的变异不易同时发挥。',
    'support':'站在己方陷阱或炮塔附近增伤，需要携带并部署相应技能。',
    'barbed-tips':'留在敌人身上的弹丸造成持续伤害，适合高射速或多弹丸武器。',
    'hunters-instinct':'非近战击杀减少技能冷却；单体 Boss 战通常换掉。',
    'rangers-gear':'使用技能后强化下一次远程攻击，适合频繁使用技能。',
    'ripper':'近战攻击拔出插在敌人身上的弹丸造成伤害；需要弹丸和近战副手。',
    'acrobatipack':'背包放远程武器，翻滚后攻击会额外发射弹丸；有触发冷却。',
    'crows-foot':'翻滚时留下减速钉，为走位和拉开距离提供辅助。',
    'berserker':'近战击杀后获得减伤和防眩晕，清图实用；Boss 战通常换掉。',
    'counterattack':'成功招架后强化下一次攻击；需要盾牌或可招架的武器。',
    'blind-faith':'成功招架减少技能冷却；需要可靠招架手段。',
    'what-doesnt-kill-me':'成功招架近战攻击回复生命；需要可靠招架手段，重复触发受限制。',
    'necromancy':'击杀回血有生命上限与条件，主要用于清图；Boss 战通常换掉。',
    'gastronomy':'提高食物收益，也可回收食物获得增伤；取决于食物供应。',
    'soldiers-resistance':'按生存属性提高生命上限，提供容错。',
    'heart-of-ice':'近距离攻击冰冻、眩晕、定身或减速目标可减少技能冷却；需控制来源。',
    'kill-rhythm':'交替攻击两把武器提高攻速；需持续交替，按生存属性缩放。',
    'spite':'成功招架和反射投射物造成额外伤害。',
    'frostbite':'对受减速或冰冻的敌人造成持续伤害，需要控制来源。',
    'armadillopack':'背包放盾牌，通过翻滚招架；受冷却和盾牌机制限制。',
    'extended-healing':'血瓶持续治疗期间增伤；需要血瓶充能和安全治疗窗口。',
    'demonic-strength':'受诅咒时提高伤害；必须有诅咒来源且承受死亡风险。',
    'get-rich-quick':'速度增益期间击杀可积累金币，适合清图；Boss 战通常换掉。'
  };
  // 每组依次是暴虐、战术、生存；空项表示该装备通常不使用该主属性。
  const rows = {
    'w048':['instinct combo open-wounds'], 'w049':['combo open-wounds instinct','point-blank instinct no-mercy'],
    'w050':['instinct combo open-wounds'], 'w051':['instinct combo open-wounds','instinct point-blank no-mercy'],
    'hard-light-gun':['combo instinct no-mercy','point-blank instinct barbed-tips'],
    'face-flask':['vengeance combo scheme'], 'pollo-power':['','instinct no-mercy disengagement'],
    'king-scepter':['combo open-wounds instinct','','kill-rhythm berserker instinct'],
    'baseball-bat':['combo open-wounds heart-of-ice','','heart-of-ice kill-rhythm instinct'],
    'starfury':['combo open-wounds instinct','networking point-blank instinct'],
    'throwable-objects':['','ammo point-blank networking','ammo heart-of-ice no-mercy'],
    'laser-glaive':['instinct combo no-mercy','networking instinct tranquility'],
    'diverse-deck':['combo no-mercy disengagement','point-blank no-mercy disengagement','soldiers-resistance no-mercy disengagement'],
    'vampire-killer':['combo open-wounds instinct','point-blank instinct no-mercy'],
    'alucard-sword':['initiative combo instinct','instinct no-mercy disengagement'],
    'morning-star':['melee combo instinct'], 'deaths-scythe':['','','instinct berserker soldiers-resistance'],
    'whip-sword':['instinct combo open-wounds'], 'bible':['','point-blank networking instinct','instinct soldiers-resistance no-mercy'],
    'cross':['instinct combo no-mercy','networking instinct point-blank'],
    'throwing-axe':['','ammo tranquility networking'], 'medusa-head':['','networking point-blank no-mercy','heart-of-ice soldiers-resistance no-mercy'],
    'anathema':['','demonic-strength tranquility no-mercy','demonic-strength soldiers-resistance no-mercy'],
    'alucard-shield':['combo open-wounds instinct','','counterattack blind-faith what-doesnt-kill-me'],
    'holy-water':['combo scheme no-mercy','','soldiers-resistance necromancy no-mercy'],
    'bat-volley':['combo instinct no-mercy','instinct tranquility no-mercy'],
    'rebound-stone':['','','instinct soldiers-resistance no-mercy'],
    'marias-cat':['combo scheme instinct','','instinct soldiers-resistance no-mercy'],
    'w001':['combo open-wounds scheme'], 'w002':['combo instinct open-wounds'], 'w003':['vengeance combo open-wounds'],
    'w004':['predator initiative combo'], 'w005':['combo open-wounds no-mercy'], 'w006':['instinct combo open-wounds'],
    'w007':['combo initiative open-wounds','','counterattack berserker what-doesnt-kill-me'],
    'w008':['instinct counterattack what-doesnt-kill-me'], 'w009':['initiative combo scheme'],
    'w010':['open-wounds combo instinct','instinct no-mercy disengagement'],
    'w011':['','','kill-rhythm berserker instinct'], 'w012':['initiative combo predator','no-mercy disengagement instinct'],
    'w013':['instinct combo open-wounds','instinct no-mercy disengagement'], 'w014':['combo open-wounds no-mercy'],
    'w015':['combo open-wounds melee'], 'w016':['instinct combo scheme','','instinct counterattack soldiers-resistance'],
    'w017':['instinct combo open-wounds'], 'w018':['instinct combo open-wounds','','instinct counterattack soldiers-resistance'],
    'w019':['vengeance combo instinct'], 'w020':['instinct combo scheme','','instinct counterattack soldiers-resistance'],
    'w021':['combo open-wounds melee'], 'w022':['combo scheme instinct'], 'w023':['instinct combo open-wounds','instinct no-mercy disengagement'],
    'w024':['instinct combo open-wounds'], 'w025':['initiative combo instinct'], 'w026':['','','heart-of-ice counterattack berserker'],
    'w027':['instinct combo initiative'], 'w028':['combo initiative open-wounds','no-mercy disengagement instinct'],
    'w029':['combo initiative instinct'], 'w030':['combo open-wounds instinct','','berserker counterattack instinct'],
    'w031':['','','heart-of-ice kill-rhythm instinct'], 'w032':['combo initiative instinct'], 'w033':['velocity combo instinct'],
    'w034':['','','kill-rhythm instinct soldiers-resistance'], 'w035':['','','instinct counterattack soldiers-resistance'],
    'w036':['instinct combo open-wounds','instinct no-mercy disengagement'], 'w037':['instinct combo melee'],
    'w038':['instinct combo initiative'], 'w039':['combo open-wounds instinct','instinct no-mercy disengagement'],
    'w040':['combo instinct open-wounds','','counterattack instinct what-doesnt-kill-me'],
    'w041':['combo instinct no-mercy','','kill-rhythm instinct soldiers-resistance'],
    'w042':['','','berserker counterattack what-doesnt-kill-me'], 'w043':['','','instinct counterattack what-doesnt-kill-me'],
    'w044':['','','counterattack heart-of-ice what-doesnt-kill-me'], 'w045':['instinct combo initiative'],
    'w046':['','','counterattack berserker what-doesnt-kill-me'], 'w047':['combo open-wounds initiative'],
    'w052':['combo instinct initiative'], 'w053':['','','heart-of-ice counterattack what-doesnt-kill-me'],
    'w054':['velocity combo killer-instinct'], 'w055':['','barbed-tips tranquility hunters-instinct'],
    'w056':['','barbed-tips ammo point-blank'], 'w057':['','barbed-tips instinct point-blank'],
    'w058':['','tranquility instinct barbed-tips'], 'w059':['','barbed-tips networking point-blank'],
    'w060':['combo instinct no-mercy','point-blank instinct barbed-tips'], 'w061':['','barbed-tips point-blank instinct'],
    'w062':['','point-blank networking no-mercy','heart-of-ice frostbite kill-rhythm'],
    'w063':['','point-blank instinct no-mercy','instinct soldiers-resistance no-mercy'],
    'w064':['','barbed-tips point-blank instinct','heart-of-ice instinct soldiers-resistance'],
    'w065':['','point-blank instinct no-mercy','heart-of-ice frostbite instinct'],
    'w066':['','point-blank instinct no-mercy','instinct soldiers-resistance no-mercy'],
    'w067':['','point-blank networking rangers-gear'], 'w068':['','ammo networking point-blank'],
    'w069':['combo instinct no-mercy','point-blank instinct networking'],
    'w070':['','networking point-blank ammo','heart-of-ice kill-rhythm ammo'],
    'w071':['','networking point-blank hunters-instinct'], 'w072':['','networking support no-mercy'],
    'w073':['','instinct tranquility barbed-tips'], 'w074':['combo no-mercy disengagement','point-blank networking no-mercy'],
    'w075':['','point-blank networking hunters-instinct'], 'w076':['combo no-mercy disengagement','point-blank networking no-mercy'],
    'w077':['','frostbite point-blank networking','frostbite heart-of-ice kill-rhythm'],
    'w078':['instinct combo no-mercy','point-blank instinct networking'], 'w079':['','instinct point-blank networking'],
    'w080':['instinct combo no-mercy','point-blank instinct networking'],
    'w081':['','frostbite no-mercy disengagement','frostbite heart-of-ice kill-rhythm'],
    'w082':['','point-blank networking hunters-instinct'], 'w083':['','instinct point-blank networking'],
    'w084':['','instinct networking ammo'], 'w085':['','barbed-tips instinct point-blank'],
    'w086':['','networking instinct ammo'],
    'w087':['','','blind-faith counterattack what-doesnt-kill-me'], 'w088':['','','heart-of-ice blind-faith counterattack'],
    'w089':['','disengagement no-mercy hunters-instinct','blind-faith counterattack what-doesnt-kill-me'],
    'w090':['','','blind-faith counterattack soldiers-resistance'], 'w091':['','','spite counterattack what-doesnt-kill-me'],
    'w092':['combo open-wounds no-mercy','','blind-faith counterattack what-doesnt-kill-me'],
    'w093':['','','spite instinct blind-faith'], 'w094':['combo no-mercy disengagement','','spite counterattack what-doesnt-kill-me'],
    'w095':['combo open-wounds scheme','','counterattack blind-faith what-doesnt-kill-me'],
    'w096':['','','blind-faith counterattack what-doesnt-kill-me'], 'w097':['','','blind-faith counterattack what-doesnt-kill-me'],
    'w098':['','no-mercy disengagement hunters-instinct','spite blind-faith counterattack'],
    'w099':['','','frostbite heart-of-ice counterattack'], 'w100':['','no-mercy disengagement hunters-instinct','spite blind-faith counterattack'],
    'dagger-of-profit':['combo initiative instinct'], 'gold-digger':['','','instinct counterattack berserker'],
    'panchaku':['instinct combo melee'], 'misericorde':['demonic-strength initiative scheme','demonic-strength no-mercy disengagement'],
    'sewing-scissors':['','','berserker counterattack soldiers-resistance'], 'giant-comb':['instinct combo initiative'],
    'money-shooter':['','instinct point-blank get-rich-quick'], 'magic-bow':['','barbed-tips point-blank ammo'],
    'peril-glyphs':['','instinct point-blank no-mercy']
  };
  const specifics = {
    'baseball-bat':'搭配捕兽夹或其他定身 / 眩晕来源，先控制再快速暴击；部分 Boss 有控制抗性。',
    'w031':'搭配冰冻、眩晕或定身副手 / 技能，否则难以稳定暴击；Boss 控制时间较短。',
    'w034':'左右爪交替攻击才能暴击并触发杀戮节奏；双手武器需依靠背包盾或其他防御。',
    'w041':'提灯与灵魂射击交替使用；先积累灵魂再射击以获得暴击。',
    'w064':'先用副手箭组定身再连射；双手弩无法同时手持盾牌。',
    'w065':'先冰冻再用穿刺射击暴击；双手弩无法同时手持盾牌。',
    'w063':'先装填再贴身射击；双手弩无法同时手持盾牌。',
    'w066':'直击目标暴击；双手弩无法同时手持盾牌。',
    'w072':'这是标记型副手：用其他持续命中的主武器放大标记收益；支援需要陷阱或炮塔。',
    'face-flask':'以面孔药瓶主动触发复仇，搭配暴虐近战武器；注意护盾词条可能抵消自伤。',
    'pollo-power':'鸡蛋暴击可触发武器大师；其余位置根据主武器调整，变身期间不能使用其他装备。',
    'diverse-deck':'牌组只是辅助技能，变异应围绕当前牌和主武器选择；三套为不同主属性的通用起点。',
    'w051':'光枪标记、光剑命中并回收弹药；战术近距离射击主要强化枪击。',
    'hard-light-gun':'枪负责标记，配套光剑负责引爆并补弹；暴虐套的连击依赖光剑命中。',
    'w010':'暴虐套用开放性伤口自行触发流血；战术套需外部流血或中毒来源才能稳定暴击。',
    'w033':'依靠击杀连击或其他速度增益维持暴击；Boss 战需额外加速来源。',
    'w037':'配紧急门或利用场景门获得暴击窗口；Boss 战尤其需要自带门。',
    'w003':'面孔药瓶可安全触发武器暴击与复仇；注意自伤也可能被护盾抵消。',
    'w009':'被击中即死，选先手爆发并优先保证走位；保护手段是否有效需按实际模式验证。',
    'anathema':'命中会累积诅咒；恶魔之力要求处于诅咒状态，容错极低。',
    'misericorde':'非暴击会叠诅咒；恶魔之力需要诅咒，尽量先将敌人压到暴击血线。',
    'w099':'盾牌招架可冰冻附近敌人，配合冻伤；Boss 有控制抗性。',
    'w077':'冰霜碎片自带减速；冰之心需在近距离攻击受控目标。',
    'w081':'冰冻副手需配主武器输出；冰之心需近距离命中受控目标。',
    'w070':'投斧定身后以近距离主武器触发冰之心；杀戮节奏需交替使用两把武器。',
    'w062':'冰冻副手需配合主武器，生存套靠控制和交替攻击形成循环。',
    'w016':'巨人杀手对精英和 Boss 暴击；武器大师适合配低冷却技能。',
    'w057':'无限弹药弓适合倒钩箭头；若带近战副手，可将第三位换成剖离。',
    'w059':'穿透弹丸和高射速适合倒钩箭头；疼痛之网用于多目标。',
    'w085':'多张卡牌可插入敌人并召回，倒钩箭头适合卡牌停留期间。',
    'money-shooter':'射击消耗金币；一夜暴富需要清图时有速度增益，Boss 战可换为保命。',
    'dagger-of-profit':'拾取金币后短时暴击；配产金技能提高覆盖，Boss 战需额外金币来源。',
    'gold-digger':'金币达到武器门槛后稳定暴击，武器大师更容易发挥。',
    'medusa-head':'石化与击飞用于控制；冰之心需要近距离后续攻击，Boss 控制效果较弱。',
    'w053':'末击定身后可在近距离触发冰之心；招架类变异需要盾牌。',
    'w026':'武器可定身，近距离追击可触发冰之心；招架类变异需要盾牌。',
    'laser-glaive':'弹射清图配疼痛之网；单体 Boss 缺少弹射目标时更换主武器或变异。'
  };
  const names = ['暴虐','战术','生存'];
  for (const w of d.weapons) {
    const row = rows[w.id];
    if (!row) { console.error('缺少装备变异分析:', w.id); continue; }
    // 单色生存装备兼容简写：只有一个非空项时按实际颜色解释。
    if (w.colors.length === 1 && w.colors[0] === '生存' && row[0] && !row[2]) { row[2] = row[0]; row[0] = ''; }
    w.analysisSets = [];
    names.forEach((color, i) => {
      if (!row[i]) return;
      const picks = row[i].split(' ').map(id => {
        if (!mut[id] || !explanations[id]) throw new Error('变异不存在: ' + id);
        return {id, zh:mut[id].zh, why:explanations[id]};
      });
      w.analysisSets.push({key:'regular', label:color + '主属性', hint:'常规通关 · 依赖条件见下方', picks});
    });
    w.mutations = w.analysisSets[0].picks;
    const trait = (w.desc || '').split('。')[0].replace(/[？！!?]$/, '');
    w.reason = '装备特点：' + trait + '。' + (specifics[w.id] || '所选变异围绕该装备的输出距离、攻击方式和使用条件；根据副手、技能与词条调整。');
    w.mutBasis = w.reason;
    w.src = 'mech'; w.refName = '装备特性与变异触发条件分析'; w.refUrl = '';
  }
})();
