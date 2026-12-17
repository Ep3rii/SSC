package br.ssc.totem.servidor

import java.net.Inet4Address
import java.net.NetworkInterface
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/** Procura o servidor do SSC na rede do tablet: o salvo primeiro, depois a /24 de cada IP, em lotes. */
object BuscaDoServidor {
  /** Perguntas ao mesmo tempo: a rede inteira em poucos segundos, sem afogar o Wi-Fi da clínica. */
  private const val PERGUNTAS_POR_VEZ = 64
  private const val PRAZO_DA_PERGUNTA_MS = 800

  fun procurar(salvo: String?, portas: List<Int> = listOf(EnderecosDaBusca.PORTA_PADRAO)): String? {
    val enderecos = EnderecosDaBusca.paraProcurar(salvo, ipsDoAparelho(), portas)
    val perguntas = Executors.newFixedThreadPool(PERGUNTAS_POR_VEZ)
    try {
      for (lote in enderecos.chunked(PERGUNTAS_POR_VEZ)) {
        val respostas = perguntas.invokeAll(lote.map { endereco -> Callable { ConexaoComOServidor.ehOServidorDoSsc(endereco, PRAZO_DA_PERGUNTA_MS) } })
        val indice = respostas.indexOfFirst { it.get() }
        if (indice >= 0) return lote[indice]
      }
      return null
    } finally {
      perguntas.shutdownNow()
      perguntas.awaitTermination(1, TimeUnit.SECONDS)
    }
  }

  private fun ipsDoAparelho(): List<String> = NetworkInterface.getNetworkInterfaces().toList()
    .filter { it.isUp && !it.isLoopback }
    .flatMap { it.inetAddresses.toList() }
    .filterIsInstance<Inet4Address>()
    .mapNotNull { it.hostAddress }
}
