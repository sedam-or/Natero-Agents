# SPDX-License-Identifier: Apache-2.0
<#
.SYNOPSIS
  Automated Windows 11 QA harness for Natero NSIS installer and portable executable.
.DESCRIPTION
  Runs inside the disposable Natero-Win11-QA VM (zero credentials required):
  1. Verifies SHA-256 digests against SHA256SUMS (normalizes GitHub dot-vs-space asset names and flags mismatches).
  2. Silently installs Natero.Setup.<ver>.exe, verifies registry Uninstall entry, launches app, keeps alive for AliveSeconds.
  3. Captures desktop screenshot, checks Application Event Log errors, stops cleanly, checks orphan processes, and uninstalls.
  4. Launches portable Natero.<ver>.exe, monitors AliveSeconds, captures screenshot, stops cleanly.
  5. Writes structured qa-report.json and copies artifacts to Public Desktop for immediate inspection.
#>
[CmdletBinding()]
param(
  [string]$WorkDir = "C:\NateroQA",
  [string]$Version = "0.3.0",
  [int]$AliveSeconds = 15,
  [int]$PortableStartupTimeoutSec = 45,
  [switch]$SkipUninstall,
  [switch]$SkipPortable
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$OutputDir = Join-Path $WorkDir "results"
$PublicOut = "C:\Users\Public\Desktop\NateroQA-Result"
New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
New-Item -ItemType Directory -Force -Path $PublicOut | Out-Null

$SetupExe = Join-Path $WorkDir "Natero.Setup.$Version.exe"
$PortableExe = Join-Path $WorkDir "Natero.$Version.exe"
$SumsFile = Join-Path $WorkDir "SHA256SUMS"
$StartUtc = (Get-Date).ToUniversalTime()

$Report = [ordered]@{
  schemaVersion = 1
  nateroVersion = $Version
  hostName      = $env:COMPUTERNAME
  osCaption     = (Get-CimInstance Win32_OperatingSystem).Caption
  osVersion     = [System.Environment]::OSVersion.VersionString
  startedAtUtc  = $StartUtc.ToString("o")
  checks        = [ordered]@{}
  warnings      = @()
  errors        = @()
  overallPass   = $false
}

function Save-Screenshot {
  param([string]$FileName)
  try {
    Add-Type -AssemblyName System.Windows.Forms
    Add-Type -AssemblyName System.Drawing
    $bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $bmp = New-Object System.Drawing.Bitmap($bounds.Width, $bounds.Height)
    $gfx = [System.Drawing.Graphics]::FromImage($bmp)
    $gfx.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
    $target = Join-Path $OutputDir $FileName
    $bmp.Save($target, [System.Drawing.Imaging.ImageFormat]::Png)
    $gfx.Dispose()
    $bmp.Dispose()
    return $target
  } catch {
    $Report.warnings += "Screenshot '$FileName' failed: $($_.Exception.Message)"
    return $null
  }
}

function Test-ChecksumEntry {
  param([string]$ExePath, [string]$SumsPath)
  $leaf = Split-Path -Leaf $ExePath
  if (-not (Test-Path $ExePath)) {
    return [ordered]@{ ok = $false; file = $leaf; error = "File missing" }
  }
  if (-not (Test-Path $SumsPath)) {
    return [ordered]@{ ok = $false; file = $leaf; error = "SHA256SUMS missing" }
  }
  $actual = (Get-FileHash -Algorithm SHA256 -Path $ExePath).Hash.ToLowerInvariant()
  $expectedLine = $null
  $filenameMismatch = $false
  foreach ($line in Get-Content -Path $SumsPath) {
    if ($line -match '^([0-9a-fA-F]{64})\s+\*?(.+)$') {
      $hash = $Matches[1].ToLowerInvariant()
      $rawName = $Matches[2].Trim()
      $normalized = $rawName -replace ' ', '.'
      if ($rawName -eq $leaf) {
        $expectedLine = $hash
        break
      } elseif ($normalized -eq $leaf) {
        $expectedLine = $hash
        $filenameMismatch = $true
        break
      }
    }
  }
  if (-not $expectedLine) {
    return [ordered]@{ ok = $false; file = $leaf; actual = $actual; error = "Entry missing from SHA256SUMS" }
  }
  if ($filenameMismatch) {
    $Report.warnings += "SHA256SUMS uses spaces instead of GitHub asset dots for '$leaf' (digest matches? $($actual -eq $expectedLine))."
  }
  return [ordered]@{
    ok                       = ($actual -eq $expectedLine)
    file                     = $leaf
    expected                 = $expectedLine
    actual                   = $actual
    checksumFilenameMismatch = $filenameMismatch
  }
}

function Find-InstalledNatero {
  $candidates = @(
    (Join-Path $env:LOCALAPPDATA "Programs\Natero\Natero.exe"),
    (Join-Path $env:LOCALAPPDATA "Programs\natero\Natero.exe"),
    (Join-Path $env:ProgramFiles "Natero\Natero.exe"),
    (Join-Path ${env:ProgramFiles(x86)} "Natero\Natero.exe")
  )
  foreach ($c in $candidates) {
    if ($c -and (Test-Path $c)) { return $c }
  }
  return $null
}

function Get-NateroUninstallEntry {
  $roots = @(
    "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*",
    "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*",
    "HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*"
  )
  foreach ($r in $roots) {
    $hit = Get-ItemProperty -Path $r -ErrorAction SilentlyContinue |
      Where-Object { $_.PSObject.Properties["DisplayName"] -and $_.DisplayName -match "^Natero(\s|$)" } |
      Select-Object -First 1
    if ($hit) { return $hit }
  }
  return $null
}

function Invoke-ProcessStabilityCheck {
  param([string]$Label, [string]$ExePath, [int]$WaitSec, [string]$ShotName, [int]$StartupTimeoutSec = 20)
  $res = [ordered]@{ ok = $false; exe = $ExePath; startupSeconds = 0; aliveSeconds = 0; pids = @(); memoryMB = 0; screenshot = $null; orphanCount = 0; crashEvents = 0; authenticode = $null }
  if (-not (Test-Path $ExePath)) {
    $res.error = "Executable not found"
    return $res
  }
  try {
    $sig = Get-AuthenticodeSignature -FilePath $ExePath -ErrorAction SilentlyContinue
    if ($sig) {
      $res.authenticode = [string]$sig.Status
    }
  } catch {
    $Report.warnings += "$Label Authenticode query failed: $($_.Exception.Message)"
  }
  $checkStart = Get-Date
  $proc = Start-Process -FilePath $ExePath -PassThru
  # Measure startup / NSIS portable self-extraction time separately from alive countdown.
  $spawnDeadline = (Get-Date).AddSeconds($StartupTimeoutSec)
  $running = @()
  while ((Get-Date) -lt $spawnDeadline) {
    $running = @(Get-Process -Name "Natero" -ErrorAction SilentlyContinue)
    if ($running.Count -gt 0) { break }
    Start-Sleep -Seconds 1
  }
  $res.startupSeconds = [math]::Round(((Get-Date) - $checkStart).TotalSeconds, 1)
  if ($running.Count -gt 0) {
    $Report.warnings = @($Report.warnings)
  } else {
    $res.error = "Natero process did not appear within ${StartupTimeoutSec}s startup poll"
  }
  $alive = 0
  $shotAt = [math]::Min(9, $WaitSec)
  $shotTaken = $false
  if ($running.Count -gt 0) {
    for ($i = 3; $i -le $WaitSec; $i += 3) {
      Start-Sleep -Seconds 3
      $running = @(Get-Process -Name "Natero" -ErrorAction SilentlyContinue)
      if ($running.Count -eq 0) {
        $res.error = "Natero exited prematurely before ${i}s"
        break
      }
      $alive = $i
      $res.pids = @($running | Select-Object -ExpandProperty Id)
      $res.memoryMB = [math]::Round((($running | Measure-Object WorkingSet64 -Sum).Sum / 1MB), 1)
      if (-not $shotTaken -and $i -ge $shotAt) {
        $res.screenshot = Save-Screenshot -FileName $ShotName
        $shotTaken = $true
      }
    }
  }
  $res.aliveSeconds = $alive

  # Graceful stop, then force-clean leftover test processes
  Get-Process -Name "Natero" -ErrorAction SilentlyContinue | ForEach-Object {
    try { [void]$_.CloseMainWindow() } catch {}
  }
  Start-Sleep -Seconds 3
  $stillRunning = @(Get-Process -Name "Natero" -ErrorAction SilentlyContinue)
  if ($stillRunning.Count -gt 0) {
    $Report.warnings += "$Label had $($stillRunning.Count) process(es) alive 3s after CloseMainWindow; force-stopping."
    $stillRunning | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 1
  }
  $res.orphanCount = @(Get-Process -Name "Natero" -ErrorAction SilentlyContinue).Count

  $events = @(Get-WinEvent -FilterHashtable @{
      LogName   = "Application"
      Id        = 1000, 1001, 1026
      StartTime = $checkStart
    } -ErrorAction SilentlyContinue | Where-Object { $_.Message -match "Natero" })
  $res.crashEvents = $events.Count
  if ($events.Count -gt 0) {
    $res.crashSamples = @($events | Select-Object -First 3 -ExpandProperty Message)
  }

  $res.ok = ($alive -ge $WaitSec -and $res.orphanCount -eq 0 -and $res.crashEvents -eq 0 -and -not $res.Contains("error"))
  return $res
}

try {
  # 0. Guest RTC sanity check (warns if offline VM drifted e.g. 2070)
  $nowYear = (Get-Date).Year
  if ($nowYear -lt 2024 -or $nowYear -gt 2030) {
    $Report.warnings += "Guest clock year ($nowYear) is outside expected range [2024..2030]; verify VMX RTC/NTP."
  }

  # 1. Checksum verification
  $setupHash = Test-ChecksumEntry -ExePath $SetupExe -SumsPath $SumsFile
  $portableHash = Test-ChecksumEntry -ExePath $PortableExe -SumsPath $SumsFile
  $Report.checks.checksumSetup = $setupHash
  $Report.checks.checksumPortable = $portableHash
  if (-not $setupHash.ok) { throw "Setup EXE SHA-256 verification failed" }

  # 2. Silent install via NSIS (/S)
  $installProc = Start-Process -FilePath $SetupExe -ArgumentList "/S" -Wait -PassThru
  Start-Sleep -Seconds 2
  $installedExe = Find-InstalledNatero
  $uninstallReg = Get-NateroUninstallEntry
  $Report.checks.nsisInstall = [ordered]@{
    ok               = ($installProc.ExitCode -eq 0 -and [bool]$installedExe -and [bool]$uninstallReg)
    exitCode         = $installProc.ExitCode
    installedExe     = $installedExe
    displayName      = if ($uninstallReg) { $uninstallReg.DisplayName } else { $null }
    displayVersion   = if ($uninstallReg) { $uninstallReg.DisplayVersion } else { $null }
    uninstallCommand = if ($uninstallReg) { $uninstallReg.UninstallString } else { $null }
  }

  # 3. Launch installed Natero.exe & verify stability
  if ($installedExe) {
    $Report.checks.installedStability = Invoke-ProcessStabilityCheck -Label "Installed" -ExePath $installedExe -WaitSec $AliveSeconds -ShotName "installed-natero.png"
  }

  # 4. Uninstall verification
  if (-not $SkipUninstall -and $uninstallReg -and $uninstallReg.UninstallString) {
    $uStr = $uninstallReg.UninstallString.Trim()
    $uExe = ($uStr -replace '^"([^"]+)".*$', '$1')
    if (Test-Path $uExe) {
      $uProc = Start-Process -FilePath $uExe -ArgumentList "/S" -Wait -PassThru
      Start-Sleep -Seconds 2
      $stillThere = [bool](Find-InstalledNatero)
      $Report.checks.uninstall = [ordered]@{
        ok             = ($uProc.ExitCode -eq 0 -and -not $stillThere)
        exitCode       = $uProc.ExitCode
        binaryRemoved  = (-not $stillThere)
      }
    } else {
      $Report.checks.uninstall = [ordered]@{ ok = $false; error = "Uninstaller binary missing: $uExe" }
    }
  }

  # 5. Portable EXE stability check (allow configurable extraction window on slow VM disks)
  if (-not $SkipPortable -and $portableHash.ok) {
    $Report.checks.portableStability = Invoke-ProcessStabilityCheck -Label "Portable" -ExePath $PortableExe -WaitSec $AliveSeconds -ShotName "portable-natero.png" -StartupTimeoutSec $PortableStartupTimeoutSec
  }

  $allOk = $true
  foreach ($val in $Report.checks.Values) {
    if ($val.ok -ne $true) { $allOk = $false }
  }
  $Report.overallPass = $allOk
} catch {
  $Report.errors += $_.Exception.Message
  $Report.overallPass = $false
} finally {
  $Report.finishedAtUtc = (Get-Date).ToUniversalTime().ToString("o")
  $reportPath = Join-Path $OutputDir "qa-report.json"
  $Report | ConvertTo-Json -Depth 6 | Set-Content -Path $reportPath -Encoding UTF8
  Copy-Item -Path (Join-Path $OutputDir "*") -Destination $PublicOut -Force -ErrorAction SilentlyContinue
}

if ($Report.overallPass) {
  Write-Host "NATERO_WIN_QA_PASS ($reportPath)"
  exit 0
} else {
  Write-Host "NATERO_WIN_QA_FAIL ($reportPath)"
  exit 1
}
