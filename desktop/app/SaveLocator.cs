using System.Diagnostics;
using System.Text.RegularExpressions;
using Microsoft.Win32;

namespace DeadCellsAtlasDesktop;

public sealed record SaveCandidate(string Path, DateTime LastWriteTimeUtc);

public static class SaveLocator
{
    private static readonly Regex VdfPathRegex = new(
        "\"path\"\\s+\"([^\"]+)\"",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    public static IReadOnlyList<SaveCandidate> FindCandidates()
    {
        var paths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var steamRoot in GetSteamRoots())
        {
            AddSteamRootCandidates(steamRoot, paths);
            foreach (var library in GetLibraryFolders(steamRoot))
            {
                AddLibraryCandidates(library, paths);
            }
        }

        foreach (var gogSaveDir in GetGogSaveDirectories())
        {
            AddFiles(gogSaveDir, "user_*.dat", paths);
        }

        foreach (var localSaveDir in GetOtherSaveDirectories())
        {
            AddFiles(localSaveDir, "user_*.dat", paths);
        }

        var candidates = new List<SaveCandidate>();
        foreach (var path in paths)
        {
            try
            {
                var info = new FileInfo(path);
                if (info.Exists)
                {
                    candidates.Add(new SaveCandidate(info.FullName, info.LastWriteTimeUtc));
                }
            }
            catch
            {
                // A denied or disappearing file is just skipped.
            }
        }

        return candidates
            .OrderByDescending(candidate => candidate.LastWriteTimeUtc)
            .ThenBy(candidate => candidate.Path, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    public static bool IsGameRunning()
    {
        foreach (var name in new[] { "deadcells", "deadcells_gl", "DeadCells" })
        {
            Process[] processes;
            try
            {
                processes = Process.GetProcessesByName(name);
            }
            catch
            {
                continue;
            }

            try
            {
                if (processes.Length > 0) return true;
            }
            finally
            {
                foreach (var process in processes) process.Dispose();
            }
        }

        return false;
    }

    private static IEnumerable<string> GetSteamRoots()
    {
        var roots = new List<string>();

        try
        {
            var value = Registry.GetValue(@"HKEY_CURRENT_USER\Software\Valve\Steam", "SteamPath", null) as string;
            if (!string.IsNullOrWhiteSpace(value)) roots.Add(value);
        }
        catch
        {
            // Registry access is optional.
        }

        try
        {
            var value = Registry.GetValue(
                @"HKEY_LOCAL_MACHINE\SOFTWARE\WOW6432Node\Valve\Steam", "InstallPath", null) as string;
            if (!string.IsNullOrWhiteSpace(value)) roots.Add(value);
        }
        catch
        {
            // Registry access is optional.
        }

        var programFilesX86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
        if (!string.IsNullOrWhiteSpace(programFilesX86))
        {
            roots.Add(Path.Combine(programFilesX86, "Steam"));
        }

        var programFiles = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
        if (!string.IsNullOrWhiteSpace(programFiles))
        {
            roots.Add(Path.Combine(programFiles, "Steam"));
        }

        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var root in roots)
        {
            string fullPath;
            try
            {
                fullPath = Path.GetFullPath(root);
            }
            catch
            {
                continue;
            }

            if (Directory.Exists(fullPath) && seen.Add(fullPath))
            {
                yield return fullPath;
            }
        }
    }

    private static IEnumerable<string> GetLibraryFolders(string steamRoot)
    {
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { steamRoot };
        yield return steamRoot;

        var vdfPath = Path.Combine(steamRoot, "steamapps", "libraryfolders.vdf");
        string content;
        try
        {
            if (!File.Exists(vdfPath)) yield break;
            content = File.ReadAllText(vdfPath);
        }
        catch
        {
            yield break;
        }

        foreach (Match match in VdfPathRegex.Matches(content))
        {
            var value = match.Groups[1].Value.Replace("\\\\", "\\");
            string fullPath;
            try
            {
                fullPath = Path.GetFullPath(value);
            }
            catch
            {
                continue;
            }

            if (Directory.Exists(fullPath) && seen.Add(fullPath))
            {
                yield return fullPath;
            }
        }
    }

    private static void AddSteamRootCandidates(string steamRoot, HashSet<string> paths)
    {
        var userdata = Path.Combine(steamRoot, "userdata");
        if (Directory.Exists(userdata))
        {
            foreach (var userDirectory in SafeEnumerateDirectories(userdata))
            {
                AddFiles(Path.Combine(userDirectory, "588650", "remote"), "user_*.dat", paths);
            }
        }

        AddFiles(Path.Combine(steamRoot, "steamapps", "common", "Dead Cells", "save"), "user_*.dat", paths);
    }

    private static void AddLibraryCandidates(string library, HashSet<string> paths)
    {
        AddFiles(Path.Combine(library, "steamapps", "common", "Dead Cells", "save"), "user_*.dat", paths);

        var userdata = Path.Combine(library, "userdata");
        if (Directory.Exists(userdata))
        {
            foreach (var userDirectory in SafeEnumerateDirectories(userdata))
            {
                AddFiles(Path.Combine(userDirectory, "588650", "remote"), "user_*.dat", paths);
            }
        }
    }

    private static IEnumerable<string> GetGogSaveDirectories()
    {
        var programFilesX86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
        if (!string.IsNullOrWhiteSpace(programFilesX86))
        {
            yield return Path.Combine(programFilesX86, "GOG Galaxy", "Games", "Dead Cells", "save");
        }

        var programFiles = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
        if (!string.IsNullOrWhiteSpace(programFiles))
        {
            yield return Path.Combine(programFiles, "GOG Games", "Dead Cells", "save");
        }
    }

    private static IEnumerable<string> GetOtherSaveDirectories()
    {
        var localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        if (!string.IsNullOrWhiteSpace(localAppData))
        {
            yield return Path.Combine(localAppData, "Dead Cells", "save");
        }

        var userProfile = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        if (!string.IsNullOrWhiteSpace(userProfile))
        {
            yield return Path.Combine(userProfile, "Saved Games", "Dead Cells");
        }
    }

    private static IEnumerable<string> SafeEnumerateDirectories(string directory)
    {
        try
        {
            return Directory.EnumerateDirectories(directory).ToArray();
        }
        catch
        {
            return Array.Empty<string>();
        }
    }

    private static void AddFiles(string directory, string pattern, HashSet<string> paths)
    {
        try
        {
            if (!Directory.Exists(directory)) return;
            foreach (var file in Directory.EnumerateFiles(directory, pattern))
            {
                paths.Add(Path.GetFullPath(file));
            }
        }
        catch
        {
            // Inaccessible save folders are ignored; the picker remains available.
        }
    }
}
