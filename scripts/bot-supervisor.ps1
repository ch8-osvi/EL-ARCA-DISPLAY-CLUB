$ErrorActionPreference = 'Stop'
$PSDefaultParameterValues['Out-File:Encoding'] = 'utf8'
$projectRoot = Split-Path -Parent $PSScriptRoot
$bridgeRoot = Join-Path $projectRoot 'whatsapp-bridge'
$nodePath = (Get-Command node.exe -ErrorAction Stop).Source
$mutex = New-Object System.Threading.Mutex($false, 'Local\ElArcaWhatsAppSupervisor')
if (-not $mutex.WaitOne(0)) { exit 0 }
try {
    while ($true) {
        # A manually started bridge must finish before the supervisor takes over.
        $listener = New-Object System.Net.Sockets.TcpClient
        try {
            $listener.Connect('127.0.0.1', 7860)
            $alreadyRunning = $true
        } catch { $alreadyRunning = $false }
        finally { $listener.Dispose() }
        if ($alreadyRunning) { Start-Sleep -Seconds 15; continue }
        $log = Join-Path $bridgeRoot 'supervisor.local.log'
        if ((Test-Path $log) -and (Get-Item $log).Length -gt 10MB) {
            Move-Item -LiteralPath $log -Destination "$log.previous" -Force
        }
        Add-Content -LiteralPath $log -Value "$(Get-Date -Format o) Iniciando puente"
        Push-Location $bridgeRoot
        try {
            # Native stderr warnings must not interrupt waiting for the child.
            $ErrorActionPreference = 'Continue'
            & $nodePath (Join-Path $bridgeRoot 'server.js') >> $log 2>&1
            $ErrorActionPreference = 'Stop'
            Add-Content -LiteralPath $log -Value "$(Get-Date -Format o) Puente cerrado: $LASTEXITCODE; reintento en 15 segundos"
        } catch {
            Add-Content -LiteralPath $log -Value "$(Get-Date -Format o) Fallo del proceso; reintento en 15 segundos"
        } finally { $ErrorActionPreference = 'Stop'; Pop-Location }
        Start-Sleep -Seconds 15
    }
} finally {
    $mutex.ReleaseMutex()
    $mutex.Dispose()
}
