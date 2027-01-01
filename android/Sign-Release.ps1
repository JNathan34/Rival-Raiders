param([switch]$Initialize)
$ErrorActionPreference = 'Stop'
$vault = Join-Path $env:LOCALAPPDATA 'RivalRaiders\Signing'
$key = Join-Path $vault 'release.p12'
$secret = Join-Path $vault 'password.dpapi'
if ($Initialize) {
    if (Test-Path -LiteralPath $vault) { throw 'Signing directory already exists. Refusing to replace any key.' }
    New-Item -ItemType Directory -Path $vault | Out-Null
    $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    icacls.exe $vault /inheritance:r /grant:r "*${sid}:(OI)(CI)F" | Out-Null
    if ($LASTEXITCODE) { throw 'Cannot restrict signing directory' }
    $bytes = New-Object byte[] 36
    [Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
    ConvertTo-SecureString ([Convert]::ToBase64String($bytes)) -AsPlainText -Force |
        ConvertFrom-SecureString | Set-Content -LiteralPath $secret
}
if (!(Test-Path -LiteralPath $secret)) { throw 'Restore the original signing backup before building.' }
try {
    $secure = Get-Content -LiteralPath $secret | ConvertTo-SecureString
    $env:RR_SIGNING_PASSWORD = [Net.NetworkCredential]::new('', $secure).Password
    if ($Initialize) {
        & "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -keystore $key -storetype PKCS12 -alias raiders -keyalg RSA -keysize 3072 -validity 12000 -dname 'CN=Rival Raiders, O=PlexPoint' -storepass:env RR_SIGNING_PASSWORD
        if ($LASTEXITCODE) { throw 'Key generation failed' }
        return
    }
    $inputApk = Join-Path $PSScriptRoot 'build\outputs\apk\release\RivalRaiders-release-unsigned.apk'
    $outputApk = Join-Path $PSScriptRoot 'build\outputs\apk\release\RivalRaiders-release.apk'
    $signer = Join-Path $env:ANDROID_HOME 'build-tools\36.0.0\apksigner.bat'
    & $signer sign --ks $key --ks-key-alias raiders --ks-pass env:RR_SIGNING_PASSWORD --out $outputApk $inputApk
    if ($LASTEXITCODE) { throw 'Signing failed' }
} finally {
    Remove-Item Env:RR_SIGNING_PASSWORD -ErrorAction SilentlyContinue
}
& $signer verify --verbose --print-certs $outputApk
if ($LASTEXITCODE) { throw 'Signature verification failed' }
