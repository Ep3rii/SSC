# SSC - impressao sem o driver: a senha desenhada vira imagem de 1 bit e vai na linguagem da impressora (ESC/POS, EPL,
# ZPL ou TSPL), crua (RAW), pela fila do Windows. Os drivers das impressoras de etiqueta tratam o papel de tamanho
# personalizado como etiqueta com espaco entre elas: no rolo continuo dos totens, a impressora procura esse espaco e
# avanca meio metro de papel. Aqui o papel continuo e a altura da senha vao no proprio comando.

# Pelo nome do driver. EPL nas Zebra TLP/LP 28xx (as "-Z" e as que dizem ZPL falam ZPL) e nas Argox PPLB (compativel com
# EPL); ZPL nas outras Zebra; TSPL nas TSC, Elgin L42 e Xprinter de etiqueta (XP-...B). Vazio: vai pelo driver (as
# termicas de cupom e as Argox PPLA, de outra linguagem).
function Get-LinguagemDaImpressora([string]$Driver) {
  if ($Driver -match 'PPLA') { return '' }
  if ($Driver -match 'ZDesigner|Zebra') {
    if ($Driver -match 'ZPL' -or $Driver -match '28\d\d\s*-?\s*Z\b') { return 'zpl' }
    if ($Driver -match '\bT?LP\s*28\d\d') { return 'epl' }
    return 'zpl'
  }
  if ($Driver -match 'Argox|PPLB') { return 'epl' }
  if ($Driver -match 'TSPL|\bTSC\b|L42|XP-?\d{3}B') { return 'tspl' }
  return ''
}

# A escolha do painel vale mais que o nome do driver; "driver" forca o driver, mesmo numa Zebra.
function Resolve-ComoImprimir([string]$Escolhida, [string]$Driver) {
  if (@('escpos', 'epl', 'zpl', 'tspl') -contains $Escolhida) { return $Escolhida }
  if ($Escolhida -eq 'driver') { return '' }
  return Get-LinguagemDaImpressora $Driver
}

Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

