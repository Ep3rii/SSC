package br.ssc.totem.servidor

import org.json.JSONObject

/** Uma impressora deste aparelho, como aparece no painel; [situacao]: pronta, desligada... */
data class ImpressoraInformada(val nome: String, val padrao: Boolean, val situacao: String) {
  fun paraJson(): JSONObject = JSONObject().put("nome", nome).put("padrao", padrao).put("situacao", situacao)
}
