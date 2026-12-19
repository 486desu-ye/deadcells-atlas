using System.Diagnostics;
using System.Text;
using System.Text.Json;

namespace DeadCellsAtlasDesktop;

public sealed record MonitorSnapshot(
    string? StateJson,
    string? Error,
    string? SavePath,
    string? UpdatedAt,
    bool GameRunning,
    bool AutoDetected);

public sealed class SaveMonitor
{
    private readonly string _parserPath;
    private string? _customSavePath;
    private string? _activeSavePath;
    private DateTime _lastWriteUtc = DateTime.MinValue;
    private long _lastLength = -1;
    private string? _stateJson;
    private string? _error;
    private string? _updatedAt;
    private bool _needsParse = true;
    private DateTime _nextDiscoveryUtc = DateTime.MinValue;
    private DateTime _nextRetryUtc = DateTime.MinValue;
    private DateTime _nextGameCheckUtc = DateTime.MinValue;
    private bool _gameRunning;
    private int _consecutiveErrors;
    private CancellationTokenSource? _inFlight;
    private long _revision;

    private void InvalidatePendingRead()
    {
        _revision++;
        _inFlight?.Cancel();
    }

    public SaveMonitor(string parserPath, string? customSavePath = null)
    {
        _parserPath = parserPath;
        _customSavePath = NormalizePath(customSavePath);
        _activeSavePath = _customSavePath;
    }

    public string? CustomSavePath => _customSavePath;
    public string? ActiveSavePath => _activeSavePath;

    public void SetCustomSavePath(string? path)
    {
        var normalized = NormalizePath(path);
        if (string.Equals(_customSavePath, normalized, StringComparison.OrdinalIgnoreCase)) return;

        InvalidatePendingRead();
        _customSavePath = normalized;
        _activeSavePath = normalized;
        ClearParsedState();
        _nextDiscoveryUtc = DateTime.MinValue;
        _nextRetryUtc = DateTime.MinValue;
        _consecutiveErrors = 0;
    }

    public void RequestRefresh()
    {
        InvalidatePendingRead();
        _needsParse = true;
        _nextDiscoveryUtc = DateTime.MinValue;
        _nextRetryUtc = DateTime.MinValue;
        _consecutiveErrors = 0;
    }

    public async Task<MonitorSnapshot> TickAsync(CancellationToken cancellationToken)
    {
        // The WinForms timer serializes ticks. A user action may interrupt any await.
        var revision = _revision;
        using var pending = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        _inFlight = pending;
        try
        {
            return await ReadCurrentAsync(revision, pending.Token);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested && revision != _revision)
        {
            return CurrentSnapshot();
        }
        finally
        {
            _inFlight = null;
        }
    }

