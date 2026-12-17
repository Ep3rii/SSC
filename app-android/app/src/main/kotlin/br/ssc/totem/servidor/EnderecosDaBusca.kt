package br.ssc.totem.servidor

/**
 * Onde procurar o servidor do SSC: o endereço salvo e a rede local de cada IP privado do aparelho (igual ao programa
 * do computador, programa-de-impressao/encontrar-o-servidor.js; aqui sem o 127.0.0.1, o servidor nunca roda no tablet).
 */
object EnderecosDaBusca {
  const val PORTA_PADRAO = 3000
  private val IP_PRIVADO = Regex("""^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)\d+\.\d+$|^(10\.)\d+\.\d+\.\d+$""")

  fun paraProcurar(salvo: String?, ips: List<String>, portas: List<Int>): List<String> {
    val prefixos = ips.filter { IP_PRIVADO.matches(it) }.map { it.substringBeforeLast('.') }.distinct()
    val vizinhos = prefixos.flatMap { prefixo -> (1..254).map { "$prefixo.$it" } }
    val enderecos = vizinhos.flatMap { ip -> portas.map { "http://$ip:$it" } }
    return (listOfNotNull(salvo) + enderecos).distinct()
  }

  /** O que o administrador digitou ("192.168.0.9", "http://servidor:8080/") como http://host:porta; null se vazio. */
  fun normalizar(digitado: String): String? {
    val limpo = digitado.trim().trimEnd('/')
    if (limpo.isEmpty()) return null
    val comEsquema = if (limpo.contains("://")) limpo else "http://$limpo"
    val semEsquema = comEsquema.substringAfter("://")
    return if (semEsquema.contains(':')) comEsquema else "$comEsquema:$PORTA_PADRAO"
  }
}
