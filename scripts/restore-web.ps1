#requires -Version 7.0
# Default: fetch the public release and rehearse in a new folder. Only -Deploy invokes HBuilderX.
[CmdletBinding(DefaultParameterSetName = 'Rehearse')]
param(
    [Parameter(Mandatory)][ValidatePattern('\Aweb-v[0-9]+\.[0-9]+\.[0-9]+\z')][string]$Version,
    [string]$ArchiveDirectory,
    [ValidatePattern('\A[a-fA-F0-9]{64}\z')][string]$ExpectedSha256,
    [Parameter(ParameterSetName = 'Rehearse')][string]$WorkDirectory = ([IO.Path]::GetTempPath()),
    [Parameter(Mandatory, ParameterSetName = 'Publish')][switch]$Deploy,
    [Parameter(Mandatory, ParameterSetName = 'Publish')][string]$ProjectDirectory,
    [Parameter(Mandatory, ParameterSetName = 'Publish')][string]$HBuilderCli
)
$ErrorActionPreference = 'Stop'
$id = "restore-$Version-" + [guid]::NewGuid().ToString('N').Substring(0, 10)
if ($Deploy) {
    $project = Get-Item -LiteralPath $ProjectDirectory -Force
    $cli = Get-Item -LiteralPath $HBuilderCli -Force
    $web = Get-Item -LiteralPath (Join-Path $project.FullName 'project99') -Force
    if ($project.Name -cne 'Project99-Cloud' -or !$web.PSIsContainer -or
        $project.LinkType -or $web.LinkType -or $cli.Name -ine 'cli.exe' -or
        !(Test-Path -LiteralPath (Join-Path $project.FullName 'uniCloud-alipay') -PathType Container)) {
        throw 'Expected the Project99-Cloud project and HBuilderX cli.exe.'
    }
    $WorkDirectory = $web.FullName
}
$parent = (Get-Item -LiteralPath $WorkDirectory -Force).FullName
$stage = (New-Item -ItemType Directory -Path (Join-Path $parent $id)).FullName
$name = "Project99-$Version.zip"
if (!$ArchiveDirectory) {
    $ArchiveDirectory = $stage
    $repo = 'Foamfish01/Xinhua-Memories'
    $release = Invoke-RestMethod -Uri "https://api.github.com/repos/$repo/releases/tags/$Version" -TimeoutSec 30
    $digest = ($release.assets | Where-Object name -CEQ $name).digest
    if ($release.tag_name -cne $Version -or $release.draft -or $digest -cnotmatch '\Asha256:[a-f0-9]{64}\z') {
        throw 'GitHub release or asset digest unavailable.'
    }
    if ($ExpectedSha256 -and "sha256:$ExpectedSha256" -ne $digest) { throw 'Unexpected GitHub digest.' }
    $ExpectedSha256 = $digest.Substring(7)
    foreach ($file in @("$name.sha256", $name)) {
        $request = @{
            Uri = "https://github.com/$repo/releases/download/$Version/$file"
            OutFile = Join-Path $stage $file
            TimeoutSec = 120
        }
        Invoke-WebRequest @request
    }
}

$zip = (Get-Item -LiteralPath (Join-Path $ArchiveDirectory $name)).FullName
$checksum = [IO.File]::ReadAllText("$zip.sha256").Trim()
$stream = [IO.File]::OpenRead($zip)
try {
    $sha = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($checksum -cne "$sha  $name" -or ($ExpectedSha256 -and $sha -ne $ExpectedSha256)) {
        throw 'SHA-256 mismatch. Nothing extracted.'
    }
    $stream.Position = 0
    $archive = [IO.Compression.ZipArchive]::new($stream, [IO.Compression.ZipArchiveMode]::Read)
    try {
        $clients = @($archive.Entries.FullName -cmatch '\Anetwork-[a-f0-9]+\.js\z')
        if ($clients.Count -ne 1) { throw 'Missing or ambiguous network client.' }
        $files = @(& (Join-Path $PSScriptRoot 'backup-web.ps1') -NetworkClient $clients[0])
        if ($archive.Entries.Count -ne $files.Count -or (Compare-Object $files $archive.Entries.FullName -CaseSensitive)) {
            throw 'Archive differs from the public file list.'
        }
        # Only use paths from the trusted manifest. Never join raw ZIP entry names.
        $site = (New-Item -ItemType Directory -Path (Join-Path $stage 'site')).FullName
        foreach ($file in $files) {
            $entry = $archive.GetEntry($file)
            if ($entry.Length -le 0 -or $entry.Length -gt 64MB) { throw "Invalid size for $file" }
            $target = Join-Path $site $file
            [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target))
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $target, $false)
        }
    } finally { $archive.Dispose() }
} finally { $stream.Dispose() }

$html = [IO.File]::ReadAllText((Join-Path $site 'index.html'))
if (!$html.Contains('data-edition="live"') -or !$html.Contains($clients[0])) { throw 'Invalid live build.' }
Write-Output "Verified $sha ($($files.Count) files). Restored to $site"
if (!$Deploy) { return }

$config = Get-Content -LiteralPath (Join-Path $PSScriptRoot '../unicloud/site.json') -Raw | ConvertFrom-Json
if ($config.site -cnotmatch '\Ahttps://(env-[a-z0-9-]+)-static\.normal\.cloudstatic\.cn/\z') {
    throw 'Unexpected hosting address.'
}
$space = $Matches[1]
if ($config.endpoint -cnotmatch "\Ahttps://$space\.dev-hz\.cloudbasefunction\.cn/p99-live-([0-9a-f]+)\z" -or
    $clients[0] -cne "network-$($Matches[1]).js") { throw 'The backup targets a different cloud endpoint.' }
foreach ($client in @($clients[0], 'network.js')) {
    if (![IO.File]::ReadAllText((Join-Path $site $client)).Contains($config.endpoint)) {
        throw 'The backup does not reference the current cloud endpoint.'
    }
}

# Keep the release ZIP and restore metadata outside the two upload directories.
foreach ($batch in 'assets', 'pages') {
    $out = (New-Item -ItemType Directory -Path (Join-Path $stage $batch)).FullName
    foreach ($file in $files) {
        if ($file.EndsWith('.html') -ne ($batch -eq 'pages')) { continue }
        $target = Join-Path $out $file
        [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target))
        [IO.File]::Copy((Join-Path $site $file), $target, $false)
    }
    $argList = @('hosting', 'deploy', '--prj', $project.Name, '--provider', 'alipay',
        '--space', $space, '--source', "project99/$id/$batch", '--storage', 'builtin')
    $result = & $cli.FullName @argList 2>&1
    $code = $LASTEXITCODE
    $log = $result -join [Environment]::NewLine
    if ($code -ne 0 -or $log -match '失败|\berror\b' -or $log -notmatch '成功|\b(ok|success(?:ful(?:ly)?)?)\b') {
        throw "HBuilderX did not confirm $batch deployment. Check the hosting console."
    }
    Write-Output "Uploaded $batch for $Version."
}