public static class ImpressaoDireta {
  // Uma linha por vez, 8 pontos por byte, o primeiro no bit mais alto, 1 = preto (meio-tom vira preto da metade em diante).
  static byte[] Pontos(Bitmap imagem, out int bytesPorLinha) {
    bytesPorLinha = (imagem.Width + 7) / 8;
    var saida = new byte[bytesPorLinha * imagem.Height];
    var dados = imagem.LockBits(new Rectangle(0, 0, imagem.Width, imagem.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
    var cores = new int[imagem.Width * imagem.Height];
    Marshal.Copy(dados.Scan0, cores, 0, cores.Length);
    imagem.UnlockBits(dados);
    for (int y = 0; y < imagem.Height; y++) {
      for (int x = 0; x < imagem.Width; x++) {
        int cor = cores[y * imagem.Width + x];
        int luz = ((cor >> 16) & 0xff) * 299 + ((cor >> 8) & 0xff) * 587 + (cor & 0xff) * 114;
        if (luz < 128000) saida[y * bytesPorLinha + x / 8] |= (byte)(0x80 >> (x % 8));
      }
    }
    return saida;
  }

  // O logo que o painel desenhou (base64, 8 pontos por byte, 1 = preto) como imagem, para desenhar na senha.
  public static Bitmap ImagemDosPontos(string base64, int largura, int altura) {
    var pontos = Convert.FromBase64String(base64);
    int bytesPorLinha = (largura + 7) / 8;
    var cores = new int[largura * altura];
    for (int y = 0; y < altura; y++) {
      for (int x = 0; x < largura; x++) {
        bool preto = (pontos[y * bytesPorLinha + x / 8] & (0x80 >> (x % 8))) != 0;
        cores[y * largura + x] = preto ? unchecked((int)0xFF000000) : unchecked((int)0xFFFFFFFF);
      }
    }
    var imagem = new Bitmap(largura, altura, PixelFormat.Format32bppArgb);
    var dados = imagem.LockBits(new Rectangle(0, 0, largura, altura), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
    Marshal.Copy(cores, 0, dados.Scan0, cores.Length);
    imagem.UnlockBits(dados);
    return imagem;
  }

  static byte[] Invertidos(byte[] pontos) {
    var saida = new byte[pontos.Length];
    for (int i = 0; i < pontos.Length; i++) saida[i] = (byte)~pontos[i];
    return saida;
  }

  static byte[] Ascii(string texto) { return Encoding.ASCII.GetBytes(texto); }

  static byte[] Juntar(params byte[][] partes) {
    var saida = new MemoryStream();
    foreach (var parte in partes) saida.Write(parte, 0, parte.Length);
    return saida.ToArray();
  }

  // q largura; Q1,0 como o driver ZDesigner: papel continuo, e o comprimento e o da imagem (com Q da altura, a Zebra
  // avancava mais uma senha em branco). No GW o bit 0 imprime e o 1 fica em branco.
  public static byte[] Epl(Bitmap imagem) {
    int bytesPorLinha;
    var pontos = Invertidos(Pontos(imagem, out bytesPorLinha));
    var inicio = Ascii(string.Format("\r\nN\r\nq{0}\r\nQ1,0\r\nGW0,0,{1},{2},", bytesPorLinha * 8, bytesPorLinha, imagem.Height));
    return Juntar(inicio, pontos, Ascii("\r\nP1\r\n"));
  }

  // ^MNN: papel continuo; ^GFA em hexadecimal, 1 = preto.
  public static byte[] Zpl(Bitmap imagem) {
    int bytesPorLinha;
    var pontos = Pontos(imagem, out bytesPorLinha);
    var texto = new StringBuilder();
    texto.AppendFormat("^XA^MNN^PW{0}^LL{1}^FO0,0^GFA,{2},{2},{3},", bytesPorLinha * 8, imagem.Height, pontos.Length, bytesPorLinha);
    foreach (var b in pontos) texto.Append(b.ToString("X2"));
    texto.Append("^FS^XZ");
    return Ascii(texto.ToString());
  }

  // GAP 0,0: papel continuo, numa etiqueta da altura exata da senha (8 pontos por mm). No BITMAP o bit 0 imprime.
  public static byte[] Tspl(Bitmap imagem) {
    int bytesPorLinha;
    var pontos = Invertidos(Pontos(imagem, out bytesPorLinha));
    var mm = CultureInfo.InvariantCulture;
    var inicio = Ascii(string.Format(mm, "SIZE {0} mm,{1:0.#} mm\r\nGAP 0 mm,0 mm\r\nDIRECTION 1\r\nCLS\r\nBITMAP 0,0,{2},{3},0,",
      bytesPorLinha, imagem.Height / 8.0, bytesPorLinha, imagem.Height));
    return Juntar(inicio, pontos, Ascii("\r\nPRINT 1,1\r\n"));
  }

  // Termica de cupom: GS v 0 em faixas de ate 256 linhas (o buffer das baratas e pequeno), avanca 4 linhas e corta.
  public static byte[] EscPos(Bitmap imagem) {
    int bytesPorLinha;
    var pontos = Pontos(imagem, out bytesPorLinha);
    var saida = new MemoryStream();
    saida.Write(new byte[] { 0x1b, 0x40 }, 0, 2);
    for (int inicio = 0; inicio < imagem.Height; inicio += 256) {
      int linhas = Math.Min(256, imagem.Height - inicio);
      saida.Write(new byte[] { 0x1d, 0x76, 0x30, 0, (byte)(bytesPorLinha & 0xff), (byte)(bytesPorLinha >> 8), (byte)(linhas & 0xff), (byte)(linhas >> 8) }, 0, 8);
      saida.Write(pontos, inicio * bytesPorLinha, linhas * bytesPorLinha);
    }
    saida.Write(new byte[] { 0x1b, 0x64, 4, 0x1d, 0x56, 66, 0 }, 0, 7);
    return saida.ToArray();
  }

  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  class Documento { public string Nome; public string Arquivo; public string Tipo; }
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool OpenPrinter(string nome, out IntPtr h, IntPtr padrao);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool ClosePrinter(IntPtr h);
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)] static extern int StartDocPrinter(IntPtr h, int nivel, Documento documento);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndDocPrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool StartPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool WritePrinter(IntPtr h, byte[] bytes, int quantos, out int escritos);

  // RAW: os bytes passam pela fila (que mostra o trabalho e deixa cancelar) sem o driver mexer neles.
  public static void Enviar(string impressora, string documento, byte[] bytes) {
    IntPtr h;
    if (!OpenPrinter(impressora, out h, IntPtr.Zero)) throw new Exception("a fila da impressora nao abriu (erro " + Marshal.GetLastWin32Error() + ")");
    try {
      if (StartDocPrinter(h, 1, new Documento { Nome = documento, Tipo = "RAW" }) == 0) throw new Exception("a fila recusou o trabalho (erro " + Marshal.GetLastWin32Error() + ")");
      StartPagePrinter(h);
      int escritos;
      bool escreveu = WritePrinter(h, bytes, bytes.Length, out escritos);
      EndPagePrinter(h);
      EndDocPrinter(h);
      if (!escreveu || escritos != bytes.Length) throw new Exception("a fila nao recebeu a senha inteira");
    } finally {
      ClosePrinter(h);
    }
  }
}
'@

# Nas termicas de cupom a cabeca imprime 48 mm no papel de 58 e 72 mm no de 80: a senha e desenhada nessa largura, com
# margem pequena (as margens ja sao do papel). Muda a senha antes de medir a altura.
function Set-LarguraDaCabeca {
  $senha.largura = if ([int]$senha.largura -eq 58) { 48 } else { 72 }
  $senha.margemMm = 2
}

# A senha desenhada (Invoke-Senha, do imprimir-no-windows.ps1) numa imagem a 203 dpi, da largura do papel.
function New-ImagemDaSenha([double]$Altura) {
  $pontosPorMm = 203 / 25.4
  $largura = [int]([Math]::Ceiling([double]$senha.largura * $pontosPorMm / 8) * 8)
  $imagem = New-Object Drawing.Bitmap($largura, [int][Math]::Ceiling($Altura * $pontosPorMm))
  $imagem.SetResolution(203, 203)
  $grafico = [Drawing.Graphics]::FromImage($imagem)
  $grafico.Clear([Drawing.Color]::White)
  $grafico.PageUnit = [Drawing.GraphicsUnit]::Millimeter
  $grafico.TextRenderingHint = [Drawing.Text.TextRenderingHint]::SingleBitPerPixelGridFit
  [void](Invoke-Senha $grafico $true)
  $grafico.Dispose()
  return $imagem
}

# Manda a senha na linguagem da impressora (ou grava os bytes em $Arquivo, nos testes).
function Send-SenhaDireta([string]$Nome, [string]$Documento, [string]$Linguagem, [double]$Altura, [string]$Arquivo) {
  $imagem = New-ImagemDaSenha $Altura
  $bytes = switch ($Linguagem) {
    'epl' { [ImpressaoDireta]::Epl($imagem) }
    'zpl' { [ImpressaoDireta]::Zpl($imagem) }
    'tspl' { [ImpressaoDireta]::Tspl($imagem) }
    default { [ImpressaoDireta]::EscPos($imagem) }
  }
  $imagem.Dispose()
  if ($Arquivo) { [IO.File]::WriteAllBytes($Arquivo, $bytes) } else { [ImpressaoDireta]::Enviar($Nome, $Documento, $bytes) }
}
