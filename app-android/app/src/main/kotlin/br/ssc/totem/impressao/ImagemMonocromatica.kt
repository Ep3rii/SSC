package br.ssc.totem.impressao

/**
 * A senha já desenhada, ponto a ponto, só em preto e branco: é o que as térmicas e as de etiqueta imprimem. Fica fora
 * do Bitmap do Android para os comandos de cada linguagem serem testados na JVM.
 */
class ImagemMonocromatica(val largura: Int, val altura: Int) {
  private val pretos = BooleanArray(largura * altura)

  init {
    require(largura > 0 && altura > 0) { "Imagem de ${largura}×${altura} pontos: esperado largura e altura maiores que zero." }
  }

  /** Bytes de uma linha: 8 pontos por byte, a última completada com branco. */
  val bytesPorLinha: Int get() = (largura + 7) / 8

  fun pintar(x: Int, y: Int) {
    pretos[y * largura + x] = true
  }

  fun preto(x: Int, y: Int): Boolean = pretos[y * largura + x]

  /** A linha [y] com o primeiro ponto no bit mais alto e 1 para preto (ESC/POS e ZPL). */
  fun linhaEmBytes(y: Int): ByteArray {
    val linha = ByteArray(bytesPorLinha)
    for (x in 0 until largura) {
      if (preto(x, y)) linha[x / 8] = (linha[x / 8].toInt() or (0x80 ushr (x % 8))).toByte()
    }
    return linha
  }

  /** Todas as linhas, uma depois da outra, de cima para baixo. */
  fun todasAsLinhas(): ByteArray = (0 until altura).fold(ByteArray(0)) { bytes, y -> bytes + linhaEmBytes(y) }
}
