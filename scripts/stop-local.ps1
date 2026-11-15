<#
    停止本地开发服务。

        powershell -ExecutionPolicy Bypass -File scripts/stop-local.ps1
#>
$ErrorActionPreference = 'SilentlyContinue'

$targets = @(
    @{ Port = 3000; Name = '前端 (next dev)' },
    @{ Port = 8000; Name = '后端 (uvicorn)' }
)

foreach ($target in $targets) {
    $connections = Get-NetTCPConnection -LocalPort $target.Port -State Listen
    if (-not $connections) {
        Write-Host "$($target.Name) 未在运行。"
        continue
    }

    $pids = $connections | Select-Object -ExpandProperty OwningProcess -Unique
    foreach ($pidValue in $pids) {
        $proc = Get-Process -Id $pidValue
        Write-Host "停止 $($target.Name) (pid $pidValue)…"
        Stop-Process -Id $pidValue -Force
    }
}

# 顺带清掉 next dev 的父级 npm 进程
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object {
    $_.CommandLine -like '*next*dev*'
} | ForEach-Object {
    Write-Host "停止 next dev 父进程 (pid $($_.ProcessId))…"
    Stop-Process -Id $_.ProcessId -Force
}

Start-Sleep -Seconds 1
Write-Host '已停止。'
