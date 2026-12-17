package br.ssc.totem.servidor

import org.json.JSONArray
import org.json.JSONObject

/** O que o app conta ao servidor ao se apresentar: o painel o mostra em "Computadores do totem". */
data class InformacoesDoAparelho(val computador: String, val versao: String, val impressoras: List<ImpressoraInformada>) {
  fun paraJson(): JSONObject = JSONObject()
    .put("computador", computador)
    .put("sistema", "android")
    .put("versao", versao)
    .put("impressoras", JSONArray(impressoras.map { it.paraJson() }))
}
