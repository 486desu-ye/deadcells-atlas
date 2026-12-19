/* Local, deterministic suggestions. Only catalogue entries and explicit save fields are used. */
(function () {
  'use strict';
  const D = window.DATA;
  if (!D) return;
  const slots = ['主武器','副武器','技能一','技能二'];
  const labels = ['暴虐','战术','生存'];
  const effects = ['流血','中毒','燃烧','冻结','定身','击晕','减速','油'];
  const weapons = new Map(D.weapons.map(w => [w.id,w]));
  const mutations = new Map(D.mutations.filter(m => m.color !== 'removed').map(m => [m.id,m]));
  const $ = id => document.getElementById(id);
  const root = $('buildAssistant');
  const element = (tag, text, cls) => {
    const node = document.createElement(tag);
    node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  const gear = [], conditions = [];
  let live = null;
  const savedKey = 'atlas.build.v1';
  function select(label, options, parent) {
    const row = element('label', label), field = document.createElement('select');
    options.forEach(([value,name]) => field.add(new Option(name,value)));
    row.append(field); parent.append(row);
    return field;
  }
  function link(item, mutation = false) {
    const button = element('button', item.zh, 'kit-link');
    button.type = 'button';
    button.onclick = () => mutation ? window.DCWeb.openMutation(item.id) : window.DCWeb.openWeapon(item.id);
    return button;
  }
  const models = window.KitMechanics;
  const banks = [savedKey, savedKey+'.b', savedKey+'.c'].map(key => {
    try {
      const entry=JSON.parse(localStorage.getItem(key));
      return Array.isArray(entry?.gear) && entry.gear.some(id=>weapons.has(id)) ? entry : null;
    } catch {return null;}
  });
  const currentBank=()=>banks[Number($('kitSlot').value)];
  function analyze(entries, color, scene) {
    const ranks = new Map(), notes = [], risks = [];
    const active = entries.filter(e => e.w);
    const melee = active.some(e => e.w.type === '近战武器');
    const shield = active.some(e => e.w.type === '盾牌');
    const range = active.some(e => e.w.type === '远程武器');
    function add(id, points, name, reason) {
      const m = mutations.get(id);
      if (!m || (!melee && ['open-wounds','melee','frenzy','adrenaline'].includes(id)) ||
          (!shield && ['blind-faith','counterattack','what-doesnt-kill-me'].includes(id)) ||
          (!range && ['ammo','barbed-tips','ripper'].includes(id))) return;
      if (scene === 'boss' && ['combo','killer-instinct','predator','necromancy','parting-gift','hunters-instinct'].includes(id)) return;
      const r = ranks.get(id) || {m,points:0, source:new Set(),reason:reason || m.short || m.desc};
      if (!r.source.has(name)) { r.points += points; r.source.add(name); }
      ranks.set(id,r);
    }
    const report=models.inspect(active,scene);
    for (const e of active) {
      const w = e.w;
      const compatible = e.colorless || !color || w.colors.includes(color) || w.colors.includes('无色');
      const sets = w.analysisSets || [];
      const set = sets.find(s => s.label?.startsWith(color+'主属性')) || sets[0];
      const picks = set?.picks?.length ? set.picks : w.mutations || [];
      picks.forEach((pick,i) => add(pick.id, (e.slot===0?6:e.slot===1?4:3) + (compatible?2:0) - i,w.zh,pick.why));
      const swap = w.swap?.[scene];
      if (swap) add(swap.id, e.slot===0?11:6, w.zh+' · 场景替换',swap.note);
      if (!compatible) risks.push(w.zh+' 与主属性不同色，请确认是否为无色或传奇。');
    }
    if (melee && report.checks.some(c=>c.needs.includes('流血') && (!c.matched.length || c.matched.includes('流血'))))
      add('open-wounds',8,'流血联动','近战命中可补充流血来源。');
    if (shield && melee) notes.push('近战与盾牌组合，可在贴身输出时穿插招架。');
    if (scene === 'boss') risks.push('Boss 战减少对击杀触发的依赖，控制效果请按目标抗性判断。');
    if (scene === 'tank' || (!shield && window.DCWeb.getBC() >= 4)) {
      add('disengagement',10,'生存保障','高压场景优先考虑保留容错位置。');
    }
    if (!shield && active.length && !active.some(e=>/护盾|无敌|招架/.test(e.w.desc))) risks.push('未识别到格挡或无敌手段，注意翻滚和走位。');
    if (active[0]?.w.build?.affix) notes.push('可留意的词条 · '+active[0].w.build.affix);
    const top = [...ranks.values()].sort((a,b)=>b.points-a.points).slice(0,3);
    return {top,notes,risks,report};
  }
  function showChecks(out,report,entries) {
    const checks=element('div','','checks');
    for(const c of report.checks) {
      const row=element('div','','check-row');
      row.dataset.state=c.status;
      row.append(element('strong',c.status),element('b',c.name+' · '+c.kind+' / '+c.requires),element('span',c.detail));
      if (c.status==='缺来源') {
        const fixes=[...models.provides].filter(([id,list])=>weapons.has(id) &&
          !entries.some(e=>e.w?.id===id) && list.some(k=>c.needs.includes(k)));
        const suggestions=element('span','可考虑 ');
        fixes.sort(([a],[b])=>Number(weapons.get(b).type==='技能')-Number(weapons.get(a).type==='技能'));
        for (const [id] of fixes.slice(0,3)) suggestions.append(link(weapons.get(id)));
        if (fixes.length) row.append(suggestions);
      }
      checks.append(row);
    }
    if (!report.checks.length) checks.append(element('p','暂无可核对的暴击或增伤条件。可在装备下方选择增伤词条。'));
    out.append(checks);
  }
  function compare(out,entries,current,color,scene) {
    const saved=currentBank();
    if (!$('kitCompare').checked || !saved) return;
    const other=saved.gear.map((id,slot)=>({slot,w:weapons.get(id),condition:saved.conditions?.[slot]}));
    const altColor=saved.color || other.find(e=>e.w)?.w.colors.find(c=>labels.includes(c)) || '';
    const alt=analyze(other,altColor,scene);
    const block=element('div','','kit-compare');
    for (const [name,set,info,stat] of [['当前',entries,current,color],[$('kitSlot').selectedOptions[0].text,other,alt,altColor]]) {
      const col=element('div','');
      col.append(element('b',name+' · '+(stat||'无色')+' · '+info.report.style));
      for(const [slot,label] of slots.entries()){
        const id=set.find(e=>e.slot===slot)?.w;
        const same=entries.find(e=>e.slot===slot)?.w?.id===other[slot]?.w?.id;
        col.append(element('p',label+' · '+(id?.zh||'—'),same?'':'kit-diff'));
      }
      col.append(element('p','变异 · '+(info.top.map(x=>x.m.zh).join(' / ')||'暂无')),
        element('p','缺少来源 · '+(info.report.checks.filter(c=>c.status==='缺来源').map(c=>c.requires).join('、')||'无')));
      block.append(col);
    }
    out.append(element('small','同一难度和场景下对照，金色标出不同的装备。'),block);
  }
  function render() {
    if(document.documentElement.classList.contains('mini-mode'))return;
    const fromSave = $('kitLive').checked;
    $('kitRestore').disabled=!currentBank();
    $('kitCompare').disabled=!currentBank();
    $('kitSave').disabled = fromSave || !gear.some(g=>g.value);
    $('kitGear').hidden = fromSave;
    $('kitColor').parentElement.hidden = fromSave;
    gear.concat(conditions,[$('kitColor')]).forEach(el=>el.disabled=fromSave);
    const out = $('kitReport'); out.replaceChildren();
    if (fromSave && !live) {
      out.append(element('p','等待有效的对局存档，也可取消同步后手动配装。')); return;
    }
    const entries = fromSave ? live.entries : gear.map((el,slot)=>({w:weapons.get(el.value),slot,condition:conditions[slot].value}));
    const main = entries.find(e=>e.w)?.w;
    if(!main){out.append(element('p',fromSave?'当前装备未映射到图鉴。':'选择主武器开始分析，或试用下方示例。'));return;}
    const color = (fromSave ? live.color : $('kitColor').value) || main.colors.find(c=>labels.includes(c)) || '';
    const scene = $('kitScene').value;
    const current = analyze(entries,color,scene);
    const {top,notes,risks,report} = current;
    const head = element('div','', 'kit-summary');
    head.append(element('b',report.style+' · '+(color || '无色')+' · '+$('kitScene').selectedOptions[0].text+' · '+window.DCWeb.getBC()+' BC'));
    for (const entry of entries) if (entry.w) head.append(link(entry.w));
    out.append(head);
    compare(out,entries,current,color,scene);
    showChecks(out,report,entries);
    const grid = element('div','','kit-cards');
    for (const r of top) {
      const card = element('article','');
      card.append(link(r.m,true),element('small',[...r.source].join(' / ')),element('p',r.reason));
      grid.append(card);
    }
    out.append(grid);
    if (!top.length) out.append(element('p','当前组合缺少可靠的变异候选。'));
    if (fromSave && live.missing) risks.push(live.missing+' 件未映射装备未参与分析。');
    if (fromSave && live.stale) risks.unshift('本次读取失败，暂用同一存档上次结果。');
    for (const [title,items] of [['搭配',notes],['提醒',risks]]) {
      if (items.length) out.append(element('p',title+' · '+[...new Set(items)].join(' '),title==='提醒'?'kit-warn':''));
    }
    if (fromSave) {
      const affixes = entries.flatMap(e=>e.affixes || []).filter(x=>x!=='Equipped');
      if (affixes.length) out.append(element('p','存档词条标识 · '+[...new Set(affixes)].join(' / ')));
    }
  }
  function restore(saved) {
    gear.forEach((field,i)=>{
      field.value=saved.gear?.[i] || ''; if(field.selectedIndex<0)field.selectedIndex=0;
      conditions[i].value=saved.conditions?.[i] || ''; if(conditions[i].selectedIndex<0)conditions[i].selectedIndex=0;
    });
    $('kitColor').value=labels.includes(saved.color)?saved.color:'';
    $('kitScene').value=['tank','boss'].includes(saved.scene)?saved.scene:'regular';
    $('kitStatus').textContent='';
    $('kitLive').checked=false;
    render();
  }
  function init() {
    slots.forEach((name,i)=>{
      const group = element('div','','kit-slot');
      const choices = D.weapons.filter(w=>i<2?['近战武器','远程武器','盾牌'].includes(w.type):w.type==='技能');
      gear.push(select(name,[['','未选择'],...choices.map(w=>[w.id,w.zh])],group));
      conditions.push(select('增伤条件',[['','无 / 未知'],...effects.map(x=>[x,x])],group));
      $('kitGear').append(group);
    });
    restore(currentBank() || {});
    $('kitRestore').onclick=()=>{if(currentBank())restore(currentBank());};
    $('kitSave').onclick=()=>{
      const i=Number($('kitSlot').value);
      const saved={gear:gear.map(x=>x.value),conditions:conditions.map(x=>x.value),color:$('kitColor').value,scene:$('kitScene').value};
      banks[i]=saved;
      try {localStorage.setItem([savedKey,savedKey+'.b',savedKey+'.c'][i],JSON.stringify(saved));$('kitStatus').textContent='已保存到'+$('kitSlot').selectedOptions[0].text;}
      catch {$('kitStatus').textContent='本次打开期间可用';}
      render();
    };
    $('kitDemo').onclick=()=>restore({gear:['血之刃','放血'].map(n=>D.weapons.find(w=>w.zh===n).id),conditions:['流血']});
    $('kitClear').onclick=()=>restore({});
    root.onchange=()=>{ $('kitStatus').textContent='';render(); };
    document.addEventListener('dc:mode',render);
    document.addEventListener('dc:bcchange',render);
    document.addEventListener('dc:loadout',event=>{
      live=event.detail;
      $('kitLiveLabel').hidden=false;
      if ($('kitLive').checked) render();
    });
  }
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',init);
  else init();
})();
