param(
    [Parameter(Mandatory)][string]$CertificateSha256,
    [switch]$DebugPackage
)
$ErrorActionPreference = "Stop"
$digest = $CertificateSha256.Replace(':','').Trim().ToUpperInvariant()
if ($digest -notmatch '^[0-9A-F]{64}$') { throw "Expected a SHA-256 certificate fingerprint" }
$package = 'uk.plexpoint.rivalraiders'
if ($DebugPackage) { $package += '.debug' }
$statement = @{
    relation = @('delegate_permission/common.handle_all_urls','delegate_permission/common.use_as_origin')
    target = @{
        namespace = 'android_app'
        package_name = $package
        sha256_cert_fingerprints = @(($digest -replace '(.{2})(?=.)','$1:'))
    }
}
$dir = Join-Path $PSScriptRoot "build/links/$package/.well-known"
New-Item -ItemType Directory -Force $dir | Out-Null
$path = Join-Path $dir 'assetlinks.json'
[IO.File]::WriteAllText($path,(ConvertTo-Json -InputObject @($statement) -Depth 6),[Text.UTF8Encoding]::new($false))
Write-Output $path
