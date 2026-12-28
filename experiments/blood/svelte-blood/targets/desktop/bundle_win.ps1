param(
    [Parameter(Position = 0)]
    [string]$Out = (Join-Path (Get-Location) "feega/build/win"),
    [string]$WebView2Loader = $env:WEBVIEW2_LOADER
)

$ErrorActionPreference = "Stop"
$Here = Split-Path -Parent $MyInvocation.MyCommand.Path
$Blood = (Resolve-Path (Join-Path $Here "../../..")).Path
$Root = (Resolve-Path (Join-Path $Here "../../../../..")).Path
$Bin = Join-Path $Blood "feega/build/desktop/app.exe"
if (-not (Test-Path $Bin)) {
    $Bin = Join-Path $Blood "feega/build/desktop/app"
}
if (-not (Test-Path $Bin)) {
    throw "missing $Bin; run: node svelte-blood/src/stage.mjs build feega desktop"
}
$Dist = Join-Path $Blood "feega/build/web/dist"
if (-not (Test-Path (Join-Path $Dist "index.html"))) {
    throw "missing $Dist/index.html; run: sh feega/build.sh"
}

New-Item -ItemType Directory -Force -Path $Out | Out-Null
$App = (Resolve-Path $Out).Path
Copy-Item $Bin (Join-Path $App "Blood.exe") -Force
$Resources = Join-Path $App "resources"
New-Item -ItemType Directory -Force -Path $Resources | Out-Null
$WebDir = Join-Path $Resources "web"
if (Test-Path $WebDir) {
    Remove-Item -Recurse -Force $WebDir
}
New-Item -ItemType Directory -Force -Path $WebDir | Out-Null
Copy-Item (Join-Path $Dist "*") $WebDir -Recurse -Force
Copy-Item (Join-Path $Blood "feega/web/serve.mjs") (Join-Path $Resources "serve.mjs") -Force
foreach ($Served in @("redirects.js", "webapp-nav.js")) { Copy-Item (Join-Path $Blood "feega/web/$Served") (Join-Path $Resources $Served) -Force }
$NpxDist = Join-Path $Root "npx/dist"
if (Test-Path $NpxDist) {
    $NpxOut = Join-Path $Resources "npx/dist"
    if (Test-Path $NpxOut) {
        Remove-Item -Recurse -Force $NpxOut
    }
    New-Item -ItemType Directory -Force -Path $NpxOut | Out-Null
    Copy-Item (Join-Path $NpxDist "*") $NpxOut -Recurse -Force
} else {
    Write-Warning "warning: $NpxDist not found; the bundle has no engine"
}
$Icon = Join-Path $Root "desktop/icons/icon.png"
if (Test-Path $Icon) {
    Copy-Item $Icon (Join-Path $Resources "icon.png") -Force
}
$LoaderCandidates = @()
if ($WebView2Loader) {
    $LoaderCandidates += $WebView2Loader
}
$LoaderCandidates += (Join-Path $Here "vendor/x64/WebView2Loader.dll")
$LoaderCandidates += (Join-Path $Blood "feega/build/desktop/vendor/x64/WebView2Loader.dll")
$NuGetRoots = @(
    (Join-Path $Root ".webview2"),
    (Join-Path (Get-Location) ".webview2"),
    (Join-Path $env:USERPROFILE ".nuget/packages/microsoft.web.webview2")
)
foreach ($NuGetRoot in $NuGetRoots) {
    if (-not (Test-Path $NuGetRoot)) {
        continue
    }
    $Found = Get-ChildItem -Path $NuGetRoot -Recurse -Filter "WebView2Loader.dll" -ErrorAction SilentlyContinue |
        Where-Object { $_.FullName -match "\\x64\\WebView2Loader\.dll$" } |
        Sort-Object FullName -Descending |
        Select-Object -First 1
    if ($Found) {
        $LoaderCandidates += $Found.FullName
    }
}
$Loader = $LoaderCandidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if ($Loader) {
    Copy-Item $Loader (Join-Path $App "WebView2Loader.dll") -Force
} else {
    Write-Warning "warning: WebView2Loader.dll not found; pass -WebView2Loader <path>"
}
Write-Output $App
