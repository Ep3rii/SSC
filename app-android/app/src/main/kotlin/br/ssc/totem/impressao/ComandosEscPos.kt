package br.ssc.totem.impressao

import java.io.ByteArrayOutputStream

/** As térmicas de cupom (Epson, Elgin, Bematech, as Bluetooth de 58 mm): a senha como imagem em GS v 0. */
object ComandosEscPos {
  /** Faixas de até 256 linhas: térmicas baratas têm buffer pequeno e cortam imagens maiores. */
  private const val LINHAS_POR_FAIXA = 256
  private val INICIAR = byteArrayOf(0x1b, 0x40)
  /** ESC d 4: avança 4 linhas, para o corte não pegar o fim da senha. */
  private val AVANCAR = byteArrayOf(0x1b, 0x64, 4)
  /** GS V 66 0: avança até a guilhotina e corta (parcial); quem não tem guilhotina ignora. */
  private val CORTAR = byteArrayOf(0x1d, 0x56, 66, 0)

  /** DLE EOT 4: a impressora responde um byte com a situação do sensor de papel (igual ao servidor, impressora-de-rede.js). */
  val PEDIDO_DA_SITUACAO_DO_PAPEL = byteArrayOf(0x10, 0x04, 0x04)

  fun daImagem(imagem: ImagemMonocromatica): ByteArray {
    val saida = ByteArrayOutputStream()
    saida.write(INICIAR)
    for (inicio in 0 until imagem.altura step LINHAS_POR_FAIXA) {
      val linhas = minOf(LINHAS_POR_FAIXA, imagem.altura - inicio)
      saida.write(byteArrayOf(0x1d, 0x76, 0x30, 0))
      saida.write(doisBytes(imagem.bytesPorLinha))
      saida.write(doisBytes(linhas))
      for (y in inicio until inicio + linhas) saida.write(imagem.linhaEmBytes(y))
    }
    saida.write(AVANCAR)
    saida.write(CORTAR)
    return saida.toByteArray()
  }

  /** O byte da resposta ao DLE EOT 4. Bits 5 e 6: sem papel; bits 2 e 3: acabando. */
  fun situacaoDoPapel(resposta: Int): SituacaoDoPapel = when {
    resposta and 0x60 != 0 -> SituacaoDoPapel.SEM_PAPEL
    resposta and 0x0c != 0 -> SituacaoDoPapel.POUCO_PAPEL
    else -> SituacaoDoPapel.OK
  }

  private fun doisBytes(valor: Int) = byteArrayOf((valor and 0xff).toByte(), (valor shr 8 and 0xff).toByte())
}
