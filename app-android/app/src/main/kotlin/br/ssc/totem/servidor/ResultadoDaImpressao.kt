package br.ssc.totem.servidor

import org.json.JSONObject

/** O que o app responde ao servidor depois de tentar imprimir; [situacao]: ok ou pouco_papel. */
data class ResultadoDaImpressao(val ok: Boolean, val erro: String?, val situacao: String?) {
  fun paraJson(): JSONObject = JSONObject().put("ok", ok).put("erro", erro ?: JSONObject.NULL).put("situacao", situacao ?: "ok")
}
