# 死亡细胞 · 地图志 桌面版

这是一个 Windows 独立窗口的存档监测版，默认不安装 mod、不修改游戏存档，也不向游戏进程注入任何代码。

![桌面端预览](preview.png)

## 启动

在项目根目录双击 `启动桌面版.bat`，或直接运行：

```text
desktop\dist\DeadCellsAtlasDesktop.exe
```

`desktop\dist` 是已经发布好的桌面端（自带的 .NET 6 运行时 + 网页 + 存档解析器）。只需要 Windows 10/11 x64；内置浏览器使用系统已有的 Microsoft Edge WebView2 Runtime（Windows 11 通常自带）。

直接双击 `index.html` 仍然是原来的静态图鉴；“实时”面板只在桌面程序里显示。

## 当前功能

- 自动定位 Dead Cells 存档（Steam 云存档 `userdata\<id>\588650\remote\user_*.dat`、游戏本地 `save` 文件夹、GOG 常见目录），也可以手动选择任意 `user_*.dat`。
- 自动显示当前区域，过渡区会标为“过渡区”并显示目的地区域。
- 按页面/面板上选中的 Boss 细胞难度显示该地图的固定力量卷轴、双属性卷轴与卷轴碎片数量。
- 显示当前角色的暴虐/战术/生存属性，以及本局种子、用时、击杀。
- 显示当前装备的主武器、副武器、技能 1、技能 2 和护符；图鉴收录的装备可以点击查看原有详情。
- 根据当前最高属性和装备的图鉴数据给出前 3 个变异推荐，并标出推荐来源。
- 面板内切换 Boss 细胞时，会同步页面顶部的难度条、卷轴地图和难度修正。
- “选择存档 / 自动定位 / 重新检测”三个按钮可以处理存档位置变化。

## 数据从哪里来

桌面端只读解析游戏写出的 `user_*.dat`。解析出的同局数据包括：

- `game.data.mainLevel` / `curLevel.map.id`：当前区域内部 ID；
- `hero.inventory.items` 中带 `Equipped` 标记的装备；
- `hero.brutalityTier`、`tacticTier`、`survivalTier`：三项属性；
- 装备等级、词条、本局种子、用时、击杀等。

当前 Boss 细胞等级没有在存档里找到可直接读取的字段，所以地图固定卷轴数使用的是页面/面板上手动选择的难度。

装备推荐数据来自网站已有的 `data.js` 和 `mutation-builds.js`：每个装备按暴虐/战术/生存给出三格方案。桌面面板会优先采用当前最高属性对应的方案；如果某件装备没有这个属性的方案，会退回到它拥有的最高属性方案。多件装备共同推荐的变异优先，平分时尽量兼顾不同装备。

## 重要限制

- **数据只在游戏写存档时刷新。** 游戏通常在进入区域、过门、返回主菜单等节点保存；在关卡中拾取物品后可能需要等到下一次存档才会反映。面板底部也写明了这一点。
- 图鉴现已收录全部 66 个技能条目与 8 个护符（其中 5 个技能为内部/未实装或已移除的资料条目）。技能与护符没有 `analysisSets`，可以显示名称与详情，但不参与桌面端的变异推荐。
- Boss 细胞等级需要手动选择。
- 面板不做自动操作、不改装备、不选变异；只提供信息。
- 存档格式依赖游戏版本。当前版本的存档（游戏更新 35 / 3.5，构建日期 2026-06-16）已经验证；游戏升级后如果解析失败，需要更新解析器和 `desktop/data` 内的快照。
- 不读取/显示当前已选变异。

## 文件结构

```text
desktop/
  dist/                       已发布的桌面端（运行这个）
    DeadCellsAtlasDesktop.exe
    www/                      桌面端使用的网页副本
    bin/save_reader.exe       存档解析器
  app/                        C# WinForms + WebView2 宿主源码
  parser/
    read_save.py              从存档提取同局数据
    hxbit/                    社区 MIT 存档解析库（见其 LICENSE）
    dist/save_reader.exe      预编译的解析器
    build-parser.ps1
  data/
    game-items.json           当前数据快照：内部 ID → 中文名 / 类型
    game-levels.json          当前数据快照：区域内部 ID → 图鉴条目
  tools/
    build-live-map.mjs        用网站图鉴 + 快照生成 live-map.js
  build.ps1                   重新发布桌面端
```

网站根目录的 `live-map.js`、`desktop-live.js`、`desktop-live.css` 是网页版与桌面版共用的文件，不要删除。

## 重新生成映射 / 重新构建

如果只是运行已经发布的程序，不需要下面这些步骤。

### 1. 更新的游戏数据快照

`desktop/data/game-items.json` 与 `game-levels.json` 是从 Dead Cells 3.5 的 `res.pak` 内 `data.cdb` 与语言文件中提取的只读快照。游戏更新后，如果出现未收录装备/区域，需要重新生成这两个快照；它们只是内部 ID 与本地化名称，不包含游戏逻辑。

### 2. 生成 live-map.js

需要 Node.js：

```powershell
node desktop\tools\build-live-map.mjs
```

脚本会校验 200 件图鉴条目和 37 个区域是否都有内部 ID 映射，缺失会直接报错。

### 3. 构建存档解析器

需要 Python 3.10+ 和 PyInstaller（`python -m pip install pyinstaller`）：

```powershell
powershell -ExecutionPolicy Bypass -File desktop\parser\build-parser.ps1 -Python <python.exe>
```

如果系统临时目录对子进程不可写（某些沙箱/杀毒环境），可以追加 `-WorkRoot <一个可写的 ASCII 路径>`。项目已经附带 `desktop\parser\dist\save_reader.exe`，一般不需要重新构建。

### 4. 发布桌面端

需要 .NET 6 SDK、Node.js、Python 3.10+ 和 PyInstaller。

```powershell
powershell -ExecutionPolicy Bypass -File desktop\build.ps1
```

发布使用自包含 .NET 6 运行时，`desktop\dist` 会变大但不需要目标机预装 .NET 6。如果目标机已经装了 .NET 6，可加 `-FrameworkDependent` 生成更小的发布目录（需要 .NET 6 Desktop Runtime）。

脚本会：

1. 重新生成 `live-map.js`；
2. 默认用 Python 3.10+ 和 PyInstaller 重建解析器，仅显式指定 `-SkipParserBuild` 时复用已有文件；
3. `dotnet publish` 桌面宿主；
4. 把网页文件、`assets` 和解析器复制到 `desktop\dist`。

已经构建过、只想刷新网页文件时可以用：

```powershell
powershell -ExecutionPolicy Bypass -File desktop\build.ps1 -SkipMap -SkipParserBuild -SkipApp
```

桌面的调试参数：`--save <user_0.dat>` 指定存档，`--www <目录>` 指定网页目录，`--parser <exe>` 指定解析器，`--devtools` 打开 WebView2 开发者工具。正常启动不需要这些参数。

## 许可证与声明

- hxbit 存档解析库来自 [N3rdL0rd/alivecells](https://github.com/N3rdL0rd/alivecells)，MIT 许可，完整文本见 `desktop/parser/hxbit/LICENSE`。
- WebView2、.NET 6、PyInstaller 与 Dead Cells 素材的声明见 `desktop/THIRD_PARTY_NOTICES.txt`。
- 本工具不修改游戏文件和存档，仅作个人学习与非商业资料参考。
