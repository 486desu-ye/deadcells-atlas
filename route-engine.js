/* Directed transitions transcribed from the atlas entrance and exit notes.
   Only deterministic gates are filtered. First visits and keys stay visible. */
(function(global) {
  'use strict';
  const edges = new Map();
  function from(id, ...exits) {
    edges.set(id, exits.map(step => {
      const [to, bc=0, need='', extra=0] = Array.isArray(step) ? step : [step];
      return {to,bc,need,extra};
    }));
  }
  const dracula = '已击败德古拉';
  const late = '已在其他对局击败死神并开启后续剧情';
  const shore = '此前已到过不死海滩';
  const ship = '首次需在雾萦港湾取得加冕钥匙';
  const dist = ['distillery',0,'至少见过一次国王之手'];
  from('prisoners-quarters','promenade',['toxic-sewers',0,'藤蔓符文'],['arboretum',0,'传送符文'],'outskirts');
  from('promenade','ramparts',['ossuary',0,'传送符文'],['prison-depths',0,'蜘蛛符文'],['morass',0,'传送符文']);
  from('toxic-sewers','ramparts',['ancient-sewers',0,'冲撞符文'],['corrupted-prison',0,'蜘蛛符文'],['dracula-castle',0,dracula]);
  from('arboretum','ramparts',['prison-depths',0,'蜘蛛符文'],'morass');
  from('outskirts','dracula-castle',['corrupted-prison',0,dracula],['ossuary',0,dracula]);
  from('prison-depths','ossuary',['morass',0,'传送符文'],['ancient-sewers',1]);
  from('corrupted-prison','ancient-sewers',['ramparts',1],['dracula-castle',1,dracula]);
  from('ramparts','black-bridge',['crypt',3]);
  from('ossuary','black-bridge',['necropolis',0,dracula]);
  from('ancient-sewers','crypt');
  from('morass','nest');
  from('dracula-castle','necropolis',['black-bridge',0,dracula]);
  from('black-bridge','stilt-village',['sanctuary',0,'蜘蛛符文'],'shrine');
  from('crypt',['sanctuary',0,'冲撞符文'],['graveyard',0,'蜘蛛符文']);
  from('nest','stilt-village','graveyard','shrine');
  from('necropolis','sanctuary','stilt-village','graveyard');
  from('stilt-village',['clock-tower',0,'村庄钥匙'],['sepulcher',0,'传送符文、村庄钥匙'],['undying-shores',0,shore]);
  from('sanctuary','clock-tower','sepulcher',['cavern',2,'首次需山洞钥匙']);
  from('graveyard','sepulcher',['cavern',0,'首次需从牢房携带山洞钥匙'],['undying-shores',0,shore]);
  from('shrine','undying-shores','clock-tower','sepulcher');
  from('clock-tower','clock-room');
  from('sepulcher','clock-room',['guardians-haven',2,'已击败巨人']);
  from('cavern','guardians-haven',['mausoleum',0,'此前已到过阴森墓园']);
  from('undying-shores','mausoleum');
  from('clock-room','high-peak',dist,['shipwreck',0,ship],['dracula-castle-late',0,late]);
  from('guardians-haven','high-peak',dist,['shipwreck',0,ship],['throne',0,'跳关奖励',2],['dracula-castle-late',0,dracula]);
  from('mausoleum','high-peak',dist,['shipwreck',0,ship],['dracula-castle-late',0,dracula]);
  from('high-peak','throne',['masters-keep',0,dracula]);
  from('distillery','throne','lighthouse');
  from('shipwreck','lighthouse');
  from('dracula-castle-late',['masters-keep',0,'击败美杜莎取得石化钥匙']);
  from('throne',['astrolab',5]);
  from('astrolab',['observatory',5,'守护者钥匙']);
  from('lighthouse','crown');

  function plan(data, options) {
    const {start, goal, bc, avoid=[], dlcs, via='', target=[], missing=[], priority='scrolls',
      skipStart=false, early=false} = options;
    const areas = new Map(data.biomes.map(b=>[b.id,b]));
    const found = [];
    function walk(id, path, edge, usedEarly) {
      const b = areas.get(id);
      if (!b || avoid.includes(id) || (b.dlc && dlcs && !dlcs.includes(b.dlc))) return;
      if ((id==='observatory' || id==='astrolab') && bc<5) return;
      if (id==='dracula-castle-late' && usedEarly) return;
      if (path.some(step=>step.b.id===id)) return;
      const take = !skipStart || path.length>0;
      const p = take ? (b.power||0) + Number(b.bonusBsc!=null && bc>=b.bonusBsc) + (edge?.extra||0) : 0;
      const d = take ? b.dual||0 : 0;
      const f = take ? (bc>=4 ? b.frag45 : bc===3 ? b.frag3 : 0)||0 : 0;
      const next = [...path,{b,edge,p,d,f}];
      if (id === goal) {
        if (via && !next.some(s=>s.b.id===via)) return;
        if (target.length && !next.some(s=>target.includes(s.b.id))) return;
        const total = key=>next.reduce((n,s)=>n+s[key],0);
        const power=total('p'), dual=total('d'), fragments=total('f');
        found.push({steps:next,power,dual,fragments,scrolls:power+dual+Math.floor(fragments/4)});
        return;
      }
      for (const link of edges.get(id)||[]) {
        if (link.bc>bc || missing.some(k=>link.need.includes(k))) continue;
        walk(link.to,next,link,usedEarly || id==='dracula-castle');
      }
    }
    walk(start,[],null,early);
    const byScroll=(a,b)=>b.scrolls-a.scrolls || b.power-a.power || b.fragments-a.fragments || a.steps.length-b.steps.length;
    found.sort((a,b)=>priority==='short' ? a.steps.length-b.steps.length || byScroll(a,b) :
      priority==='power' ? b.power-a.power || byScroll(a,b) : byScroll(a,b));
    return found;
  }
  global.AtlasRoutes = {plan,edges};
})(typeof window === 'undefined' ? module.exports : window);
