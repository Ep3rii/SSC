package br.ssc.totem.impressao

import org.json.JSONObject

/** A senha que o servidor manda para imprimir: papel (58 ou 80 mm), margem e os trechos. */
data class SenhaDesenhada(val largura: Int, val margemMm: Double, val blocos: List<BlocoDaSenha>) {
  companion object {
    fun doJson(json: JSONObject): SenhaDesenhada {
      val blocos = json.getJSONArray("blocos")
      return SenhaDesenhada(
        largura = json.getInt("largura"),
        margemMm = json.optDouble("margemMm", 4.0),
        blocos = (0 until blocos.length()).mapNotNull { BlocoDaSenha.doJson(blocos.getJSONObject(it)) },
      )
    }
  }
}
