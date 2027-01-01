param(
  [string]$BaseUrl = "http://localhost:3000",
  [string]$Secret = $env:EMAIL_WEBHOOK_SECRET
)

if (-not $Secret) {
  if (Test-Path ".env.local") {
    $line = Get-Content ".env.local" | Where-Object { $_ -match "^EMAIL_WEBHOOK_SECRET=" } | Select-Object -First 1
    if ($line) {
      $Secret = ($line -replace '^EMAIL_WEBHOOK_SECRET=', '').Trim('"', "'", ' ')
    }
  }
}

if (-not $Secret) {
  Write-Error "Khong tim thay EMAIL_WEBHOOK_SECRET. Truyen -Secret '...' hoac dien vao .env.local."
  exit 1
}

$msgId = "acb-local-test-" + [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$nowIso = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ss+07:00")
$nowVn = (Get-Date).ToString("HH:mm dd/MM/yyyy")

$payload = @{
  messageId  = $msgId
  from       = "mailalert@acb.com.vn"
  subject    = "ACB - Thong bao giao dich / Transaction Alert"
  receivedAt = $nowIso
  textBody   = "ACB thong bao tai khoan 19876543 vua ghi co +750,000 VND luc $nowVn. So du kha dung: 87,200,000 VND. Noi dung: MBVCB.99881122.019283.NGUYEN VAN MINH chuyen tien hang test webhook."
  htmlBody   = $null
} | ConvertTo-Json -Depth 4

$headers = @{
  "x-webhook-secret" = $Secret
  "Content-Type"     = "application/json; charset=utf-8"
}

Write-Host "1) Ban email ACB ONE lan 1 (ky vong duplicate = false)..." -ForegroundColor Cyan
$res1 = Invoke-RestMethod -Uri "$BaseUrl/api/webhooks/email" -Method Post -Headers $headers -Body ([System.Text.Encoding]::UTF8.GetBytes($payload))
$res1 | ConvertTo-Json

Write-Host "`n2) Ban lai CUNG email ACB ONE lan 2 (ky vong duplicate = true)..." -ForegroundColor Yellow
$res2 = Invoke-RestMethod -Uri "$BaseUrl/api/webhooks/email" -Method Post -Headers $headers -Body ([System.Text.Encoding]::UTF8.GetBytes($payload))
$res2 | ConvertTo-Json
