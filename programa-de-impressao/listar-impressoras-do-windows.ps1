# SSC - lista as impressoras instaladas neste computador, em JSON, para o painel do SSC escolher a do totem.
# Ficam de fora as que pedem um arquivo (PDF, XPS), o fax e as que nao imprimem (OneNote).
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
. (Join-Path $PSScriptRoot 'situacao-da-impressora.ps1')
$ignoradas = @('PORTPROMPT:', 'nul:', 'SHRFAX:')
$lista = @(Get-CimInstance Win32_Printer | Where-Object { $ignoradas -notcontains $_.PortName } | ForEach-Object {
  [pscustomobject]@{ nome = $_.Name; padrao = [bool]$_.Default; situacao = (Get-SituacaoDaImpressora $_) }
})
ConvertTo-Json -InputObject $lista -Compress
