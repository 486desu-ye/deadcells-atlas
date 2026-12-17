# 死亡细胞 · 地图志 / 全图鉴（Dead Cells Biome Atlas）

> 适用游戏版本：**Dead Cells v3.5 +《重返恶魔城》**  
> 本项目为非官方、非商业的玩家资料参考与桌面伴侣工具。

## 功能概览

### 1. 离线全图鉴网页（直接打开 `index.html`）
无需联网、无需后端服务，双击 `index.html` 即可在浏览器中使用：
- **难度修正**：0–5 起源细胞下的治疗资源、细胞掉落、锻造炉、卷轴碎片、敌人行为、Boss 开场、疫病与通路解锁。
- **卷轴地图 & Boss 路线**：37 个区域条目与 10 条精选 Boss 路线，随 0–5 BC 联动数值变化。
- **全图鉴检索**：59 条变异、12 个 Boss、69 种敌人、200 件武器/技能/护符与 75 条隐藏成就，支持条件筛选与关联跳转。

### 2. Windows 桌面实时伴侣（`desktop/`）
基于 **.NET 6 WinForms + WebView2** 与只读存档解析器，**不安装 Mod、不修改游戏存档、不向游戏进程注入任何代码**：
- **自动定位与共享只读**：自动扫描 Steam / GOG / 本地存档目录（或手动选择 `user_*.dat`），以共享只读快照解析，避免与游戏进程争抢文件锁。
- **小窗悬浮模式**：检测到游戏运行时自动切到左上角紧凑置顶小窗（需游戏设为「无边框窗口化」或「窗口化」），仅显示当前地图名、固定卷轴数量、三色最高属性检测及每件武器旁边的推荐变异名字；也可随时一键切回完整图鉴。
- **过门刷新机制**：遵循游戏写盘机制（进入区域、过门、回到主菜单等节点写入 `user_*.dat` 后 1 秒内自动更新）。

## 从源码构建桌面端

运行前需准备 **.NET 6 SDK**、**Node.js**（可选：若需重新编译 `save_reader.exe`，另需 Python 3.10+ 与 `pyinstaller`）：

```powershell
powershell -ExecutionPolicy Bypass -File desktop\build.ps1
```

若仅更新网页文件，可跳过解析器与 C# 宿主编译：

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
