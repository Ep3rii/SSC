package br.ssc.totem.impressao

/**
 * Como a impressora entende a senha. As térmicas de cupom falam ESC/POS; as Zebra, EPL (as antigas) ou ZPL; as TSC,
 * Elgin L42 e Xprinter de etiqueta, TSPL; as Argox PPLB, que é compatível com EPL. Todas
 * imprimem a 203 dpi (8 pontos por mm), e a senha vai sempre como imagem, para sair igual em qualquer uma.
 */
enum class LinguagemDaImpressora(val nome: String) {
  ESC_POS("ESC/POS (térmica de cupom)") {
    // a cabeça térmica imprime 48 mm no papel de 58 e 72 mm no de 80; as margens já são do papel
    override fun pontosDeLargura(larguraDoPapelMm: Int) = if (larguraDoPapelMm == 58) 384 else 576
    override fun margemLateralMm(margemDaSenhaMm: Double) = 0.0
    override fun comandos(imagem: ImagemMonocromatica) = ComandosEscPos.daImagem(imagem)
  },
  EPL("EPL (Zebra TLP/LP 2844 e 2824)") {
    override fun comandos(imagem: ImagemMonocromatica) = ComandosEpl.daImagem(imagem)
  },
  ZPL("ZPL (Zebra ZD, GK, GC, ZT)") {
    override fun comandos(imagem: ImagemMonocromatica) = ComandosZpl.daImagem(imagem)
  },
  TSPL("TSPL (TSC, Elgin L42, Xprinter de etiqueta)") {
    override fun comandos(imagem: ImagemMonocromatica) = ComandosTspl.daImagem(imagem)
  };

  /** Nas de etiqueta, a imagem ocupa o papel inteiro, e a margem da senha fica dentro dela. */
  open fun pontosDeLargura(larguraDoPapelMm: Int): Int = larguraDoPapelMm * PONTOS_POR_MM
  open fun margemLateralMm(margemDaSenhaMm: Double): Double = margemDaSenhaMm
  abstract fun comandos(imagem: ImagemMonocromatica): ByteArray

  companion object {
    const val PONTOS_POR_MM = 8
    private val EPL_PELO_NOME = Regex("""(tlp|lp)\s*-?\s*28\d\d""", RegexOption.IGNORE_CASE)
    /** As 28xx "-Z" e as que dizem ZPL no nome falam ZPL (a mesma regra do programa do computador). */
    private val ZPL_NAS_28XX = Regex("""ZPL|28\d\d\s*-?\s*Z\b""", RegexOption.IGNORE_CASE)
    private val ARGOX = Regex("""argox|pplb""", RegexOption.IGNORE_CASE)
    /** As TSC, as Elgin L42 e as Xprinter de etiqueta (XP-...B); as Xprinter de cupom (XP-58, XP-80) falam ESC/POS. */
    private val TSPL_PELO_NOME = Regex("""tspl|\btsc\b|l42|xp-?\d{3}b""", RegexOption.IGNORE_CASE)
    private val ZPL_PELO_NOME = Regex("""\b(zd|zt|gk|gc|gx|zq|qln|zt)\d{2,4}""", RegexOption.IGNORE_CASE)

    /** O palpite pelo nome; o administrador troca no app se a senha sair errada. */
    fun provavel(nomeDaImpressora: String): LinguagemDaImpressora = when {
      ZPL_NAS_28XX.containsMatchIn(nomeDaImpressora) -> ZPL
      EPL_PELO_NOME.containsMatchIn(nomeDaImpressora) -> EPL
      ARGOX.containsMatchIn(nomeDaImpressora) -> EPL
      TSPL_PELO_NOME.containsMatchIn(nomeDaImpressora) -> TSPL
      ZPL_PELO_NOME.containsMatchIn(nomeDaImpressora) -> ZPL
      else -> ESC_POS
    }
  }
}
