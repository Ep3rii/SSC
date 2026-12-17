package br.ssc.totem.impressao

import java.net.InetSocketAddress
import java.net.Socket
import java.net.SocketTimeoutException

/** Térmica ou Zebra de rede na porta 9100 ("RAW"), como o servidor faz em server/impressoras/impressora-de-rede.js. */
class CanalDeRede(endereco: String, porta: Int) : CanalDaImpressora {
  private val conexao = Socket()

  init {
    try {
      conexao.connect(InetSocketAddress(endereco, porta), PRAZO_MS)
    } catch (erro: Exception) {
      conexao.close()
      throw IllegalStateException("A impressora $endereco:$porta não respondeu. Confira se está ligada e na rede.", erro)
    }
  }

  override fun escrever(bytes: ByteArray) {
    conexao.getOutputStream().apply { write(bytes); flush() }
  }

  override fun ler(esperaMs: Int): Int? {
    conexao.soTimeout = esperaMs
    return try {
      conexao.getInputStream().read().takeIf { it >= 0 }
    } catch (semResposta: SocketTimeoutException) {
      null
    }
  }

  override fun close() = conexao.close()

  private companion object {
    const val PRAZO_MS = 5_000
  }
}
