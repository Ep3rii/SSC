package br.ssc.totem.telas

import android.app.Activity
import android.app.AlertDialog
import android.widget.ScrollView

/**
 * Os componentes de código aberto que vão dentro do app, com o texto das licenças deles (a Apache 2.0 pede que a
 * cópia acompanhe o app). O texto fica em assets/licencas-de-terceiros.txt.
 */
class JanelaDasLicencas(private val atividade: Activity, private val elementos: ElementosDaTela) {
  fun abrir() {
    val texto = runCatching { atividade.assets.open(ARQUIVO).bufferedReader().use { it.readText() } }
      .getOrDefault("O arquivo das licenças não foi encontrado neste app.")
    val conteudo = elementos.texto(texto).apply {
      textSize = 12f
      setTextIsSelectable(true)
      setPadding(elementos.dp(20), elementos.dp(8), elementos.dp(20), elementos.dp(8))
    }
    AlertDialog.Builder(atividade)
      .setTitle("Licenças de terceiros")
      .setView(ScrollView(atividade).apply { addView(conteudo) })
      .setPositiveButton("Fechar", null)
      .show()
  }

  companion object {
    const val ARQUIVO = "licencas-de-terceiros.txt"
  }
}
