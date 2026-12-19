using DeadCellsAtlasDesktop;

// The same exe serves as a slow parser for the child process.
if (args.Length == 1)
{
    var slot = File.ReadAllText(args[0]);
    if (slot == "A")
    {
        File.WriteAllText(Environment.GetEnvironmentVariable("ATLAS_TEST_READY")!, slot);
        Thread.Sleep(1200);
    }
    Console.WriteLine(System.Text.Json.JsonSerializer.Serialize(new { ok = true, slot }));
    return;
}

var root = Directory.CreateDirectory(Path.Combine(Path.GetTempPath(), "atlas-" + Guid.NewGuid().ToString("N")));
var a = Path.Combine(root.FullName, "a.dat");
var b = Path.Combine(root.FullName, "b.dat");
var signal = Path.Combine(root.FullName, "ready");
try
{
    Environment.SetEnvironmentVariable("ATLAS_TEST_READY", signal);
    File.WriteAllText(a, "A");
    File.WriteAllText(b, "B");
    var monitor = new SaveMonitor(Environment.ProcessPath!, a);
    var pending = monitor.TickAsync(default);
    using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
    while (!File.Exists(signal)) await Task.Delay(10, timeout.Token);
    monitor.SetCustomSavePath(b);
    var interrupted = await pending;
    if (interrupted.StateJson != null || interrupted.SavePath != b) throw new Exception("Stale A result");
    var current = await monitor.TickAsync(default);
    if (current.SavePath != b || current.StateJson?.Contains("\"B\"") != true) throw new Exception("Missing B");
    monitor.SetCustomSavePath(null);
    for (int i = 0; i < 4; i++) await monitor.TickAsync(default);
    if (SaveLocator.Count != 1) throw new Exception("Repeated discovery");
    monitor.RequestRefresh();
    await monitor.TickAsync(default);
    if (SaveLocator.Count != 2) throw new Exception("Manual refresh blocked");
    Console.WriteLine("PASS switch A to B, discovery throttle, manual refresh");
}
finally
{
    foreach (var file in new[] { a, b, signal }) File.Delete(file);
    root.Delete();
}

static class SaveLocator
{
    public static int Count;
    public record Candidate(string Path);
    public static List<Candidate> FindCandidates() { Count++; return new(); }
    public static bool IsGameRunning() => false;
}
