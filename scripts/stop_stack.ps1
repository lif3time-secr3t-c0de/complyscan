$ErrorActionPreference = 'SilentlyContinue'

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$escapedRoot = [regex]::Escape($root)

Write-Host "Stopping local stack processes for: $root"

function Stop-ProcessByIdSafe {
    param([int]$ProcessId, [string]$Label)
    if ($ProcessId -le 0) { return }
    try {
        cmd /c "taskkill /PID $ProcessId /T /F >nul 2>&1" | Out-Null
        Write-Host "Stopped $Label PID $ProcessId"
    } catch {
        # ignore
    }
}

# 1) Stop by known service ports to eliminate stale detached terminals.
foreach ($port in @(3000, 3001, 8000)) {
    $listeners = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    foreach ($conn in $listeners) {
        Stop-ProcessByIdSafe -ProcessId $conn.OwningProcess -Label "port:$port"
    }
}

# 2) Stop remaining project-scoped node/python processes.
$projectTargets = Get-CimInstance Win32_Process |
    Where-Object {
        ($_.Name -eq 'node.exe' -or $_.Name -eq 'python.exe') -and
        $_.CommandLine -and
        $_.CommandLine -match $escapedRoot
    }

foreach ($proc in $projectTargets) {
    Stop-ProcessByIdSafe -ProcessId $proc.ProcessId -Label $proc.Name
}

Write-Host "Done."
