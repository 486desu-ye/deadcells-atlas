param(
    [string]$Python = "",
    [string]$Node = "node",
    [string]$ParserWorkRoot = "",
    [switch]$SkipMap,
    [switch]$SkipParserBuild,
    [switch]$SkipApp,
    [switch]$FrameworkDependent
)

$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$root = Split-Path $here -Parent
$appProject = Join-Path $here 'app\DeadCellsAtlasDesktop.csproj'
$dist = Join-Path $here 'dist'
$parserExe = Join-Path $here 'parser\dist\save_reader.exe'

if (-not $SkipMap) {
    $nodeCommand = Get-Command $Node -ErrorAction SilentlyContinue
    if (-not $nodeCommand) { throw "Node was not found ($Node). Pass -Node or use -SkipMap to reuse the existing live-map.js." }
    & $Node (Join-Path $here 'tools\build-live-map.mjs')
    if ($LASTEXITCODE -ne 0) { throw "live-map.js generation failed (exit code $LASTEXITCODE)." }
}

if (-not $SkipParserBuild) {
    & (Join-Path $here 'parser\build-parser.ps1') -Python $Python -WorkRoot $ParserWorkRoot
    if ($LASTEXITCODE -ne 0) { throw 'Save parser build failed.' }
}

if (-not (Test-Path -LiteralPath $parserExe)) {
    throw "Save parser was not found: $parserExe"
}

if (-not $SkipApp) {
    $dotnet = Get-Command dotnet -ErrorAction SilentlyContinue
    if (-not $dotnet) { throw 'dotnet SDK was not found (.NET 6 SDK is required).' }

    if (Test-Path -LiteralPath $dist) {
        $resolvedDist = (Resolve-Path -LiteralPath $dist).Path
        if (-not $resolvedDist.StartsWith($here, [System.StringComparison]::OrdinalIgnoreCase)) {
            throw "Refusing to clean an unexpected dist path: $resolvedDist"
        }
        Remove-Item -LiteralPath $resolvedDist -Recurse -Force
    }

    $selfContained = if ($FrameworkDependent) { 'false' } else { 'true' }
    & dotnet publish $appProject `
        -c Release `
        -r win-x64 `
        --self-contained $selfContained `
        -p:DebugType=None `
        -p:DebugSymbols=false `
        -o $dist
    if ($LASTEXITCODE -ne 0) { throw "Desktop app publish failed (exit code $LASTEXITCODE)." }
}

if (-not (Test-Path -LiteralPath $dist)) {
    throw "Desktop publish directory does not exist: $dist"
}

$www = Join-Path $dist 'www'
if (Test-Path -LiteralPath $www) { Remove-Item -LiteralPath $www -Recurse -Force }
New-Item -ItemType Directory -Force -Path $www | Out-Null

$webFiles = @(
    'index.html',
    'styles.css',
    'desktop-live.css',
    'app.js',
    'library.js',
    'mechanics.js',
    'build-assistant.js',
    'route-engine.js',
    'route-planner.js',
    'pinyin.js',
    'data.js',
    'mutation-review.js',
    'mutation-builds.js',
    'live-map.js',
    'desktop-live.js'
)
foreach ($file in $webFiles) {
    $source = Join-Path $root $file
    if (-not (Test-Path -LiteralPath $source)) { throw "Missing web file: $source" }
    Copy-Item -LiteralPath $source -Destination (Join-Path $www $file) -Force
}
Copy-Item -LiteralPath (Join-Path $root 'assets') -Destination (Join-Path $www 'assets') -Recurse -Force

$bin = Join-Path $dist 'bin'
New-Item -ItemType Directory -Force -Path $bin | Out-Null
Copy-Item -LiteralPath $parserExe -Destination (Join-Path $bin 'save_reader.exe') -Force

$notices = Join-Path $here 'THIRD_PARTY_NOTICES.txt'
if (Test-Path -LiteralPath $notices) {
    Copy-Item -LiteralPath $notices -Destination (Join-Path $dist 'THIRD_PARTY_NOTICES.txt') -Force
}

$hxbitLicense = Join-Path $here 'parser\hxbit\LICENSE'
if (Test-Path -LiteralPath $hxbitLicense) {
    Copy-Item -LiteralPath $hxbitLicense -Destination (Join-Path $dist 'LICENSE-hxbit.txt') -Force
}

$usage = Join-Path $here 'USAGE.txt'
if (Test-Path -LiteralPath $usage) {
    Copy-Item -LiteralPath $usage -Destination (Join-Path $dist 'README.txt') -Force
}

Write-Host "Desktop app built: $dist"
Write-Host "Run: $(Join-Path $dist 'DeadCellsAtlasDesktop.exe')"
