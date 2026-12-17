# SSC - imprime uma senha pelo driver da impressora, sem janela, numa folha do tamanho exato da senha.
# Recebe o caminho de um JSON { impressora, documento, senha, arquivo? } e responde uma linha JSON:
# { ok, situacao } ou { ok: false, motivo, detalhe }. Os textos para a pessoa ficam no programa (Node), nao aqui.
param([Parameter(Mandatory = $true)][string]$Pedido)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
. (Join-Path $PSScriptRoot 'situacao-da-impressora.ps1')
Add-Type -AssemblyName System.Drawing

$MM_POR_CENTESIMO_DE_POLEGADA = 0.254
# StatusMask do Win32_PrintJob: 2 erro, 32 desligada, 64 sem papel, 1024 precisa de alguem
$TRABALHO_COM_PROBLEMA = 2 + 32 + 64 + 1024

function Send-Resposta($Resposta) {
  ConvertTo-Json -InputObject $Resposta -Compress
  exit 0
}

function Get-Impressora($Nome) {
  return Get-CimInstance Win32_Printer | Where-Object { $_.Name -eq $Nome } | Select-Object -First 1
}

function New-Fonte($Bloco) {
  $estilo = if ($Bloco.negrito) { [Drawing.FontStyle]::Bold } else { [Drawing.FontStyle]::Regular }
  return New-Object Drawing.Font('Arial', [single]$Bloco.pt, $estilo, [Drawing.GraphicsUnit]::Point)
}

# Mede (Desenhar = $false) ou desenha a senha, de cima para baixo, em milimetros; devolve a altura da folha.
function Invoke-Senha($Grafico, [bool]$Desenhar) {
  $largura = [double]$senha.largura
  $margem = [double]$senha.margemMm
  $util = [single]($largura - 2 * $margem)
  $formato = New-Object Drawing.StringFormat
  $formato.Alignment = [Drawing.StringAlignment]::Center
  $y = $margem
  foreach ($bloco in $senha.blocos) {
    $y += [double]$bloco.antesMm
    if ($bloco.tipo -eq 'texto') {
      $fonte = New-Fonte $bloco
      $texto = if ($bloco.espacado) { $bloco.texto.ToCharArray() -join ' ' } else { $bloco.texto }
      $tamanho = $Grafico.MeasureString($texto, $fonte, $util, $formato)
      if ($Desenhar) { $Grafico.DrawString($texto, $fonte, [Drawing.Brushes]::Black, (New-Object Drawing.RectangleF([single]$margem, [single]$y, $util, $tamanho.Height)), $formato) }
      $y += $tamanho.Height
      $fonte.Dispose()
    } elseif ($bloco.tipo -eq 'qr') {
      $lado = [double]$bloco.ladoMm
      if ($Desenhar) { Write-Qr $Grafico $bloco.modulos (($largura - $lado) / 2) $y $lado }
      $y += $lado
    } elseif ($bloco.tipo -eq 'tracejado') {
      if ($Desenhar) {
        $caneta = New-Object Drawing.Pen([Drawing.Color]::Black, [single]0.25)
        $caneta.DashStyle = [Drawing.Drawing2D.DashStyle]::Dash
        $Grafico.DrawLine($caneta, [single]$margem, [single]$y, [single]($largura - $margem), [single]$y)
        $caneta.Dispose()
      }
      $y += 0.3
    }
  }
  return $y + $margem * 1.5
}

function Write-Qr($Grafico, $Modulos, [double]$Esquerda, [double]$Topo, [double]$Lado) {
  $quantos = $Modulos.Count
  $modulo = $Lado / $quantos
  for ($linha = 0; $linha -lt $quantos; $linha++) {
    for ($coluna = 0; $coluna -lt $quantos; $coluna++) {
      if ($Modulos[$linha][$coluna] -eq '1') {
        $Grafico.FillRectangle([Drawing.Brushes]::Black, [single]($Esquerda + $coluna * $modulo), [single]($Topo + $linha * $modulo), [single]($modulo + 0.02), [single]($modulo + 0.02))
      }
    }
  }
}

function Measure-AlturaDaSenha {
  $imagem = New-Object Drawing.Bitmap(10, 10)
  $imagem.SetResolution(203, 203)
  $grafico = [Drawing.Graphics]::FromImage($imagem)
  $grafico.PageUnit = [Drawing.GraphicsUnit]::Millimeter
  $altura = Invoke-Senha $grafico $false
  $grafico.Dispose()
  $imagem.Dispose()
  return $altura
}

