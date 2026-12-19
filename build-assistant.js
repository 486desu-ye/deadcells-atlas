/* Local, deterministic suggestions. Only catalogue entries and explicit save fields are used. */
(function () {
  'use strict';
  const D = window.DATA;
  if (!D) return;
  const slots = ['主武器','副武器','技能一','技能二'];
  const labels = ['暴虐','战术','生存'];
  const effects = ['流血','中毒','燃烧','冻结','定身','击晕','减速'];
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
  function sourceEffects(w) {
    // Avoid treating "对流血目标暴击" as proof the weapon inflicts bleeding.
    const clauses = (w.desc || '').split(/[。；，、]/);
    return effects.filter(effect => clauses.some(s => {
      const i = s.indexOf(effect);
      if (i < 0 || /免疫|不再|不会|无法/.test(s)) return false;
      return /造成|施加|使|附带|触发|令|叠加|引发|引燃/.test(s.slice(0,i)) ||
        (i === 0 && !/敌人会|状态下|目标|暴击/.test(s));
    }));
  }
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
    const sources = active.map(e => ({name:e.w.zh, effects:sourceEffects(e.w), slot:e.slot}));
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
      const triggers = effects.filter(k => w.desc?.split(/[。；，]/).some(s => s.includes(k) && /暴击|额外伤害|伤害提高/.test(s)));
      if (e.condition) triggers.push(e.condition);
      for (const effect of new Set(triggers)) {
        const others = sources.filter(s => s.slot !== e.slot && s.effects.includes(effect));
        if (others.length) notes.push(others.map(s=>s.name).join('、')+' 提供'+effect+'，可配合'+w.zh+'的触发条件。');
        else if (sourceEffects(w).includes(effect)) notes.push(w.zh+' 自身可提供'+effect+'。');
        else risks.push(w.zh+' 需要'+effect+'，未从装备描述确认稳定来源，请检查技能和词条。');
        if (effect === '流血' && melee) add('open-wounds',8,'流血联动','近战命中可补充流血来源。');
      }
    }
    const shared = effects.filter(k=>sources.filter(s=>s.effects.includes(k)).length>1);
    if (shared.length) notes.push('多件装备可提供'+shared.join('、')+'，便于保持状态覆盖。');
    if (shield && melee) notes.push('近战与盾牌组合，可在贴身输出时穿插招架。');
    if (scene === 'boss') risks.push('Boss 战减少对击杀触发的依赖，控制效果请按目标抗性判断。');
    if (scene === 'tank' || (!shield && window.DCWeb.getBC() >= 4)) {
      add('disengagement',10,'生存保障','高压场景优先考虑保留容错位置。');
    }
    if (!shield && active.length && !active.some(e=>/护盾|无敌|招架/.test(e.w.desc))) risks.push('未识别到格挡或无敌手段，注意翻滚和走位。');
    if (active[0]?.w.build?.affix) notes.push('可留意的词条 · '+active[0].w.build.affix);
    const top = [...ranks.values()].sort((a,b)=>b.points-a.points).slice(0,3);
    return {top,notes,risks};
  }
  function render() {
    const fromSave = $('kitLive').checked;
    $('kitSave').disabled = fromSave;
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
    const {top,notes,risks} = analyze(entries,color,scene);
    const head = element('div','', 'kit-summary');
    head.append(element('b',(color || '无色')+' · '+$('kitScene').selectedOptions[0].text+' · '+window.DCWeb.getBC()+' BC'));
    for (const entry of entries) if (entry.w) head.append(link(entry.w));
    out.append(head);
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
    let saved;
    try { saved=JSON.parse(localStorage.getItem(savedKey)); } catch {}
    restore(saved || {});
    $('kitRestore').disabled=!saved;
    $('kitRestore').onclick=()=>{if(saved)restore(saved);};
    $('kitSave').onclick=()=>{
      saved={gear:gear.map(x=>x.value),conditions:conditions.map(x=>x.value),color:$('kitColor').value,scene:$('kitScene').value};
      $('kitRestore').disabled=false;
      try {localStorage.setItem(savedKey,JSON.stringify(saved));$('kitStatus').textContent='已保存手动方案';}
      catch {$('kitStatus').textContent='本次打开期间可用';}
    };
    $('kitDemo').onclick=()=>restore({gear:['血之刃','放血'].map(n=>D.weapons.find(w=>w.zh===n).id),conditions:['流血']});
    $('kitClear').onclick=()=>restore({});
    root.onchange=()=>{ $('kitStatus').textContent='';render(); };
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
