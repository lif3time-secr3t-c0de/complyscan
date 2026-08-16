param(
    [switch]$SkipDocker,
    [switch]$SkipFrontend
)

$ErrorActionPreference = 'Stop'

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$backendPath = Join-Path $root 'apps\backend'
$webPath = Join-Path $root 'apps\web'
$aiPath = Join-Path $root 'ai'
$aiPython = Join-Path $aiPath '.venv\Scripts\python.exe'
$logDir = Join-Path $root 'logs'

if (-not (Test-Path $logDir)) {
    New-Item -ItemType Directory -Path $logDir -Force | Out-Null
}

Write-Host "Root: $root"

function Test-PortListening {
    param([int]$Port)
    $listener = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    return $null -ne $listener
}

function Test-ServiceRunning {
    param([string]$ServiceName, [int]$Port)
    if (Test-PortListening -Port $Port) {
        Write-Host "$ServiceName already running on port $Port."
        return $true
    }
    return $false
}

function Test-PostgresRunning {
    $pgPort = 5432
    if (-not (Test-PortListening -Port $pgPort)) {
        Write-Host "PostgreSQL not running on port $pgPort."
        Write-Host "Please install PostgreSQL and start it, or run: choco install postgresql"
        return $false
    }
    Write-Host "PostgreSQL running on port $pgPort."
    
    # Try to connect with common passwords
    $passwords = @('postgres', '', 'password', 'root')
    $connected = $false
    foreach ($pwd in $passwords) {
        $env:PGPASSWORD = $pwd
        $result = & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h localhost -p 5432 -c "SELECT 1;" 2>&1 | Out-String
        if ($result -match "1 row" -or $result -match "1" -and $result -notmatch "failed") {
            $env:PGPASSWORD = $pwd
            Write-Host "PostgreSQL connected with password: $pwd"
            $connected = $true
            break
        }
    }
    
    if (-not $connected) {
        Write-Host "Warning: Could not connect to PostgreSQL with default passwords."
        Write-Host "You may need to configure the password or set DATABASE_URL in .env"
    }
    
    return $true
}

function Test-RedisRunning {
    $redisPort = 6379
    if (-not (Test-PortListening -Port $redisPort)) {
        Write-Host "Redis not running on port $redisPort."
        Write-Host "Please install Redis and start it, or run: choco install redis-64"
        return $false
    }
    Write-Host "Redis running on port $redisPort."
    return $true
}

function Test-WorkerRunning {
    $worker = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
        Where-Object {
            $_.Name -eq 'node.exe' -and
            $_.CommandLine -and
            $_.CommandLine -match [regex]::Escape($backendPath) -and
            $_.CommandLine -match 'scan\.worker\.ts'
        } |
        Select-Object -First 1

    return $null -ne $worker
}

function Get-BackendEnvValue {
    param([string]$Key)

    $envPath = Join-Path $backendPath '.env'
    if (-not (Test-Path $envPath)) { return $null }

    $line = Select-String -Path $envPath -Pattern "^$Key=(.*)$" -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $line) { return $null }
    return $line.Matches[0].Groups[1].Value.Trim()
}

function Start-LoggedProcess {
    param(
        [string]$FilePath,
        [string[]]$Arguments,
        [string]$WorkingDirectory,
        [string]$LogPrefix
    )

    $stdoutPath = Join-Path $logDir "$LogPrefix.out.log"
    $stderrPath = Join-Path $logDir "$LogPrefix.err.log"

    if (Test-Path $stdoutPath) { Remove-Item $stdoutPath -Force -ErrorAction SilentlyContinue }
    if (Test-Path $stderrPath) { Remove-Item $stderrPath -Force -ErrorAction SilentlyContinue }

    Start-Process -FilePath $FilePath `
        -ArgumentList $Arguments `
        -WorkingDirectory $WorkingDirectory `
        -RedirectStandardOutput $stdoutPath `
        -RedirectStandardError $stderrPath | Out-Null

    Write-Host "Started $LogPrefix (logs: $stdoutPath)"
}

if (-not $SkipDocker) {
    Write-Host "Checking local PostgreSQL and Redis services..."
    
    if (-not (Test-PostgresRunning)) {
        throw "PostgreSQL is not running. Please start PostgreSQL first."
    }
    
    if (-not (Test-RedisRunning)) {
        throw "Redis is not running. Please start Redis first."
    }
}

if (-not (Test-Path $aiPython)) {
    throw "AI virtual environment not found at $aiPython"
}

if (Test-PortListening -Port 8000) {
    Write-Host "AI service already running on port 8000. Skipping start."
} else {
    Write-Host "Starting AI service..."
    Start-LoggedProcess -FilePath $aiPython -Arguments @('api_server.py') -WorkingDirectory $aiPath -LogPrefix 'ai'
}

Start-Sleep -Seconds 2

if (Test-PortListening -Port 3001) {
    Write-Host "Backend already running on port 3001. Skipping start."
} else {
    Write-Host "Starting backend API..."
    Push-Location $backendPath
    npm run queue:unstick | Out-Host
    Pop-Location

    Start-LoggedProcess `
        -FilePath 'cmd.exe' `
        -Arguments @('/c', 'set INLINE_SCAN_WORKER=false && npm run dev') `
        -WorkingDirectory $backendPath `
        -LogPrefix 'backend'

    $backendDeadline = (Get-Date).AddSeconds(30)
    while ((Get-Date) -lt $backendDeadline) {
        if (Test-PortListening -Port 3001) {
            break
        }
        Start-Sleep -Milliseconds 500
    }

    if (-not (Test-PortListening -Port 3001)) {
        Write-Warning "Backend did not open port 3001 within 30s."
    }
}

$useBullQueueRaw = Get-BackendEnvValue -Key 'USE_BULL_QUEUE'
if (-not $useBullQueueRaw) {
    $useBullQueueRaw = $env:USE_BULL_QUEUE
}
if (-not $useBullQueueRaw) {
    $useBullQueueRaw = 'false'
}
$useBullQueue = ($useBullQueueRaw.ToLower() -eq 'true')

if ($useBullQueue) {
    if (Test-WorkerRunning) {
        Write-Host "Worker already running. Skipping worker start."
    } else {
        Write-Host "Starting worker..."
        Start-LoggedProcess -FilePath 'npm.cmd' -Arguments @('run', 'dev:worker') -WorkingDirectory $backendPath -LogPrefix 'worker'
    }
} else {
    Write-Host "USE_BULL_QUEUE=false, skipping worker process start."
}

if (-not $SkipFrontend) {
    if (Test-PortListening -Port 3000) {
        Write-Host "Frontend already running on port 3000. Skipping start."
    } else {
        Start-Sleep -Seconds 2
        Write-Host "Starting frontend..."
        Start-LoggedProcess -FilePath 'npm.cmd' -Arguments @('run', 'dev') -WorkingDirectory $webPath -LogPrefix 'frontend'
    }
}

Write-Host ""
Write-Host "Stack start initiated."
Write-Host "Frontend: http://localhost:3000"
Write-Host "Backend:  http://localhost:3001/health"
Write-Host "AI:       http://localhost:8000/health"
Write-Host "Logs:     $logDir"
