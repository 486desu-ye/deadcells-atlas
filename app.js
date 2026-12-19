/* ============================================================
   死亡细胞 · 地图志 — 交互逻辑
   ============================================================ */
(function () {
  'use strict';

  if (!window.DATA) {
    document.body.insertAdjacentHTML('afterbegin',
      '<div class="boot-error"><b>数据文件未加载</b>'
      + '<span>请确认 <code>data.js</code> 与 <code>assets</code> 文件夹和 <code>index.html</code> 放在同一目录下，'
      + '然后重新打开页面。</span></div>');
    return;
  }

  const D = window.DATA;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  const SLUG = {
    'prisoners-quarters': 'Prisoners%27_Quarters', 'promenade': 'Promenade_of_the_Condemned',
    'toxic-sewers': 'Toxic_Sewers', 'arboretum': 'Dilapidated_Arboretum', 'outskirts': 'Castle%27s_Outskirts',
    'prison-depths': 'Prison_Depths', 'corrupted-prison': 'Corrupted_Prison', 'ramparts': 'Ramparts',
    'ossuary': 'Ossuary', 'ancient-sewers': 'Ancient_Sewers', 'morass': 'Morass_of_the_Banished',
    'dracula-castle': 'Dracula%27s_Castle', 'dracula-castle-late': 'Dracula%27s_Castle', 'black-bridge': 'Black_Bridge', 'crypt': 'Insufferable_Crypt',
    'nest': 'Nest', 'necropolis': 'Defiled_Necropolis', 'stilt-village': 'Stilt_Village',
    'sanctuary': 'Slumbering_Sanctuary', 'graveyard': 'Graveyard', 'shrine': 'Fractured_Shrines',
    'clock-tower': 'Clock_Tower', 'sepulcher': 'Forgotten_Sepulcher', 'cavern': 'Cavern',
    'undying-shores': 'Undying_Shores', 'clock-room': 'Clock_Room', 'guardians-haven': 'Guardian%27s_Haven',
    'mausoleum': 'Mausoleum', 'high-peak': 'High_Peak_Castle', 'distillery': 'Derelict_Distillery',
    'shipwreck': 'Infested_Shipwreck', 'throne': 'Throne_Room', 'lighthouse': 'Lighthouse',
    'masters-keep': 'Master%27s_Keep', 'crown': 'The_Crown', 'astrolab': 'Astrolab',
    'observatory': 'Observatory'
  };

  const STAGE_LABEL = {
    1: '第一阶段', 2: '第二阶段', 2.5: '可选阶段', 3: '第三阶段', 3.5: '第一个 Boss',
    4: '第四阶段', 5: '第五阶段', 5.5: '第二个 Boss', 6: '第六阶段', 6.5: '第三个 Boss',
    7: '第七阶段', 7.5: '第四个 Boss'
  };

  const MODS = [
    {
      k: '治疗资源', v: ['每个通道都有生命泉', '隔一个通道才有生命泉', '生命泉全部移除（各留 1 次充能）', '全程仅 3 次药瓶充能（首个 Boss 后 / 第二个 Boss 前 / 灯塔后）', '通道无药瓶充能', '通道无药瓶充能'],
      tone: ['', '', 'warn', 'warn', 'bad', 'bad']
    },
    {
      k: '细胞掉落', v: ['×1', '×1', '×2', '×2', '×3', '×3'], tone: ['', '', 'good', 'good', 'good', 'good']
    },
    {
      k: '锻造炉品质上限', v: ['++ 50%（无 S）', '++ 100%（无 S）', 'S 25%', 'S 50%', 'S 100%', 'S 100%'], tone: ['', '', '', '', 'good', 'good']
    },
    {
      k: '卷轴碎片', v: ['—', '—', '—', '部分区域出现，数量因区域而异', '部分区域增加，数量因区域而异', '部分区域增加，数量因区域而异'], tone: ['', '', '', 'good', 'good', 'good']
    },
    {
      k: '敌人行为', v: ['常规感知', '常规感知', '常规感知', '常规感知', '感知提升，可瞬移至玩家', '感知提升，可瞬移至玩家'], tone: ['', '', '', '', 'bad', 'bad']
    },
    {
      k: '物品等级', v: ['基础', '基础', '基础', '+1', '+3', '+3'], tone: ['', '', '', '', 'good', 'good']
    },
    {
      k: 'Boss 开场', v: ['原版', '阶段变化', '阶段变化', '阶段变化', '阶段变化', '阶段变化'], tone: ['', '', '', '', '', '']
    },
    {
      k: '疫病 Malaise', v: ['未激活', '未激活', '未激活', '未激活', '未激活', '激活'], tone: ['', '', '', '', '', 'bad']
    }
  ];

  const PATH_UNLOCK = [
    '0 BC 没有额外通路，所有区域按基础连线开放。',
    '新增：监狱深处 → 旧下水道（1 BC 门）·腐化牢房 → 壁垒（1 BC 门）',
    '新增：沉睡的庇护所 → 山洞 · 被遗忘的陵墓 → 守护者居所（2 BC 门）',
    '新增：壁垒 → 作呕地窖（3 BC 门）',
    '解锁：在巨人处取得第 5 个起源细胞（4 BC 挑战）',
    '新增：王座之间 → 观星实验所（5 BC 门，直通第七阶段）'
  ];

  /* ---------------- 状态 ---------------- */
  const state = {
    bc: -1, route: null,
    mutColor: 'all', mutSrc: 'all', mutQ: '',
    bossDlc: 'all', bossLv: 'all', bossQ: '',
    mobType: 'all', mobLv: 'all', mobQ: '',
    wpnType: 'all', wpnColor: 'all', wpnRarity: 'all', wpnAcq: 'all',
    wpnOrigin: 'all', wpnGold: 'all', wpnQ: '', wpnView: 'card',
    achCat: 'all', achQ: ''
  };

  const bcData = (lvl) => D.bc.find(b => b.level === lvl);
  const biomeById = (id) => D.biomes.find(b => b.id === id);

  /* 当前 BC 下的有效数值 */
  function eff(b, bc) {
    const bonus = b.bonusBsc != null && bc >= b.bonusBsc;
    return {
      power: b.power == null ? null : b.power + (bonus ? 1 : 0),
      dual: b.dual,
      bonus,
      frag: bc >= 4 ? b.frag45 : (bc >= 3 ? b.frag3 : null),
      tier: b.tiers[Math.min(bc, 4)],
      doors: (b.doors || []).map(d => ({ ...d, on: bc >= d.bsc }))
    };
  }

  const ico = (id, cls) => `<svg class="${cls || ''}" aria-hidden="true"><use href="#${id}"/></svg>`;

  /* ============================================================
     难度选择器
     ============================================================ */
  function buildPips() {
    const hero = $('#heroPips');
    const bar = $('#pips');
    hero.innerHTML = '';
    bar.innerHTML = '';

    D.bc.forEach(b => {
      const s = document.createElement('span');
      hero.appendChild(s);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pip';
      btn.dataset.bc = b.level;
      btn.setAttribute('aria-label', `${b.level} Boss 起源细胞 · ${b.name}`);
      btn.innerHTML = `${ico('i-cell')}<span>${b.level}</span>`;
      btn.addEventListener('click', () => setBC(b.level));
      bar.appendChild(btn);
    });
  }

  function syncPips() {
    $$('#heroPips span').forEach((el, i) => el.classList.toggle('on', i < state.bc));
    $$('#pips .pip').forEach(el => {
      const on = Number(el.dataset.bc) === state.bc;
      el.classList.toggle('on', on);
      el.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  /* ============================================================
     难度修正面板
     ============================================================ */
  function renderMods() {
    const grid = $('#modGrid');
    grid.innerHTML = MODS.map(m => {
      const tone = m.tone[state.bc] || '';
      const cls = tone === 'bad' ? 'bad' : (tone ? 'act' : '');
      return `<div class="mod ${cls}">
        <span class="mod-k">${m.k}</span>
        <strong class="mod-v">${m.v[state.bc]}</strong>
      </div>`;
    }).join('');

    $('#pathUnlock').textContent = PATH_UNLOCK[state.bc];
  }

  /* ============================================================
     卷轴
     ============================================================ */
  function stageTag(b) {
    if (b.kind === 'boss') return 'BOSS';
    if (b.stage % 1 !== 0) return 'S' + b.stage;
    return 'S' + b.stage;
  }

  function cardHTML(b) {
    const e = eff(b, state.bc);
    const cls = ['biome', b.kind].join(' ');
    const art = b.img
      ? `<div class="biome-art"><img src="${b.img}" alt="${b.zh} 区域画面" loading="lazy" decoding="async"></div>`
      : `<div class="biome-art ph" role="img" aria-label="${b.zh}（暂无区域画面）"><span class="ph-label">NO RECORD</span></div>`;

    const doors = (e.doors.length
      ? e.doors.map(d => `<span class="door ${d.on ? 'on' : 'off'}">${ico('i-lock')}${d.bsc}BC · ${d.label}</span>`).join('')
      : '');
    const fragVal = e.frag == null ? '—' : e.frag;

    return `<button type="button" class="${cls}" data-id="${b.id}" aria-label="查看 ${b.zh} 详情">
      ${art}
      <span class="tag-stage">${stageTag(b)}</span>
      ${b.dlc ? `<span class="tag-dlc">${b.dlc}</span>` : ''}
      ${b.boss ? `<span class="tag-boss">${ico('i-skull')}BOSS</span>` : ''}
      <span class="biome-body">
        <span class="biome-name"><b>${b.zh}</b><span class="biome-en">${b.en}</span></span>
        <span class="stats">
          <span class="stat ${e.bonus ? 'up' : ''} ${e.power == null ? 'zero' : ''}" title="力量卷轴">${ico('i-scroll')}<b>${e.power == null ? '—' : e.power}</b></span>
          <span class="stat ${e.dual == null ? 'zero' : ''}" title="双属性卷轴">${ico('i-dual')}<b>${e.dual == null ? '—' : e.dual}</b></span>
          <span class="stat ${e.frag == null ? 'zero' : ''}" title="卷轴碎片">${ico('i-frag')}<b>${fragVal}</b></span>
        </span>
        <span class="doors">${doors}</span>
      </span>
    </button>`;
  }

  function renderAtlas() {
    const scroll = $('#scroll');
    const keep = scroll.scrollLeft;
    const stages = [...new Set(D.biomes.map(b => b.stage))].sort((a, b) => a - b);

    scroll.innerHTML = stages.map(st => {
      const list = D.biomes.filter(b => b.stage === st);
      return `<div class="stage-col">
        <div class="stage-head">
          <span class="stage-no">${String(st).padStart(2, '0')}</span>
          <span class="stage-name">${STAGE_LABEL[st] || ''}</span>
          <span class="stage-cnt">${list.length}</span>
        </div>
        <div class="stage-body">${list.map(cardHTML).join('')}</div>
      </div>`;
    }).join('');

    scroll.scrollLeft = keep;
    $('#atlasCount').textContent = D.biomes.length + ' 个区域条目（含城堡早期 / 后期）';
  }

  /* ============================================================
     路线
     ============================================================ */
  function renderRouteButtons() {
    const wrap = $('#routeBtns');
    wrap.innerHTML = D.routes.map(r => `
      <button type="button" class="route-btn ${state.route === r.id ? 'on' : ''}" aria-pressed="${state.route === r.id}" data-route="${r.id}">
        ${r.name}<span>${r.tag}</span>
      </button>`).join('');
  }

  function renderRoute() {
    const info = $('#routeInfo');
    const scroll = $('#routeScroll');

    if (!state.route) {
      info.hidden = true;
      scroll.innerHTML = `<div class="route-empty" style="padding:26px 4px;color:#5f5a50;font-size:13px">
        选择上方任意一条路线，卷轴会展开它实际经过的区域。也可以直接拖动浏览全部区域。
      </div>`;
      return;
    }

    const r = D.routes.find(x => x.id === state.route);
    const seen = {};
    const steps = r.ids.map((id, i) => {
      const b = biomeById(id);
      const e = eff(b, state.bc);
      seen[id] = (seen[id] || 0) + 1;
      const dup = seen[id] > 1;
      return { b, e, i, dup, order: seen[id] };
    });

    const bossCount = steps.filter(s => s.b.boss).length;
    const dlcSet = [...new Set(steps.map(s => s.b.dlc).filter(Boolean))];

    info.hidden = false;
    info.innerHTML = `<h3>${r.name}</h3>
      <p>${r.desc}</p>
      <div class="route-meta">
        <i>${r.tag}</i><i>${steps.length} 个区域</i><i>${bossCount} 场 Boss 战</i>
        ${dlcSet.length ? `<i>${dlcSet.join(' / ')}</i>` : '<i>基础游戏</i>'}
      </div>
      <p class="req">前置：${r.req}</p>`;

    scroll.innerHTML = steps.map((s, idx) => {
      const art = s.b.img
        ? `<div class="step-art"><img src="${s.b.img}" alt="" loading="lazy"></div>`
        : `<div class="step-art ph"></div>`;
      const arrow = idx < steps.length - 1 ? `<div class="step-arrow">${ico('i-arrow')}</div>` : '';
      return `<div class="step ${s.dup ? 'dup' : ''}">
        <button type="button" class="step-card ${s.b.boss ? 'boss' : ''}" data-id="${s.b.id}">
          ${art}
          <span class="step-body">
            <span class="step-idx">${String(s.i + 1).padStart(2, '0')}${s.dup ? ' · 第' + s.order + '次' : ''}</span>
            <span class="step-name">${s.b.zh}</span>
            <span class="step-sub">${s.b.dlc || '基础'} · 卷轴 ${s.e.power == null ? '—' : s.e.power} / ${s.e.dual == null ? '—' : s.e.dual}</span>
            ${s.b.boss ? `<span class="step-boss">${ico('i-skull')}${s.b.boss.zh}</span>` : ''}
          </span>
        </button>
        ${arrow}
      </div>`;
    }).join('');

    scroll.scrollLeft = 0;
  }


  /* ============================================================
     变异图鉴
     ============================================================ */
  const COLORS = {
    brutality: { zh: '暴虐', en: 'Brutality', c: '#b23a2b' },
    tactics: { zh: '战术', en: 'Tactics', c: '#7a5f9e' },
    survival: { zh: '生存', en: 'Survival', c: '#6f8f5a' },
    colorless: { zh: '无色', en: 'Colorless', c: '#b6ad97' },
    removed: { zh: '已移除', en: 'Removed', c: '#5d6a72' }
  };
  const ACQ = {
    default: '默认解锁', enemy: '敌人掉落', boss: 'Boss 击杀',
    secret: '秘密区域', event: '特殊事件', removed: '已移除'
  };
  const MUTS = D.mutations || [];

  function renderMutTabs() {
    const counts = { all: MUTS.length };
    MUTS.forEach(m => { counts[m.color] = (counts[m.color] || 0) + 1; });
    const tabs = [['all', '全部', '#e0a13c']].concat(
      Object.keys(COLORS).map(k => [k, COLORS[k].zh, COLORS[k].c])
    );
    $('#mutTabs').innerHTML = tabs.map(([k, label, c]) => `
      <button type="button" class="mut-tab ${state.mutColor === k ? 'on' : ''}"
              aria-pressed="${state.mutColor === k}"
              data-color="${k}" style="--tc:${c}">
        ${label}<i>${counts[k] || 0}</i>
      </button>`).join('');
  }

  function renderMutSrcs() {
    const types = ['all', 'default', 'enemy', 'boss', 'secret', 'event', 'removed'];
    $('#mutSrcs').innerHTML = types.map(t => `
      <button type="button" class="mut-src ${state.mutSrc === t ? 'on' : ''}" aria-pressed="${state.mutSrc === t}" data-src="${t}">
        ${t === 'all' ? '全部获取方式' : ACQ[t]}
      </button>`).join('');
  }

  function mutCard(m) {
    const c = COLORS[m.color];
    return `<button type="button" class="mut ${m.color === 'removed' ? 'is-removed' : ''}"
              data-mut="${m.id}" style="--mc:${c.c}" aria-label="查看 ${m.zh} 详情">
      <span class="mut-ico">${m.icon ? `<img src="${m.icon}" alt="" loading="lazy" decoding="async">` : ''}</span>
      <span class="mut-main">
        <b>${m.zh}</b>
        <i>${m.en}</i>
        <em>${m.short}</em>
        <span class="mut-meta">
          <span class="mut-type">${ACQ[m.acqType] || m.acqType}</span>
          <span class="mut-price ${m.cells ? '' : 'free'}">${m.cells ? m.cells + ' 细胞' : '免费'}</span>
        </span>
        ${m.dropBrief ? `<span class="mut-drop"><b>出没</b>${m.dropBrief}</span>` : ''}
      </span>
    </button>`;
  }

  function renderMuts() {
    const q = state.mutQ.trim().toLowerCase();
    const list = MUTS.filter(m => {
      if (state.mutColor !== 'all' && m.color !== state.mutColor) return false;
      if (state.mutSrc !== 'all' && m.acqType !== state.mutSrc) return false;
      return !q || library.matches(m, q);
    });

    $('#mutGrid').innerHTML = list.map(mutCard).join('');
    $('#mutEmpty').hidden = list.length > 0;
    $('#mutCount').textContent = `${list.length} / ${MUTS.length}`;
  }

  function setMutColor(k) {
    state.mutColor = k;
    renderMutTabs();
    renderMuts();
  }

  function setMutSrc(k) {
    state.mutSrc = k;
    renderMutSrcs();
    renderMuts();
  }

  function dropBlock(m) {
    if (!m.drop) return '';
    const d = m.drop;
    let chips;
    if (d.special === 'cursed') {
      chips = '<span class="dr-biome none">无固定地图 · 2 BC+ 诅咒区域</span>';
    } else if (!d.biomes.length) {
      chips = '<span class="dr-biome none">未知</span>';
    } else {
      chips = d.biomes.map(b => {
        const id = biomeIdOf(b.zh);
        const bc = b.bc ? `<i>${b.bc}</i>` : '';
        return id
          ? `<button type="button" class="dr-biome" data-jump="${id}">${b.zh}${bc}</button>`
          : `<span class="dr-biome none" title="特殊随机区域，不在主地图卷轴收录">${b.zh}${bc} · 特殊区域</span>`;
      }).join('');
    }

    const lead = d.special === 'cursed'
      ? '该敌人没有固定生成区域：'
      : d.special === 'mimic'
        ? '首次固定出现于：'
        : '该敌人出现的区域：';

    return `
        <div class="dr-sec">
          <h4>敌人出没地图</h4>
          <p class="dr-drop-head">
            <span>${d.enemyZh}</span>
            <em>${d.enemy}</em>
          </p>
          <p class="dr-drop-lead">${lead}</p>
          <div class="dr-biomes">${chips}</div>
          ${d.note ? `<p class="dr-drop-note">${d.note}</p>` : ''}
          <a class="dr-src" href="${d.wiki}" target="_blank" rel="noopener noreferrer">${d.wiki}</a>
        </div>
`;
  }

  function openMutation(id) {
    const m = MUTS.find(x => x.id === id);
    if (!m) return;
    const c = COLORS[m.color];
    drawerBody.innerHTML = `
      <div class="dr-mut-head" style="--mc:${c.c}">
        <div class="dr-mut-ico">${m.icon ? `<img src="${m.icon}" alt="${m.zh}">` : ''}</div>
        <div class="dr-mut-t">
          <h3 id="drawerTitle">${m.zh}</h3>
          <span class="dr-en">${m.en}</span>
          <span class="dr-mut-tag">${c.zh} · ${c.en}</span>
        </div>
      </div>
      <div class="dr-body">
        <p class="dr-quote">${m.desc}</p>

        <div class="dr-sec" style="margin-top:20px">
          <h4>获取方式</h4>
          <p>${m.acq}</p>
          <p style="color:#8d8471;font-size:12px">来源类型：${ACQ[m.acqType] || m.acqType}</p>
        </div>
        ${dropBlock(m)}

        <div class="dr-sec">
          <h4>解锁花费</h4>
          <div class="dr-nums">
            <div class="dr-num"><span>细胞</span><b>${m.cells ? m.cells : '免费'}</b></div>
            <div class="dr-num"><span>颜色</span><b>${c.zh}</b></div>
            <div class="dr-num"><span>状态</span><b style="font-size:11px">${m.color === 'removed' ? '已移除' : '可用'}</b></div>
          </div>
        </div>

        <div class="dr-sec">
          <h4>说明</h4>
          <p>${m.color === 'removed'
            ? '该变异已在 v1.1 版本中被移除，仅作资料存档，当前版本无法获取。'
            : m.color === 'colorless'
              ? '无色变异大多提供固定效果，不随属性等级缩放；武器大师、冻伤等少数例外按最高属性提升。同时最多携带 3 个变异。'
              : `该变异属于「${c.zh}」系，效果随${c.zh}属性等级提升而增强（每级约 ×1.15）；同时最多携带 3 个变异。`}</p>
        </div>

        <div class="dr-sec">
          <h4>资料来源</h4>
          <a class="dr-src" href="https://deadcells.wiki.gg/wiki/Mutations" target="_blank" rel="noopener noreferrer">https://deadcells.wiki.gg/wiki/Mutations</a>
        </div>
      </div>`;
    showPanel(m);
  }


  /* ============================================================
     Boss 图鉴 / 怪物图鉴
     ============================================================ */
  const BOSSES = D.bosses || [];
  const MOBS = D.enemies || [];
  const DLC_ORDER = ['基础游戏', '巨人崛起', '坏种子', '致命坠落', '女王与海', '重返恶魔城'];
  const DLC_COLOR = {
    '基础游戏': '#c9a86a', '巨人崛起': '#8fa63a', '坏种子': '#7f9a5c',
    '致命坠落': '#7a5f9e', '女王与海': '#4f8fa3', '重返恶魔城': '#b23a2b'
  };
  const MOB_COLOR = { '普通': '#6f8f5a', '召唤物': '#7a5f9e' };
  const LV_BUCKETS = [['all', '全部等级'], ['1-2', 'Lv.1–2'], ['3-4', 'Lv.3–4'],
                      ['5-6', 'Lv.5–6'], ['7', 'Lv.7+'], ['na', '未定']];

  const BIOME_ID = {};
  (D.biomes || []).forEach(b => { BIOME_ID[b.zh] = b.id; });
  const biomeIdOf = (zh) => BIOME_ID[zh] || '';

  const lvKey = (lv) => lv == null ? 'na' : lv <= 2 ? '1-2' : lv <= 4 ? '3-4' : lv <= 6 ? '5-6' : '7';
  const lvText = (lv) => lv == null ? '—' : 'LV.' + lv;

  /* ---------- Boss ---------- */
  function renderBossTabs() {
    const counts = {};
    BOSSES.forEach(b => { counts[b.dlc] = (counts[b.dlc] || 0) + 1; });
    const tabs = [['all', '全部', '#e0a13c']].concat(
      DLC_ORDER.filter(k => counts[k]).map(k => [k, k, DLC_COLOR[k]]));
    $('#bossTabs').innerHTML = tabs.map(([k, label, c]) => `
      <button type="button" class="mut-tab ${state.bossDlc === k ? 'on' : ''}"
              aria-pressed="${state.bossDlc === k}"
              data-dlc="${k}" style="--tc:${c}">
        ${label}<i>${k === 'all' ? BOSSES.length : counts[k]}</i>
      </button>`).join('');
  }

  function renderBossLevels() {
    $('#bossLevels').innerHTML = LV_BUCKETS.map(([k, label]) => `
      <button type="button" class="mut-src ${state.bossLv === k ? 'on' : ''}" aria-pressed="${state.bossLv === k}" data-lv="${k}">${label}</button>`).join('');
  }

  function bossCard(b) {
    return `<button type="button" class="boss-card" data-boss="${b.id}"
              style="--bc:${DLC_COLOR[b.dlc] || '#4a5560'}" aria-label="查看 ${b.zh} 详情">
      <span class="boss-art">
        <span class="boss-lv">${lvText(b.level)}</span>
        ${b.img ? `<img src="${b.img}" alt="${b.zh}" loading="lazy" decoding="async">` : ''}
      </span>
      <span class="boss-body">
        <span class="boss-name">${b.zh}</span>
        <span class="boss-en">${b.en}</span>
        <span class="boss-meta">
          <span class="boss-tag dlc">${b.dlc}</span>
          <span class="boss-tag">${b.biomeZh}</span>
        </span>
        <span class="boss-foot">
          <span>${b.phases} 阶段</span>
          <span>${b.drops.length} 项掉落</span>
        </span>
      </span>
    </button>`;
  }

  function renderBosses() {
    const q = state.bossQ.trim().toLowerCase();
    const list = BOSSES.filter(b => {
      if (state.bossDlc !== 'all' && b.dlc !== state.bossDlc) return false;
      if (state.bossLv !== 'all' && lvKey(b.level) !== state.bossLv) return false;
      return !q || library.matches(b, q);
    });
    $('#bossGrid').innerHTML = list.map(bossCard).join('');
    $('#bossEmpty').hidden = list.length > 0;
    $('#bossCount').textContent = `${list.length} / ${BOSSES.length}`;
  }

  /* ---------- 怪物 ---------- */
  function renderMobTabs() {
    const counts = {};
    MOBS.forEach(m => { counts[m.type] = (counts[m.type] || 0) + 1; });
    const tabs = [['all', '全部', '#e0a13c']].concat(
      Object.keys(counts).map(k => [k, k, MOB_COLOR[k] || '#6d7681']));
    $('#mobTabs').innerHTML = tabs.map(([k, label, c]) => `
      <button type="button" class="mut-tab ${state.mobType === k ? 'on' : ''}"
              aria-pressed="${state.mobType === k}"
              data-type="${k}" style="--tc:${c}">
        ${label}<i>${k === 'all' ? MOBS.length : counts[k]}</i>
      </button>`).join('');
  }

  function renderMobLevels() {
    $('#mobLevels').innerHTML = LV_BUCKETS.map(([k, label]) => `
      <button type="button" class="mut-src ${state.mobLv === k ? 'on' : ''}" aria-pressed="${state.mobLv === k}" data-lv="${k}">${label}</button>`).join('');
  }

  function mobWhere(m) {
    if (m.zones.length) return m.zones.join(' · ');
    return m.anywhere || '未收录';
  }

  function mobCard(m) {
    return `<button type="button" class="beast" data-mob="${m.id}"
              style="--mc:${MOB_COLOR[m.type] || '#6d7681'}" aria-label="查看 ${m.zh} 详情">
      <span class="beast-ico">${m.icon ? `<img src="${m.icon}" alt="" loading="lazy" decoding="async">` : ''}</span>
      <span class="beast-main">
        <b>${m.zh}</b>
        <i>${m.drops.length ? m.drops.length + ' 项掉落' : '无掉落记录'}</i>
        <span class="beast-meta">
          <span class="mut-type">${m.type}</span>
          <span class="mut-price">${lvText(m.level)}</span>
        </span>
        <span class="beast-zones"><b>出没</b>${mobWhere(m)}</span>
      </span>
    </button>`;
  }

  function renderMobs() {
    const q = state.mobQ.trim().toLowerCase();
    const list = MOBS.filter(m => {
      if (state.mobType !== 'all' && m.type !== state.mobType) return false;
      if (state.mobLv !== 'all' && lvKey(m.level) !== state.mobLv) return false;
      return !q || library.matches(m, q);
    });
    $('#mobGrid').innerHTML = list.map(mobCard).join('');
    $('#mobEmpty').hidden = list.length > 0;
    $('#mobCount').textContent = `${list.length} / ${MOBS.length}`;
  }

  /* ---------- 详情 ---------- */
  function openBoss(id) {
    const b = BOSSES.find(x => x.id === id);
    if (!b) return;
    const c = DLC_COLOR[b.dlc] || '#c9a86a';
    drawerBody.innerHTML = `
      <div class="dr-boss-art">
        ${b.img ? `<img src="${b.img}" alt="${b.zh}">` : ''}
        <span class="boss-lv">${lvText(b.level)}</span>
      </div>
      <div class="dr-head-txt">
        <h3 id="drawerTitle">${b.zh}</h3>
        <span class="dr-en">${b.en}</span>
        <span class="dr-mut-tag" style="--mc:${c}">${b.dlc}</span>
      </div>
      <div class="dr-body">
        <p class="dr-quote" style="--mc:${c}">${b.desc}</p>

        <div class="dr-sec" style="margin-top:20px">
          <h4>等级</h4>
          <div class="dr-nums">
            <div class="dr-num"><span>深度等级</span><b>${lvText(b.level)}</b></div>
            <div class="dr-num"><span>流程阶段</span><b>${b.stage != null ? b.stage + (STAGE_LABEL[b.stage] ? ' · ' + STAGE_LABEL[b.stage] : '') : '—'}</b></div>
            <div class="dr-num"><span>形态</span><b>${b.phases}</b></div>
          </div>
        </div>

        <div class="dr-sec">
          <h4>战斗特征</h4>
          <div class="dr-attrs">${b.attrs.map(a => `<span class="dr-attr">${a}</span>`).join('')}</div>
        </div>

        <div class="dr-sec">
          <h4>出现区域</h4>
          <div class="dr-biomes">
            <button type="button" class="dr-zone" data-jump="${b.biome}">${b.biomeZh}</button>
          </div>
        </div>

        <div class="dr-sec">
          <h4>掉落</h4>
          ${b.drops.length
            ? `<div class="dr-biomes">${b.drops.map(d => `<span class="dr-drop">${d}</span>`).join('')}</div>`
            : '<p style="color:#8d8471;font-size:12px">Wiki 条目未列出掉落。</p>'}
        </div>

        ${b.cell ? `<div class="dr-sec"><h4>起源细胞</h4><p>${b.cell}</p></div>` : ''}

        <div class="dr-sec">
          <h4>资料来源</h4>
          <a class="dr-src" href="${b.wiki}" target="_blank" rel="noopener noreferrer">${b.wiki}</a>
        </div>
      </div>`;
    showPanel(b);
  }

  function openEnemy(id) {
    const m = MOBS.find(x => x.id === id);
    if (!m) return;
    const c = MOB_COLOR[m.type] || '#6d7681';
    drawerBody.innerHTML = `
      <div class="dr-mut-head" style="--mc:${c}">
        <div class="dr-mut-ico">${m.icon ? `<img src="${m.icon}" alt="${m.zh}">` : ''}</div>
        <div class="dr-mut-t">
          <h3 id="drawerTitle">${m.zh}</h3>
          <span class="dr-en">${m.type} · ${lvText(m.level)}</span>
          <span class="dr-mut-tag">${m.zones.length ? m.zones.length + ' 个区域' : (m.type === '召唤物' ? '召唤物' : '区域不固定')}</span>
        </div>
      </div>
      <div class="dr-body">
        ${m.looks ? `<div class="dr-sec" style="margin-top:20px">
          <h4>属性 · 攻击方式</h4>
          <p class="dr-quote" style="margin:0;--mc:${c}">${m.looks}</p>
        </div>` : ''}

        <div class="dr-sec" style="margin-top:${m.looks ? 18 : 20}px">
          <h4>出现区域</h4>
          ${m.zones.length
            ? `<div class="dr-biomes">${m.zones.map(z => {
                const bid = biomeIdOf(z);
                return bid
                  ? `<button type="button" class="dr-zone" data-jump="${bid}">${z}</button>`
                  : `<span class="dr-zone" style="cursor:default">${z}</span>`;
              }).join('')}</div>`
            : `<p>${m.anywhere || '未收录'}</p>`}
        </div>

        ${m.tips ? `<div class="dr-sec"><h4>应对技巧</h4><p>${m.tips}</p></div>` : ''}

        <div class="dr-sec">
          <h4>掉落</h4>
          ${m.drops.length
            ? `<div class="dr-biomes">${m.drops.map(d => {
                const tag = d.k === 'blueprint' && !d.n.includes('图纸') ? '图纸'
                  : d.k === 'outfit' && !d.n.includes('装束') ? '装束'
                  : d.k === 'mutation' ? '变异' : '';
                return `<span class="dr-drop">${d.n}${tag ? `<i>${tag}</i>` : ''}</span>`;
              }).join('')}</div>`
            : '<p style="color:#8d8471;font-size:12px">该敌人没有可掉落的图纸。</p>'}
        </div>

        ${m.desc && m.desc.trim() !== (m.looks || '').trim()
          ? `<div class="dr-sec"><h4>行为描述</h4><p>${m.desc}</p></div>` : ''}

        <div class="dr-sec">
          <h4>资料来源</h4>
          ${m.wiki ? `<a class="dr-src" href="${m.wiki}" target="_blank" rel="noopener noreferrer">${decodeURI(m.wiki)}</a>` : '<p>—</p>'}
        </div>
      </div>`;
    showPanel(m);
  }


  /* ============================================================
     武器图鉴
     ============================================================ */
  const WPNS = D.weapons || [];
  const RARITY = {
    '普通': { c: '#7c8794', note: '初始即解锁，无需刷蓝图' },
    '少见': { c: '#7f9a5c', note: '普通敌人掉落，流程中自然获得' },
    '稀有': { c: '#5b8fb9', note: 'Boss 掉落，或需要隐藏区域 / 限时门 / 解谜' },
    '传说': { c: '#d9a441', note: '每日挑战、秘籍解锁（如晨星）或一次性剧情奖励，不可重复刷取' }
  };
  const WCOLOR = { brutality: '#b23a2b', tactics: '#7a5f9e', survival: '#6f8f5a',
    dual: '#c9a86a', colorless: '#b6ad97', unknown: '#5d6a72' };
  const COLOR_LABEL = { brutality: '暴虐', tactics: '战术', survival: '生存', dual: '双色',
    colorless: '无色', unknown: '待确认' };
  const ACQ_LABEL = {
    initial: '初始装备', enemy: '敌人掉落', boss: 'Boss 掉落',
    explore: '探索解谜', story: '剧情事件', daily: '每日挑战',
    removed: '已移除', internal: '内部/未实装'
  };
  const ORIGIN_LABEL = { collab1: '联动 Vol.1', collab2: '联动 Vol.2',
                         castlevania: '恶魔城 DLC', base: '基础游戏' };
  const ORIGIN_ORDER = ['collab1', 'collab2', 'castlevania', 'base'];
  const ORIGIN_COLOR = { collab1: '#4f8fa3', collab2: '#8a6fbd',
                         castlevania: '#b23a2b', base: '#6d7681' };
  const COLOR_ORDER = ['brutality', 'tactics', 'survival', 'dual', 'colorless', 'unknown'];
  const RARITY_ORDER = ['普通', '少见', '稀有', '传说'];
  const ACQ_ORDER = ['initial', 'enemy', 'boss', 'explore', 'story', 'daily', 'removed', 'internal'];

  function renderWpnTabs() {
    const counts = {};
    WPNS.forEach(w => { counts[w.type] = (counts[w.type] || 0) + 1; });
    const tabs = [['all', '全部']].concat(
      ['近战武器', '远程武器', '盾牌', '技能', '护符'].filter(t => counts[t]).map(t => [t, t.replace('武器', '')]));
    $('#wpnTabs').innerHTML = tabs.map(([k, label]) => `
      <button type="button" class="mut-tab ${state.wpnType === k ? 'on' : ''}"
              aria-pressed="${state.wpnType === k}"
              data-wtype="${k}" style="--tc:#c9a86a">
        ${label}<i>${k === 'all' ? WPNS.length : counts[k]}</i>
      </button>`).join('');
  }

  function chipRow(el, items, active, key) {
    $(el).innerHTML = items.map(([k, label, c]) => `
      <button type="button" class="mut-src ${active === k ? 'on' : ''}" data-${key}="${k}"
        aria-pressed="${active === k}"
        ${c ? `style="--tc:${c}"` : ''}>${label}</button>`).join('');
  }

  function renderWpnFilters() {
    const cCount = {};
    WPNS.forEach(w => { cCount[w.colorKey] = (cCount[w.colorKey] || 0) + 1; });
    const rCount = {};
    WPNS.forEach(w => { rCount[w.rarity] = (rCount[w.rarity] || 0) + 1; });
    const aCount = {};
    WPNS.forEach(w => { aCount[w.acquireKey] = (aCount[w.acquireKey] || 0) + 1; });

    const hasGoldOf = (w) => w.legendary && ['unique', 'common', 'multi'].indexOf(w.legendary.kind) >= 0;
    const gCount = WPNS.filter(hasGoldOf).length;
    const commonCount = WPNS.filter(w => w.legendary && w.legendary.kind === 'common').length;
    const multiCount = WPNS.filter(w => w.legendary && w.legendary.kind === 'multi').length;
    chipRow('#wpnGold',
      [['all', '全部', '#e0a13c'],
       ['yes', '有词条 ' + gCount, '#c9972f'],
       ['unique', '专属 ' + WPNS.filter(w => w.legendary && w.legendary.kind === 'unique').length, '#d9a441'],
       ['common', '通用 ' + commonCount, '#c9972f'],
       ['multi', '多形态 ' + multiCount, '#c9a86a'],
       ['none', '无词条 ' + (WPNS.length - gCount), '#5d6a72']],
      state.wpnGold, 'wgold');

    const oCount = {};
    WPNS.forEach(w => { oCount[w.origin] = (oCount[w.origin] || 0) + 1; });

    chipRow('#wpnOrigin',
      [['all', '全部', '#e0a13c']].concat(
        ORIGIN_ORDER.filter(k => oCount[k]).map(k => [k, ORIGIN_LABEL[k], ORIGIN_COLOR[k]])),
      state.wpnOrigin, 'worigin');
    chipRow('#wpnColors',
      [['all', '全部', '#e0a13c']].concat(
        COLOR_ORDER.filter(k => cCount[k]).map(k => [k, COLOR_LABEL[k], WCOLOR[k]])),
      state.wpnColor, 'wcolor');
    chipRow('#wpnRarity',
      [['all', '全部', '#e0a13c']].concat(
        RARITY_ORDER.filter(k => rCount[k]).map(k => [k, k, RARITY[k].c])),
      state.wpnRarity, 'wrarity');
    chipRow('#wpnAcquire',
      [['all', '全部', '#e0a13c']].concat(
        ACQ_ORDER.filter(k => aCount[k]).map(k => [k, ACQ_LABEL[k], '#6d7681'])),
      state.wpnAcq, 'wacq');
  }

  function wpnCard(w) {
    const rc = (RARITY[w.rarity] || {}).c || '#7c8794';
    const mc = WCOLOR[w.colorKey] || '#6d7681';
    return `<button type="button" class="wpn" data-wpn="${w.id}"
              style="--mc:${mc};--rc:${rc}" aria-label="查看 ${w.zh} 详情">
      <span class="wpn-ico${w.icon ? '' : ' noicon'}"${w.icon ? '' : ' title="Wiki 未提供该装备图标"'}>${w.icon
        ? `<img src="${w.icon}" alt="" loading="lazy" decoding="async">`
        : w.zh.slice(0, 1)}</span>
      <span class="wpn-main">
        <span class="wpn-name">${w.zh}${w.dlc ? `<em>${w.dlc}</em>` : ''}${w.legendary && w.legendary.kind === 'unique' ? '<i class="wpn-gold" title="专属传奇词条">L</i>' : ''}${w.legendary && w.legendary.kind === 'common' ? '<i class="wpn-gold is-common" title="通用传奇词缀">L</i>' : ''}${w.legendary && w.legendary.kind === 'multi' ? '<i class="wpn-gold" title="分卡片词条">L</i>' : ''}</span>
        <span class="wpn-desc">${w.desc}</span>
        <span class="wpn-meta">
          <span class="wpn-rarity">${w.rarity}</span>
          <span class="wpn-color">${w.colors.join(' / ')}</span>
          <span class="wpn-type">${w.type.replace('武器', '')}</span>
        </span>
        ${w.collab ? `<span class="wpn-collab" style="--oc:${ORIGIN_COLOR[w.origin]}">${w.collab.gameZh}</span>` : ''}
      </span>
    </button>`;
  }

  /* 主属性推荐（每个主属性一套）+ 可选的「续航」一套；旧数据没有 analysisSets 时退回 mutations */
  function wMutSets(w) {
    const sets = (w.analysisSets && w.analysisSets.length)
      ? w.analysisSets.slice()
      : [{ key: 'regular', label: '常规', hint: '输出循环与清图效率优先', picks: w.mutations || [] }];
    if (w.sustain && (w.sustain.picks || []).length) {
      sets.push({
        key: 'sustain', label: w.sustain.label || '续航',
        hint: '血线维持与长线推进优先', picks: w.sustain.picks, note: w.sustain.note || ''
      });
    }
    return sets;
  }

  function wpnRow(w) {
    const g = w.legendary || {};
    const vLabels = (g.variants || []).map(v => v.affixZh).filter(Boolean);
    const gold = g.kind === 'none'
      ? '<span class="wt-none">无（无金色版本）</span>'
      : g.kind === 'multi'
        ? `<b>${g.affixZh}</b><i>${g.affix}</i>${vLabels.length
          ? `<i class="wt-gold-more">${vLabels.length} 种形态：${vLabels.join(' / ')}</i>` : ''}`
        : `<b>${g.affixZh}</b><i>${g.affix}</i>${(g.alts || []).length
          ? `<i class="wt-gold-more">+${g.alts.length} 形态</i>` : ''}`;
    const sets = wMutSets(w);
    const muts = sets.map(s => ((sets.length > 1 || w.analysisSets) ? `<em class="wt-mut-k ${s.key}">${s.label}</em>` : '')
      + s.picks.map(m => `<span>${m.zh}</span>`).join('')).join('');
    const b = w.build || {};
    return `<tr data-wpn="${w.id}" tabindex="0">
      <td class="wt-name"><b>${w.zh}</b><i>${w.type.replace('武器', '')}</i></td>
      <td class="wt-gold ${g.kind || ''}">${gold}</td>
      <td class="wt-muts">${muts}</td>
      <td class="wt-build">副手 ${b.sub || '—'}<br>技能 ${b.skill || '—'}<br>词条 ${b.affix || '—'}</td>
      <td class="wt-reason">${w.reason || '—'}</td>
      <td class="wt-swap">${(w.swap && (w.swap.boss || w.swap.tank))
        ? (w.swap.boss ? `Boss→${w.swap.boss.zh}` : '')
          + (w.swap.boss && w.swap.tank ? '<br>' : '')
          + (w.swap.tank ? `求稳→${w.swap.tank.zh}` : '')
        : '—'}</td>
      <td class="wt-src ${w.src || 'mech'}">${SRC_LABEL[w.src] || '机制推断'}</td>
    </tr>`;
  }

  let weaponResults = [], shown = 0;
  function moreWeapons() {
    const page = weaponResults.slice(shown, shown + 40);
    $('#wpnGrid').insertAdjacentHTML('beforeend', page.map(wpnCard).join(''));
    shown += page.length;
    const more = $('#wpnMore');
    more.hidden = shown >= weaponResults.length;
    more.textContent = `加载更多装备（已显示 ${shown} / ${weaponResults.length}）`;
  }

  function renderWpns() {
    const q = state.wpnQ.trim().toLowerCase();
    const list = WPNS.filter(w => {
      if (state.wpnType !== 'all' && w.type !== state.wpnType) return false;
      if (state.wpnOrigin !== 'all' && w.origin !== state.wpnOrigin) return false;
      const hasGold = w.legendary && ['unique', 'common', 'multi'].indexOf(w.legendary.kind) >= 0;
      if (state.wpnGold === 'yes' && !hasGold) return false;
      if (state.wpnGold === 'unique' && (!w.legendary || w.legendary.kind !== 'unique')) return false;
      if (state.wpnGold === 'common' && (!w.legendary || w.legendary.kind !== 'common')) return false;
      if (state.wpnGold === 'multi' && (!w.legendary || w.legendary.kind !== 'multi')) return false;
      if (state.wpnGold === 'none' && hasGold) return false;
      if (state.wpnColor !== 'all' && w.colorKey !== state.wpnColor) return false;
      if (state.wpnRarity !== 'all' && w.rarity !== state.wpnRarity) return false;
      if (state.wpnAcq !== 'all' && w.acquireKey !== state.wpnAcq) return false;
      return !q || library.matches(w, q);
    });
    $('#wpnGrid').replaceChildren();
    $('#wpnTbody').replaceChildren();
    $('#wpnMore').hidden = true;
    weaponResults = list;
    shown = 0;
    if (state.wpnView === 'table') {
      $('#wpnTbody').innerHTML = list.map(wpnRow).join('');
    } else {
      moreWeapons();
    }
    $('#wpnGrid').hidden = state.wpnView === 'table';
    $('#wpnTable').hidden = state.wpnView !== 'table';
    $('#wpnEmpty').hidden = list.length > 0;
    $('#wpnCount').textContent = `${list.length} / ${WPNS.length}`;
  }

  const SRC_LABEL = { wiki: 'Wiki 明载', guide: '攻略参考', mech: '机制推断' };

  function goldBlock(w) {
    const g = w.legendary;
    if (g && g.kind === 'none') {
      return `<div class="dr-sec dr-gold is-unknown">
          <h4>金色形态 · 传奇词条</h4>
          <p class="dr-gold-missing">无 —— 这件武器没有金色版本（Wiki 未给出 Forced Affix）。</p>
          ${g.note ? `<p class="dr-gold-note">${g.note}</p>` : ''}
        </div>`;
    }
    if (g && g.kind === 'multi') {
      return `<div class="dr-sec dr-gold is-common">
          <h4>金色形态 · 多形态词条</h4>
          <p class="dr-gold-name">${g.affixZh}<em>${g.affix}</em></p>
          <div class="dr-gold-vars">${(g.variants || []).map(v => `
            <div class="dr-gold-var">
              <b>${v.affixZh}</b><em>${v.affix}</em>
              <span>${v.effectZh}</span>
            </div>`).join('')}</div>
          ${g.note ? `<p class="dr-gold-note">${g.note}</p>` : ''}
        </div>`;
    }
    if (!g || g.kind === 'unknown') {
      const txt = (g && g.affix === '待确认')
        ? '待确认 —— Wiki 词缀总表未收录该物品的传奇词条，不作推测。'
        : '未收录 —— Wiki 的专属词缀表与通用词缀表均未列出这件装备，故留空。';
      return `<div class="dr-sec dr-gold is-unknown">
          <h4>金色形态 · 传奇词条</h4>
          <p class="dr-gold-missing">${txt}</p>
        </div>`;
    }
    const isCommon = g.kind === 'common';
    return `<div class="dr-sec dr-gold ${isCommon ? 'is-common' : ''}">
          <h4>金色形态 · ${isCommon ? '通用传奇词缀' : '专属传奇词条'}${(g.alts || []).length ? '（多形态）' : ''}</h4>
          <p class="dr-gold-name">${g.affixZh}<em>${g.affix}</em></p>
          <p class="dr-gold-eff">${g.effectZh}</p>
          <p class="dr-gold-en">${g.effect}</p>
          ${(g.alts || []).map(a => `<div class="dr-gold-alt">
            <b>${a.form}</b>
            <p class="dr-gold-name">${a.affixZh}<em>${a.affix}</em></p>
            <p class="dr-gold-eff">${a.effectZh}</p>
            <p class="dr-gold-en">${a.effect}</p>
          </div>`).join('')}
          ${g.note ? `<p class="dr-gold-note">${g.note}</p>` : ''}
        </div>`;
  }

  function openWeapon(id) {
    const w = WPNS.find(x => x.id === id);
    if (!w) return;
    const mc = WCOLOR[w.colorKey] || '#6d7681';
    const rc = (RARITY[w.rarity] || {}).c || '#7c8794';
    const mutSets = wMutSets(w);
    const hasMutPicks = mutSets.some(s => (s.picks || []).length);
    const source = w.type === '护符'
      ? { name: 'Dead Cells Wiki — Amulets', url: 'https://deadcells.wiki.gg/wiki/Amulet' }
      : (D.meta.weaponSources || []).find(s =>
        w.type === '盾牌' ? s.name.includes('盾牌') : s.name.includes('武器'))
        || { name: '武器图鉴', url: 'https://wiki.biligame.com/deadcells/武器图鉴' };
    drawerBody.innerHTML = `
      <div class="dr-mut-head" style="--mc:${mc}">
        <div class="dr-wpn-ico${w.icon ? '' : ' noicon'}">${w.icon
          ? `<img src="${w.icon}" alt="${w.zh}">` : w.zh.slice(0, 1)}</div>
        <div class="dr-mut-t">
          <h3 id="drawerTitle">${w.zh}</h3>
          <span class="dr-en">${w.type} · ${w.colors.join(' / ')}</span>
          <div class="dr-wpn-tags">
            <span class="dr-mut-tag">${w.rarity}</span>
            ${w.dlc ? `<span class="dr-mut-tag" style="--mc:#4f8fa3">${w.dlc}</span>` : ''}
          </div>
        </div>
      </div>
      <div class="dr-body">
        ${w.desc ? `<p class="dr-quote" style="--mc:${mc}">${w.desc}</p>` : ''}

        <div class="dr-sec" style="margin-top:20px">
          <h4>属性</h4>
          <div class="dr-nums">
            <div class="dr-num"><span>属性颜色</span><b style="font-size:13px">${w.colors.join(' / ')}</b></div>
            <div class="dr-num"><span>类型</span><b style="font-size:13px">${w.type.replace('武器', '')}</b></div>
            <div class="dr-num"><span>稀有度</span><b style="font-size:13px;color:${rc}">${w.rarity}</b></div>
          </div>
        </div>

        ${w.collab ? `<div class="dr-sec">
          <h4>联动来源</h4>
          <p class="dr-collab"><b>${w.collab.gameZh}</b><em>${w.collab.game}</em>
            <span class="dr-collab-vol">${ORIGIN_LABEL[w.origin]}</span></p>
        </div>` : ''}

        ${w.type === '护符' ? '' : goldBlock(w)}

        <div class="dr-sec">
          <h4>获取方式</h4>
          <p>${w.source}</p>
          <p style="color:#8d8471;font-size:12px">归类：${w.acquire}</p>
        </div>

        ${hasMutPicks ? `<div class="dr-sec">
          <h4>推荐变异搭配${mutSets.length > 1 ? '<i class="dr-sec-tag">按主属性 / 玩法选择</i>' : ''}</h4>
          <p class="dr-set-note">搭配需结合主属性、武器与副手：跨色变异只有低属性收益；剖离需要插在敌人身上的弹丸与近战攻击；支援需要陷阱或炮塔；招架类变异需要可用的盾牌或招架手段。Boss 战可替换击杀触发或多目标变异。</p>
          ${w.colors.includes('无色') ? '<p class="dr-set-note">无色装备伤害按当前最高属性结算，下面按三套主属性分别列出变异起点。</p>' : ''}
          ${mutSets.map(s => `
            ${(mutSets.length > 1 || w.analysisSets) ? `<p class="dr-set-h ${s.key}"><b>${s.label}</b><em>${s.hint}</em></p>` : ''}
            <div class="dr-picks${s.key === 'sustain' ? ' is-sustain' : ''}">${s.picks.map(m => `
              <button type="button" class="dr-pick" data-mutjump="${m.id}">
                <b>${m.zh}</b><span>${m.why}</span>
              </button>`).join('')}</div>
            ${s.note ? `<p class="dr-set-note">${s.note}</p>` : ''}
          `).join('')}
          ${w.build ? `<p class="dr-set-note">以下为原资料中的搭配示例，须按当前主属性和装备条件核对。</p><div class="dr-build">
            <div class="dr-build-row"><span>副手</span><b>${w.build.sub}</b></div>
            <div class="dr-build-row"><span>技能</span><b>${w.build.skill}</b></div>
            <div class="dr-build-row"><span>词条</span><b>${w.build.affix}</b></div>
          </div>` : ''}
          ${w.reason ? `<p class="dr-basis"><b class="dr-basis-k">推荐理由 · </b>${w.reason}</p>` : ''}
          <p class="dr-basis-flag ${w.src === 'wiki' ? 'is-wiki' : w.src === 'guide' ? 'is-guide' : ''}">
            依据：${SRC_LABEL[w.src] || '机制推断'}${w.refName ? ' · ' + (w.refUrl
              ? `<a href="${w.refUrl}" target="_blank" rel="noopener noreferrer">${w.refName}</a>`
              : w.refName) : ''}
          </p>
        </div>` : ''}

        ${w.swap && (w.swap.boss || w.swap.tank) ? `<div class="dr-sec">
          <h4>场景替换</h4>
          <div class="dr-swaps">
            ${w.swap.boss ? `<button type="button" class="dr-swap" data-mutjump="${w.swap.boss.id}">
              <span class="dr-swap-k">打 Boss</span>
              <b>${w.swap.boss.zh}</b>
              <em>${w.swap.boss.note}</em>
            </button>` : ''}
            ${w.swap.tank ? `<button type="button" class="dr-swap" data-mutjump="${w.swap.tank.id}">
              <span class="dr-swap-k is-tank">求稳</span>
              <b>${w.swap.tank.zh}</b>
              <em>${w.swap.tank.note}</em>
            </button>` : ''}
          </div>
        </div>` : ''}

        <div class="dr-sec">
          <h4>稀有度口径</h4>
          <p style="font-size:12px;line-height:1.7;color:#8d8471">${(RARITY[w.rarity] || {}).note || '—'}
            <br>本项目按蓝图获取难度归纳，非游戏内数值。</p>
        </div>

        <div class="dr-sec">
          <h4>资料来源</h4>
          <a class="dr-src" href="${source.url}" target="_blank" rel="noopener noreferrer">${source.url}</a>
        </div>
      </div>`;
    showPanel(w);
  }

  /* ============================================================
     详情抽屉
     ============================================================ */
  const drawer = $('#drawer');
  const drawerBody = $('#drawerBody');
  const pageRegions = ['header.hero', '.hudbar', 'main', 'footer.foot']
    .map(sel => $(sel)).filter(Boolean);
  let drawerTimer = null;
  let lastFocus = null;

  function openBiome(id) {
    const b = biomeById(id);
    if (!b) return;
    const e = eff(b, state.bc);
    const bc = bcData(state.bc);

    const art = b.img
      ? `<div class="dr-art"><img src="${b.img}" alt="${b.zh} 区域画面"></div>`
      : `<div class="dr-art ph"></div>`;

    const boss = b.boss ? `<div class="dr-boss">
        ${b.boss.img ? `<img src="${b.boss.img}" alt="${b.boss.zh}">` : ''}
        <div class="dr-boss-t">
          <b>${b.boss.zh}</b>
          <span>${b.boss.en}</span>
          <em>${b.boss.cell}</em>
        </div>
      </div>` : '';

    const doorList = e.doors.length
      ? e.doors.map(d => `<div class="dr-door ${d.on ? 'on' : ''}"><b>${d.bsc} BC</b><span>${d.label}${d.on ? '（已解锁）' : '（未解锁）'}</span></div>`).join('')
      : '<p style="color:#5f5a50">该区域没有细胞门奖励。</p>';

    const tiers = b.tiers.map((t, i) => {
      const on = Math.min(state.bc, 4) === i;
      const label = i === 4 ? '4/5' : String(i);
      return `<i class="${on ? 'on' : ''}">${label}BC · ${t}</i>`;
    }).join('');

    const src = SLUG[b.id] ? `https://deadcells.wiki.gg/wiki/${SLUG[b.id]}` : 'https://deadcells.wiki.gg/wiki/Biomes';

    drawerBody.innerHTML = `${art}
      <div class="dr-head">
        <p class="dr-stage">${STAGE_LABEL[b.stage] || ''}${b.dlc ? ' · ' + b.dlc + ' DLC' : ' · 基础游戏'}</p>
        <h3 id="drawerTitle">${b.zh}</h3>
        <span class="dr-en">${b.en}</span>
      </div>
      <div class="dr-body">
        ${boss}
        <div class="dr-sec">
          <h4>当前难度 · ${state.bc} BC ${bc.name}</h4>
          <div class="dr-nums">
            <div class="dr-num ${e.bonus ? 'up' : ''}"><span>力量卷轴</span><b>${e.power == null ? '—' : e.power}</b></div>
            <div class="dr-num"><span>双属性</span><b>${e.dual == null ? '—' : e.dual}</b></div>
            <div class="dr-num"><span>卷轴碎片</span><b>${e.frag == null ? '—' : e.frag}</b></div>
          </div>
          ${e.bonus ? `<p style="margin-top:8px;color:#e0a13c;font-size:11.5px">该区域在 ${b.bonusBsc} BC 起额外生成 1 个力量卷轴。</p>` : ''}
        </div>
        <div class="dr-sec">
          <h4>入口 / 出口</h4>
          <p><strong style="color:#cfc7b4">入口：</strong>${b.entrances}</p>
          <p><strong style="color:#cfc7b4">出口：</strong>${b.exits}</p>
        </div>
        <div class="dr-sec">
          <h4>细胞门（随起源细胞解锁）</h4>
          <div class="dr-doors">${doorList}</div>
        </div>
        <div class="dr-sec">
          <h4>敌人等级</h4>
          <div class="dr-tier">${tiers}</div>
        </div>
        <div class="dr-sec">
          <h4>备注</h4>
          <p>${b.note}</p>
        </div>
        <div class="dr-sec">
          <h4>资料来源</h4>
          <a class="dr-src" href="${src}" target="_blank" rel="noopener noreferrer">${src}</a>
        </div>
      </div>`;

    showPanel(b);
  }

  function showPanel(item) {
    library.visit(item);
    if (drawerTimer) { clearTimeout(drawerTimer); drawerTimer = null; }
    const active = document.activeElement;
    if (active && !drawer.contains(active)) lastFocus = active;
    pageRegions.forEach(el => { el.inert = true; });
    drawer.hidden = false;
    const scroller = $('.drawer-scroll');
    if (scroller) scroller.scrollTop = 0;
    requestAnimationFrame(() => drawer.classList.add('open'));
    document.body.style.overflow = 'hidden';
    $('#drawerClose').focus();
  }

  function closeDrawer() {
    if (drawer.hidden) return;
    if (drawerTimer) { clearTimeout(drawerTimer); drawerTimer = null; }
    drawer.classList.remove('open');
    document.body.style.overflow = '';
    drawerTimer = setTimeout(() => {
      drawer.hidden = true;
      drawerTimer = null;
      pageRegions.forEach(el => { el.inert = false; });
      if (lastFocus?.dataset.entry && !document.contains(lastFocus)) {
        const id = lastFocus.dataset.entry;
        lastFocus = $$('#shelfResults button').find(b => b.dataset.entry === id) || $('#atlasSearch');
      }
      if (lastFocus && document.contains(lastFocus)) {
        lastFocus.focus({ preventScroll: true });
      }
      lastFocus = null;
    }, 320);
  }

  function drawerFocusable() {
    return $$('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', drawer)
      .filter(el => !el.disabled && el.offsetParent !== null);
  }

  drawer.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const items = drawerFocusable();
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (!drawer.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    } else if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  /* ============================================================
     滚动条交互
     ============================================================ */
  function enableDrag(el) {
    let down = false, startX = 0, startL = 0, moved = 0;

    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      down = true; moved = 0;
      startX = e.clientX; startL = el.scrollLeft;
      el.classList.add('dragging');
    });
    el.addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 4) {
        moved = Math.abs(dx);
        el.scrollLeft = startL - dx;
        if (moved > 6) el.setPointerCapture?.(e.pointerId);
      }
    });
    const end = () => { down = false; el.classList.remove('dragging'); setTimeout(() => { moved = 0; }, 40); };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('pointerleave', () => { if (down) end(); });

    el.addEventListener('click', (e) => {
      if (moved > 8) { e.stopPropagation(); e.preventDefault(); }
    }, true);

    // 阻止拖动卡片图片时触发浏览器原生拖拽
    el.addEventListener('dragstart', (e) => e.preventDefault());

    // 滚轮横向浏览：纵向滚轮转为横向滚动，滚到边缘后交还给页面纵向滚动
    let wheelTimer = null;
    el.addEventListener('wheel', (e) => {
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 0) return;
      const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? el.clientWidth : 1;
      const step = e.deltaY * unit;
      if ((step > 0 && el.scrollLeft >= max) || (step < 0 && el.scrollLeft <= 0)) return;
      e.preventDefault();
      // 临时关闭 scroll-snap，避免每格滚轮都被吸回当前阶段列
      el.classList.add('wheeling');
      el.scrollLeft = Math.max(0, Math.min(max, el.scrollLeft + step));
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => el.classList.remove('wheeling'), 180);
    }, { passive: false });
  }

  /* ============================================================
     隐藏成就 / 通关方式与奖励
     ============================================================ */
  const ACHS = D.achievements || [];
  const ACH_CATS = [];
  ACHS.forEach(a => { if (!ACH_CATS.includes(a.category)) ACH_CATS.push(a.category); });

  function renderAchTabs() {
    const counts = { all: ACHS.length };
    ACHS.forEach(a => { counts[a.category] = (counts[a.category] || 0) + 1; });
    const tabs = [['all', '全部']].concat(ACH_CATS.map(c => [c, c]));
    $('#achTabs').innerHTML = tabs.map(([k, label]) => `
      <button type="button" class="mut-tab ${state.achCat === k ? 'on' : ''}"
              aria-pressed="${state.achCat === k}"
              data-acat="${k}" style="--tc:#c9a86a">
        ${label}<i>${k === 'all' ? ACHS.length : counts[k]}</i>
      </button>`).join('');
  }

  function achRefsHTML(a) {
    const refs = a.refs || [];
    if (!refs.length) return '';
    return `<div class="ach-refs">${refs.map(r =>
      `<button type="button" class="ach-ref" data-ach-ref="${r.type}" data-ach-id="${r.id}">${r.label}</button>`).join('')}</div>`;
  }

  function achCard(a) {
    const tags = [
      `<span class="ach-cat">${a.category}</span>`,
      a.dlc ? `<span class="ach-dlc">${a.dlc}</span>` : '',
      a.bc ? `<span class="ach-bc">${a.bc}</span>` : '',
      a.spoiler ? '<span class="ach-spoiler">剧透</span>' : ''
    ].join('');
    return `<article class="ach-card${a.spoiler ? ' is-spoiler' : ''}">
      <div class="ach-top">${tags}</div>
      <h3 class="ach-name"><button class="ach-open" data-ach-open="${a.id}">${a.name}</button></h3>
      ${a.en ? `<p class="ach-en">${a.en}</p>` : ''}
      <div class="ach-row">
        <span class="ach-k">达成方式</span>
        <p class="ach-condition">${a.condition}</p>
      </div>
      <div class="ach-row ach-reward">
        <span class="ach-k">奖励</span>
        <div class="ach-reward-main">
          <p class="ach-reward-text">${a.reward}</p>
          ${achRefsHTML(a)}
        </div>
      </div>
      ${a.note ? `<p class="ach-note">${a.note}</p>` : ''}
    </article>`;
  }

  function renderAchs() {
    const q = state.achQ.trim().toLowerCase();
    const list = ACHS.filter(a => {
      if (state.achCat !== 'all' && a.category !== state.achCat) return false;
      return !q || library.matches(a, q);
    });
    $('#achGrid').innerHTML = list.map(achCard).join('');
    $('#achEmpty').hidden = list.length > 0;
    $('#achCount').textContent = `${list.length} / ${ACHS.length}`;
  }

  /* ============================================================
     状态变更
     ============================================================ */
  function setBC(level) {
    if (level === state.bc) return;
    state.bc = level;
    if (!document.documentElement.classList.contains("desktop-shell")) library.save({bc:level});
    document.body.dataset.bc = String(level);

    const bc = bcData(level);
    $('#heroDiff').textContent = `${bc.name} · ${bc.en}`;
    $('#heroMult').textContent = MODS[1].v[level];
    $('#tagDiff').textContent = bc.name + ' / ' + bc.en;
    $('#tagMult').textContent = '细胞 ' + MODS[1].v[level];
    $('#atlasBc').textContent = `${level} BC · ${bc.name}`;
    $('#hudLine').style.width = (level / 5 * 100) + '%';

    syncPips();
    renderMods();
    renderAtlas();
    renderRouteButtons();
    renderRoute();

    document.body.style.setProperty('--amber', level >= 4 ? '#d98a35' : '#e0a13c');

    const sc = $('#scroll');
    sc.classList.remove('flash');
    void sc.offsetWidth;
    sc.classList.add('flash');

    document.dispatchEvent(new CustomEvent('dc:bcchange', { detail: level }));
  }

  function setRoute(id) {
    state.route = (state.route === id) ? null : id;
    library.save({route:state.route});
    renderRouteButtons();
    renderRoute();
    if (state.route) {
      const anchor = $('#routeInfo').hidden ? $('#routes') : $('#routeInfo');
      const barH = ($('.hudbar') || {}).offsetHeight || 64;
      const y = anchor.getBoundingClientRect().top + window.scrollY - barH - 12;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  }

  /* ============================================================
     事件绑定
     ============================================================ */
  function bind() {
    $('#routeBtns').addEventListener('click', (e) => {
      const b = e.target.closest('.route-btn');
      if (b) setRoute(b.dataset.route);
    });

    const handleCardClick = (e) => {
      const card = e.target.closest('[data-id]');
      if (card) { openBiome(card.dataset.id); return; }
      const mut = e.target.closest('[data-mut]');
      if (mut) { openMutation(mut.dataset.mut); return; }
      const boss = e.target.closest('[data-boss]');
      if (boss) { openBoss(boss.dataset.boss); return; }
      const mob = e.target.closest('[data-mob]');
      if (mob) { openEnemy(mob.dataset.mob); return; }
      const wpn = e.target.closest('[data-wpn]');
      if (wpn) openWeapon(wpn.dataset.wpn);
    };
    $('#scroll').addEventListener('click', handleCardClick);
    $('#routeScroll').addEventListener('click', handleCardClick);
    $('#mutGrid').addEventListener('click', handleCardClick);
    $('#bossGrid').addEventListener('click', handleCardClick);
    $('#mobGrid').addEventListener('click', handleCardClick);
    $('#wpnGrid').addEventListener('click', handleCardClick);
    $('#wpnTbody').addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-wpn]');
      if (tr) openWeapon(tr.dataset.wpn);
    });
    $('#wpnTbody').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const tr = e.target.closest('tr[data-wpn]');
      if (!tr) return;
      e.preventDefault();
      openWeapon(tr.dataset.wpn);
    });
    $('#wpnView').addEventListener('click', (e) => {
      const b = e.target.closest('.w-view-btn');
      if (!b) return;
      state.wpnView = b.dataset.view;
      library.save({view:state.wpnView});
      $$('#wpnView .w-view-btn').forEach(x => {
        const on = x === b;
        x.classList.toggle('on', on);
        x.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      renderWpns();
    });

    $('#wpnTabs').addEventListener('click', (e) => {
      const t = e.target.closest('.mut-tab');
      if (t) { state.wpnType = t.dataset.wtype; renderWpnTabs(); renderWpns(); }
    });
    $('#wpnGold').addEventListener('click', (e) => {
      const t = e.target.closest('.mut-src');
      if (t) { state.wpnGold = t.dataset.wgold; renderWpnFilters(); renderWpns(); }
    });
    $('#wpnOrigin').addEventListener('click', (e) => {
      const t = e.target.closest('.mut-src');
      if (t) { state.wpnOrigin = t.dataset.worigin; renderWpnFilters(); renderWpns(); }
    });
    $('#wpnColors').addEventListener('click', (e) => {
      const t = e.target.closest('.mut-src');
      if (t) { state.wpnColor = t.dataset.wcolor; renderWpnFilters(); renderWpns(); }
    });
    $('#wpnRarity').addEventListener('click', (e) => {
      const t = e.target.closest('.mut-src');
      if (t) { state.wpnRarity = t.dataset.wrarity; renderWpnFilters(); renderWpns(); }
    });
    $('#wpnAcquire').addEventListener('click', (e) => {
      const t = e.target.closest('.mut-src');
      if (t) { state.wpnAcq = t.dataset.wacq; renderWpnFilters(); renderWpns(); }
    });
    $('#wpnMore').addEventListener('click', moreWeapons);
    const wpnSearch = $('#wpnSearch');
    function filterWeapons(event) {
      if (event.isComposing || state.wpnQ === wpnSearch.value) return;
      state.wpnQ = wpnSearch.value;
      renderWpns();
    }
    wpnSearch.addEventListener('input', filterWeapons);
    wpnSearch.addEventListener('compositionend', filterWeapons);

    $('#bossTabs').addEventListener('click', (e) => {
      const t = e.target.closest('.mut-tab');
      if (t) { state.bossDlc = t.dataset.dlc; renderBossTabs(); renderBosses(); }
    });
    $('#bossLevels').addEventListener('click', (e) => {
      const t = e.target.closest('.mut-src');
      if (t) { state.bossLv = t.dataset.lv; renderBossLevels(); renderBosses(); }
    });
    const bossSearch = $('#bossSearch');
    bossSearch.addEventListener('input', () => { state.bossQ = bossSearch.value; renderBosses(); });

    $('#mobTabs').addEventListener('click', (e) => {
      const t = e.target.closest('.mut-tab');
      if (t) { state.mobType = t.dataset.type; renderMobTabs(); renderMobs(); }
    });
    $('#mobLevels').addEventListener('click', (e) => {
      const t = e.target.closest('.mut-src');
      if (t) { state.mobLv = t.dataset.lv; renderMobLevels(); renderMobs(); }
    });
    const mobSearch = $('#mobSearch');
    mobSearch.addEventListener('input', () => { state.mobQ = mobSearch.value; renderMobs(); });

    $('#achTabs').addEventListener('click', (e) => {
      const t = e.target.closest('.mut-tab');
      if (t) { state.achCat = t.dataset.acat; renderAchTabs(); renderAchs(); }
    });
    const achSearch = $('#achSearch');
    achSearch.addEventListener('input', () => { state.achQ = achSearch.value; renderAchs(); });
    $('#achGrid').addEventListener('click', (e) => {
      const title = e.target.closest('[data-ach-open]');
      if (title) { openAchievement(title.dataset.achOpen); return; }
      const b = e.target.closest('[data-ach-ref]');
      if (!b) return;
      const type = b.dataset.achRef, id = b.dataset.achId;
      if (type === 'weapon') openWeapon(id);
      else if (type === 'mutation') openMutation(id);
      else if (type === 'boss') openBoss(id);
      else if (type === 'biome') openBiome(id);
    });

    // 抽屉内跳转到区域档案
    drawerBody.addEventListener('click', (e) => {
      const ref = e.target.closest('[data-ach-ref]');
      if (ref) {
        const actions = {weapon:openWeapon, mutation:openMutation, boss:openBoss, biome:openBiome};
        actions[ref.dataset.achRef]?.(ref.dataset.achId);
        return;
      }
      const mj = e.target.closest('[data-mutjump]');
      if (mj) { openMutation(mj.dataset.mutjump); return; }
      const z = e.target.closest('[data-jump]');
      if (z && z.dataset.jump) openBiome(z.dataset.jump);
    });

    $('#mutTabs').addEventListener('click', (e) => {
      const t = e.target.closest('.mut-tab');
      if (t) setMutColor(t.dataset.color);
    });
    $('#mutSrcs').addEventListener('click', (e) => {
      const t = e.target.closest('.mut-src');
      if (t) setMutSrc(t.dataset.src);
    });
    const search = $('#mutSearch');
    search.addEventListener('input', () => { state.mutQ = search.value; renderMuts(); });
    document.addEventListener('keydown', (e) => {
      if (!drawer.hidden) return;
      const typing = !!(e.target && e.target.matches && e.target.matches('input, textarea, select'));
      if (e.key === '/' && !typing) {
        e.preventDefault(); library.search();
      }
    });

    $('#drawerClose').addEventListener('click', closeDrawer);
    $('#drawerBg').addEventListener('click', closeDrawer);

    $('#btnPrev').addEventListener('click', () => $('#scroll').scrollBy({ left: -620, behavior: 'smooth' }));
    $('#btnNext').addEventListener('click', () => $('#scroll').scrollBy({ left: 620, behavior: 'smooth' }));
    $('#rPrev').addEventListener('click', () => $('#routeScroll').scrollBy({ left: -560, behavior: 'smooth' }));
    $('#rNext').addEventListener('click', () => $('#routeScroll').scrollBy({ left: 560, behavior: 'smooth' }));

    $('#btnReset').addEventListener('click', () => {
      state.route = null;
      library.save({route:null});
      renderRouteButtons();
      renderRoute();
      $('#scroll').scrollTo({ left: 0, behavior: 'smooth' });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { if (!drawer.hidden) closeDrawer(); return; }
      if (!drawer.hidden) return;
      if (e.target && e.target.matches && e.target.matches('input, textarea, select')) return;
      if (/^[0-5]$/.test(e.key)) { setBC(Number(e.key)); }
    });

    enableDrag($('#scroll'));
    enableDrag($('#routeScroll'));
  }

  /* ============================================================
     初始化
     ============================================================ */
  let library;
  function openAchievement(id) {
    const a = ACHS.find(x => x.id === id);
    if (!a) return;
    drawerBody.innerHTML = '<div class="dr-head"><h3 id="drawerTitle">隐藏成就</h3></div>' +
      '<div class="dr-body">' + achCard(a) + '</div>';
    const title = drawerBody.querySelector('.ach-name');
    title.textContent = a.name;
    showPanel(a);
  }

  function searchFields(type, item) {
    switch (type) {
      case 'biomes': return [item.note, item.dlc, item.kind];
      case 'mutations': {
        const m = item;
        return [m.zh, m.en, m.short, m.desc, m.acq, m.dropWhere,
          m.drop && m.drop.enemyZh, m.drop && m.drop.enemy];
      }
      case 'bosses': {
        const b = item;
        return [b.zh, b.en, b.biomeZh, b.desc, b.attrs.join(' '), b.drops.join(' ')];
      }
      case 'enemies': {
        const m = item;
        return [m.zh, m.looks, m.tips, m.desc, m.zones.join(' '), m.anywhere || '',
          m.drops.map(d => d.n).join(' ')];
      }
      case 'weapons': {
        const w = item;
        return [w.zh, w.en || '', w.desc, w.source, w.acquire, w.rarity, w.type,
          w.colors.join(' '), w.collab ? w.collab.gameZh + ' ' + w.collab.game : '',
          w.legendary ? w.legendary.affixZh + ' ' + w.legendary.affix : '',
          w.swap ? [w.swap.boss && w.swap.boss.zh, w.swap.tank && w.swap.tank.zh].join(' ') : '',
          wMutSets(w).flatMap(s => s.picks.map(m => m.zh)).join(' ')];
      }
      case 'achievements': {
        const a = item;
        return [a.name, a.en || '', a.category, a.condition, a.reward, a.note || '',
          (a.refs || []).map(r => r.label).join(' ')];
      }
      default: return [];
    }
  }

  function init() {
    // 页脚来源
    $('#srcList').innerHTML = D.meta.sources.map(s =>
      `<li><a href="${s.url}" target="_blank" rel="noopener noreferrer">${s.name}</a></li>`).join('');

    library = createAtlasLibrary(D, {
      biomes:openBiome, enemies:openEnemy, bosses:openBoss,
      weapons:openWeapon, mutations:openMutation, achievements:openAchievement
    }, searchFields);
    state.route = library.prefs.route;
    state.wpnView = library.prefs.view;
    $$('#wpnView button').forEach(b => {
      const active = b.dataset.view === state.wpnView;
      b.classList.toggle('on', active);
      b.setAttribute('aria-pressed', String(active));
    });
    buildPips();
    bind();
    setBC(document.documentElement.classList.contains('desktop-shell') ? 0 : library.prefs.bc);
    const sections = {
      mutations: [renderMutTabs, renderMutSrcs, renderMuts],
      bosses: [renderBossTabs, renderBossLevels, renderBosses],
      enemies: [renderMobTabs, renderMobLevels, renderMobs],
      weapons: [renderWpnTabs, renderWpnFilters, renderWpns],
      achievements: [renderAchTabs, renderAchs]
    };
    const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) load(e.target); });
    }, {rootMargin:'500px 0px'}) : null;
    function load(section) {
      const tasks = sections[section.id];
      if (!tasks) return;
      delete sections[section.id];
      observer?.unobserve(section);
      tasks.forEach(run => run());
    }
    // Freeze the height above an anchor before the browser starts smooth scrolling.
    const order = Object.keys(sections);
    function prepareAnchor(id) {
      for (const name of order) {
        load(document.getElementById(name));
        if (name === id) break;
      }
    }
    for (const id of order) {
      const section = document.getElementById(id);
      if (observer) observer.observe(section);
      else load(section);
      section.addEventListener('focusin', () => load(section), {once:true});
      const link = document.querySelector('.hudnav a[href="#' + id + '"]');
      link.addEventListener('click', () => prepareAnchor(id));
      if (location.hash === '#' + id) prepareAnchor(id);
    }

    window.DCWeb = Object.freeze({
      openWeapon,
      openBiome,
      openMutation,
      openBoss,
      openEnemy,
      setBC,
      getBC: () => state.bc
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
