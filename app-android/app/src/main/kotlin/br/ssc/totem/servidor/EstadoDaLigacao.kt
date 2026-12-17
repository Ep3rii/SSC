package br.ssc.totem.servidor

/** O que as telas mostram: a fase, o servidor achado e a impressora do totem neste aparelho. */
data class EstadoDaLigacao(
  val fase: FaseDaLigacao,
  val servidor: String? = null,
  val impressoraDoTotem: Int? = null,
  val mensagem: String? = null,
)