    private async Task<MonitorSnapshot> ReadCurrentAsync(long revision, CancellationToken cancellationToken)
    {
        UpdateGameRunning();
        var now = DateTime.UtcNow;

        if (_customSavePath is not null)
        {
            if (!File.Exists(_customSavePath))
            {
                _activeSavePath = _customSavePath;
                _stateJson = null;
                _updatedAt = null;
                _error = $"选定的存档不存在：{_customSavePath}";
                _needsParse = true;
                _lastWriteUtc = DateTime.MinValue;
                _lastLength = -1;
                return CurrentSnapshot();
            }

            if (!string.Equals(_activeSavePath, _customSavePath, StringComparison.OrdinalIgnoreCase))
            {
                _activeSavePath = _customSavePath;
                ClearParsedState();
            }
        }
        else if (now >= _nextDiscoveryUtc || (_activeSavePath is not null && !File.Exists(_activeSavePath)))
        {
            _nextDiscoveryUtc = now.AddSeconds(5);
            var candidates = await Task.Run(SaveLocator.FindCandidates, cancellationToken);
            if (revision != _revision) return CurrentSnapshot();
            var newest = candidates.Count > 0 ? candidates[0] : null;
            if (newest is null)
            {
                _activeSavePath = null;
                _stateJson = null;
                _updatedAt = null;
                _error = "未找到 Dead Cells 存档。请先运行游戏并保存，或点击“选择存档”。";
                _needsParse = true;
                _lastWriteUtc = DateTime.MinValue;
                _lastLength = -1;
                return CurrentSnapshot();
            }

            if (!string.Equals(_activeSavePath, newest.Path, StringComparison.OrdinalIgnoreCase))
            {
                _activeSavePath = newest.Path;
                ClearParsedState();
            }
        }

        if (_activeSavePath is null)
        {
            _error = "未找到 Dead Cells 存档。请先运行游戏并保存，或点击“选择存档”。";
            _stateJson = null;
            _updatedAt = null;
            return CurrentSnapshot();
        }

        FileInfo info;
        try
        {
            info = new FileInfo(_activeSavePath);
            if (!info.Exists)
            {
                _stateJson = null;
                _updatedAt = null;
                _error = $"存档文件不存在：{_activeSavePath}";
                _needsParse = true;
                _nextDiscoveryUtc = DateTime.MinValue;
                _lastWriteUtc = DateTime.MinValue;
                _lastLength = -1;
                return CurrentSnapshot();
            }
        }
        catch (Exception ex)
        {
            _stateJson = null;
            _updatedAt = null;
            _error = $"无法读取存档路径：{ex.Message}";
            _needsParse = true;
            return CurrentSnapshot();
        }

        if (info.LastWriteTimeUtc != _lastWriteUtc || info.Length != _lastLength)
        {
            _lastWriteUtc = info.LastWriteTimeUtc;
            _lastLength = info.Length;
            _needsParse = true;
        }

        if (_needsParse && DateTime.UtcNow >= _nextRetryUtc)
        {
            if (!File.Exists(_parserPath))
            {
                _stateJson = null;
                _updatedAt = null;
                _error = $"未找到存档解析器：{_parserPath}";
                _needsParse = true;
                _nextRetryUtc = DateTime.UtcNow.AddSeconds(5);
                return CurrentSnapshot();
            }

            // Game saves can be briefly half-written. Give the writer a moment
            // before starting the parser process (which has its own retries).
            var readPath = _activeSavePath;
            await Task.Delay(120, cancellationToken);
            if (revision != _revision) return CurrentSnapshot();

            DateTime parseMtime;
            try
            {
                info.Refresh();
                parseMtime = info.LastWriteTime;
                if (info.Exists)
                {
                    _lastWriteUtc = info.LastWriteTimeUtc;
                    _lastLength = info.Length;
                }
            }
            catch
            {
                parseMtime = DateTime.Now;
            }

            ParserResult result;
            try
            {
                result = await RunParserAsync(readPath, cancellationToken);
            }
            catch (OperationCanceledException)
            {
                throw;
            }
            catch (Exception ex)
            {
                result = new ParserResult(false, null, $"启动存档解析器失败：{ex.Message}");
            }

            if (revision != _revision) return CurrentSnapshot();
            if (result.Success)
            {
                _stateJson = result.Json;
                _error = null;
                _updatedAt = parseMtime.ToString("yyyy-MM-dd HH:mm:ss");
                _needsParse = false;
                _nextRetryUtc = DateTime.MinValue;
                _consecutiveErrors = 0;
            }
            else
            {
                _stateJson = null;
                _updatedAt = null;
                _error = result.Error ?? "存档解析失败";
                _needsParse = true;
                _consecutiveErrors = Math.Min(5, _consecutiveErrors + 1);
                _nextRetryUtc = DateTime.UtcNow.AddSeconds(Math.Min(10, 2 * _consecutiveErrors));
            }
        }

        return CurrentSnapshot();
    }

    private void UpdateGameRunning()
    {
        if (DateTime.UtcNow < _nextGameCheckUtc) return;
        _nextGameCheckUtc = DateTime.UtcNow.AddSeconds(2);
        _gameRunning = SaveLocator.IsGameRunning();
    }

    private MonitorSnapshot CurrentSnapshot() =>
        new(_stateJson, _error, _activeSavePath, _updatedAt, _gameRunning, _customSavePath is null);

    private void ClearParsedState()
    {
        _stateJson = null;
        _error = null;
        _updatedAt = null;
        _needsParse = true;
        _lastWriteUtc = DateTime.MinValue;
        _lastLength = -1;
    }

    private static string? NormalizePath(string? path)
    {
        if (string.IsNullOrWhiteSpace(path)) return null;
        try
        {
            return Path.GetFullPath(path);
        }
        catch
        {
            return path;
        }
    }

    private sealed record ParserResult(bool Success, string? Json, string? Error);

