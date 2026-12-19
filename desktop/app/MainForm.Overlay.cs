using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text.Json;

namespace DeadCellsAtlasDesktop;

public sealed partial class MainForm
{
    [DllImport("user32.dll")] private static extern bool RegisterHotKey(IntPtr hwnd, int id, uint modifiers, uint key);
    [DllImport("user32.dll")] private static extern bool UnregisterHotKey(IntPtr hwnd, int id);
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hwnd, out int pid);
    [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr hwnd, out NativeRect r);
    [DllImport("user32.dll", EntryPoint="GetWindowLongPtrW")] private static extern IntPtr ReadStyle(IntPtr hwnd, int index);
    [DllImport("user32.dll", EntryPoint="SetWindowLongPtrW")] private static extern IntPtr WriteStyle(IntPtr hwnd, int index, IntPtr value);
    private struct NativeRect { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] private static extern bool SetLayeredWindowAttributes(IntPtr hwnd, uint key, byte alpha, uint flags);
    private const long Transparent = 0x20, Layered = 0x80000;
    private readonly System.Windows.Forms.Timer _follow = new() { Interval = 200 };
    private readonly NotifyIcon _rescue = new() { Text = "地图志 · 双击恢复交互" };
    private bool _toggleKey, _passKey, _passing, _manualHide, _autoHide, _overrideHide;
    private bool _moving;
    private Point? _gameOrigin;

    private void StartOverlay()
    {
        _rescue.Icon = Icon ?? SystemIcons.Application;
        _rescue.DoubleClick += (_, _) => Rescue();
        var menu = new ContextMenuStrip();
        menu.Items.Add("恢复小窗交互", null, (_, _) => Rescue());
        menu.Items.Add("返回完整模式", null, (_, _) => { Rescue(); SetMiniMode(false); });
        menu.Items.Add("退出地图志", null, (_, _) => Close());
        _rescue.ContextMenuStrip = menu;
        _follow.Tick += (_, _) => FollowGame();
        ResizeBegin += (_, _) => _moving = true;
        ResizeEnd += (_, _) => {
            _moving = false;
            if (_miniMode && _settings.FollowGame && _gameOrigin is Point origin)
            {
                _settings.OffsetX = Left - origin.X;
                _settings.OffsetY = Top - origin.Y;
            }
            SaveWindowPlacement();
        };
        ApplyOverlay();
    }

    private void ApplyOverlay()
    {
        if (!_miniMode)
        {
            SetPass(false);
            if (_toggleKey) UnregisterHotKey(Handle, 801);
            if (_passKey) UnregisterHotKey(Handle, 802);
            _toggleKey = _passKey = _manualHide = _autoHide = _overrideHide = false;
            _gameOrigin = null;
        }
        else
        {
            _toggleKey |= !_toggleKey && RegisterHotKey(Handle, 801, 0x4003, (uint)Keys.F8);
            _passKey |= !_passKey && RegisterHotKey(Handle, 802, 0x4003, (uint)Keys.F9);
        }
        Opacity = _miniMode ? Math.Clamp(_settings.MiniOpacity, 40, 100) / 100d : 1;
        if (_passing) SetPass(true);
        _rescue.Visible = _miniMode;
        _follow.Enabled = _miniMode;
    }

    private void SetPass(bool enable)
    {
        enable &= _miniMode && _passKey;
        var style = ReadStyle(Handle, -20).ToInt64();
        WriteStyle(Handle, -20, new IntPtr(enable ? style | Transparent | Layered : style & ~Transparent));
        if (enable) SetLayeredWindowAttributes(Handle, 0, (byte)Math.Round(Opacity * 255), 2);
        _passing = (ReadStyle(Handle, -20).ToInt64() & Transparent) != 0;
        if (!enable && Opacity == 1)
            WriteStyle(Handle, -20, new IntPtr(style & ~(Transparent | Layered)));
    }

    private void Rescue()
    {
        _manualHide = _autoHide = false;
        _overrideHide = true;
        SetPass(false);
        if (!Visible) Show();
        WindowState = FormWindowState.Normal;
        Activate();
        SendHostSettings();
    }

    private void FollowGame()
    {
        if (_closed || !_miniMode || _moving || _manualHide || WindowState == FormWindowState.Minimized) return;
        var hwnd = GetForegroundWindow();
        if (hwnd == IntPtr.Zero) return;
        GetWindowThreadProcessId(hwnd, out var pid);
        if (pid == Environment.ProcessId) return;
        bool game;
        try
        {
            using var process = Process.GetProcessById(pid);
            game = process.ProcessName.ToLowerInvariant() is "deadcells" or "deadcells_gl";
        }
        catch { return; }
        if (game) _overrideHide = false;
        if (!game && _settings.HideAway && _lastGameRunning && !_overrideHide)
        {
            if (Visible) { _autoHide = true; Hide(); }
            return;
        }
        if (_autoHide)
        {
            _autoHide = false;
            Show();
        }
        if (!game || !_settings.FollowGame || !GetWindowRect(hwnd, out var rect)) return;
        _gameOrigin = new Point(rect.Left, rect.Top);
        var bounds = Rectangle.Intersect(Screen.FromHandle(hwnd).WorkingArea,
            Rectangle.FromLTRB(rect.Left, rect.Top, rect.Right, rect.Bottom));
        if (bounds.Width < Width || bounds.Height < Height) return;
        var point = new Point(Math.Clamp(rect.Left + _settings.OffsetX, bounds.Left, bounds.Right - Width),
                              Math.Clamp(rect.Top + _settings.OffsetY, bounds.Top, bounds.Bottom - Height));
        if (Location != point) Location = point;
    }

    protected override bool ShowWithoutActivation => _miniMode;

    protected override void WndProc(ref Message m)
    {
        if (_miniMode && m.Msg == 0x0112 && _settings.LockMini &&
            (m.WParam.ToInt64() & 0xfff0) is 0xf010 or 0xf000) return;
        if (_miniMode && m.Msg == 0x0312)
        {
            if (m.WParam.ToInt32() == 801)
            {
                if (!Visible || WindowState == FormWindowState.Minimized) Rescue();
                else { _manualHide = true; Hide(); }
                return;
            }
            if (m.WParam.ToInt32() == 802)
            {
                if (!Visible) Rescue();
                else { SetPass(!_passing); SendHostSettings(); }
                return;
            }
        }
        base.WndProc(ref m);
    }

    private void SetOverlayPreference(JsonElement message)
    {
        if (!message.TryGetProperty("key", out var key) || key.ValueKind != JsonValueKind.String ||
            !message.TryGetProperty("value", out var val)) return;
        if (val.ValueKind == JsonValueKind.Number && val.TryGetInt32(out var n))
        {
            if (key.GetString() == "opacity") _settings.MiniOpacity = Math.Clamp(n, 40, 100);
            if (key.GetString() == "scale") _settings.MiniScale = Math.Clamp(n, 85, 150);
        }
        else if (val.ValueKind is JsonValueKind.True or JsonValueKind.False)
        {
            var on = val.GetBoolean();
            switch (key.GetString())
            {
                case "locked": _settings.LockMini = on; break;
                case "follow": _settings.FollowGame = on; _gameOrigin = null; break;
                case "hideAway": _settings.HideAway = on; _overrideHide = false; break;
                case "auto": _settings.AutoMiniOnGame = on; break;
                case "equipment": _settings.ShowEquipment = on; break;
                case "mutations": _settings.ShowMutations = on; break;
                case "stats": _settings.ShowStats = on; break;
                case "pass": SetPass(on); break;
            }
        }
        ApplyOverlay();
        SettingsStore.Save(_settings);
        SendHostSettings();
    }

    private void StopOverlay()
    {
        _follow.Dispose();
        if (_toggleKey) UnregisterHotKey(Handle, 801);
        if (_passKey) UnregisterHotKey(Handle, 802);
        _rescue.ContextMenuStrip?.Dispose();
        _rescue.Dispose();
    }
}
