// Stable catalogue ids. A source is a capability, never a guarantee of uptime.
(function (global) {
  'use strict';
  const sources = {
    流血:'w005 w053 w069 w074 w094 sinew-slicer cleaver knife-dance corrosive-cloud leghugger',
    中毒:'w039 w067 corrosive-cloud',
    燃烧:'w021 w076 w078 w080 flamethrower-turret fire-grenade',
    冻结:'w062 w065 w081 w099 ice-grenade ice-armor',
    定身:'w053 w064 w070 wolf-trap root-grenade',
    击晕:'throwable-objects w044 w086 w088 heavy-turret emergency-door scavenged-bombard stun-grenade deflector grappling-hook wave-of-denial giant-whistle',
    减速:'w077 crusher', 油:'w022 oil-grenade', 光枪标记:'hard-light-gun'
  };
  const critical = {
    w010:['流血','中毒'], w069:['流血','中毒'], 'baseball-bat':['击晕','定身'],
    w031:['击晕','冻结','定身'], w051:['光枪标记'], w064:['定身'], w065:['冻结'],
    w022:['燃烧'], 'vampire-killer':['燃烧'], w077:['油','水中'], w078:['油'], w080:['油'],
    w039:['中毒'], barnacle:['中毒'], leghugger:['流血']
  };
  const conditions = {
    w002:'连续命中 10 次', w003:'受伤后 8 秒内', w004:'背刺', w006:'第三击', w008:'第二、三击',
    w011:'快速击杀两名敌人后 6 秒内', w013:'鞭尖命中', w014:'敌人生命低于 40%',
    w016:'精英或 Boss', w017:'最后一击', w018:'15 秒未受伤', w019:'生命低于 50% 或疫病超过 50%',
    w020:'蓄力攻击', w023:'接触敌人时再次攻击', w024:'正面攻击', w025:'后两击命中首次穿刺目标',
    w027:'翻滚或招架后迅速攻击', w029:'目标靠墙', w030:'同时命中至少两个目标', w032:'中断敌人攻击',
    w033:'持有速度增益', w034:'交替使用利爪', w035:'按节奏攻击', w036:'反弹投射物后 8 秒内',
    w037:'破门后 8 秒内',w038:'长按穿透',w040:'成功招架后连击',w048:'空中下劈命中',
    w049:'第三击',w050:'第二击命中后的旋风攻击',w057:'连击最后一箭',w058:'远距离命中',
    w059:'穿透第一名敌人后的命中',w060:'近距离命中',w061:'目标身上至少 2 支箭',
    w063:'重新上弹后下一击',w066:'直接命中',w073:'适时松开蓄力',w079:'持续攻击',w083:'背刺',
    w084:'木桶反弹',w085:'第四击召回',w086:'目标发生碰撞',panchaku:'敌人正面朝向你',
    'alucard-shield':'招架后攻击','whip-sword':'切换形态后 1.5 秒内','throwing-axe':'斧头下落阶段',
    'dagger-of-profit':'拾取金币后 3 秒内',misericorde:'目标生命低于 50%', 'giant-comb':'目标离地',
    'lightning-rods':'敌人在水中',indulgence:'未受诅咒',serenade:'召回飞剑攻击已标记目标'
  };
  const gates = {w039:'中毒标记还需超过 5 层',w065:'用穿刺射击命中冻结目标',
    w064:'先用副攻击定身', w022:'命中着火目标后 10 秒内'};
  const provides = new Map();
  for(const [effect,ids] of Object.entries(sources)) for(const id of ids.split(' ')){
    if(!provides.has(id)) provides.set(id,[]);
    provides.get(id).push(effect);
  }
  function inspect(entries,scene) {
    const active=entries.filter(e=>e.w);
    const checks=[],effects=new Map();
    for(const {w} of active) for(const k of provides.get(w.id)||[]){
      if(!effects.has(k)) effects.set(k,new Set());
      effects.get(k).add(w.zh);
    }
    function check(w,kind,needs,gate){
      const matched=needs.filter(k=>effects.has(k));
      const names=matched.map(k=>[...effects.get(k)].join('、')+' 提供'+k);
      const external=needs.includes('水中');
      const control=matched.length && matched.every(k=>['定身','击晕','冻结'].includes(k));
      const caution=gate || (control && scene==='boss' ? '需核对 Boss 的控制抗性' : '');
      const status=matched.length ? (caution?'条件生效':'有来源') : external?'看场景':'缺来源';
      const detail=names.length?names.join('，')+(caution?'，'+caution:''):
        external?'可借助水域触发':'未从已选装备识别到来源';
      checks.push({name:w.zh,kind,requires:needs.join('或'),status,detail,matched,needs});
    }
    for(const {w,condition} of active){
      if(critical[w.id]) check(w,'暴击',critical[w.id],gates[w.id]);
      else if(conditions[w.id] || /暴击/.test(w.desc)) checks.push({name:w.zh,kind:'暴击',requires:conditions[w.id]||'详见装备说明',
        status:'看场景',detail:conditions[w.id]?'依赖操作或目标状态':w.desc,matched:[],needs:[]});
      if(condition)check(w,'增伤',[condition]);
    }
    const styles=[];
    for(const [effect,names] of effects){
      const uses=checks.filter(c=>c.matched.includes(effect)).length;
      styles.push([effect,names.size+uses*2]);
    }
    styles.sort((a,b)=>b[1]-a[1]);
    const style=styles[0]?.[0] || (active.some(e=>e.w.type==='盾牌')?'盾反':active[0]?.w.type || '待选');
    return {checks,effects,style};
  }
  global.KitMechanics={inspect,provides,critical,conditions};
})(typeof window === 'undefined' ? module.exports : window);
