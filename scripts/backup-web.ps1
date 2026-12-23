#requires -Version 7.0
# Package only public output from unicloud/build-site.mjs. Never package the project directory.
[CmdletBinding(DefaultParameterSetName = 'Build')]
param(
    [Parameter(Mandatory, ParameterSetName = 'Build')][string]$Site,
    [Parameter(Mandatory, ParameterSetName = 'Build')]
    [ValidatePattern('\Aweb-v[0-9]+\.[0-9]+\.[0-9]+\z')][string]$Version,
    [Parameter(Mandatory, ParameterSetName = 'Build')][string]$OutputDirectory,
    [Parameter(Mandatory, ParameterSetName = 'Manifest')]
    [ValidatePattern('\Anetwork-[a-f0-9]+\.js\z')][string]$NetworkClient
)
$ErrorActionPreference = 'Stop'

# Shared with restore-web.ps1. Review new public files explicitly before adding them.
$files = @(
    'afterbell.mp3', 'app.js', 'book.css', 'courtyard.mp3', 'cover.woff2', 'index.html',
    'music-admin.js', 'music.css', 'music.js', 'network.js', 'OFL.txt', 'plane.svg',
    'quotas.js', 'rain.mp3', 'serif.woff2', 'settings.js', 'site-design.js', 'site-editor.js',
    'studio/index.html', 'studio.css', 'studio.html', 'studio.js', 'summer-small.webp',
    'summer-tall.avif', 'summer-wide.avif', 'summer.webp', 'wall-admin.js'
)
if ($PSCmdlet.ParameterSetName -eq 'Manifest') { return $files + $NetworkClient }

$root = (Get-Item -LiteralPath $Site -Force).FullName
$items = @(Get-ChildItem -LiteralPath $root -Recurse -Force)
if ($items | Where-Object { $_.Attributes -band [IO.FileAttributes]::ReparsePoint }) {
    throw 'Links are not allowed in public build output.'
}
$html = [IO.File]::ReadAllText((Join-Path $root 'index.html'))
$client = [regex]::Match($html, 'src="\./(network-[a-f0-9]+\.js)[?"]').Groups[1].Value
if (!$client -or !$html.Contains('data-edition="live"')) { throw 'Expected the uniCloud live build.' }
$files += $client
$actual = @($items | Where-Object { !$_.PSIsContainer } | ForEach-Object {
    if (!$_.Length) { throw "Empty file $($_.Name)" }
    [IO.Path]::GetRelativePath($root, $_.FullName).Replace('\', '/')
})
if (!$actual.Count -or (Compare-Object $files $actual -CaseSensitive)) {
    throw 'Public build files changed. Review the file list before packaging.'
}

$dest = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputDirectory)
[void][IO.Directory]::CreateDirectory($dest)
$name = "Project99-$Version.zip"
$zip = Join-Path $dest $name
if (Test-Path -LiteralPath "$zip.sha256") { throw 'A checksum for this version already exists.' }
$writer = [IO.Compression.ZipFile]::Open($zip, [IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($file in $files) {
        [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($writer, (Join-Path $root $file), $file)
    }
} finally { $writer.Dispose() }

$reader = [IO.Compression.ZipFile]::OpenRead($zip)
try {
    foreach ($file in $files) {
        $stream = $reader.GetEntry($file).Open()
        try { $packed = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash }
        finally { $stream.Dispose() }
        $original = (Get-FileHash -LiteralPath (Join-Path $root $file) -Algorithm SHA256).Hash
        if ($packed -ne $original) { throw "Archive mismatch for $file" }
    }
} finally { $reader.Dispose() }
$sha = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
$sum = [IO.File]::Open("$zip.sha256", [IO.FileMode]::CreateNew, [IO.FileAccess]::Write)
try { $sum.Write([Text.Encoding]::UTF8.GetBytes("$sha  $name" + [Environment]::NewLine)) }
finally { $sum.Dispose() }
Write-Output "$zip  $sha ($($files.Count) files verified)"
