$ErrorActionPreference = 'Stop'
$workerDirectory = Split-Path -Parent $PSScriptRoot
$pythonWindowless = Join-Path $workerDirectory '.venv\Scripts\pythonw.exe'
$schedulerScript = Join-Path $workerDirectory 'nimbus_scheduler.py'
if (!(Test-Path -LiteralPath $pythonWindowless) -or !(Test-Path -LiteralPath $schedulerScript)) { throw 'Configured worker files are missing.' }
$taskName = 'MITSOEServices-Nimbus-Automatic'
$existing = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($existing -and ($existing.Actions.Execute -ne $pythonWindowless -or $existing.Actions.Arguments -notlike '*nimbus_scheduler.py*')) { throw 'A different task has this name; it was not changed.' }
$currentIdentity = [Security.Principal.WindowsIdentity]::GetCurrent()
$userSid = $currentIdentity.User.Value
$checkNow = Get-Date
$firstCheck = $checkNow.Date.AddMinutes(([math]::Floor($checkNow.TimeOfDay.TotalMinutes / 15) + 1) * 15).ToString('s')
$commandXml = [Security.SecurityElement]::Escape($pythonWindowless)
$argumentsXml = [Security.SecurityElement]::Escape('"' + $schedulerScript + '"')
$directoryXml = [Security.SecurityElement]::Escape($workerDirectory)
$taskXml = @"
<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
 <RegistrationInfo><Description>Check Brian's central Nimbus schedule every 15 minutes. Refresh weekly using locally protected credentials when MIT VPN is available. No Codex or browser required.</Description></RegistrationInfo>
 <Triggers>
  <TimeTrigger><Repetition><Interval>PT15M</Interval><StopAtDurationEnd>false</StopAtDurationEnd></Repetition><StartBoundary>$firstCheck</StartBoundary><Enabled>true</Enabled></TimeTrigger>
  <LogonTrigger><Enabled>true</Enabled><UserId>$userSid</UserId></LogonTrigger>
 </Triggers>
 <Principals><Principal id="Owner"><UserId>$userSid</UserId><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
 <Settings><MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy><DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries><StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><StartWhenAvailable>true</StartWhenAvailable><RunOnlyIfNetworkAvailable>false</RunOnlyIfNetworkAvailable><Enabled>true</Enabled><Hidden>true</Hidden><WakeToRun>false</WakeToRun><ExecutionTimeLimit>PT2H</ExecutionTimeLimit></Settings>
 <Actions Context="Owner"><Exec><Command>$commandXml</Command><Arguments>$argumentsXml</Arguments><WorkingDirectory>$directoryXml</WorkingDirectory></Exec></Actions>
</Task>
"@
Register-ScheduledTask -TaskName $taskName -Xml $taskXml -Force | Select-Object TaskName,State
Start-ScheduledTask -TaskName $taskName
