$ErrorActionPreference = 'Stop'
$file = Join-Path $PSScriptRoot '..\..\kit\windows\craftelis_explorer.ps1'
$tokens = $null
$errors = $null
$ast = [Management.Automation.Language.Parser]::ParseFile((Resolve-Path -LiteralPath $file).Path, [ref]$tokens, [ref]$errors)
if ($errors.Count) { throw ($errors | Out-String) }
# Load only pure decoder/argument functions. Never run installation or Explorer.
$functions = $ast.FindAll({ param($node) $node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -in @('ConvertFrom-VertexExplorerUri', 'Get-VertexExplorerArguments') }, $true)
foreach ($function in $functions) { . ([scriptblock]::Create($function.Extent.Text)) }
function Assert-Equal($actual, $expected) { if ($actual -cne $expected) { throw "Expected [$expected], got [$actual]." } }
$unicode = 'Z:\' + [char]0x218 + 'tantare & Print (50%)\file!.pdf'
foreach ($path in @('\\FP\Fileserv\!!!New Server\Job 25', $unicode, 'C:\', 'Z:\literal%22name', "Z:\A;B's [final] #1")) {
    Assert-Equal (ConvertFrom-VertexExplorerUri ('vertex-explorer:open?path=' + [Uri]::EscapeDataString($path))) $path
}
foreach ($path in @('relative', 'https://example.test', '\\?\C:\Windows', '\\.\pipe\name', 'Z:\file.txt:stream', 'Z:\bad" -Install', "Z:\bad`nname", 'Z:\*')) {
    $rejected = $false
    try { ConvertFrom-VertexExplorerUri ('vertex-explorer:open?path=' + [Uri]::EscapeDataString($path)) | Out-Null } catch { $rejected = $true }
    if (-not $rejected) { throw "Unexpected accepted path: $path" }
}
foreach ($uri in @('vertex:delete:anything', 'vertex-explorer:create?path=Z%3A%5C', 'vertex-explorer:open?path=Z%3A%5C&action=delete', 'vertex-explorer:open?path=%ZZ')) {
    $rejected = $false
    try { ConvertFrom-VertexExplorerUri $uri | Out-Null } catch { $rejected = $true }
    if (-not $rejected) { throw 'Unexpected accepted URI.' }
}
Assert-Equal (Get-VertexExplorerArguments '\\server\share\folder\' $false) '"\\server\share\folder"'
Assert-Equal (Get-VertexExplorerArguments 'Z:\' $false) '"Z:\."'
Assert-Equal (Get-VertexExplorerArguments $unicode $true) ('/select,"' + $unicode + '"')
Write-Output 'PASS: PowerShell syntax, URI decoding and rejection, Unicode, punctuation, drive roots, folder opening and file selection arguments. No registry writes or Explorer launches.'
