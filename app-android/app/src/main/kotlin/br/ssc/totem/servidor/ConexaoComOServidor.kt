package br.ssc.totem.servidor

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/** As chamadas do app ao servidor do SSC (as mesmas do programa do computador), com o id e o segredo do tablet. */
class ConexaoComOServidor(private val endereco: String, private val identidade: IdentidadeDoAparelho) : ConexaoDoLaco {
  override fun conectar(informacoes: InformacoesDoAparelho) = RespostaDaConexao.doJson(chamar("POST", "/conectar", informacoes.paraJson()))

  override fun proximoTrabalho(): TrabalhoDeImpressao? =
    chamar("GET", "/trabalho", null).optJSONObject("trabalho")?.let { TrabalhoDeImpressao.doJson(it) }

  override fun responder(id: String, resultado: ResultadoDaImpressao) {
    chamar("POST", "/trabalho/${java.net.URLEncoder.encode(id, "UTF-8")}", resultado.paraJson())
  }

  private fun chamar(metodo: String, caminho: String, corpo: JSONObject?): JSONObject {
    val conexao = URL("$endereco/api/programa-de-impressao$caminho").openConnection() as HttpURLConnection
    try {
      conexao.requestMethod = metodo
      conexao.connectTimeout = PRAZO_DA_LIGACAO_MS
      // o servidor segura o pedido até 25 s esperando uma senha; um pouco mais que isso e a conexão caiu
      conexao.readTimeout = PRAZO_DO_PEDIDO_MS
      conexao.setRequestProperty("Authorization", "Programa ${identidade.id}:${identidade.segredo}")
      if (corpo != null) {
        conexao.doOutput = true
        conexao.setRequestProperty("Content-Type", "application/json")
        conexao.outputStream.use { it.write(corpo.toString().toByteArray()) }
      }
      val status = conexao.responseCode
      val texto = (if (status < 400) conexao.inputStream else conexao.errorStream)?.bufferedReader()?.use { it.readText() }.orEmpty()
      val json = runCatching { JSONObject(texto) }.getOrDefault(JSONObject())
      if (status >= 400) throw ErroDoServidor(status, json.optString("erro").ifEmpty { "O servidor respondeu $status em $caminho." })
      return json
    } finally {
      conexao.disconnect()
    }
  }

  companion object {
    private const val PRAZO_DA_LIGACAO_MS = 5_000
    private const val PRAZO_DO_PEDIDO_MS = 35_000

    /** Se ali responde um servidor do SSC (GET /api/programa-de-impressao/ola). */
    fun ehOServidorDoSsc(endereco: String, prazoMs: Int): Boolean = runCatching {
      val conexao = URL("$endereco/api/programa-de-impressao/ola").openConnection() as HttpURLConnection
      conexao.connectTimeout = prazoMs
      conexao.readTimeout = prazoMs
      try {
        conexao.responseCode == 200 && JSONObject(conexao.inputStream.bufferedReader().use { it.readText() }).optBoolean("ssc")
      } finally {
        conexao.disconnect()
      }
    }.getOrDefault(false)
  }
}
