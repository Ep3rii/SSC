package br.ssc.totem.impressao

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothSocket
import java.util.UUID

/**
 * Impressora Bluetooth já pareada nas configurações do Android, pelo perfil serial (SPP), que é o das térmicas
 * portáteis e das Zebra com Bluetooth.
 */
@SuppressLint("MissingPermission") // quem abre confere a permissão BLUETOOTH_CONNECT (ImpressorasDoAparelho)
class CanalBluetooth(adaptador: BluetoothAdapter, endereco: String, private val nome: String) : CanalDaImpressora {
  private val conexao: BluetoothSocket

  init {
    val aparelho = adaptador.getRemoteDevice(endereco)
    adaptador.cancelDiscovery()
    conexao = try {
      aparelho.createRfcommSocketToServiceRecord(PERFIL_SERIAL).also { it.connect() }
    } catch (primeira: Exception) {
      // algumas térmicas baratas só aceitam a ligação sem criptografia
      try {
        aparelho.createInsecureRfcommSocketToServiceRecord(PERFIL_SERIAL).also { it.connect() }
      } catch (segunda: Exception) {
        throw IllegalStateException("A impressora Bluetooth $nome não respondeu. Confira se está ligada e perto do tablet.", segunda)
      }
    }
  }

  override fun escrever(bytes: ByteArray) {
    conexao.outputStream.apply { write(bytes); flush() }
    // fechar logo depois perde o fim da senha em várias térmicas: o Bluetooth ainda está mandando o que ficou no buffer
    Thread.sleep(maxOf(300L, bytes.size / BYTES_POR_MS))
  }

  override fun ler(esperaMs: Int): Int? {
    val ate = System.currentTimeMillis() + esperaMs
    while (System.currentTimeMillis() < ate) {
      if (conexao.inputStream.available() > 0) return conexao.inputStream.read()
      Thread.sleep(20)
    }
    return null
  }

  override fun close() = conexao.close()

  private companion object {
    val PERFIL_SERIAL: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
    /** ~20 KB/s: o Bluetooth clássico das térmicas, com folga. */
    const val BYTES_POR_MS = 20L
  }
}
