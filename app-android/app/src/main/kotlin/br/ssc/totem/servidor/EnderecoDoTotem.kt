package br.ssc.totem.servidor

/**
 * O endereço do totem no servidor. "?app=android" faz o servidor imprimir a senha (no app o navegador não imprime
 * sem janela), e "&impressora=<id>", quando o painel já escolheu, manda a senha para a impressora deste tablet.
 */
object EnderecoDoTotem {
  fun para(estado: EstadoDaLigacao): String? {
    val servidor = estado.servidor ?: return null
    return "$servidor/totem/?app=android" + (estado.impressoraDoTotem?.let { "&impressora=$it" } ?: "")
  }
}
