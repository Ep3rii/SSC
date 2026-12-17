# SSC - situacao de uma impressora do Windows, pelos campos do WMI (Win32_Printer), que valem em qualquer idioma.
# DetectedErrorState: 3 pouco papel, 4 sem papel, 6/7/8/10 tampa, enrosco ou manutencao, 9 desligada.
function Get-SituacaoDaImpressora($Impressora) {
  if (-not $Impressora) { return 'nao_encontrada' }
  $erro = [int]$Impressora.DetectedErrorState
  if ($Impressora.WorkOffline -or [int]$Impressora.PrinterStatus -eq 7 -or $erro -eq 9) { return 'desligada' }
  if ($erro -eq 4) { return 'sem_papel' }
  if (@(6, 7, 8, 10) -contains $erro) { return 'com_erro' }
  if ($erro -eq 3) { return 'pouco_papel' }
  return 'pronta'
}
