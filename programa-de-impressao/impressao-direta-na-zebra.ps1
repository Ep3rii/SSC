# SSC - Zebra sem o driver: a senha desenhada vira imagem de 1 bit e vai em EPL ou ZPL, cru (RAW), pela fila do Windows.
# O driver da Zebra trata o papel de tamanho personalizado como etiqueta com espaco entre elas: no rolo continuo dos
# totens, a impressora procura esse espaco e avanca meio metro de papel. Aqui o papel continuo vai no proprio comando.

# EPL nas TLP/LP 28xx (as "-Z" e as que dizem ZPL falam ZPL); ZPL nas outras Zebra; vazio: outra marca, vai pelo driver.
function Get-LinguagemDaZebra([string]$Driver) {
  if ($Driver -notmatch 'ZDesigner|Zebra') { return '' }
  if ($Driver -match 'ZPL' -or $Driver -match '28\d\d\s*-?\s*Z\b') { return 'zpl' }
  if ($Driver -match '\bT?LP\s*28\d\d') { return 'epl' }
  return 'zpl'
}

Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Text;

public static class ZebraDireta {
  // Uma linha por vez, 8 pontos por byte, o primeiro no bit mais alto, 1 = preto (meio-tom vira preto da metade em diante).
  static byte[] Pontos(Bitmap imagem, out int bytesPorLinha) {
    bytesPorLinha = (imagem.Width + 7) / 8;
    var saida = new byte[bytesPorLinha * imagem.Height];
    var area = new Rectangle(0, 0, imagem.Width, imagem.Height);
    var dados = imagem.LockBits(area, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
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

  static byte[] Juntar(params byte[][] partes) {
    int total = 0;
    foreach (var parte in partes) total += parte.Length;
    var saida = new byte[total];
    int posicao = 0;
    foreach (var parte in partes) { Buffer.BlockCopy(parte, 0, saida, posicao, parte.Length); posicao += parte.Length; }
    return saida;
  }

  // q largura; Q1,0 como o driver ZDesigner: papel continuo, e o comprimento e o da imagem (com Q da altura, a Zebra
  // avancava mais uma senha em branco). No GW o bit 0 imprime e o 1 fica em branco.
  public static byte[] Epl(Bitmap imagem) {
    int bytesPorLinha;
    var pontos = Pontos(imagem, out bytesPorLinha);
    for (int i = 0; i < pontos.Length; i++) pontos[i] = (byte)~pontos[i];
    var inicio = Encoding.ASCII.GetBytes(string.Format("\r\nN\r\nq{0}\r\nQ1,0\r\nGW0,0,{1},{2},", bytesPorLinha * 8, bytesPorLinha, imagem.Height));
    return Juntar(inicio, pontos, Encoding.ASCII.GetBytes("\r\nP1\r\n"));
  }

  // ^MNN: papel continuo; ^GFA em hexadecimal, 1 = preto.
  public static byte[] Zpl(Bitmap imagem) {
    int bytesPorLinha;
    var pontos = Pontos(imagem, out bytesPorLinha);
    var texto = new StringBuilder();
    texto.AppendFormat("^XA^MNN^PW{0}^LL{1}^FO0,0^GFA,{2},{2},{3},", bytesPorLinha * 8, imagem.Height, pontos.Length, bytesPorLinha);
    foreach (var b in pontos) texto.Append(b.ToString("X2"));
    texto.Append("^FS^XZ");
    return Encoding.ASCII.GetBytes(texto.ToString());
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

# Manda a senha a Zebra (ou grava os bytes em $Arquivo, nos testes).
function Send-SenhaParaAZebra([string]$Nome, [string]$Documento, [string]$Linguagem, [double]$Altura, [string]$Arquivo) {
  $imagem = New-ImagemDaSenha $Altura
  $bytes = if ($Linguagem -eq 'epl') { [ZebraDireta]::Epl($imagem) } else { [ZebraDireta]::Zpl($imagem) }
  $imagem.Dispose()
  if ($Arquivo) { [IO.File]::WriteAllBytes($Arquivo, $bytes) } else { [ZebraDireta]::Enviar($Nome, $Documento, $bytes) }
}
