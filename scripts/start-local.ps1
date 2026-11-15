<#
    本地一键启动（Windows / PowerShell）

        powershell -ExecutionPolicy Bypass -File scripts/start-local.ps1

    会：
      1. 检查 Node / Python 与依赖是否就绪
      2. 按需生成 backend/.env（开发用 SQLite + 随机 SECRET_KEY）
      3. 初始化数据库（表不存在时才建）
      4. 拉起后端（8000）与前端（3000），已占用端口则跳过
      5. 等待健康检查通过并打印访问地址

    端口被占用 / 进程被杀是这台机器内存紧张导致的常见现象，
    直接重跑本脚本即可。
#>
param(
    [switch]$SkipBackend,
    [switch]$SkipFrontend,
    [switch]$SkipDbInit
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$BackendDir = Join-Path $Root 'backend'
$VenvPython = Join-Path $BackendDir '.venv\Scripts\python.exe'
$EnvFile = Join-Path $BackendDir '.env'

function Test-Port {
    param([int]$Port)
    return $null -ne (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}

function Write-Step {
    param([string]$Text)
    Write-Host "==> $Text" -ForegroundColor Cyan
}

Write-Host ""
Write-Host "  编程冒险岛 · 本地启动" -ForegroundColor Green
Write-Host "  -----------------------------------------" -ForegroundColor DarkGray
Write-Host ""

# ---------- 前置检查 ----------
if (-not $SkipFrontend) {
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        throw "找不到 node，请先安装 Node.js 20+。"
    }
    if (-not (Test-Path (Join-Path $Root 'node_modules'))) {
        Write-Step "安装前端依赖 (npm install)…"
        Push-Location $Root
        try { npm install } finally { Pop-Location }
    }
}

if (-not $SkipBackend) {
    if (-not (Test-Path $VenvPython)) {
        Write-Step "创建 Python 虚拟环境…"
        Push-Location $BackendDir
        try {
            python -m venv .venv
            & $VenvPython -m pip install --upgrade pip -q
            & $VenvPython -m pip install -r requirements.txt
        } finally { Pop-Location }
    }
}

# ---------- backend/.env ----------
if (-not $SkipBackend -and -not (Test-Path $EnvFile)) {
    Write-Step "生成 backend/.env…"
    $secret = & $VenvPython -c "import secrets; print(secrets.token_urlsafe(48))"
    $envBody = @"
ENVIRONMENT=development
DEBUG=true
SECRET_KEY=$secret
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=1440
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000,http://localhost:3003,http://127.0.0.1:3003
DATABASE_URL=sqlite:///./code_adventure.db
REDIS_URL=redis://127.0.0.1:6379/0
DEEPSEEK_API_KEY=
DEEPSEEK_API_URL=https://api.deepseek.com/v1/chat/completions
DEEPSEEK_MODEL=deepseek-chat
INTERNAL_REWARD_TOKEN=
TYPING_DATA_DIR=
TYPING_EXTERNAL_WORD_AUDIO_FALLBACK=false
"@
    Set-Content -LiteralPath $EnvFile -Value $envBody -Encoding UTF8
}

# ---------- 数据库 ----------
if (-not $SkipBackend -and -not $SkipDbInit) {
    $dbPath = Join-Path $BackendDir 'code_adventure.db'
    if (-not (Test-Path $dbPath)) {
        Write-Step "初始化数据库…"
        Push-Location $BackendDir
        try {
            $env:PYTHONIOENCODING = 'utf-8'
            & $VenvPython init_db_quick.py | Out-Null
        } finally { Pop-Location }
    }
}

# ---------- 启动 ----------
if (-not $SkipBackend) {
    if (Test-Port 8000) {
        Write-Host "后端已在 8000 端口运行，跳过。" -ForegroundColor Yellow
    } else {
        Write-Step "启动后端 (uvicorn :8000)…"
        Start-Process -FilePath $VenvPython `
            -ArgumentList '-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000' `
            -WorkingDirectory $BackendDir -WindowStyle Hidden `
            -RedirectStandardOutput (Join-Path $BackendDir 'uvicorn.log') `
            -RedirectStandardError (Join-Path $BackendDir 'uvicorn.err')
    }
}

if (-not $SkipFrontend) {
    if (Test-Port 3000) {
        Write-Host "前端已在 3000 端口运行，跳过。" -ForegroundColor Yellow
    } else {
        Write-Step "启动前端 (next dev :3000)…"
        Start-Process -FilePath 'npm.cmd' `
            -ArgumentList 'run', 'dev' `
            -WorkingDirectory $Root -WindowStyle Hidden `
            -RedirectStandardOutput (Join-Path $Root 'dev-frontend.log') `
            -RedirectStandardError (Join-Path $Root 'dev-frontend.err')
    }
}

# ---------- 等待就绪 ----------
if (-not $SkipBackend) {
    Write-Step "等待后端就绪…"
    $ready = $false
    for ($i = 0; $i -lt 40; $i++) {
        Start-Sleep -Seconds 1
        try {
            $resp = Invoke-WebRequest -Uri 'http://127.0.0.1:8000/health' -UseBasicParsing -TimeoutSec 3
            if ($resp.StatusCode -eq 200) { $ready = $true; break }
        } catch { }
    }
    if ($ready) { Write-Host "  后端就绪 http://localhost:8000" -ForegroundColor Green }
    else { Write-Host "  后端未就绪，请看 backend/uvicorn.err" -ForegroundColor Red }
}

if (-not $SkipFrontend) {
    Write-Step "等待前端就绪…"
    $ready = $false
    for ($i = 0; $i -lt 90; $i++) {
        Start-Sleep -Seconds 1
        try {
            $resp = Invoke-WebRequest -Uri 'http://localhost:3000/' -UseBasicParsing -TimeoutSec 5
            if ($resp.StatusCode -eq 200) { $ready = $true; break }
        } catch { }
    }
    if ($ready) { Write-Host "  前端就绪 http://localhost:3000" -ForegroundColor Green }
    else { Write-Host "  前端未就绪，请看 dev-frontend.err" -ForegroundColor Red }
}

$os = Get-CimInstance Win32_OperatingSystem
$freeMb = [math]::Round($os.FreePhysicalMemory / 1KB)

Write-Host ""
Write-Host "  -----------------------------------------" -ForegroundColor DarkGray
Write-Host "  游戏首页   http://localhost:3000" -ForegroundColor Green
Write-Host "  宠物 3D    http://localhost:3000/pet-3d" -ForegroundColor Green
Write-Host "  API 文档   http://localhost:8000/docs" -ForegroundColor Green
Write-Host "  测试账号   senlin8dog / 123456" -ForegroundColor Green
Write-Host "  可用内存   $freeMb MB" -ForegroundColor $(if ($freeMb -lt 800) { 'Yellow' } else { 'Gray' })
if ($freeMb -lt 800) {
    Write-Host "  ⚠ 内存偏紧，关掉一些程序后再开浏览器，否则服务可能被系统杀掉。" -ForegroundColor Yellow
}
Write-Host ""
