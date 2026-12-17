package br.ssc.totem.servidor

import br.ssc.totem.impressao.SenhaDesenhada
import org.json.JSONObject

/** Uma senha para imprimir, na impressora deste aparelho escolhida no painel (pelo nome que o app informou). */
data class TrabalhoDeImpressao(val id: String, val impressora: String, val senha: SenhaDesenhada) {
  companion object {
    fun doJson(json: JSONObject) = TrabalhoDeImpressao(json.getString("id"), json.getString("impressora"), SenhaDesenhada.doJson(json.getJSONObject("senha")))
  }
}
