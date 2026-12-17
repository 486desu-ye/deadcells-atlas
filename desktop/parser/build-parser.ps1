param(
    [string]$Python = "",
    [string]$WorkRoot = ""
)

$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot

if (-not $Python) {
    $command = Get-Command python -ErrorAction SilentlyContinue
    if ($command) {
        $Python = $command.Source
    } else {
        $command = Get-Command py -ErrorAction SilentlyContinue
        if ($command) { $Python = $command.Source }
    }
}

if (-not $Python) {
    throw 'Python was not found. Pass -Python <python.exe> or add Python to PATH.'
}

& $Python -c "import PyInstaller" 2>$null
if ($LASTEXITCODE -ne 0) {
    throw "PyInstaller is not installed for this Python. Install it first: $Python -m pip install pyinstaller"
}

# PyInstaller can fail when the project path itself contains non-ASCII
# characters. Build from an ASCII-safe temporary copy, then copy the exe back.
$tempBase = if ($WorkRoot) { $WorkRoot } else { [System.IO.Path]::GetTempPath() }
if (-not (Test-Path -LiteralPath $tempBase)) {
    New-Item -ItemType Directory -Force -Path $tempBase | Out-Null
}
$tempRoot = Join-Path $tempBase ('deadcells-parser-' + [Guid]::NewGuid().ToString('N'))
$workDir = Join-Path $tempRoot 'src'
New-Item -ItemType Directory -Force -Path $workDir | Out-Null

try {
    Copy-Item -LiteralPath (Join-Path $here 'read_save.py') -Destination $workDir -Force
    Copy-Item -LiteralPath (Join-Path $here 'hxbit') -Destination (Join-Path $workDir 'hxbit') -Recurse -Force

    $oldPreference = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $exitCode = 0
    try {
        # Use absolute paths: native child processes do not reliably inherit
        # PowerShell's Push-Location current directory on every Windows build.
        $pyInstallerArgs = @(
            '-m', 'PyInstaller',
            '--noconfirm',
            '--clean',
            '--onefile',
            '--console',
            '--name', 'save_reader',
            '--collect-submodules', 'hxbit',
            '--distpath', (Join-Path $workDir 'dist'),
            '--workpath', (Join-Path $workDir 'build'),
            '--specpath', (Join-Path $workDir 'build'),
            (Join-Path $workDir 'read_save.py')
        )
        & $Python @pyInstallerArgs 2>&1 | ForEach-Object { Write-Host $_ }
        $exitCode = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $oldPreference
    }

    if ($exitCode -ne 0) { throw "PyInstaller build failed (exit code $exitCode)." }

    $builtExe = Join-Path $workDir 'dist\save_reader.exe'
    if (-not (Test-Path -LiteralPath $builtExe)) { throw "Expected output was not created: $builtExe" }

    $outDir = Join-Path $here 'dist'
    New-Item -ItemType Directory -Force -Path $outDir | Out-Null
    $targetExe = Join-Path $outDir 'save_reader.exe'
    Copy-Item -LiteralPath $builtExe -Destination $targetExe -Force
    Write-Host "Created: $targetExe"
} finally {
    if (Test-Path -LiteralPath $tempRoot) {
        Remove-Item -LiteralPath $tempRoot -Recurse -Force -ErrorAction SilentlyContinue
    }
}
