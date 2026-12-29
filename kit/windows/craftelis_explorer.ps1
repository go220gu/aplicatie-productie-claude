param([string]$Uri)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function ConvertFrom-VertexExplorerUri([string]$Value) {
    if (-not $Value.StartsWith('vertex-explorer:open?path=', [StringComparison]::OrdinalIgnoreCase)) { throw 'Invalid Explorer request.' }
    $encoded = $Value.Substring('vertex-explorer:open?path='.Length)
    if (-not $encoded -or $encoded -match '[&#"\s]' -or $encoded -match '%(?![0-9a-fA-F]{2})') { throw 'Invalid path encoding.' }
    $path = [Uri]::UnescapeDataString($encoded).Replace('/', '\')
    if ($path -match '[\x00-\x1f<>"|?*]' -or $path -match '^\\\\[?.]\\') { throw 'Invalid Windows path.' }
    if ($path -notmatch '^(?:[a-zA-Z]:\\|\\\\[^\\]+\\[^\\]+(?:\\|$))' -or $path.Substring(2).Contains(':')) { throw 'Use an absolute drive or network path.' }
    return $path
}

function Get-VertexExplorerArguments([string]$Path, [bool]$IsFile) {
    if ($Path.Contains('"')) { throw 'Invalid path.' }
    if ($IsFile) { return '/select,"' + $Path + '"' }
    # A trailing slash before a quote can escape that quote in Win32 parsing.
    $folder = $Path.TrimEnd('\')
    if ($folder -match '^[a-zA-Z]:$') { $folder += '\.' }
    return '"' + $folder + '"'
}

try {
    if ($args.Count -gt 0) { throw 'Unexpected arguments.' }
    $path = ConvertFrom-VertexExplorerUri $Uri
    $item = Get-Item -LiteralPath $path -Force -ErrorAction Stop
    $start = New-Object Diagnostics.ProcessStartInfo
    $start.FileName = Join-Path $env:SystemRoot 'explorer.exe'
    $start.Arguments = Get-VertexExplorerArguments $item.FullName (-not $item.PSIsContainer)
    $start.UseShellExecute = $false
    [Diagnostics.Process]::Start($start) | Out-Null
} catch {
    Add-Type -AssemblyName System.Windows.Forms
    [Windows.Forms.MessageBox]::Show('Folderul sau fisierul nu poate fi deschis. Verifica adresa si accesul la server.' + [Environment]::NewLine + $_.Exception.Message, 'Craftelis Explorer') | Out-Null
    exit 1
}
