# 死亡细胞 · 地图志

**不装 Mod、不改存档的《死亡细胞》离线图鉴 + Windows 实时存档伴侣。**

适用游戏版本：**v3.5 +《重返恶魔城》** · 非官方、非商业玩家工具

[**在线网页版（点开即用）**](https://486desu-ye.github.io/deadcells-atlas/) · [**下载桌面版 v1.6.0（Windows x64）**](https://github.com/486desu-ye/deadcells-atlas/releases/download/v1.6.0/DeadCellsAtlasDesktop-win-x64.zip) · [更新说明](https://github.com/486desu-ye/deadcells-atlas/releases/tag/v1.6.0) · [下载离线网页源码](https://github.com/486desu-ye/deadcells-atlas/archive/refs/heads/main.zip)

![死亡细胞 · 地图志网页版首页](docs/screenshots/atlas-home.png)

> 网页版已上线，也可以下载源码离线使用：完整解压后双击 `index.html` 即可。Windows 桌面版还提供「只读存档实时面板」。

## 使用新功能

- **配装助手 2.0** 选择主副武器和技能，查看流派、状态来源、场景条件与变异候选。选择 A / B / C 后保存或读取，勾选对比可将当前组合与该位置的方案放在同一场景下对照。旧版手动方案保留在 A。
- **动态路线规划** 选择目标和限制后，点击卡片切换路线。路线图合并相同前缀，支持点击区域查看详情。收藏路线保存路径、难度和筛选项，读取时切换到手动起点。收藏和配装只保存在当前浏览器或桌面应用内。
- **数据边界** 配装按本地图鉴核对触发条件。实际伤害、状态持续时间、当前抗性和未映射词条不参与计算。特定奖励需满足难度和击杀进度，未自动核实是否已领取。

## 更新记录

- v1.6.0 路线图合并共同路段，默认对照最多 3 条不同路线。点击区域查看详情，收藏可恢复难度与筛选条件。此版本合并 1.4.1 修复和 1.5.0 配装助手，前两者为本地迭代。

- v1.5.0 配装助手 2.0 支持流派识别、暴击与增伤条件核对、缺失状态来源建议和方案对照。手动方案保存在本机，可与当前存档对比。

- v1.4.1 修正装备触发条件、限定难度奖励、存档起点同步、路线选择重置、难度重复写入和控件禁用状态。

- v1.4.0 新增动态路线规划。可选起点、目标 Boss、必经区域、掉落来源、符文、DLC 与绕行区域，按卷轴、力量或最短路线排序。桌面版可从当前区域续算。

- v1.3.0 配装助手支持两把武器、两个技能、增伤条件和清图 / Boss / 求稳三种场景。该版可保存一套手动方案，桌面版可同步存档。建议采用图鉴规则，不计算实际 DPS。

- v1.2.0 桌面小窗可跟随游戏、切走隐藏、锁定位置和调整透明度、字号与显示项。Ctrl + Alt + F8 切换显示，Ctrl + Alt + F9 切换鼠标穿透。双击托盘图标恢复交互。

- v1.1.0 新增全图鉴检索、收藏与最近浏览。按 `/` 搜索中文、英文、拼音、首字母或常用别名，回车打开首条结果。例子包括「王手」「ccgd」「流血」。详情面板可收藏，成就点击名称打开详情。
- 最近浏览保留 30 项，可单独清空。收藏、路线、装备视图及网页版难度由当前浏览器本地保存。桌面难度以宿主与存档为准。离线网页移动路径、更换浏览器或清除站点数据可能影响记录。
- 装备卡片每批 40 件，表格显示所有匹配项。其余图鉴靠近可视区域时加载。拼音索引已内置，更新名称后可用安装了 pypinyin 0.55 的 Python 运行 `tools/build-pinyin.py`。
- v1.0.1 修复切换存档时旧结果覆盖、无存档时重复扫描和构建复用旧解析器。
- 运行桌面回归测试可执行 `dotnet run --project tests/monitor`，测试只使用临时模拟存档。

- 安装 Playwright 与 Edge 后运行 `node tests/web.cjs` 和 `node tests/desktop-web.cjs`。可追加 `desktop/dist/www` 测试打包页面。

## 游玩时，它替你省掉切屏查资料

《死亡细胞》的变异、装备和路线资料很分散。地图志把「玩游戏时想快速看一眼的信息」和「平时查阅的全图鉴」放在了一起：

- **游戏进行中**：只读存档，显示当前区域、固定卷轴、三色属性、装备，以及值得考虑的变异候选。
- **平时查阅**：0–5 细胞难度修正、37 个区域、10 条 Boss 路线，以及 200 件装备、59 条变异、69 种敌人、12 个 Boss、75 条成就。
- **不装 Mod、不改存档、不注入游戏进程。**

> 「实时」指游戏把进度写入存档后自动刷新（进入区域、过门、回主菜单等节点），不是逐帧读取。变异推荐是基于图鉴数据与当前装备的候选和理由，不是游戏内置结论；实际选择仍受词条、副手与场景影响。

## Windows 桌面实时伴侣

![死亡细胞 · 地图志桌面版存档面板](desktop/preview.png)

基于 .NET 6 WinForms + WebView2：

- **自动找存档**：扫描 Steam / GOG / 本地存档目录，也可以手动选择 `user_*.dat`；以共享只读快照解析。
- **完整存档面板**：显示当前地图、固定卷轴与碎片、三色最高属性、已装备物品，以及按主属性与装备给出的推荐变异和理由。
- **游戏小窗**：检测到游戏运行时可切到左上角紧凑置顶小窗（游戏需设为「无边框窗口化」或「窗口化」），只显示当前地图、卷轴、三色属性，以及武器旁的推荐变异名。
- **过门后更新**：游戏写盘后约 1 秒内刷新；不修改存档，只在游戏自身保存时更新。

## 离线全图鉴（网页版）

打开 `index.html` 即用，无需联网、无需后端、无需服务器：

- **难度修正**：0–5 起源细胞下的治疗资源、细胞掉落、锻造炉、卷轴碎片、敌人行为、Boss 开场、疫病与通路解锁。
- **卷轴地图 & Boss 路线**：37 个区域条目与 10 条精选 Boss 路线，随 0–5 BC 联动数值变化。
- **全图鉴检索**：59 条变异、12 个 Boss、69 种敌人、200 件武器/技能/护符、75 条隐藏成就，支持条件筛选与关联跳转。
- **装备图鉴**：近战 69 / 远程 42 / 盾牌 15 / 技能 66 / 护符 8；支持卡片 / 表格两种视图、金色词条、推荐变异、适用搭配与场景替换。

## 立即开始

### 桌面版（Windows 10/11 x64）

1. [下载 `DeadCellsAtlasDesktop-win-x64.zip`](https://github.com/486desu-ye/deadcells-atlas/releases/download/v1.6.0/DeadCellsAtlasDesktop-win-x64.zip)。
2. **完整解压**后双击 `DeadCellsAtlasDesktop.exe`。
3. 若未自动识别存档，点击面板底部「选择存档」，选择 `user_0.dat`。Steam 云存档通常在 `Steam\userdata\<数字 ID>\588650\remote\user_0.dat`。
4. 需要系统已安装 Microsoft Edge WebView2 Runtime（Windows 11 通常自带）。

> 当前发布的 exe 未签名，Windows 首次运行可能出现未知发布者提示。源码与构建脚本都在仓库内，介意的话可以自行检查或构建。

### 离线网页版

- [下载源码 ZIP](https://github.com/486desu-ye/deadcells-atlas/archive/refs/heads/main.zip)，完整解压后双击根目录的 `index.html`。Chrome / Edge / Firefox / Safari 均可打开。
- 或者克隆仓库：`git clone https://github.com/486desu-ye/deadcells-atlas.git`
- 要发布成链接：把整个文件夹上传到任意静态托管（GitHub Pages / Netlify / Vercel / 对象存储 / Nginx）即可，无需后端或修改路径。

## 从源码构建桌面端

运行前需准备 **.NET 6 SDK**、**Node.js**（默认重新编译 `save_reader.exe`，另需 Python 3.10+ 与 `pyinstaller`）：

```powershell
powershell -ExecutionPolicy Bypass -File desktop\build.ps1
```

默认构建会重新打包解析器。已有完整构建产物且仅更新网页文件时，可跳过解析器与 C# 宿主编译：

```powershell
powershell -ExecutionPolicy Bypass -File desktop\build.ps1 -SkipMap -SkipParserBuild -SkipApp
```

更多说明见 [desktop/README.md](desktop/README.md) 与 [README.txt](README.txt)。

## 版权与开源声明

- **源代码**：本项目自研代码部分按开源参考用途发布（欢迎个人学习与二次改进）。
- **第三方开源组件**：
  - `desktop/parser/hxbit` 来自 [N3rdL0rd/alivecells](https://github.com/N3rdL0rd/alivecells)，采用 **MIT** 许可，完整文本见 [desktop/parser/hxbit/LICENSE](desktop/parser/hxbit/LICENSE)。
  - 其余组件（.NET 6、WebView2、PyInstaller）说明见 [desktop/THIRD_PARTY_NOTICES.txt](desktop/THIRD_PARTY_NOTICES.txt)。
- **游戏素材与数据版权**：`assets/` 中的生物群系图片、Boss/怪物/变异/武器图标以及 `data.js`、`desktop/data/*.json` 中的游戏名称与设定资料版权归 **Motion Twin / Evil Empire** 所有，仅用于非商业学习与玩家资料参考，严禁用于任何商业用途。

### 路线测试

运行 `node tests/mechanics.cjs` 核对配装机制，运行 `node tests/routes.cjs` 检查路线连通、难度门、DLC 和卷轴计数。规划基于当前图鉴，未自动读取背包钥匙、符文或 DLC。路线中的首通条件需自行核对，敌人分布和蓝图掉落不保证。
