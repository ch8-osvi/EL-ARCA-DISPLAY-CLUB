$ErrorActionPreference = 'Stop'
$supervisor = Join-Path $PSScriptRoot 'bot-supervisor.ps1'
$userId = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -Argument "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$supervisor`"" -WorkingDirectory (Split-Path -Parent $PSScriptRoot)
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $userId
$principal = New-ScheduledTaskPrincipal -UserId $userId -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName 'El Arca WhatsApp' -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Inicia el puente WhatsApp al entrar a Windows y recupera cierres del proceso.' -Force | Out-Null
Start-ScheduledTask -TaskName 'El Arca WhatsApp'
Get-ScheduledTask -TaskName 'El Arca WhatsApp' | Select-Object TaskName, State
