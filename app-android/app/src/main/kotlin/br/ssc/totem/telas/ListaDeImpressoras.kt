package br.ssc.totem.telas

import android.widget.LinearLayout
import br.ssc.totem.PreferenciasDoApp
import br.ssc.totem.impressao.ImpressoraDoAparelho
import br.ssc.totem.impressao.LinguagemDaImpressora
import br.ssc.totem.impressao.TipoDeLigacao

/** Uma linha por impressora do tablet: o nome, a linguagem dela, o teste e (nas de rede) a remoção. */
class ListaDeImpressoras(
  private val elementos: ElementosDaTela,
  private val preferencias: PreferenciasDoApp,
  private val aoTestar: (ImpressoraDoAparelho) -> Unit,
  private val aoRemover: (ImpressoraDoAparelho) -> Unit,
) {
  /** [diagnostico]: por que uma impressora pode não aparecer (Bluetooth desligado, nada no USB...). */
  fun preencher(lista: LinearLayout, impressoras: List<ImpressoraDoAparelho>, diagnostico: List<String>) {
    lista.removeAllViews()
    if (impressoras.isEmpty()) {
      lista.addView(elementos.dica("Nenhuma impressora. Pareie a impressora Bluetooth nas configurações do Android, ligue a USB no tablet ou cadastre uma de rede abaixo."))
    }
    impressoras.forEach { lista.addView(linha(it)) }
    diagnostico.forEach { lista.addView(elementos.dica(it)) }
  }

  private fun linha(impressora: ImpressoraDoAparelho) = elementos.coluna(4).apply {
    addView(elementos.texto(impressora.nome, negrito = true))
    addView(elementos.escolha(LinguagemDaImpressora.entries, preferencias.linguagem(impressora), { it.nome }) {
      preferencias.definirLinguagem(impressora, it)
    })
    addView(elementos.linha().apply {
      addView(elementos.botao("Imprimir teste") { aoTestar(impressora) })
      if (impressora.ligacao == TipoDeLigacao.REDE) addView(elementos.botao("Remover") { aoRemover(impressora) })
    })
  }
}