    private async Task<ParserResult> RunParserAsync(string savePath, CancellationToken cancellationToken)
    {
        string? tempSavePath = null;
        try
        {
            tempSavePath = Path.Combine(Path.GetTempPath(), $"dc_save_{Guid.NewGuid():N}.dat");
            await using (var source = new FileStream(
                savePath,
                FileMode.Open,
                FileAccess.Read,
                FileShare.ReadWrite | FileShare.Delete,
                bufferSize: 65536,
                useAsync: true))
            await using (var dest = new FileStream(
                tempSavePath,
                FileMode.Create,
                FileAccess.Write,
                FileShare.None,
                bufferSize: 65536,
                useAsync: true))
            {
                await source.CopyToAsync(dest, cancellationToken);
            }
        }
        catch (OperationCanceledException)
        {
            TryDeleteFile(tempSavePath);
            throw;
        }
        catch (Exception ex)
        {
            TryDeleteFile(tempSavePath);
            LogError($"Copy save failed ({savePath}): {ex.Message}");
            return new ParserResult(false, null, $"读取存档文件失败（可能正被游戏占用）：{ex.Message}");
        }

        try
        {
            return await RunParserProcessAsync(tempSavePath, cancellationToken);
        }
        finally
        {
            TryDeleteFile(tempSavePath);
        }
    }

    private async Task<ParserResult> RunParserProcessAsync(string savePath, CancellationToken cancellationToken)
    {
        var startInfo = new ProcessStartInfo
        {
            FileName = _parserPath,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8,
            StandardErrorEncoding = Encoding.UTF8,
            WorkingDirectory = Path.GetDirectoryName(_parserPath) ?? AppContext.BaseDirectory
        };
        startInfo.ArgumentList.Add(savePath);

        using var process = new Process { StartInfo = startInfo };
        if (!process.Start())
        {
            return new ParserResult(false, null, "无法启动存档解析器");
        }

        var stdoutTask = process.StandardOutput.ReadToEndAsync();
        var stderrTask = process.StandardError.ReadToEndAsync();

        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeoutCts.CancelAfter(TimeSpan.FromSeconds(20));
        try
        {
            await process.WaitForExitAsync(timeoutCts.Token);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            TryKill(process);
            return new ParserResult(false, null, "读取存档超时");
        }
        catch (OperationCanceledException)
        {
            TryKill(process);
            throw;
        }

        string stdout;
        string stderr;
        try
        {
            stdout = (await stdoutTask).Trim().TrimStart('\uFEFF');
            stderr = (await stderrTask).Trim();
        }
        catch (Exception ex)
        {
            return new ParserResult(false, null, $"读取解析结果失败：{ex.Message}");
        }

        if (!string.IsNullOrWhiteSpace(stdout))
        {
            try
            {
                using var document = JsonDocument.Parse(stdout);
                var root = document.RootElement;
                if (root.ValueKind == JsonValueKind.Object
                    && root.TryGetProperty("ok", out var ok)
                    && ok.ValueKind == JsonValueKind.True)
                {
                    return new ParserResult(true, stdout, null);
                }

                var message = "存档解析失败";
                if (root.ValueKind == JsonValueKind.Object
                    && root.TryGetProperty("error", out var error)
                    && error.ValueKind == JsonValueKind.String)
                {
                    message = error.GetString() ?? message;
                }
                return new ParserResult(false, null, Truncate(message, 400));
            }
            catch (JsonException)
            {
                // Fall through to the stderr / exit-code diagnostics.
            }
        }

        var detail = !string.IsNullOrWhiteSpace(stderr)
            ? stderr
            : $"解析器退出码 {process.ExitCode}";
        LogError($"Parser failed ({savePath}): {detail}");
        return new ParserResult(false, null, Truncate(detail, 400));
    }

    private static void TryDeleteFile(string? path)
    {
        if (string.IsNullOrWhiteSpace(path)) return;
        try
        {
            if (File.Exists(path)) File.Delete(path);
        }
        catch
        {
            // Ignore temp cleanup failures.
        }
    }

    private static void LogError(string message)
    {
        try
        {
            var dir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "DeadCellsAtlasDesktop");
            Directory.CreateDirectory(dir);
            var logPath = Path.Combine(dir, "monitor.log");
            if (File.Exists(logPath) && new FileInfo(logPath).Length > 256 * 1024)
            {
                File.WriteAllText(logPath, string.Empty);
            }
            File.AppendAllText(logPath, $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] {message}{Environment.NewLine}");
        }
        catch
        {
            // Logging must never break monitoring.
        }
    }

    private static void TryKill(Process process)
    {
        try
        {
            if (!process.HasExited) process.Kill(entireProcessTree: true);
        }
        catch
        {
            // The process may already have exited.
        }
    }

    private static string Truncate(string value, int maxLength) =>
        value.Length <= maxLength ? value : value[..maxLength] + "…";
}
