using System.Text.Json;

namespace DeadCellsAtlasDesktop;

public sealed class AppSettings
{
    public string? CustomSavePath { get; set; }
    public int? BossCells { get; set; }
    public bool TopMost { get; set; }
    public bool MiniMode { get; set; }
    public bool AutoMiniOnGame { get; set; } = true;
    public int? WindowLeft { get; set; }
    public int? WindowTop { get; set; }
    public int? WindowWidth { get; set; }
    public int? WindowHeight { get; set; }
    public bool WindowMaximized { get; set; }
    public int MiniOpacity { get; set; } = 100;
    public int MiniScale { get; set; } = 100;
    public bool LockMini { get; set; }
    public bool FollowGame { get; set; }
    public bool HideAway { get; set; }
    public bool ShowEquipment { get; set; } = true;
    public bool ShowMutations { get; set; } = true;
    public bool ShowStats { get; set; } = true;
    public int OffsetX { get; set; } = 12;
    public int OffsetY { get; set; } = 12;
    public int? MiniLeft { get; set; }
    public int? MiniTop { get; set; }
    public int? MiniWidth { get; set; }
    public int? MiniHeight { get; set; }
}

public static class SettingsStore
{
    private static string SettingsDirectory =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "DeadCellsAtlasDesktop");

    private static string SettingsFile => Path.Combine(SettingsDirectory, "settings.json");

    public static AppSettings Load()
    {
        try
        {
            if (!File.Exists(SettingsFile)) return new AppSettings();
            var settings = JsonSerializer.Deserialize<AppSettings>(File.ReadAllText(SettingsFile));
            return settings ?? new AppSettings();
        }
        catch
        {
            return new AppSettings();
        }
    }

    public static void Save(AppSettings settings)
    {
        try
        {
            Directory.CreateDirectory(SettingsDirectory);
            File.WriteAllText(
                SettingsFile,
                JsonSerializer.Serialize(settings, new JsonSerializerOptions { WriteIndented = true }));
        }
        catch
        {
            // Settings are a convenience only; never block the companion on them.
        }
    }
}