# Espera o trabalho sair da fila. Com erro, sem papel ou desligada, cancela: a senha nao deve sair depois que o paciente foi embora.
function Wait-Trabalho($Nome, $Documento) {
  $limite = (Get-Date).AddSeconds(15)
  while ((Get-Date) -lt $limite) {
    Start-Sleep -Milliseconds 400
    $trabalhos = @(Get-CimInstance Win32_PrintJob | Where-Object { $_.Name.StartsWith($Nome + ', ') -and $_.Document -eq $Documento })
    if ($trabalhos.Count -eq 0) { return 'impresso' }
    $mascara = 0
    foreach ($trabalho in $trabalhos) { $mascara = $mascara -bor [int]$trabalho.StatusMask }
    if (($mascara -band $TRABALHO_COM_PROBLEMA) -ne 0) {
      $trabalhos | Remove-CimInstance -ErrorAction SilentlyContinue
      if (($mascara -band 64) -ne 0) { return 'sem_papel' }
      if (($mascara -band 32) -ne 0) { return 'desligada' }
      return 'com_erro'
    }
  }
  Get-CimInstance Win32_PrintJob | Where-Object { $_.Name.StartsWith($Nome + ', ') -and $_.Document -eq $Documento } | Remove-CimInstance -ErrorAction SilentlyContinue
  return 'demorou'
}

try {
  $dados = [IO.File]::ReadAllText($Pedido, [Text.Encoding]::UTF8) | ConvertFrom-Json
  $senha = $dados.senha
  $nome = [string]$dados.impressora
  $antes = Get-SituacaoDaImpressora (Get-Impressora $nome)
  if (@('nao_encontrada', 'desligada', 'sem_papel', 'com_erro') -contains $antes) { Send-Resposta @{ ok = $false; motivo = $antes } }

  $altura = Measure-AlturaDaSenha
  $documento = New-Object Drawing.Printing.PrintDocument
  $documento.PrinterSettings.PrinterName = $nome
  $documento.DocumentName = [string]$dados.documento
  $documento.PrintController = New-Object Drawing.Printing.StandardPrintController
  $papel = New-Object Drawing.Printing.PaperSize('SSC', [int][Math]::Round([double]$senha.largura / $MM_POR_CENTESIMO_DE_POLEGADA), [int][Math]::Ceiling($altura / $MM_POR_CENTESIMO_DE_POLEGADA))
  $documento.DefaultPageSettings.PaperSize = $papel
  $documento.DefaultPageSettings.Landscape = $false
  $documento.DefaultPageSettings.Margins = New-Object Drawing.Printing.Margins(0, 0, 0, 0)
  if ($dados.arquivo) {
    $documento.PrinterSettings.PrintToFile = $true
    $documento.PrinterSettings.PrintFileName = [string]$dados.arquivo
  }
  $documento.add_PrintPage({
    param($origem, $evento)
    $grafico = $evento.Graphics
    $grafico.PageUnit = [Drawing.GraphicsUnit]::Millimeter
    $grafico.TextRenderingHint = [Drawing.Text.TextRenderingHint]::SingleBitPerPixelGridFit
    # o desenho comeca na area imprimivel do driver: volta a margem fisica para a senha ficar centralizada no papel
    $grafico.TranslateTransform(-[single]($evento.PageSettings.HardMarginX * $MM_POR_CENTESIMO_DE_POLEGADA), -[single]($evento.PageSettings.HardMarginY * $MM_POR_CENTESIMO_DE_POLEGADA))
    [void](Invoke-Senha $grafico $true)
    $evento.HasMorePages = $false
  })
  $documento.Print()

  $fim = Wait-Trabalho $nome $documento.DocumentName
  if ($fim -ne 'impresso') { Send-Resposta @{ ok = $false; motivo = $fim } }
  $depois = Get-SituacaoDaImpressora (Get-Impressora $nome)
  Send-Resposta @{ ok = $true; situacao = $(if ($depois -eq 'pouco_papel') { 'pouco_papel' } else { 'ok' }); alturaMm = [Math]::Round($altura, 1) }
} catch {
  Send-Resposta @{ ok = $false; motivo = 'falha'; detalhe = $_.Exception.Message }
}
