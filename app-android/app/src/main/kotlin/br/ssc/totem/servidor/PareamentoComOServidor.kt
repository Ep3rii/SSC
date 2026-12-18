package br.ssc.totem.servidor

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL

/**
 * O pareamento com o servidor: no primeiro contato o app baixa o certificado da autoridade da clínica e o fixa; dali
 * em diante fala só por HTTPS e só com quem apresenta um certificado assinado por ela. Um aparelho da rede que diga
 * ser o SSC não recebe o segredo do tablet. Igual ao programa do computador (programa-de-impressao/canal-do-servidor.js).
 * [lerPorHttp] devolve o corpo de um GET com status 200, ou null.
 */
class PareamentoComOServidor(private val lerPorHttp: (String) -> String?) {
  /** @param endereco onde a busca achou o servidor (http://ip:porta) */
  fun preparar(endereco: String, autoridadeFixada: String?): CanalDoServidor {
    val https = lerPorHttp("$endereco/api/https")?.let { runCatching { JSONObject(it) }.getOrNull() }
    val porta = https?.takeIf { it.optBoolean("automatico") }?.optInt("porta")?.takeIf { it > 0 }
    if (autoridadeFixada != null) {
      // depois do pareamento, nunca volta ao HTTP: seria o jeito de um impostor ler o segredo
      checkNotNull(porta) { "O servidor em $endereco não oferece a conexão segura com que este tablet foi pareado." }
      return CanalDoServidor(enderecoSeguro(endereco, porta), autoridadeFixada, nova = false)
    }
    // HTTPS automático desligado na clínica: continua como antes da 2.42
    if (porta == null) return CanalDoServidor(endereco, null, nova = false)
    val pem = checkNotNull(lerPorHttp("$endereco/certificado/ssc-certificado-clinica.pem")) { "O servidor em $endereco não entregou o certificado da clínica." }
    val recebida = CertificadoDaClinica.impressaoDigital(CertificadoDaClinica.doPem(pem))
    val esperada = https.optString("impressao_digital")
    check(recebida == esperada) { "O certificado da clínica em $endereco não confere: esperada a impressão digital $esperada, recebida $recebida." }
    return CanalDoServidor(enderecoSeguro(endereco, porta), pem, nova = true)
  }

  /** Na busca, um servidor só conta se responder pela conexão segura com o certificado fixado. Nunca lança. */
  fun confere(endereco: String, autoridadeFixada: String?): Boolean {
    if (!ConexaoComOServidor.ehOServidorDoSsc(endereco, PRAZO_DA_BUSCA_MS)) return false
    if (autoridadeFixada == null) return true
    val canal = runCatching { preparar(endereco, autoridadeFixada) }.getOrNull() ?: return false
    return ConexaoComOServidor.ehOServidorDoSsc(canal.base, PRAZO_DA_CONFERENCIA_MS, canal.fabrica)
  }

  companion object {
    private const val PRAZO_DA_BUSCA_MS = 800
    private const val PRAZO_DA_CONFERENCIA_MS = 3_000

    /** O mesmo host, na porta HTTPS. */
    fun enderecoSeguro(endereco: String, porta: Int): String = "https://${URI(endereco).host}:$porta"

    fun lerPorHttp(url: String): String? = runCatching {
      val conexao = URL(url).openConnection() as HttpURLConnection
      conexao.connectTimeout = PRAZO_DA_CONFERENCIA_MS
      conexao.readTimeout = PRAZO_DA_CONFERENCIA_MS
      try {
        if (conexao.responseCode == 200) conexao.inputStream.bufferedReader().use { it.readText() } else null
      } finally {
        conexao.disconnect()
      }
    }.getOrNull()
  }
}
