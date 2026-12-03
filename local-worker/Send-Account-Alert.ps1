param([ValidateSet('send','check')][string]$Action='send')
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=New-Object System.Text.UTF8Encoding($false)
try {
 $inputData=[Console]::In.ReadToEnd() | ConvertFrom-Json
 $alertId=[string]$inputData.id
 if($alertId -notmatch '^[a-f0-9]{64}$'){throw 'Invalid alert identifier.'}
 $recipient='oconaill@mit.edu'
 $link=if($inputData.test -eq $true){'https://mitsoeservices.netlify.app/reports?view=all&changes=1'}else{'https://mitsoeservices.netlify.app/reports?view=all&changes='+$alertId}
 $target='/reports?view=all&changes='+$(if($inputData.test -eq $true){'1'}else{$alertId})
 $loginLink='https://mitsoeservices.netlify.app/.netlify/functions/auth-login?returnTo='+[Uri]::EscapeDataString($target)
 $safeLoginLink=[System.Net.WebUtility]::HtmlEncode($loginLink)
 $subject=if($inputData.test -eq $true){'Test: SoE weekly account-change alerts'}else{'SoE account changes need your review'}
 $body=if($inputData.test -eq $true){"This is a test of your weekly account-change email alerts.`r`n`r`nOpen the protected report:`r`n$link`r`n`r`nFuture alerts will link to the saved details when a refresh detects a change that meets your thresholds."}else{"Large changes were detected after an account refresh.`r`n`r`nReview the protected details:`r`n$link`r`n`r`nMIT sign-in and the appropriate access are required."}
 $outlook=New-Object -ComObject Outlook.Application
 $sender=@($outlook.Session.Accounts | Where-Object {$_.SmtpAddress -ieq $recipient})
 if($sender.Count -ne 1){throw 'The configured MIT Outlook account is unavailable.'}
 $store=$sender[0].DeliveryStore
 if(!$store){throw 'The MIT mailbox store is unavailable.'}
 $marker='MITSOE-account-alert:'+ $alertId
 foreach($folderId in @(5,4)){
  $found=$store.GetDefaultFolder($folderId).Items.Find("[BillingInformation] = '$marker'")
  if($found){@{queued=$true;location=if($folderId -eq 5){'sent'}else{'outbox'};already_exists=$true} | ConvertTo-Json -Compress;exit 0}
 }
 if($Action -eq 'check'){@{queued=$false;location='not-found'} | ConvertTo-Json -Compress;exit 0}
 $drafts=$store.GetDefaultFolder(16)
 $mail=$drafts.Items.Find("[BillingInformation] = '$marker'")
 if(!$mail){$mail=$drafts.Items.Add('IPM.Note')}
 if($mail.Attachments.Count -ne 0){throw 'The notification draft has unexpected attachments.'}
 $mail.SendUsingAccount=$sender[0]
 $mail.SaveSentMessageFolder=$store.GetDefaultFolder(5)
 $mail.To=$recipient;$mail.CC='';$mail.BCC='';$mail.Subject=$subject;$mail.BodyFormat=1;$mail.Body=$body
 $intro=if($inputData.test -eq $true){'This is a test of your weekly account-change email alerts.'}else{'Large changes were detected after an account refresh.'}
 $mail.BodyFormat=2
 $mail.HTMLBody='<html><body><p>'+$intro+'</p><p><a href="'+$safeLoginLink+'">Review protected account changes</a></p><p>MIT sign-in and the appropriate access are required.</p></body></html>'
 $mail.BillingInformation=$marker
 if(!$mail.Recipients.ResolveAll()){throw 'The notification recipient could not be resolved.'}
 $mail.Save()
 $mail.Send()
 @{queued=$true;location='submitted';already_exists=$false} | ConvertTo-Json -Compress
}catch{@{queued=$false;error_type=$_.Exception.GetType().Name} | ConvertTo-Json -Compress;exit 1}
