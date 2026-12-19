(function(){
  'use strict';
  const D = window.DATA, $ = id=>document.getElementById(id);
  if (!D) return;
  const root=$('planner'), start=$('planStart'), goal=$('planGoal'), via=$('planVia'), drop=$('planDrop');
  const result=$('planResult'), filter=$('planOptions');
  const byName = new Map(D.biomes.map(b=>[b.zh,b.id]));
  const drops = [];
  let live=null, selected=0, routes=[], cachedKey='', manualStart='', syncing=false;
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
  const routeKey=r=>r.steps.map(s=>s.b.id).join('/');
  const storageKey='atlas.routes.v1';
  const stored=$('savedPlans');
  let saved=[], restorePath='', comparing=[], paused=false, redraw=false;
  try {
    const records=JSON.parse(localStorage.getItem(storageKey));
    if(Array.isArray(records))saved=records.filter(x=>x && typeof x.path==='string' && x.opts &&
      Number.isInteger(x.opts.bc) && x.opts.bc>=0 && x.opts.bc<=5 &&
      ['dlcs','missing','avoid'].every(k=>Array.isArray(x.opts[k]))).slice(0,30);
  } catch {}
  function button(text,action,cls) {
    const b=node('button',text,cls);b.type='button';b.onclick=action;return b;
  }
  function saveList(){
    try{localStorage.setItem(storageKey,JSON.stringify(saved));$('planNotice').textContent='';}
    catch{$('planNotice').textContent='无法写入浏览器存储，收藏仅在本次打开时有效。';}
    showList();
  }
  function showList(){
    stored.replaceChildren();
    $('savedCount').textContent=saved.length;
    if(!saved.length)stored.append(node('p','选中路线后点击「收藏路线」，下次可恢复整条路径和规划条件。'));
    for(const record of saved){
      const row=node('div','','saved-row');
      const names=record.path.split('/').map(id=>D.biomes.find(b=>b.id===id)?.zh || '未知区域');
      const open=button(record.opts.bc+' BC · '+names[0]+' → '+names.at(-1)+' · '+record.total+' 张',()=>restore(record));
      row.append(open,node('small',names.join(' → ')),button('移除',()=>{
        saved=saved.filter(r=>r!==record); saveList();render();
      }));
      stored.append(row);
    }
  }
  function restore(record){
    const o=record.opts;
    paused=true;
    try {
      root.reset();syncing=false;
      start.value=o.start;goal.value=o.goal;via.value=o.via;
      $('planPriority').value=o.priority;
      $('usedCastle').checked=o.early;
      $('skipStart').checked=o.skipStart;
      for(const field of filter.querySelectorAll('input')){
        field.checked=field.name==='dlc'?o.dlcs.includes(field.value):
          field.name==='avoid'?o.avoid.includes(field.value):!o.missing.includes(field.value);
      }
      const index=drops.findIndex(d=>d.name===record.dropName && d.source===record.source);
      drop.value=index<0?'':String(index);
      restorePath=record.path;
      window.DCWeb.setBC(o.bc);
    } finally {paused=false;}
    render();
    $('planNotice').textContent=restorePath?'该路径与当前数据不再匹配。':'已恢复收藏的路线、难度与筛选条件。';
    restorePath='';
  }
  function bookmark(r,opts,d) {
    const path=routeKey(r);
    const id=JSON.stringify([path,opts,d?.name,d?.source]);
    const exists=saved.some(s=>s.id===id);
    const toggle=button(exists?'★ 已收藏':'☆ 收藏路线',()=>{
      if(exists)saved=saved.filter(s=>s.id!==id);
      else {
        if(saved.length>=30){$('planNotice').textContent='已收藏 30 条路线，请先移除不再需要的路线。';return;}
        saved.unshift({id,path,opts,total:r.scrolls,dropName:d?.name,source:d?.source});
      }
      saveList();render();
      $('bookmarkPlan')?.focus({preventScroll:true});
    });
    toggle.id='bookmarkPlan';toggle.setAttribute('aria-pressed',String(exists));
    return toggle;
  }
  function compare(routes,choices,d,liveId){
    if(!choices.length)return;
    const rows=choices.slice();
    if(!rows.some(c=>c.index===selected))rows.push({index:selected,route:routes[selected],label:'当前选择'});
    const table=node('div','','choice-grid');
    const map=node('div','','route-tree');
    const hint=node('p','金色为选中路线 · 红色为 Boss · ◆ 掉落区域 · ⚿ 钥匙 · ⚠ 诅咒宝箱','route-key');
    function choose(index){
      selected=index;render();
      result.querySelector('[data-choice="'+index+'"]')?.focus({preventScroll:true});
    }
    for(const {index,route:r,label} of rows){
      const item=button('',()=>choose(index),'route-choice');
      item.dataset.choice=index;
      item.setAttribute('aria-pressed',String(selected===index));
      item.append(node('b',label),node('strong',r.scrolls+' 张'),node('span',r.steps.length+' 区域'),
        node('small','力量 '+r.power+' · 双色 '+r.dual+' · 碎片 '+r.fragments));
      table.append(item);
    }
    function branch(list,depth) {
      const group=node('div','','branch');
      const line=node('div','','branch-line');
      const highlighted=list.some(x=>x.index===selected);
      if(highlighted)group.classList.add('chosen');
      if(list.length===1){
        const option=list[0];
        const pick=button(option.label,()=>choose(option.index),'branch-select');
        pick.setAttribute('aria-pressed',String(highlighted));
        line.append(pick);
      }
      while(list[0].route.steps[depth] && list.every(c=>c.route.steps[depth]?.b.id===list[0].route.steps[depth].b.id)){
        const {b,edge}=list[0].route.steps[depth++];
        const flags=[liveId===b.id?'当前':'',d?.zones.includes(b.id)?'◆':'',
          edge?.need.includes('钥匙')?'⚿':'',b.note?.includes('诅咒宝箱')?'⚠':''].filter(Boolean);
        const stop=button('',()=>window.DCWeb.openBiome(b.id),'route-stop');
        stop.classList.toggle('boss-stop',!!b.boss);
        stop.classList.toggle('here',liveId===b.id);
        if(b.img){
          const pic=document.createElement('img');pic.src=b.img;pic.alt='';pic.loading='lazy';stop.append(pic);
        }
        stop.append(node('span',b.zh));
        if(b.boss || flags.length)stop.append(node('small',[b.boss?.zh,...flags].filter(Boolean).join(' ')));
        stop.title=[b.zh,edge?.need,b.note?.includes('诅咒宝箱')?'诅咒宝箱':''].filter(Boolean).join(' · ');
        line.append(stop);
      }
      if(line.children.length)group.append(line);
      const forks=new Map();
      for(const choice of list){
        const id=choice.route.steps[depth]?.b.id;
        if(!id)continue;
        if(!forks.has(id))forks.set(id,[]);
        forks.get(id).push(choice);
      }
      if(forks.size){
        const box=node('div','','tree-forks');
        for(const child of forks.values())box.append(branch(child,depth));
        group.append(box);
      }
      return group;
    }
    map.append(branch(rows,0));
    result.append(table,hint,map);
  }

  function message(s){result.replaceChildren(node('p',s,'kit-warn'));}
  function render(){
    if(paused)return;
    if(document.documentElement.classList.contains('mini-mode')){redraw=true;return;}
    redraw=false;
    const useLive=$('planLive').checked;
    if (useLive && !syncing) manualStart=start.value;
    if (useLive) start.value=live?.biomeId || '';
    else if (syncing) start.value=manualStart;
    syncing=useLive;
    const first=start.value;
    start.disabled=useLive;
    $('skipStart').disabled=useLive;
    if(useLive&&!first)return message('没有可定位的当前区域。请等待游戏写入存档，或取消同步后手动选择起点。');
    const bc=window.DCWeb.getBC(), d=drops[drop.value];
    if(bc<5 && [first,goal.value,via.value].some(x=>x==='astrolab'||x==='observatory'))
      return message('观星实验所和收藏家需要 5 BC，请调整顶部难度或更换目标。');
    if(d?.boss==='giant' && d.name.includes('第 5 个起源细胞') && bc!==4)
      return message('第 5 个起源细胞需要在 4 BC 击败巨人。当前难度不满足条件。');
    if(d?.name.includes('1 BC 首次击杀') && bc<1)
      return message('该奖励至少需要 1 BC。请检查首次击杀条件。');
    if(d && !d.zones.length){
      if ((d.source==='僵尸' && bc===4) || (d.source==='暴怒' && bc<3) || (d.source==='失败实验体' && bc<4))
        return message(d.source+' · '+d.note+'。请更换难度或掉落目标。');
    }
    const opts={start:first,goal:goal.value,bc,via:via.value,target:d?.zones||[],
      priority:$('planPriority').value,dlcs:values('dlc',true),avoid:values('avoid',true),
      missing:values('rune',false),early:$('usedCastle').checked,skipStart:useLive||$('skipStart').checked};
    const key=JSON.stringify(opts);
    if(key!==cachedKey){
      routes=window.AtlasRoutes.plan(D,opts);
      comparing=window.AtlasRoutes.choices(routes,opts.priority);
      cachedKey=key;
      selected=0;
    }
    if(!routes.length)return message('没有符合全部条件的路线。请检查起点与目标顺序、DLC、难度门、符文和排除项。早期与后期城堡不可同时进入。');
    if(restorePath){
      const index=routes.findIndex(r=>routeKey(r)===restorePath);
      if(index>=0){selected=index;restorePath='';}
    }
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
    head.append(bookmark(r,opts,d));
    result.append(head);
    compare(routes,comparing,d,useLive?first:null);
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
      if(useLive && i===0)li.classList.add('current-step');
      if(b.boss)li.append(node('small','Boss · '+b.boss.zh,'boss-title'));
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
  function update(){ if(paused)return; $('planNotice').textContent='';selected=0; render(); }
  function init(){
    showList();
    root.addEventListener('change',update);
    document.addEventListener('dc:mode',()=>{if(redraw)render();});
    root.addEventListener('submit',e=>e.preventDefault());
    $('planReset').onclick=()=>{syncing=false;root.reset();update();};
    document.addEventListener('dc:bcchange',update);
    document.addEventListener('dc:loadout',event=>{
      live=event.detail;
      if ($('planLive').checked) render();
    });
    $('planLiveLabel').hidden=!document.documentElement.classList.contains('desktop-shell');
    update();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
  else init();
})();
