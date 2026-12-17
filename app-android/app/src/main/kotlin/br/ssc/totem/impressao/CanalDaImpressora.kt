package br.ssc.totem.impressao

import java.io.Closeable

/** A ligação aberta com a impressora, seja por rede, Bluetooth ou USB. */
interface CanalDaImpressora : Closeable {
  fun escrever(bytes: ByteArray)

  /** Um byte de resposta, ou null se a impressora não responder em [esperaMs] (muitas não respondem nada). */
  fun ler(esperaMs: Int): Int?
}
