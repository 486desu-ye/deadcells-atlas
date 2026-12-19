/* ============================================================
   桌面端 · 存档实时面板
   只在 WebView2 桌面宿主中运行；普通浏览器不会显示这个面板。
   ============================================================ */
(function () {
  'use strict';

  const host = window.chrome && window.chrome.webview;
  if (!host) return;

  const D = window.DATA;
  const MAP = window.DC_LIVE_MAP;
  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  const COLORS = {
    brutality: { zh: '暴虐', hex: '#b23a2b' },
    tactics: { zh: '战术', hex: '#7a5f9e' },
    survival: { zh: '生存', hex: '#6f8f5a' },
    colorless: { zh: '无色', hex: '#b6ad97' },
    dual: { zh: '双色', hex: '#c9a86a' },
    removed: { zh: '已移除', hex: '#5d6a72' },
    unknown: { zh: '待确认', hex: '#6d7681' }
  };
  const STAT_KEYS = ['brutality', 'tactics', 'survival'];
  const STAT_LABEL = { brutality: '暴虐', tactics: '战术', survival: '生存' };

  let envelope = null;
  let lastGood = null;
  let displayed = null;
  let currentBiomeId = null;
  let booted = false;
  let restoringBc = false;
  let appliedHostBc = false;

  const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  function getBc() {
    const value = Number(document.body.dataset.bc);
    return Number.isFinite(value) ? value : 0;
  }

  function biomeById(id) {
    return (D && D.biomes || []).find((biome) => biome.id === id) || null;
  }

  function weaponById(id) {
    return (D && D.weapons || []).find((weapon) => weapon.id === id) || null;
  }

  function mutationById(id) {
    return (D && D.mutations || []).find((mutation) => mutation.id === id) || null;
  }

  function biomeEff(biome, bc) {
    const bonus = biome.bonusBsc != null && bc >= biome.bonusBsc;
    return {
      power: biome.power == null ? null : biome.power + (bonus ? 1 : 0),
      dual: biome.dual == null ? null : biome.dual,
      frag: bc >= 4 ? biome.frag45 : (bc >= 3 ? biome.frag3 : null)
    };
  }

  function itemName(item) {
    const info = MAP && MAP.itemNames && MAP.itemNames[item.itemId];
    return (info && info[0]) || item.itemId || '未知装备';
  }

  function siteWeaponForItem(item) {
    if (!MAP || !MAP.items) return null;
    const siteId = MAP.items[item.itemId];
    if (!siteId) return null;
    return weaponById(siteId);
  }

  function slotLabel(item) {
    if (item.category === 'weapon') {
      if (item.slot === 0) return '主武器';
      if (item.slot === 1) return '副武器';
      return '武器';
    }
    if (item.category === 'skill') {
      if (item.slot === 0) return '技能 1';
      if (item.slot === 1) return '技能 2';
      return '技能';
    }
    if (item.category === 'amulet') return '护符';
    const info = MAP && MAP.itemNames && MAP.itemNames[item.itemId];
    return (info && info[1]) || '装备';
  }

  function weaponColor(weapon) {
    if (!weapon) return '#4a5560';
    return (COLORS[weapon.colorKey] && COLORS[weapon.colorKey].hex) || '#4a5560';
  }

  function mutationColor(mutation) {
    return (COLORS[mutation && mutation.color] && COLORS[mutation.color]) ||
      { zh: '无色', hex: '#6d7681' };
  }

  function formatTime(seconds) {
    if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return '';
    const total = Math.max(0, Math.floor(seconds));
    const minutes = Math.floor(total / 60);
    const secs = total % 60;
    return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function setStatus(kind, text, title) {
    const el = $('#liveStatus');
    const tx = $('#liveStatusText');
    if (!el || !tx) return;
    el.className = 'live-status' + (kind ? ' is-' + kind : '');
    tx.textContent = text;
    el.title = title || '';
  }

  function setView(view) {
    const empty = $('#liveEmpty');
    const content = $('#liveContent');
    if (empty) empty.hidden = view !== 'empty';
    if (content) content.hidden = view !== 'content';
  }

  function showEmpty(title, message, small) {
    const empty = $('#liveEmpty');
    if (!empty) return;
    empty.innerHTML = `<b>${esc(title)}</b><p>${esc(message)}</p>` +
      (small ? `<p class="live-empty-small">${esc(small)}</p>` : '');
    setView('empty');
    document.dispatchEvent(new CustomEvent('dc:loadout', {detail:null}));
  }

  function showContent() {
    setView('content');
  }

  function emptyTags(el, items) {
    if (!el) return;
    el.innerHTML = (items || [])
      .filter(Boolean)
      .map(([text, cls]) => `<span class="live-tag ${esc(cls || '')}">${esc(text)}</span>`)
      .join('');
  }

  function buildBcRow() {
    const wrap = $('#liveBc');
    if (!wrap) return;
    const levels = (D && D.bc && D.bc.length)
      ? D.bc.map((entry) => entry.level)
      : [0, 1, 2, 3, 4, 5];
    wrap.innerHTML = levels.map((level) => {
      const entry = (D && D.bc || []).find((item) => item.level === level);
      const label = entry ? `${level} BC · ${entry.name}` : `${level} BC`;
      return `<button type="button" data-bc="${esc(level)}" aria-label="${esc(label)}" aria-pressed="false">${esc(level)}</button>`;
    }).join('');
    syncBcUi();
  }

  function syncBcUi() {
    const bc = getBc();
    $$('#liveBc button').forEach((button) => {
      const on = Number(button.dataset.bc) === bc;
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const note = $('#liveBcNote');
    if (note) {
      const entry = (D && D.bc || []).find((item) => item.level === bc);
      note.textContent = entry ? `${bc} BC · ${entry.name}` : `${bc} BC`;
    }
  }

  function renderMap(state) {
    const levelId = state && state.level && state.level.id;
    const levelInfo = (MAP && MAP.levels && levelId && MAP.levels[levelId]) || null;
    const siteId = levelInfo && levelInfo.site;
    const biome = siteId ? biomeById(siteId) : null;
    const bc = getBc();
    currentBiomeId = biome ? biome.id : null;

    const title = biome ? biome.zh : ((levelInfo && levelInfo.zh) || levelId || '未知区域');
    const en = biome ? (biome.en || '') : '';
    const tags = [];
    if (levelInfo && levelInfo.transition) tags.push(['过渡区', 'is-warn']);
    if (biome) {
      tags.push([`阶段 ${biome.stage}`, '']);
      if (biome.kind === 'boss') tags.push(['BOSS', 'is-red']);
      if (biome.dlc) tags.push([String(biome.dlc), 'is-muted']);
    } else if (levelId) {
      tags.push(['图鉴未收录', 'is-muted']);
    }
    emptyTags($('#liveLevelTags'), tags);

    const nameEl = $('#liveLevelName');
    const enEl = $('#liveLevelEn');
    if (nameEl) nameEl.textContent = title;
    if (enEl) enEl.textContent = en;

    const artEl = $('#liveMapArt');
    if (artEl) {
      if (biome && biome.img) {
        artEl.className = 'live-map-art';
        artEl.innerHTML = `<img src="${esc(biome.img)}" alt="${esc(biome.zh)} 区域画面">`;
      } else {
        artEl.className = 'live-map-art ph';
        artEl.innerHTML = '<span>NO RECORD</span>';
      }
    }

    const scrollK = $('#liveScrollK');
    const scrollRow = $('#liveMapScrolls');
    if (scrollK) {
      scrollK.textContent = biome ? `当前地图固定卷轴 · ${bc} BC` : '当前地图固定卷轴';
    }
    if (scrollRow) {
      if (biome) {
        const e = biomeEff(biome, bc);
        const chip = (cls, icon, label, value) => {
          const shown = value == null ? '—' : String(value);
          return `<span class="live-scroll ${value == null ? 'is-zero' : ''}" title="${esc(label)}">` +
            `<svg viewBox="0 0 16 16" aria-hidden="true"><use href="#${icon}"/></svg>` +
            `${esc(cls)}<b>${esc(shown)}</b></span>`;
        };
        scrollRow.innerHTML =
          chip('力量', 'i-scroll', '力量卷轴', e.power) +
          chip('双属性', 'i-dual', '双属性卷轴', e.dual) +
          chip('碎片', 'i-frag', '卷轴碎片', e.frag);
      } else {
        scrollRow.innerHTML = '<span class="live-scroll na">未收录固定卷轴数据</span>';
      }
    }

    const openButton = $('#liveOpenBiome');
    if (openButton) openButton.hidden = !biome;
    const raw = $('#liveLevelRaw');
    if (raw) raw.textContent = levelId ? `存档区域 ID：${levelId}` : '未读取到区域 ID';

    let exitsEl = $('#liveLevelExits');
    if (!exitsEl && openButton && openButton.parentElement && openButton.parentElement.parentElement) {
      exitsEl = document.createElement('p');
      exitsEl.id = 'liveLevelExits';
      exitsEl.className = 'live-exits';
      openButton.parentElement.parentElement.insertBefore(exitsEl, openButton.parentElement);
    }
    if (exitsEl) {
      if (biome && biome.exits) {
        exitsEl.hidden = false;
        exitsEl.innerHTML = `<b>出口路线：</b>${esc(biome.exits)}`;
      } else {
        exitsEl.hidden = true;
        exitsEl.innerHTML = '';
      }
    }
    syncBcUi();
  }

  function statsMainColor(state) {
    const stats = (state && state.stats) || {};
    const values = {};
    const support = { brutality: 0, tactics: 0, survival: 0 };
    for (const key of STAT_KEYS) values[key] = Number(stats[key]) || 0;

    for (const item of (state && state.equipment) || []) {
      if (item.category === 'amulet') continue;
      const affixes = Array.isArray(item.affixes) ? item.affixes : [];
      if (affixes.some((a) => /colorless|legendary/i.test(String(a)))) continue;
      const weapon = siteWeaponForItem(item);
      if (!weapon) continue;
      for (const colorZh of weapon.colors || []) {
        for (const key of STAT_KEYS) {
          if (STAT_LABEL[key] === colorZh) support[key] += 1;
        }
      }
    }

    const max = Math.max(...STAT_KEYS.map((key) => values[key]));
    let candidates = STAT_KEYS.filter((key) => values[key] === max);
    if (!candidates.length) candidates = STAT_KEYS.slice();
    candidates.sort((a, b) =>
      (support[b] - support[a]) || (STAT_KEYS.indexOf(a) - STAT_KEYS.indexOf(b)));
    return { color: candidates[0] || 'brutality', values, max };
  }

  function renderStats(state, mainColor) {
    const stats = (state && state.stats) || {};
    const wrap = $('#liveStats');
    const hasStats = STAT_KEYS.some((key) => Number.isFinite(Number(stats[key])));
    if (wrap) {
      if (!hasStats) {
        wrap.innerHTML = '<div class="live-empty-mini" style="grid-column:1/-1">未读取到属性数据。</div>';
      } else {
        wrap.innerHTML = STAT_KEYS.map((key) => {
          const value = Number(stats[key]) || 0;
          const main = key === mainColor.color;
          return `<div class="live-stat live-stats-${key} ${main ? 'is-main' : ''}" title="${esc(STAT_LABEL[key])}">` +
            `<span>${esc(STAT_LABEL[key])}</span><b>${esc(value)}</b></div>`;
        }).join('');
      }
    }
    const hint = $('#liveStatsHint');
    if (hint) {
      hint.innerHTML = hasStats
        ? `主属性：<b>${esc(STAT_LABEL[mainColor.color] || '')}</b>。变异推荐优先使用这个属性对应的方案。`
        : '';
    }
    emptyTags($('#liveStatsTags'), hasStats ? [['存档值', '']] : []);

    const runInfo = $('#liveRunInfo');
    if (runInfo) {
      const run = (state && state.run) || {};
      const bits = [];
      if (run.seed != null) bits.push(`种子 ${run.seed}`);
      const time = formatTime(run.gameTimeS);
      if (time) bits.push(`用时 ${time}`);
      if (run.kills != null) bits.push(`击杀 ${run.kills}`);
      if (run.gold != null) bits.push(`金币 ${run.gold}`);
      if (run.cells != null) bits.push(`细胞 ${run.cells}`);
      runInfo.innerHTML = bits.map((text) => `<span>${esc(text)}</span>`).join('');
    }
  }

  function itemIconHtml(weapon, item) {
    if (weapon && weapon.icon) {
      return `<img src="${esc(weapon.icon)}" alt="" loading="lazy" decoding="async">`;
    }
    const first = Array.from(itemName(item))[0] || '?';
    return `<span class="live-item-ph">${esc(first)}</span>`;
  }

  function renderLoadout(state, mainColor) {
    const wrap = $('#liveLoadout');
    if (!wrap) return;
    const equipment = (state && state.equipment) || [];
    const stats = (state && state.stats) || {};
    const statSummary = STAT_KEYS.map((k) => `${STAT_LABEL[k]}${Number(stats[k]) || 0}`).join(' ');
    const tags = [];
    if (mainColor && mainColor.color) {
      tags.push([`主${STAT_LABEL[mainColor.color]} · ${statSummary}`, 'is-good']);
    } else if (equipment.length) {
      tags.push([`${equipment.length} 件`, '']);
    }
    emptyTags($('#liveLoadoutTags'), tags);
    if (!equipment.length) {
      wrap.innerHTML = '<div class="live-empty-mini">未检测到已装备物品。</div>';
      return;
    }
    wrap.innerHTML = equipment.map((item) => {
      const weapon = siteWeaponForItem(item);
      const siteId = weapon && siteIdForItem(item);
      const name = (weapon && weapon.zh) || itemName(item);
      const level = item.itemLevel != null ? `Lv.${item.itemLevel}` : '';
      const missing = !weapon && item.category !== 'amulet'
        ? '<span class="live-item-unlisted">图鉴未收录</span>' : '';
      const best = weapon && item.category !== 'amulet'
        ? bestSetForWeapon(weapon, stats, mainColor)
        : null;
      const mutNames = best && best.names.length
        ? `<span class="live-item-muts">${esc(best.names.join(' · '))}</span>`
        : '';
      const inner =
        `<span class="live-item-ico">${itemIconHtml(weapon, item)}</span>` +
        `<span class="live-item-main">` +
          `<span class="live-item-slot">${esc(slotLabel(item))}</span>` +
          `<span class="live-item-name">${esc(name)}</span>` +
          mutNames +
        `</span>` +
        `<span class="live-item-meta"><span>${esc(level)}</span>${missing}</span>`;
      const style = `--item-c:${weaponColor(weapon)}`;
      return siteId
        ? `<button type="button" class="live-item" data-live-wpn="${esc(siteId)}" style="${style}" title="查看 ${esc(name)} 详情">${inner}</button>`
        : `<div class="live-item" style="${style}" title="${esc(item.itemId || '')}">${inner}</div>`;
    }).join('');
  }

  function siteIdForItem(item) {
    return (MAP && MAP.items && MAP.items[item.itemId]) || null;
  }

  function setColorKey(set) {
    const label = (set && set.label) || '';
    for (const key of STAT_KEYS) {
      if (label.indexOf(STAT_LABEL[key] + '主属性') === 0) return key;
    }
    return null;
  }

  function bestSetForWeapon(weapon, stats, mainColor) {
    const sets = weapon && Array.isArray(weapon.analysisSets) ? weapon.analysisSets : [];
    if (!sets.length) return null;
    let set = mainColor ? (sets.find((entry) => setColorKey(entry) === mainColor.color) || null) : null;
    const usingMain = !!set;
    if (!set) {
      let best = null;
      for (const entry of sets) {
        const key = setColorKey(entry);
        if (!key) continue;
        const value = Number(stats[key]) || 0;
        if (!best || value > best.value) best = { entry, value };
      }
      set = best && best.entry ? best.entry : sets[0];
    }
    if (!set || !Array.isArray(set.picks) || !set.picks.length) return null;
    const names = set.picks
      .map((pick) => {
        const m = mutationById(pick.id);
        return m ? m.zh : '';
      })
      .filter(Boolean);
    return { set, usingMain, names };
  }

  function recommendationData(state, mainColor) {
    const items = ((state && state.equipment) || []).filter((item) => item.category !== 'amulet');
    const stats = (state && state.stats) || {};
    const candidates = new Map();
    const excluded = [];
    let included = 0;
    let order = 0;

    for (const item of items) {
      const weapon = siteWeaponForItem(item);
      const best = weapon ? bestSetForWeapon(weapon, stats, mainColor) : null;
      if (!weapon || !best) {
        excluded.push((weapon && weapon.zh) || itemName(item));
        continue;
      }

      const { set, usingMain } = best;
      included += 1;
      const weight = usingMain ? 2 : 1;
      for (const pick of set.picks) {
        const mutation = mutationById(pick.id);
        if (!mutation) continue;
        let entry = candidates.get(pick.id);
        if (!entry) {
          entry = {
            mutation,
            score: 0,
            sources: [],
            why: pick.why || mutation.cnEffect || mutation.short || '',
            order: order++
          };
          candidates.set(pick.id, entry);
        }
        entry.score += weight;
        if (!entry.sources.some((source) => source.id === weapon.id)) {
          entry.sources.push({ id: weapon.id, name: weapon.zh });
        }
      }
    }

    const remaining = new Set(candidates.values());
    const chosen = [];
    const usedBySource = new Map();
    while (chosen.length < 3 && remaining.size) {
      const list = Array.from(remaining);
      const bestScore = Math.max(...list.map((entry) => entry.score));
      const pool = list.filter((entry) => entry.score === bestScore);
      let best = null;
      let bestDiv = Infinity;
      for (const entry of pool) {
        const div = entry.sources.length
          ? Math.min(...entry.sources.map((source) => usedBySource.get(source.id) || 0))
          : 0;
        if (!best || div < bestDiv || (div === bestDiv && entry.order < best.order)) {
          best = entry;
          bestDiv = div;
        }
      }
      chosen.push(best);
      remaining.delete(best);
      for (const source of best.sources) {
        usedBySource.set(source.id, (usedBySource.get(source.id) || 0) + 1);
      }
    }
    return { chosen, candidates, excluded, included };
  }

  function renderRecs(state, mainColor) {
    const data = recommendationData(state, mainColor);
    const wrap = $('#liveRecs');
    if (!wrap) return;
    emptyTags($('#liveMutTags'), [
      [`${STAT_LABEL[mainColor.color] || ''}主属性`, 'is-good'],
      [`${data.included} 件参与`, '']
    ]);

    if (!data.chosen.length) {
      wrap.innerHTML = '<div class="live-empty-mini">当前装备里没有可用的变异分析数据，无法生成推荐。</div>';
    } else {
      wrap.innerHTML = data.chosen.map((entry) => {
        const mutation = entry.mutation;
        const color = mutationColor(mutation);
        const icon = mutation.icon
          ? `<img src="${esc(mutation.icon)}" alt="" loading="lazy" decoding="async">`
          : '';
        const sources = entry.sources.map((source) => source.name).join('、');
        const multi = entry.sources.length > 1 ? ' · 多件推荐' : '';
        return `<button type="button" class="live-mut" data-live-mut="${esc(mutation.id)}" style="--mc:${esc(color.hex)}" title="查看 ${esc(mutation.zh)} 详情">` +
          `<span class="live-mut-ico">${icon}</span>` +
          `<span class="live-mut-main">` +
            `<span class="live-mut-name">${esc(mutation.zh)}<span class="live-mut-color">${esc(color.zh)}</span></span>` +
            `<span class="live-mut-why">${esc(entry.why)}</span>` +
            `<span class="live-mut-src"><b>来源</b> ${esc(sources)}${esc(multi)}</span>` +
          `</span>` +
        `</button>`;
      }).join('');
    }

    const hint = $('#liveMutHint');
    if (hint) {
      const bits = [];
      bits.push('综合已装备的图鉴数据：优先当前主属性，并尽量兼顾多件装备的推荐，多件共同推荐的变异排在前面。');
      if (data.candidates.size > data.chosen.length) {
        bits.push(`共 ${data.candidates.size} 个候选，这里显示前 3 个。`);
      }
      if (data.excluded.length) {
        bits.push(`未纳入：${data.excluded.join('、')}（图鉴未收录或无可用分析）。`);
      }
      bits.push('实际请结合武器词条、技能和 Boss 场景调整。');
      hint.innerHTML = bits.map((text) => `<span>${esc(text)}</span>`).join(' ');
    }
  }

  function renderAll(state) {
    if (!D || !MAP) return;
    displayed = state;
    const mainColor = statsMainColor(state);
    renderMap(state);
    const items = (state.equipment || []).filter(item => item.category !== 'amulet');
    const entries = items.map((item,i) => {
      const affixes = (item.affixes || []).map(String);
      const slot = (item.category === 'skill' ? 2 : 0) + (item.slot ?? i);
      return {w:siteWeaponForItem(item), slot, affixes, colorless:affixes.some(a=>/colorless|legendary/i.test(a))};
    });
    document.dispatchEvent(new CustomEvent('dc:loadout', {detail:{
      entries, color:STAT_LABEL[mainColor.color], missing:entries.filter(e=>!e.w).length,
      stale:!!envelope?.meta?.error, biomeId:currentBiomeId
    }}));
    renderStats(state, mainColor);
    renderLoadout(state, mainColor);
    renderRecs(state, mainColor);
    showContent();
  }

  function render() {
    if (!D || !MAP) return;
    if (!envelope) return;
    const meta = envelope.meta || {};
    const state = envelope.state;
    const path = meta.savePath || '';
    const error = meta.error || '';

    if (state && state.ok === true && typeof state.bossCells === 'number' && state.bossCells >= 0 && state.bossCells <= 5) {
      if (window.DCWeb && typeof window.DCWeb.setBC === 'function' && getBc() !== state.bossCells) {
        window.DCWeb.setBC(state.bossCells);
      }
    }

    if (state && state.ok === true && state.hasRun) {
      lastGood = state;
      const when = meta.updatedAt ? ` · 存档 ${meta.updatedAt}` : '';
      const running = meta.gameRunning ? '游戏运行中' : '游戏未运行';
      setStatus(meta.gameRunning ? 'ok' : '', `${running}${when}`, path);
      renderAll(state);
      return;
    }

    if (state && state.ok === true && !state.hasRun) {
      lastGood = null;
      displayed = null;
      setStatus('off', '未检测到进行中的对局', path);
      showEmpty(
        '未检测到进行中的对局',
        '开始一局游戏后，进入区域或返回主菜单时存档会更新。',
        path ? `当前存档：${path}` : ''
      );
      return;
    }

    if (state && state.ok === false) {
      lastGood = null;
      displayed = null;
      setStatus('err', '存档读取失败', path + (state.error ? `\n${state.error}` : ''));
      showEmpty('存档读取失败', state.error || error || '无法解析当前存档。', path);
      return;
    }

    // The host could not produce a state (missing save, parser failed, ...).
    // Keep the last good snapshot visible if there is one; the status still
    // tells the player that the newest read failed.
    const hasLastGood = !!lastGood;
    if (error) {
      setStatus(
        'err',
        hasLastGood ? '存档读取失败 · 显示上次结果' : '存档读取失败',
        path + `\n${error}`
      );
    } else {
      setStatus('off', '未找到存档', path);
    }
    if (lastGood) {
      renderAll(lastGood);
      return;
    }
    displayed = null;
    showEmpty(
      '未找到可读取的存档',
      error || '请确认 Dead Cells 已运行并保存过，或手动选择 user_0.dat 存档。',
      path ? `当前存档：${path}` : ''
    );
  }

  function applyHostSettings(message) {
    const topMostBtn = $('#liveTopMost');
    if (topMostBtn && typeof message.topMost === 'boolean') {
      topMostBtn.setAttribute('aria-pressed', message.topMost ? 'true' : 'false');
      topMostBtn.textContent = message.topMost ? '已置顶' : '窗口置顶';
    }
    const miniBtn = $('#liveMiniMode');
    if (typeof message.miniMode === 'boolean') {
      const wasMini=document.documentElement.classList.contains('mini-mode');
      document.documentElement.classList.toggle('mini-mode', message.miniMode);
      if (wasMini!==message.miniMode) document.dispatchEvent(new CustomEvent('dc:mode'));
      if (miniBtn) {
        miniBtn.setAttribute('aria-pressed', message.miniMode ? 'true' : 'false');
        miniBtn.textContent = message.miniMode ? '完整模式' : '小窗模式';
      }
    }
    if (message.overlay) {
      const prefs = message.overlay;
      const mini = message.miniMode;
      for (const input of $$('[data-pref]')) {
        const key = input.dataset.pref;
        if (input.type === 'range') {
          input.value = prefs[key];
          input.nextElementSibling.textContent = input.value + '%';
        } else input.checked = !!prefs[key];
        if (key === 'pass') input.disabled = !mini || !prefs.passKey;
      }
      const root = document.documentElement;
      root.style.setProperty('--mini-scale', String(Math.max(85, Math.min(150, prefs.scale || 100)) / 100));
      for (const key of ['equipment','mutations','stats']) root.classList.toggle('omit-' + key, prefs[key] === false);
      $('#overlayKeys').textContent = mini
        ? (prefs.toggleKey ? 'Ctrl + Alt + F8 显隐' : 'F8 组合键不可用') + ' · ' +
          (prefs.passKey ? 'Ctrl + Alt + F9 穿透' : 'F9 组合键不可用，已禁用穿透') + '。双击托盘图标恢复交互。'
        : '快捷键与穿透仅在小窗中启用。跟随游戏时，可拖动标题栏调整相对位置。';
    }
    if (!appliedHostBc && typeof message.bossCells === 'number' && message.bossCells >= 0 && message.bossCells <= 5) {
      appliedHostBc = true;
      if (window.DCWeb && typeof window.DCWeb.setBC === 'function' && getBc() !== message.bossCells) {
        restoringBc = true;
        try { window.DCWeb.setBC(message.bossCells); } finally { restoringBc = false; }
      }
    }
  }

  function onMessage(event) {
    let message = event.data;
    if (typeof message === 'string') {
      try {
        message = JSON.parse(message);
      } catch (error) {
        return;
      }
    }
    if (!message || typeof message !== 'object') return;
    if (message.type === 'host-settings') {
      applyHostSettings(message);
      return;
    }
    if (message.type !== 'save-state') return;

    // A temporary read failure may reuse only the same save's last good state.
    if (envelope && message.meta && Object.prototype.hasOwnProperty.call(message.meta, 'savePath')
        && envelope.meta?.savePath !== message.meta.savePath) {
      lastGood = null;
      displayed = null;
      currentBiomeId = null;
      envelope = null;
    }
    if (Object.prototype.hasOwnProperty.call(message, 'state')) {
      envelope = message;
    } else if (envelope) {
      envelope = { ...envelope, meta: message.meta || envelope.meta };
    } else {
      envelope = message;
    }
    render();
  }

  function onBcChange(skipPersist) {
    syncBcUi();
    if (displayed) renderMap(displayed);
    if (!skipPersist) send('set-bc', { bc: getBc() });
  }

  function send(type, extra) {
    host.postMessage(Object.assign({ type }, extra || {}));
  }

  function bindUi() {
    $('#overlaySettings').addEventListener('input', e => {
      if (e.target.type === 'range') e.target.nextElementSibling.textContent = e.target.value + '%';
    });
    $('#overlaySettings').addEventListener('change', e => {
      const input = e.target;
      if (input.dataset.pref) send('overlay', {key: input.dataset.pref, value: input.type === 'range' ? Number(input.value) : input.checked});
    });
    const miniMode = $('#liveMiniMode');
    if (miniMode) miniMode.addEventListener('click', () => send('toggle-mini'));
    const topMost = $('#liveTopMost');
    if (topMost) topMost.addEventListener('click', () => send('toggle-topmost'));
    const refresh = $('#liveRefresh');
    if (refresh) refresh.addEventListener('click', () => send('refresh'));
    const pick = $('#livePickSave');
    if (pick) pick.addEventListener('click', () => send('pick-save'));
    const auto = $('#liveAutoSave');
    if (auto) auto.addEventListener('click', () => send('auto-save'));

    const bcWrap = $('#liveBc');
    if (bcWrap) {
      bcWrap.addEventListener('click', (event) => {
        const button = event.target.closest('button[data-bc]');
        if (!button) return;
        const level = Number(button.dataset.bc);
        if (!Number.isFinite(level)) return;
        if (window.DCWeb && typeof window.DCWeb.setBC === 'function') {
          window.DCWeb.setBC(level);

        }
      });
    }

    const openBiome = $('#liveOpenBiome');
    if (openBiome) {
      openBiome.addEventListener('click', () => {
        if (currentBiomeId && window.DCWeb) window.DCWeb.openBiome(currentBiomeId);
      });
    }

    const loadout = $('#liveLoadout');
    if (loadout) {
      loadout.addEventListener('click', (event) => {
        const target = event.target.closest('[data-live-wpn]');
        if (target && window.DCWeb) window.DCWeb.openWeapon(target.dataset.liveWpn);
      });
    }

    const recs = $('#liveRecs');
    if (recs) {
      recs.addEventListener('click', (event) => {
        const target = event.target.closest('[data-live-mut]');
        if (target && window.DCWeb) window.DCWeb.openMutation(target.dataset.liveMut);
      });
    }

    document.addEventListener('dc:bcchange', () => onBcChange(restoringBc));
  }

  function boot() {
    if (booted) return;
    booted = true;

    document.documentElement.classList.add('desktop-shell');
    const live = $('#live');
    if (live) live.hidden = false;
    const nav = $('#navLive');
    if (nav) nav.hidden = false;

    if (!D || !MAP) {
      setStatus('err', '桌面端数据未加载');
      showEmpty('桌面端数据未加载', '请确认 data.js、live-map.js 与页面位于同一目录。', '');
      return;
    }

    $('#kitLiveLabel').hidden = false;
    buildBcRow();
    bindUi();
    setStatus('', '正在读取存档…');
    showEmpty('正在读取存档…', '桌面端正在等待存档监测结果。', '');
    host.addEventListener('message', onMessage);
    send('live-ready');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 0));
  } else {
    setTimeout(boot, 0);
  }
})();
