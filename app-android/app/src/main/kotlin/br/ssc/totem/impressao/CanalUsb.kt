package br.ssc.totem.impressao

import android.hardware.usb.UsbConstants
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbDeviceConnection
import android.hardware.usb.UsbEndpoint
import android.hardware.usb.UsbInterface
import android.hardware.usb.UsbManager

/** Impressora no USB do tablet (cabo OTG): os comandos vão direto pelo endpoint de saída, sem driver. */
class CanalUsb(gerenciador: UsbManager, aparelho: UsbDevice, private val nome: String) : CanalDaImpressora {
  private val interfaceDaImpressora: UsbInterface = interfaceDeImpressao(aparelho)
    ?: throw IllegalStateException("O aparelho USB $nome não é uma impressora.")
  private val saida: UsbEndpoint = endpoint(interfaceDaImpressora, UsbConstants.USB_DIR_OUT)!!
  private val entrada: UsbEndpoint? = endpoint(interfaceDaImpressora, UsbConstants.USB_DIR_IN)
  private val conexao: UsbDeviceConnection

  init {
    if (!gerenciador.hasPermission(aparelho)) {
      throw IllegalStateException("O SSC Totem não tem permissão para usar a impressora USB $nome: no tablet, abra as configurações do app e toque em Imprimir teste.")
    }
    conexao = gerenciador.openDevice(aparelho) ?: throw IllegalStateException("A impressora USB $nome não abriu. Desconecte e conecte o cabo.")
    conexao.claimInterface(interfaceDaImpressora, true)
  }

  override fun escrever(bytes: ByteArray) {
    for (inicio in bytes.indices step PEDACO) {
      val tamanho = minOf(PEDACO, bytes.size - inicio)
      val enviados = conexao.bulkTransfer(saida, bytes, inicio, tamanho, PRAZO_MS)
      if (enviados < 0) throw IllegalStateException("A impressora USB $nome parou de receber. Confira o papel e o cabo.")
    }
  }

  override fun ler(esperaMs: Int): Int? {
    val ponto = entrada ?: return null
    val resposta = ByteArray(ponto.maxPacketSize)
    val lidos = conexao.bulkTransfer(ponto, resposta, resposta.size, esperaMs)
    return if (lidos > 0) resposta[0].toInt() and 0xff else null
  }

  override fun close() {
    conexao.releaseInterface(interfaceDaImpressora)
    conexao.close()
  }

  companion object {
    private const val PEDACO = 16 * 1024
    private const val PRAZO_MS = 5_000

    /** A interface de impressora (classe 7); as térmicas sem classe definida usam a de fabricante (255) com saída em bloco. */
    fun interfaceDeImpressao(aparelho: UsbDevice): UsbInterface? = (0 until aparelho.interfaceCount).map { aparelho.getInterface(it) }
      .filter { endpoint(it, UsbConstants.USB_DIR_OUT) != null }
      .let { candidatas -> candidatas.firstOrNull { it.interfaceClass == UsbConstants.USB_CLASS_PRINTER } ?: candidatas.firstOrNull { it.interfaceClass == UsbConstants.USB_CLASS_VENDOR_SPEC } }

    private fun endpoint(interfaceUsb: UsbInterface, direcao: Int): UsbEndpoint? = (0 until interfaceUsb.endpointCount).map { interfaceUsb.getEndpoint(it) }
      .firstOrNull { it.type == UsbConstants.USB_ENDPOINT_XFER_BULK && it.direction == direcao }
  }
}
