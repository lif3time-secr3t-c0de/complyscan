$ErrorActionPreference = 'Continue'

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$backendPath = Join-Path $root 'apps\backend'
$backendEnvPath = Join-Path $backendPath '.env'

function Get-BackendEnvValue {
    param([string]$Key)
    if (-not (Test-Path $backendEnvPath)) { return $null }
    $line = Select-String -Path $backendEnvPath -Pattern "^$Key=(.*)$" -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $line) { return $null }
    return $line.Matches[0].Groups[1].Value.Trim()
}

Write-Host "=== PHOXSEE STACK DOCTOR ==="

Write-Host "`n[1/5] Port listeners"
Get-NetTCPConnection -LocalPort 3000,3001,8000,6379,5432 -State Listen -ErrorAction SilentlyContinue |
    Select-Object LocalAddress, LocalPort, OwningProcess |
    Sort-Object LocalPort |
    Format-Table -AutoSize

$worker = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
    Where-Object {
        $_.Name -eq 'node.exe' -and
        $_.CommandLine -and
        $_.CommandLine -match 'apps\\backend' -and
        $_.CommandLine -match 'scan\.worker\.ts'
    } |
    Select-Object -First 1

$useBullQueueRaw = Get-BackendEnvValue -Key 'USE_BULL_QUEUE'
if (-not $useBullQueueRaw) {
    $useBullQueueRaw = 'false'
}
$useBullQueue = ($useBullQueueRaw.ToLower() -eq 'true')

if ($worker) {
    Write-Host "Worker process: running (PID $($worker.ProcessId))"
} elseif ($useBullQueue) {
    Write-Host "Worker process: NOT RUNNING (required because USE_BULL_QUEUE=true)"
} else {
    Write-Host "Worker process: not required (USE_BULL_QUEUE=false)"
}

Write-Host "`n[2/5] Backend queue doctor"
$queueDoctorOut = Join-Path $env:TEMP 'phoxsee_queue_doctor.out.log'
$queueDoctorErr = Join-Path $env:TEMP 'phoxsee_queue_doctor.err.log'
if (Test-Path $queueDoctorOut) { Remove-Item $queueDoctorOut -Force -ErrorAction SilentlyContinue }
if (Test-Path $queueDoctorErr) { Remove-Item $queueDoctorErr -Force -ErrorAction SilentlyContinue }

$queueDoctorProc = Start-Process -FilePath 'npm.cmd' `
    -ArgumentList @('run', 'queue:doctor') `
    -WorkingDirectory $backendPath `
    -RedirectStandardOutput $queueDoctorOut `
    -RedirectStandardError $queueDoctorErr `
    -PassThru

if (-not $queueDoctorProc.WaitForExit(30000)) {
    Write-Host "queue:doctor timed out after 30s. Terminating..."
    try { Stop-Process -Id $queueDoctorProc.Id -Force } catch {}
}

if (Test-Path $queueDoctorOut) {
    Get-Content $queueDoctorOut | Out-Host
}

if (Test-Path $queueDoctorErr) {
    $queueErr = Get-Content $queueDoctorErr
    if ($queueErr) {
        Write-Host "queue:doctor stderr:"
        $queueErr | Out-Host
    }
}

Write-Host "`n[3/5] Backend health"
try {
    $backendHealth = Invoke-RestMethod -Method Get -Uri 'http://localhost:3001/health'
    $backendHealth | ConvertTo-Json -Depth 10
} catch {
    Write-Host "Backend health check failed: $($_.Exception.Message)"
}

Write-Host "`n[4/5] AI health"
try {
    $aiHealth = Invoke-RestMethod -Method Get -Uri 'http://localhost:8000/health'
    $aiHealth | ConvertTo-Json -Depth 10
} catch {
    Write-Host "AI health check failed: $($_.Exception.Message)"
}

Write-Host "`n[5/5] Frontend check"
try {
    $webResp = Invoke-WebRequest -UseBasicParsing -Method Get -Uri 'http://localhost:3000' -TimeoutSec 15
    Write-Host "Frontend HTTP status: $($webResp.StatusCode)"
} catch {
    Write-Host "Frontend check failed: $($_.Exception.Message)"
}

Write-Host "`nDoctor run complete."
