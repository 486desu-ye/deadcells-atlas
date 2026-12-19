(function(){
  'use strict';
  const D = window.DATA, $ = id=>document.getElementById(id);
  if (!D) return;
  const root=$('planner'), start=$('planStart'), goal=$('planGoal'), via=$('planVia'), drop=$('planDrop');
  const result=$('planResult'), filter=$('planOptions');
  const byName = new Map(D.biomes.map(b=>[b.zh,b.id]));
  const drops = [];
  let live=null, selected=0, routes=[];
  const node=(tag,text,cls)=>{
    const e=document.createElement(tag); e.textContent=text;
    if(cls)e.className=cls;
    return e;
  };
  function check(group,key,value,text,on) {
    const label=node('label',''), input=document.createElement('input');
    input.type='checkbox';input.name=key;input.value=value;input.checked=input.defaultChecked=on;
    label.append(input,text); $(group).append(label);
  }
  for(const b of D.biomes){
    const name=b.zh+(b.boss?' · '+b.boss.zh:'');
    start.add(new Option(name,b.id));via.add(new Option(name,b.id));
    if(b.boss)goal.add(new Option(b.boss.zh+' · '+b.zh,b.id,b.id==='throne',b.id==='throne'));
    check('planAvoid','avoid',b.id,b.zh,false);
  }
  for (const name of new Set(D.biomes.map(b=>b.dlc).filter(Boolean))) check('planDlc','dlc',name,name,true);
  for (const rune of ['藤蔓符文','传送符文','蜘蛛符文','冲撞符文']) check('planRunes','rune',rune,rune,true);
  for(const e of D.enemies){
    for(const d of e.drops.filter(d=>d.k!=='outfit')){
      drops.push({name:d.n,source:e.zh,zones:e.zones.map(x=>byName.get(x)).filter(Boolean),note:e.anywhere,enemy:e.id});
    }
  }
  for(const b of D.bosses){
    for(const item of b.drops){
      if(/装束|细胞$|符文/.test(item))continue;
      drops.push({name:item,source:b.zh,zones:[b.biome],boss:b.id});
    }
  }
  drops.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'));
  drops.forEach((d,i)=>drop.add(new Option(d.name+' · '+d.source,String(i))));
  function values(name,checked) {
    return Array.from(filter.querySelectorAll('input[name="'+name+'"]')).filter(x=>x.checked===checked).map(x=>x.value);
  }
  function message(s){result.replaceChildren(node('p',s,'kit-warn'));}
  function render(){
    const useLive=$('planLive').checked;
    const first=useLive ? live?.biomeId : start.value;
    start.disabled=useLive;
    if(useLive&&!first)return message('没有可定位的当前区域。请等待游戏写入存档，或取消同步后手动选择起点。');
    const bc=window.DCWeb.getBC(), d=drops[drop.value];
    if(bc<5 && [first,goal.value,via.value].some(x=>x==='astrolab'||x==='observatory'))
      return message('观星实验所和收藏家需要 5 BC，请调整顶部难度或更换目标。');
    if(d && !d.zones.length){
      if ((d.source==='僵尸' && bc===4) || (d.source==='暴怒' && bc<3) || (d.source==='失败实验体' && bc<4))
        return message(d.source+' · '+d.note+'。请更换难度或掉落目标。');
    }
    const opts={start:first,goal:goal.value,bc,via:via.value,target:d?.zones||[],
      priority:$('planPriority').value,dlcs:values('dlc',true),avoid:values('avoid',true),
      missing:values('rune',false),early:$('usedCastle').checked,skipStart:useLive||$('skipStart').checked};
    $('skipStart').disabled=useLive;
    routes=window.AtlasRoutes.plan(D,opts);
    if(!routes.length)return message('没有符合全部条件的路线。请检查起点与目标顺序、DLC、难度门、符文和排除项。早期与后期城堡不可同时进入。');
    selected=Math.min(selected,routes.length-1);
    const r=routes[selected];
    result.replaceChildren();
    const head=node('div','','kit-summary');
    head.append(node('b',bc+' BC  ·  路线 '+(selected+1)+' / '+routes.length+'  ·  '+r.steps.length+' 区域'));
    for (const [label,inc] of [['上一条',-1],['下一条',1]]){
      const btn=node('button',label);
      btn.type='button';btn.disabled=!routes[selected+inc];
      btn.onclick=()=>{selected+=inc;render();};head.append(btn);
    }
    result.append(head);
    result.append(node('p','力量 '+r.power+'　双属性 '+r.dual+'　碎片 '+r.fragments+'　折合 '+r.scrolls+' 张'+(opts.skipStart?'（不计起点）':''),'plan-total'));
    if (useLive && live.stale) result.append(node('p','最新存档读取失败，沿用同一存档上次位置。','kit-warn'));
    if (d) {
      const p=node('p',d.name+' · ');
      const link=node('button',d.source,'kit-link'); link.type='button';
      link.onclick=()=>d.boss?window.DCWeb.openBoss(d.boss):window.DCWeb.openEnemy(d.enemy);
      p.append(link,'　'+(d.note||'')+(d.zones.length?'  ◆ 标记来源区域':' 缺少固定分布，不限制路线。'));
      result.append(p);
    }
    const path=node('ol','','plan-path');
    for(const [i,step] of r.steps.entries()){
      const {b,edge,p,d:dual,f}=step;
      const li=node('li',''), btn=node('button',(d?.zones.includes(b.id)?'◆ ':'')+b.zh,b.boss?'kit-link':'');
      btn.type='button';btn.onclick=()=>window.DCWeb.openBiome(b.id);
      li.dataset.area=b.id;
      const sub=node('small',i===0&&opts.skipStart?'起点已计入本局':'力量 '+p+' · 双色 '+dual+' · 碎片 '+f);
      li.append(btn,sub);
      const notes=[];
      if (edge?.bc) notes.push(edge.bc+' BC 门');
      if (edge?.need) notes.push(edge.need);
      if (edge?.extra) notes.push('含额外力量 +'+edge.extra);
      if (b.note?.includes('诅咒宝箱')) notes.push('有诅咒宝箱');
      if(notes.length)li.append(node('small',notes.join(' · '),'kit-warn'));
      path.append(li);
    }
    result.append(path);
    if (bc===5 && goal.value==='throne') result.append(node('p','当前选择止于国王之手。5 BC 真结局请选收藏家。','kit-warn'));
  }
  function update(){ selected=0; render(); }
  function init(){
    root.addEventListener('change',update);
    root.addEventListener('submit',e=>e.preventDefault());
    $('planReset').onclick=()=>{root.reset();update();};
    document.addEventListener('dc:bcchange',update);
    document.addEventListener('dc:loadout',event=>{
      live=event.detail;
      if ($('planLive').checked) update();
    });
    $('planLiveLabel').hidden=!document.documentElement.classList.contains('desktop-shell');
    update();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
  else init();
})();
