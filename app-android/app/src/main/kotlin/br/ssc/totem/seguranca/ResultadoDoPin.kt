package br.ssc.totem.seguranca

/** A resposta ao PIN digitado para abrir as configurações. */
sealed class ResultadoDoPin {
  /** Certo, ou o app não tem PIN. */
  data object Certo : ResultadoDoPin()

  data class Errado(val tentativasRestantes: Int) : ResultadoDoPin()

  data class Bloqueado(val segundos: Long) : ResultadoDoPin()
}
