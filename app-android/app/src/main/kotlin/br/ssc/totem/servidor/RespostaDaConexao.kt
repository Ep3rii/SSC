package br.ssc.totem.servidor

import org.json.JSONObject

/**
 * A resposta ao se apresentar. [impressoraDoTotem]: o id, no SSC, da impressora deste aparelho (a padrão dele, ou a
 * primeira); o totem do app abre com /totem/?impressora=<id>, para a senha sair aqui e não na padrão da clínica.
 */
data class RespostaDaConexao(val aprovado: Boolean, val impressoraDoTotem: Int?) {
  companion object {
    fun doJson(json: JSONObject): RespostaDaConexao {
      val impressoras = json.optJSONArray("impressoras")
      val lista = if (impressoras == null) emptyList() else List(impressoras.length()) { impressoras.getJSONObject(it) }
      val escolhida = lista.firstOrNull { it.optBoolean("padrao") } ?: lista.firstOrNull()
      return RespostaDaConexao(json.optBoolean("aprovado"), escolhida?.getInt("id"))
    }
  }
}
