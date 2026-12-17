namespace DeadCellsAtlasDesktop;

public sealed class AppOptions
{
    public string? WebRoot { get; init; }
    public string? SavePath { get; init; }
    public string? ParserPath { get; init; }
    public bool DevTools { get; init; }

    public static AppOptions Parse(string[] args)
    {
        string? webRoot = null;
        string? savePath = null;
        string? parserPath = null;
        var devTools = false;

        for (var i = 0; i < args.Length; i++)
        {
            switch (args[i])
            {
                case "--www" when i + 1 < args.Length:
                    webRoot = args[++i];
                    break;
                case "--save" when i + 1 < args.Length:
                    savePath = args[++i];
                    break;
                case "--parser" when i + 1 < args.Length:
                    parserPath = args[++i];
                    break;
                case "--devtools":
                    devTools = true;
                    break;
            }
        }

        return new AppOptions
        {
            WebRoot = webRoot,
            SavePath = savePath,
            ParserPath = parserPath,
            DevTools = devTools
        };
    }
}
