param(
  [Parameter(Mandatory = $true)][string]$Rotulo,
  [Parameter(Mandatory = $true)][string]$Comando,
  [int]$MinLivreMB = 700,
  [string]$PastaLog = $env:TEMP
)
# Mede uma rodada de testes no Windows (#654): duração, pico de RAM dos processos node que a
# rodada abriu, menor memória disponível e quem mais cresceu fora dos testes.
# Por que aborta: na série #598 a suíte do web esgotou a memória de uma máquina de 16 GB e o
# Claude Code matou processos. Se a memória disponível cair abaixo de -MinLivreMB, o script mata
# a árvore da rodada antes de o sistema matar outra coisa, e registra "abortado True".
# A memória disponível vem de Win32_PerfFormattedData_PerfOS_Memory.AvailableMBytes, que não
# depende do idioma do Windows (o Get-Counter '\Memory\...' falha numa instalação em português).
#
# Uso: powershell -File scripts/medir-memoria-testes.ps1 -Rotulo web-afetados -Comando 'pnpm test:afetados --projeto web'
$proj = Split-Path -Parent $PSScriptRoot
$saida = Join-Path $PastaLog "medir-$Rotulo.log"
$fotoAntes = Get-Process | Group-Object ProcessName | ForEach-Object {
  @{ n = $_.Name; mb = [int](($_.Group | Measure-Object WorkingSet64 -Sum).Sum / 1MB) }
}
$antes = @{}; Get-Process node -ErrorAction SilentlyContinue | ForEach-Object { $antes[$_.Id] = 1 }
$ini = Get-Date
$p = Start-Process cmd -ArgumentList '/c', "$Comando > `"$saida`" 2>&1" -WorkingDirectory $proj -PassThru -WindowStyle Hidden
$picoMB = 0; $minLivre = [int]::MaxValue; $abortado = $false
while (-not $p.HasExited) {
  $novos = Get-Process node -ErrorAction SilentlyContinue | Where-Object { -not $antes.ContainsKey($_.Id) }
  $mb = [int](($novos | Measure-Object WorkingSet64 -Sum).Sum / 1MB)
  if ($mb -gt $picoMB) { $picoMB = $mb }
  $livre = [int](Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory).AvailableMBytes
  if ($livre -lt $minLivre) { $minLivre = $livre }
  if ($livre -lt $MinLivreMB) { $abortado = $true; taskkill /T /F /PID $p.Id | Out-Null; break }
  Start-Sleep -Milliseconds 1000
}
$p.WaitForExit()
$cresceu = Get-Process | Group-Object ProcessName | ForEach-Object {
  $n = $_.Name
  $mb = [int](($_.Group | Measure-Object WorkingSet64 -Sum).Sum / 1MB)
  $a = ($fotoAntes | Where-Object { $_.n -eq $n }).mb
  if (-not $a) { $a = 0 }
  [pscustomobject]@{ n = $n; d = $mb - $a }
} | Where-Object { $_.n -ne 'node' -and $_.d -gt 100 } | Sort-Object d -Descending | Select-Object -First 4 | ForEach-Object { "$($_.n) +$($_.d)MB" }
$seg = [int]((Get-Date) - $ini).TotalSeconds
$resumo = (Get-Content $saida -ErrorAction SilentlyContinue |
    Select-String -Pattern 'Test Files|Tests  |Tests:|Test Suites:|Duration' |
    ForEach-Object { $_.Line.Trim() }) -join ' | '
"$Rotulo | ${seg}s | pico node ${picoMB} MB | menor disponível ${minLivre} MB | saída $($p.ExitCode) | abortado $abortado | fora dos testes: $($cresceu -join ', ') | $resumo | log $saida"
