package br.ssc.totem.seguranca

import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

/**
 * O PIN que protege as configurações do totem: os toques secretos são fáceis de descobrir olhando alguém usar, e nas
 * configurações dá para trocar o servidor do tablet. O PIN é curto, então o que segura um curioso é o limite de
 * tentativas: a cada 5 erros seguidos, o PIN trava por 1 minuto, e cada nova série trava pelo dobro (até 15 minutos).
 * Esquecido o PIN, a saída é apagar os dados do app no Android (e aprovar o tablet de novo no painel).
 */
class SenhaDasConfiguracoes(private val guardada: SenhaGuardada, private val agora: () -> Long) {
  fun definida(): Boolean = guardada.resumoDoPin != null

  /** @throws IllegalArgumentException se o PIN não tiver de 4 a 8 algarismos */
  fun definir(pin: String) {
    require(FORMATO.matches(pin)) { "O PIN precisa ter de 4 a 8 algarismos (recebidos ${pin.length} caracteres)." }
    val sal = ByteArray(16).also { SecureRandom().nextBytes(it) }
    guardada.salDoPin = sal.emHexadecimal()
    guardada.resumoDoPin = resumir(pin, sal)
    guardada.errosDoPin = 0
    guardada.pinBloqueadoAte = 0
  }

  fun remover() {
    guardada.resumoDoPin = null
    guardada.salDoPin = null
    guardada.errosDoPin = 0
    guardada.pinBloqueadoAte = 0
  }

  fun conferir(pin: String): ResultadoDoPin {
    val resumo = guardada.resumoDoPin ?: return ResultadoDoPin.Certo
    val faltam = guardada.pinBloqueadoAte - agora()
    // mais que o maior bloqueio: o relógio do tablet foi corrigido para trás, e o bloqueio já não vale
    if (faltam in 1..BLOQUEIO_MAXIMO_MS) return ResultadoDoPin.Bloqueado(segundosArredondados(faltam))
    val sal = guardada.salDoPin.orEmpty().deHexadecimal()
    if (MessageDigest.isEqual(resumir(pin, sal).toByteArray(), resumo.toByteArray())) {
      guardada.errosDoPin = 0
      guardada.pinBloqueadoAte = 0
      return ResultadoDoPin.Certo
    }
    return registrarErro()
  }

  private fun registrarErro(): ResultadoDoPin {
    val erros = guardada.errosDoPin + 1
    guardada.errosDoPin = erros
    if (erros % TENTATIVAS != 0) return ResultadoDoPin.Errado(TENTATIVAS - erros % TENTATIVAS)
    val serie = erros / TENTATIVAS
    val bloqueio = minOf(BLOQUEIO_INICIAL_MS shl minOf(serie - 1, 10), BLOQUEIO_MAXIMO_MS)
    guardada.pinBloqueadoAte = agora() + bloqueio
    return ResultadoDoPin.Bloqueado(segundosArredondados(bloqueio))
  }

  private fun resumir(pin: String, sal: ByteArray): String {
    val especificacao = PBEKeySpec(pin.toCharArray(), sal, ITERACOES, 256)
    return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(especificacao).encoded.emHexadecimal()
  }

  private fun segundosArredondados(ms: Long) = (ms + 999) / 1000

  private fun ByteArray.emHexadecimal() = joinToString("") { "%02x".format(it) }

  private fun String.deHexadecimal() = chunked(2).map { it.toInt(16).toByte() }.toByteArray()

  private companion object {
    val FORMATO = Regex("[0-9]{4,8}")
    const val TENTATIVAS = 5
    const val BLOQUEIO_INICIAL_MS = 60_000L
    const val BLOQUEIO_MAXIMO_MS = 15 * 60_000L
    const val ITERACOES = 20_000
  }
}
