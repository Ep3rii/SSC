package br.ssc.totem.telas

/**
 * O caminho para as configurações no totem: 5 toques seguidos no canto de cima, à esquerda, em até 3 segundos. Um
 * paciente não acha por acaso, e a recepção não precisa de teclado nem de botão escondido na tela.
 */
class ToquesSecretos(private val ladoDoCanto: Float) {
  private val momentos = ArrayDeque<Long>()

  /** @return true no toque que completa o gesto */
  fun registrar(x: Float, y: Float, emMs: Long): Boolean {
    if (x > ladoDoCanto || y > ladoDoCanto) {
      momentos.clear()
      return false
    }
    momentos.addLast(emMs)
    while (emMs - momentos.first() > JANELA_MS) momentos.removeFirst()
    if (momentos.size < TOQUES) return false
    momentos.clear()
    return true
  }

  private companion object {
    const val TOQUES = 5
    const val JANELA_MS = 3_000L
  }
}
