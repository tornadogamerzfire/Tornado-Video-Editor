[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$ApkDirectory,
    [string]$Version = '0.1.0',
    [int]$VersionCode = 1,
    [string]$ApplicationId = 'com.tornado.videoeditor'
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path -LiteralPath $ApkDirectory -PathType Container)) {
    throw "APK directory not found: $ApkDirectory"
}

$dir = (Resolve-Path -LiteralPath $ApkDirectory).Path
$apks = @(Get-ChildItem -LiteralPath $dir -Filter '*.apk' -File | Sort-Object Name)
if ($apks.Count -eq 0) {
    throw "No APK files found in $dir"
}

$artifacts = New-Object System.Collections.Generic.List[string]
$checksumLines = New-Object System.Collections.Generic.List[string]

foreach ($apk in $apks) {
    $hash = (Get-FileHash -LiteralPath $apk.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    $artifacts.Add($apk.Name)
    $checksumLines.Add(('{0}  {1}  ({2} bytes)' -f $hash, $apk.Name, $apk.Length))
}

$releaseApks = @($apks | Where-Object { $_.Name -like '*release*.apk' })
$releaseSigned = $false
if ($releaseApks.Count -gt 0 -and -not ($releaseApks | Where-Object { $_.Name -match 'unsigned' })) {
    $releaseSigned = $true
}

if ($releaseSigned) {
    $note = 'Release APK is signed. Verify the signing certificate before distribution.'
} else {
    $note = 'Release APK is unsigned. Debug APK is for emulator/device testing only.'
}

$versionInfo = [ordered]@{
    productName   = 'Tornado Video Editor'
    platform      = 'android'
    applicationId = $ApplicationId
    version       = $Version
    versionCode   = $VersionCode
    builtAt       = (Get-Date).ToUniversalTime().ToString('o')
    artifacts     = $artifacts.ToArray()
    signed        = $releaseSigned
    note          = $note
}

$json = $versionInfo | ConvertTo-Json -Depth 4
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText((Join-Path $dir 'version.json'), $json + [Environment]::NewLine, $utf8NoBom)
[System.IO.File]::WriteAllText((Join-Path $dir 'SHA256.txt'), ($checksumLines -join [Environment]::NewLine) + [Environment]::NewLine, $utf8NoBom)

Write-Host "Wrote $dir\version.json"
Write-Host "Wrote $dir\SHA256.txt"
foreach ($line in $checksumLines) {
    Write-Host "  $line"
}
