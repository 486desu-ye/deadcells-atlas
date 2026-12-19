using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace DeadCellsAtlasDesktop;

public sealed partial class MainForm : Form
{
    private static readonly IntPtr HwndTopMost = new(-1);
    private const uint SwpNoSize = 0x0001;
    private const uint SwpNoMove = 0x0002;
    private const uint SwpNoActivate = 0x0010;

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool SetWindowPos(
        IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);

    private const int DwmwaUseImmersiveDarkMode = 20;
    private const int DwmwaBorderColor = 34;
    private const int DwmColorDefault = unchecked((int)0xFFFFFFFF);
    private const int DwmColorNone = unchecked((int)0xFFFFFFFE);

    private readonly AppOptions _options;
    private readonly AppSettings _settings;
    private readonly WebView2 _webView = new();
    private readonly SaveMonitor _monitor;
    private readonly System.Windows.Forms.Timer _timer = new() { Interval = 1000 };
    private readonly bool _persistSettings;
    private CancellationTokenSource? _cancellation;
    private MonitorSnapshot? _lastSent;
    private bool _tickBusy;
    private bool _pageReady;
    private bool _forceSend;
    private bool _closed;
    private bool _miniMode;
    private bool _lastGameRunning;
    private bool _userExitedMiniThisSession;

    public MainForm(AppOptions options)
    {
        _options = options;
        _persistSettings = string.IsNullOrWhiteSpace(options.SavePath);
        _settings = SettingsStore.Load();

        var parserPath = ResolvePath(
            options.ParserPath,
            Path.Combine(AppContext.BaseDirectory, "bin", "save_reader.exe"));
        var customSavePath = !string.IsNullOrWhiteSpace(options.SavePath)
            ? ResolvePath(options.SavePath, options.SavePath)
            : _settings.CustomSavePath;
        _monitor = new SaveMonitor(parserPath, customSavePath);

        Text = "死亡细胞 · 地图志 桌面版";
        _lastGameRunning = SaveLocator.IsGameRunning();
        _miniMode = _settings.MiniMode || (_settings.AutoMiniOnGame && _lastGameRunning);
        TopMost = _miniMode || _settings.TopMost;
        ApplyCurrentModePlacement();
        BackColor = Color.FromArgb(10, 13, 16);
        try
        {
            var icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            if (icon is not null) Icon = icon;
        }
        catch
        {
            // The application icon is cosmetic.
        }

        _webView.Dock = DockStyle.Fill;
        _webView.DefaultBackgroundColor = Color.FromArgb(255, 10, 13, 16);
        Controls.Add(_webView);

        Load += OnFormLoad;
        FormClosing += OnFormClosing;
        _timer.Tick += OnTimerTick;
    }

