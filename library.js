/* Offline lookup and per-browser reading list. No save data is persisted. */
window.createAtlasLibrary = function (data, openers, textFor) {
  'use strict';
  const $ = id => document.getElementById(id);
  const key = 'atlas.library.v1';
  const labels = {biomes:'区域', weapons:'装备', mutations:'变异', enemies:'怪物', bosses:'Boss', achievements:'成就'};
  const aliases = {
    '看守者':'看门人 大桥', '肿胀眼魔':'大眼 大眼怪', '时光守护者':'时守 钟楼女',
    '国王之手':'王手 王之手', '收藏家':'收集者', '被囚者的牢房':'牢房 出生点',
    '有罪者的大道':'大道', '服部的武士刀':'太刀', '生锈的刀':'初始刀 锈刀',
    '放血':'放血刀', '开放性伤口':'开放伤口', '重型弩弓':'重弩', '猎人长弓':'猎弓'
  };
  const normalize = s => String(s || '').normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  const byKey = new Map(), byObject = new Map();
  for (const type of Object.keys(labels)) {
    for (const item of data[type]) {
      const name = item.zh || item.name;
      const id = type + ':' + item.id;
      const terms = [name, item.en, aliases[name], ...(window.ATLAS_PINYIN?.[name] || [])].filter(Boolean).map(normalize);
      const entry = {id, type, item, name, terms};
      byKey.set(id, entry);
      byObject.set(item, entry);
    }
  }
  // Descriptions and mutation recommendations are indexed only on first use.
  function score(entry, q) {
    if (entry.terms.includes(q)) return 0;
    if (entry.terms.some(s => s.startsWith(q))) return 1;
    if (entry.terms.some(s => s.includes(q))) return 2;
    entry.body ??= normalize(textFor(entry.type, entry.item).join(' '));
    return entry.body.includes(q) ? 3 : -1;
  }
  let saved;
  function warn() { $('libraryNotice').hidden = false; }
  try { saved = JSON.parse(localStorage.getItem(key)); } catch { warn(); }
  const valid = list => Array.isArray(list) ? [...new Set(list.filter(id => byKey.has(id)))] : [];
  const favorites = new Set(valid(saved?.favorites));
  let history = valid(saved?.history).slice(0, 30);
  const prefs = {
    bc: Number.isInteger(saved?.bc) && saved.bc >= 0 && saved.bc <= 5 ? saved.bc : 0,
    view: saved?.view === 'table' ? 'table' : 'card',
    route: data.routes.some(r => r.id === saved?.route) ? saved.route : null
  };
  function save(changes) {
    Object.assign(prefs, changes);
    try { localStorage.setItem(key, JSON.stringify({...prefs, favorites:[...favorites], history})); }
    catch { warn(); }
  }
  const field = $('atlasSearch'), list = $('shelfResults'), pin = $('drawerPin');
  let mode = 'search', limit = 12, current, matches = [];
  function render() {
    const q = normalize(field.value);
    $('shelfTabs').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    $('favoriteTotal').textContent = favorites.size;
    $('clearRecent').hidden = mode !== 'history' || !history.length;
    const all = mode === 'search';
    const source = all ? (q ? [...byKey.values()] : []) :
      [...(mode === 'favorites' ? favorites : history)].map(id => byKey.get(id));
    matches = q ? source.map(e => [e, score(e, q)]).filter(x => x[1] >= 0)
      .sort((a,b) => a[1] - b[1]).map(x => x[0]) : source;
    $('shelfStatus').textContent = matches.length ? '共 ' + matches.length + ' 项' :
      q ? '没有匹配的条目' : all ? '' : mode === 'history' ? '打开图鉴后，最近查看的 30 项会留在这里。' : '打开条目详情，点击 ☆ 收藏。';
    list.replaceChildren();
    for (const entry of matches.slice(0, limit)) {
      const b = document.createElement('button'), tag = document.createElement('small');
      tag.textContent = labels[entry.type];
      b.type = 'button';
      b.dataset.entry = entry.id;
      b.append(tag, (favorites.has(entry.id) ? '★ ' : '') + entry.name);
      list.append(b);
    }
    $('shelfMore').hidden = matches.length <= limit;
  }
  function syncPin() {
    const on = favorites.has(current.id);
    pin.textContent = on ? '★ 已收藏' : '☆ 收藏';
    pin.setAttribute('aria-pressed', String(on));
  }
  function visit(item) {
    current = byObject.get(item);
    history = [current.id, ...history.filter(id => id !== current.id)].slice(0, 30);
    save();
    syncPin();
    // Recent entries use most-recent-first order.
    if (mode === 'history') render();
  }
  pin.onclick = () => {
    if (favorites.has(current.id)) favorites.delete(current.id);
    else favorites.add(current.id);
    save(); syncPin(); render();
  };
  const open = e => openers[e.type](e.item.id);
  list.onclick = e => {
    const button = e.target.closest('[data-entry]');
    if (button) open(byKey.get(button.dataset.entry));
  };
  $('shelfTabs').onclick = e => {
    const b = e.target.closest('[data-mode]');
    if (!b) return;
    mode = b.dataset.mode; limit = 12; field.value = ''; render();
  };
  $('shelfMore').onclick = () => { limit += 24; render(); };
  $('clearRecent').onclick = () => { history = []; save(); render(); };
  field.oninput = e => { if (!e.isComposing) { limit = 12; render(); } };
  field.oncompositionend = () => { limit = 12; render(); };
  field.onkeydown = e => {
    if (!e.isComposing && e.key === 'Enter' && matches.length) { e.preventDefault(); open(matches[0]); }
  };
  render();
  return {prefs, save, visit, matches:(item,q) => score(byObject.get(item), normalize(q)) >= 0,
    search() { mode = 'search'; render(); field.focus({preventScroll:true}); field.select();
      $('library').scrollIntoView({block:'start'}); }};
};