    private async void OnFormLoad(object? sender, EventArgs e)
    {
        StartOverlay();
        ApplyWindowTheme();
        var webRoot = ResolvePath(_options.WebRoot, Path.Combine(AppContext.BaseDirectory, "www"));
        if (!File.Exists(Path.Combine(webRoot, "index.html")))
        {
            MessageBox.Show(
                this,
                $"找不到网页资源：\n{webRoot}\n\n请完整解压或复制整个桌面端目录后再启动。",
                Text,
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
            BeginInvoke(new Action(Close));
            return;
        }

        try
        {
            var userDataFolder = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "DeadCellsAtlasDesktop",
                "WebView2");
            Directory.CreateDirectory(userDataFolder);
            var env = await CoreWebView2Environment.CreateAsync(null, userDataFolder);
            await _webView.EnsureCoreWebView2Async(env);
            if (_closed || IsDisposed) return;

            var core = _webView.CoreWebView2;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreDevToolsEnabled = _options.DevTools;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsWebMessageEnabled = true;
            core.Settings.AreBrowserAcceleratorKeysEnabled = true;
            core.WebMessageReceived += OnWebMessageReceived;
            core.NewWindowRequested += OnNewWindowRequested;
            core.SetVirtualHostNameToFolderMapping(
                "deadcells.local",
                webRoot,
                CoreWebView2HostResourceAccessKind.Allow);

            _cancellation = new CancellationTokenSource();
            core.Navigate("https://deadcells.local/index.html");
        }
        catch (Exception ex)
        {
            if (_closed || IsDisposed) return;
            MessageBox.Show(
                this,
                "无法初始化内置浏览器窗口。\n\n" + ex.Message +
                "\n\n请确认已安装 Microsoft Edge WebView2 Runtime（Windows 11 通常自带）。",
                Text,
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
            BeginInvoke(new Action(Close));
        }
    }

    private async void OnTimerTick(object? sender, EventArgs e)
    {
        if (_closed) return;
        if (TopMost && IsHandleCreated)
        {
            SetWindowPos(Handle, HwndTopMost, 0, 0, 0, 0, SwpNoMove | SwpNoSize | SwpNoActivate);
        }
        if (_tickBusy || !_pageReady) return;
        await RunMonitorTickAsync(forceSend: false);
    }

    private async Task RunMonitorTickAsync(bool forceSend)
    {
        if (_closed || IsDisposed) return;
        if (_tickBusy)
        {
            if (forceSend) _forceSend = true;
            return;
        }

        _tickBusy = true;
        try
        {
            var token = _cancellation?.Token ?? CancellationToken.None;
            MonitorSnapshot snapshot;
            try
            {
                do
                {
                    forceSend |= _forceSend;
                    _forceSend = false;
                    snapshot = await _monitor.TickAsync(token);
                } while (_forceSend && !_closed && !IsDisposed);
            }
            catch (OperationCanceledException)
            {
                return;
            }
            catch (Exception ex)
            {
                snapshot = new MonitorSnapshot(
                    null,
                    $"桌面端读取流程出错：{ex.Message}",
                    _monitor.ActiveSavePath,
                    null,
                    false,
                    _monitor.CustomSavePath is null);
            }

            if (_closed || IsDisposed) return;

            if (snapshot.GameRunning && !_lastGameRunning)
            {
                if (_settings.AutoMiniOnGame && !_miniMode && !_userExitedMiniThisSession)
                {
                    SetMiniMode(true);
                }
            }
            else if (!snapshot.GameRunning && _lastGameRunning)
            {
                _userExitedMiniThisSession = false;
            }
            _lastGameRunning = snapshot.GameRunning;

            var shouldSend = _pageReady
                && (forceSend || _forceSend || _lastSent is null || !_lastSent.Equals(snapshot));
            if (shouldSend)
            {
                SendSnapshot(snapshot);
                _lastSent = snapshot;
            }
            _forceSend = false;
        }
        finally
        {
            _tickBusy = false;
        }
    }

    private async void OnWebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (!Uri.TryCreate(e.Source, UriKind.Absolute, out var origin)
            || origin.Scheme != "https" || origin.Host != "deadcells.local") return;
        string? type = null;
        int? bcValue = null;
        try
        {
            using var document = JsonDocument.Parse(e.WebMessageAsJson);
            if (document.RootElement.ValueKind == JsonValueKind.Object
                && document.RootElement.TryGetProperty("type", out var typeProperty)
                && typeProperty.ValueKind == JsonValueKind.String)
            {
                type = typeProperty.GetString();
                if (type == "overlay") { SetOverlayPreference(document.RootElement); return; }
                if (document.RootElement.TryGetProperty("bc", out var bcProperty)
                    && bcProperty.ValueKind == JsonValueKind.Number
                    && bcProperty.TryGetInt32(out var parsedBc))
                {
                    bcValue = parsedBc;
                }
            }
        }
        catch (JsonException)
        {
            return;
        }

        switch (type)
        {
            case "live-ready":
                _pageReady = true;
                SendHostSettings();
                if (!_timer.Enabled) _timer.Start();
                await RunMonitorTickAsync(forceSend: true);
                break;

            case "refresh":
                _monitor.RequestRefresh();
                await RunMonitorTickAsync(forceSend: true);
                break;

            case "auto-save":
                _monitor.SetCustomSavePath(null);
                if (_persistSettings)
                {
                    _settings.CustomSavePath = null;
                    SettingsStore.Save(_settings);
                }
                await RunMonitorTickAsync(forceSend: true);
                break;

            case "toggle-topmost":
                TopMost = !TopMost;
                if (!_miniMode)
                {
                    _settings.TopMost = TopMost;
                    SettingsStore.Save(_settings);
                }
                SendHostSettings();
                break;

            case "toggle-mini":
                if (_miniMode && _lastGameRunning)
                {
                    _userExitedMiniThisSession = true;
                }
                else if (!_miniMode)
                {
                    _userExitedMiniThisSession = false;
                }
                SetMiniMode(!_miniMode);
                break;

            case "set-bc":
                if (bcValue is >= 0 and <= 5)
                {
                    _settings.BossCells = bcValue.Value;
                    SettingsStore.Save(_settings);
                }
                break;

            case "pick-save":
                try
                {
                    await PickSaveAsync();
                }
                catch (Exception ex)
                {
                    MessageBox.Show(
                        this,
                        "无法打开存档选择窗口。\n\n" + ex.Message,
                        Text,
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                }
                break;
        }
    }

    private async Task PickSaveAsync()
    {
        using var dialog = new OpenFileDialog
        {
            Title = "选择 Dead Cells 存档",
            Filter = "Dead Cells 存档 (user_*.dat)|user_*.dat|所有文件 (*.*)|*.*",
            CheckFileExists = true,
            Multiselect = false,
            RestoreDirectory = true
        };

        var current = _monitor.ActiveSavePath ?? _monitor.CustomSavePath;
        if (!string.IsNullOrWhiteSpace(current))
        {
            try
            {
                var directory = Path.GetDirectoryName(current);
                if (!string.IsNullOrWhiteSpace(directory) && Directory.Exists(directory))
                {
                    dialog.InitialDirectory = directory;
                }
            }
            catch
            {
                // Keep the default dialog folder.
            }
        }

        if (dialog.ShowDialog(this) != DialogResult.OK) return;

        _monitor.SetCustomSavePath(dialog.FileName);
        if (_persistSettings)
        {
            _settings.CustomSavePath = dialog.FileName;
            SettingsStore.Save(_settings);
        }
        await RunMonitorTickAsync(forceSend: true);
    }

    private void SendHostSettings()
    {
        var core = _webView.CoreWebView2;
        if (core is null) return;
        var payload = new
        {
            type = "host-settings",
            topMost = TopMost,
            miniMode = _miniMode,
            overlay = new {
                opacity = _settings.MiniOpacity, scale = _settings.MiniScale, locked = _settings.LockMini,
                follow = _settings.FollowGame, hideAway = _settings.HideAway, auto = _settings.AutoMiniOnGame,
                equipment = _settings.ShowEquipment, mutations = _settings.ShowMutations, stats = _settings.ShowStats,
                pass = _passing, passKey = _passKey, toggleKey = _toggleKey
            },
            bossCells = _settings.BossCells
        };
        core.PostWebMessageAsJson(JsonSerializer.Serialize(payload));
    }

    private void SendSnapshot(MonitorSnapshot snapshot)
    {
        var core = _webView.CoreWebView2;
        if (core is null) return;

        JsonElement? stateElement = null;
        if (!string.IsNullOrWhiteSpace(snapshot.StateJson))
        {
            try
            {
                using var document = JsonDocument.Parse(snapshot.StateJson);
                stateElement = document.RootElement.Clone();
            }
            catch (JsonException)
            {
                stateElement = null;
            }
        }

        var payload = new
        {
            type = "save-state",
            state = stateElement,
            meta = new
            {
                savePath = snapshot.SavePath,
                updatedAt = snapshot.UpdatedAt,
                gameRunning = snapshot.GameRunning,
                error = snapshot.Error,
                autoDetected = snapshot.AutoDetected
            }
        };

        var json = JsonSerializer.Serialize(payload);
        core.PostWebMessageAsJson(json);
    }

    private void OnNewWindowRequested(object? sender, CoreWebView2NewWindowRequestedEventArgs e)
    {
        e.Handled = true;
        if (!Uri.TryCreate(e.Uri, UriKind.Absolute, out var uri)) return;
        if (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps) return;
        try
        {
            Process.Start(new ProcessStartInfo(e.Uri) { UseShellExecute = true });
        }
        catch
        {
            // Ignore a browser launch failure; it must not break the companion.
        }
    }

    private void OnFormClosing(object? sender, FormClosingEventArgs e)
    {
        SaveWindowPlacement();
        _closed = true;
        StopOverlay();
        _timer.Stop();
        try
        {
            _cancellation?.Cancel();
        }
        catch
        {
            // Ignore cancellation failures while closing.
        }
        _cancellation?.Dispose();
        _cancellation = null;
    }

    private void SetMiniMode(bool enabled)
    {
        if (_miniMode == enabled) return;
        SaveCurrentModePlacement();
        _miniMode = enabled;
        _settings.MiniMode = enabled;
        TopMost = enabled || _settings.TopMost;
        ApplyCurrentModePlacement();
        ApplyWindowTheme();
        ApplyOverlay();
        SettingsStore.Save(_settings);
        SendHostSettings();
    }

    private void ApplyWindowTheme()
    {
        if (!IsHandleCreated) return;
        try
        {
            var darkMode = 1;
            DwmSetWindowAttribute(Handle, DwmwaUseImmersiveDarkMode, ref darkMode, sizeof(int));
            // 小窗模式下移除系统窗口边框，让面板更贴近游戏画面。
            var borderColor = _miniMode ? DwmColorNone : DwmColorDefault;
            DwmSetWindowAttribute(Handle, DwmwaBorderColor, ref borderColor, sizeof(int));
        }
        catch
        {
            // DWM 属性仅影响外观；旧版 Windows 不支持时忽略即可。
        }
    }

    private void ApplyCurrentModePlacement()
    {
        if (_miniMode)
        {
            WindowState = FormWindowState.Normal;
            MinimumSize = new Size(300, 240);
            var workingArea = Screen.FromPoint(new Point(_settings.MiniLeft ?? 0, _settings.MiniTop ?? 0)).WorkingArea;
            var miniWidth = _settings.MiniWidth is int w && w >= 300 && w <= 1200 ? w : 340;
            var miniHeight = _settings.MiniHeight is int h && h >= 240 && h <= 1200 ? h : 410;
            StartPosition = FormStartPosition.Manual;
            Bounds = new Rectangle(
                Math.Clamp(_settings.MiniLeft ?? workingArea.Left + 12, workingArea.Left, Math.Max(workingArea.Left, workingArea.Right - miniWidth)),
                Math.Clamp(_settings.MiniTop ?? workingArea.Top + 12, workingArea.Top, Math.Max(workingArea.Top, workingArea.Bottom - miniHeight)),
                miniWidth,
                miniHeight);
            if (IsHandleCreated)
            {
                SetWindowPos(Handle, HwndTopMost, 0, 0, 0, 0, SwpNoMove | SwpNoSize | SwpNoActivate);
            }
            return;
        }

        MinimumSize = new Size(900, 600);
        ApplyWindowPlacement();
    }

    private static bool IsVisibleOnAnyScreen(Rectangle bounds) =>
        Screen.AllScreens.Any(screen =>
        {
            var intersection = Rectangle.Intersect(screen.WorkingArea, bounds);
            return intersection.Width >= 150 && intersection.Height >= 100;
        });

    private void ApplyWindowPlacement()
    {
        var workingArea = Screen.PrimaryScreen?.WorkingArea ?? new Rectangle(0, 0, 1760, 1210);
        var defaultWidth = Math.Min(1600, Math.Max(1000, workingArea.Width - 160));
        var defaultHeight = Math.Min(1050, Math.Max(680, workingArea.Height - 160));

        if (_settings.WindowWidth is int w && _settings.WindowHeight is int h
            && w >= 900 && h >= 600
            && _settings.WindowLeft is int x && _settings.WindowTop is int y
            && IsVisibleOnAnyScreen(new Rectangle(x, y, w, h)))
        {
            StartPosition = FormStartPosition.Manual;
            Bounds = new Rectangle(x, y, w, h);
        }
        else
        {
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(defaultWidth, defaultHeight);
        }

        if (_settings.WindowMaximized)
        {
            WindowState = FormWindowState.Maximized;
        }
    }

    private void SaveCurrentModePlacement()
    {
        if (_miniMode)
        {
            var bounds = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
            if (bounds.Width >= 300 && bounds.Height >= 240)
            {
                _settings.MiniLeft = bounds.Left;
                _settings.MiniTop = bounds.Top;
                _settings.MiniWidth = bounds.Width;
                _settings.MiniHeight = bounds.Height;
            }
            return;
        }

        var maximized = WindowState == FormWindowState.Maximized;
        var fullBounds = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
        _settings.WindowMaximized = maximized;
        if (fullBounds.Width >= 900 && fullBounds.Height >= 600)
        {
            _settings.WindowLeft = fullBounds.Left;
            _settings.WindowTop = fullBounds.Top;
            _settings.WindowWidth = fullBounds.Width;
            _settings.WindowHeight = fullBounds.Height;
        }
        _settings.TopMost = TopMost;
    }

    private void SaveWindowPlacement()
    {
        SaveCurrentModePlacement();
        _settings.MiniMode = _miniMode;
        SettingsStore.Save(_settings);
    }

    private static string ResolvePath(string? configured, string fallback)
    {
        var path = string.IsNullOrWhiteSpace(configured) ? fallback : configured;
        try
        {
            return Path.GetFullPath(path);
        }
        catch
        {
            return path;
        }
    }
}
