package br.ssc.totem.impressao

import android.Manifest
import android.annotation.SuppressLint
import android.app.PendingIntent
import android.bluetooth.BluetoothClass
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbManager
import android.os.Build

/**
 * As impressoras que o tablet alcança: Bluetooth pareadas, USB conectadas e as de rede cadastradas no app. A lista vai
 * ao servidor, e o painel escolhe uma delas para o totem.
 */
class ImpressorasDoAparelho(private val contexto: Context, private val impressorasDeRede: () -> List<String>) {
  private val usb = contexto.getSystemService(UsbManager::class.java)
  private val bluetooth = contexto.getSystemService(BluetoothManager::class.java)?.adapter

  fun listar(): List<ImpressoraDoAparelho> = doBluetooth() + doUsb() + daRede()

  fun abrir(impressora: ImpressoraDoAparelho): CanalDaImpressora = when (impressora.ligacao) {
    TipoDeLigacao.REDE -> impressora.endereco.split(':').let { (ip, porta) -> CanalDeRede(ip, porta.toInt()) }
    TipoDeLigacao.BLUETOOTH -> {
      val adaptador = bluetooth ?: throw IllegalStateException("Este tablet não tem Bluetooth.")
      if (!podeUsarBluetooth()) throw IllegalStateException("O SSC Totem não tem permissão para o Bluetooth: abra as configurações do app no tablet.")
      CanalBluetooth(adaptador, impressora.endereco, impressora.nome)
    }
    TipoDeLigacao.USB -> {
      val aparelho = aparelhoUsb(impressora) ?: throw IllegalStateException("A impressora ${impressora.nome} foi desconectada do tablet.")
      CanalUsb(usb!!, aparelho, impressora.nome)
    }
  }

  /** A janela do Android que pergunta se o app pode usar a impressora USB (sai daqui o "Imprimir teste" do app). */
  fun pedirPermissaoUsb(impressora: ImpressoraDoAparelho) {
    val aparelho = aparelhoUsb(impressora) ?: return
    if (usb!!.hasPermission(aparelho)) return
    val pedido = Intent(PERMISSAO_USB).setPackage(contexto.packageName)
    usb.requestPermission(aparelho, PendingIntent.getBroadcast(contexto, 0, pedido, PendingIntent.FLAG_MUTABLE))
  }

  fun podeUsarBluetooth(): Boolean = Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
    contexto.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED

  /**
   * O que impede uma impressora de aparecer, para as configurações do app mostrarem: Bluetooth desligado ou sem
   * permissão, nada no USB ou um aparelho USB que não é impressora.
   */
  @SuppressLint("MissingPermission") // conferida em podeUsarBluetooth()
  fun diagnostico(): List<String> {
    val adaptador = bluetooth
    val doBluetooth = when {
      adaptador == null -> "Bluetooth: este tablet não tem."
      !podeUsarBluetooth() -> "Bluetooth: sem permissão. Permita \"Dispositivos próximos\" para o SSC Totem nas configurações do Android."
      !adaptador.isEnabled -> "Bluetooth: desligado no tablet."
      else -> "Bluetooth: ${adaptador.bondedDevices.size} pareado(s); ${doBluetooth().size} pode(m) ser impressora. Pareie a impressora nas configurações do Android."
    }
    val aparelhosUsb = usb?.deviceList?.values.orEmpty()
    val doUsb = if (aparelhosUsb.isEmpty()) "USB: nada conectado (use um cabo OTG)." else "USB: ${aparelhosUsb.size} aparelho(s), ${doUsb().size} impressora(s)."
    return listOf(doBluetooth, doUsb)
  }

  /**
   * Pareados que podem ser impressora: tudo, menos o que com certeza não é (fones, celulares, computadores, relógios,
   * teclados e mouses). Muitas térmicas não informam a categoria, ou informam uma qualquer.
   */
  @SuppressLint("MissingPermission") // conferida em podeUsarBluetooth()
  private fun doBluetooth(): List<ImpressoraDoAparelho> {
    val adaptador = bluetooth ?: return emptyList()
    if (!podeUsarBluetooth() || !adaptador.isEnabled) return emptyList()
    return adaptador.bondedDevices.filter { (it.bluetoothClass?.majorDeviceClass ?: BluetoothClass.Device.Major.UNCATEGORIZED) !in NAO_SAO_IMPRESSORAS }.map {
      // o fim do endereço separa duas impressoras do mesmo modelo
      val nome = "${TipoDeLigacao.BLUETOOTH.rotulo} · ${it.name ?: "Impressora"} (${it.address.takeLast(5)})"
      ImpressoraDoAparelho("bt:${it.address}", nome, TipoDeLigacao.BLUETOOTH, it.address)
    }
  }

  private fun doUsb(): List<ImpressoraDoAparelho> = usb?.deviceList?.values.orEmpty()
    .filter { CanalUsb.interfaceDeImpressao(it) != null }
    .map {
      val endereco = "%04x:%04x".format(it.vendorId, it.productId)
      val nome = "${TipoDeLigacao.USB.rotulo} · ${it.productName?.trim()?.ifEmpty { null } ?: endereco}"
      ImpressoraDoAparelho("usb:$endereco", nome, TipoDeLigacao.USB, endereco)
    }

  private fun daRede(): List<ImpressoraDoAparelho> = impressorasDeRede().map { endereco ->
    val nome = "${TipoDeLigacao.REDE.rotulo} · ${endereco.removeSuffix(":$PORTA_RAW")}"
    ImpressoraDoAparelho("rede:$endereco", nome, TipoDeLigacao.REDE, endereco)
  }

  private fun aparelhoUsb(impressora: ImpressoraDoAparelho): UsbDevice? = usb?.deviceList?.values
    ?.firstOrNull { "%04x:%04x".format(it.vendorId, it.productId) == impressora.endereco }

  companion object {
    const val PORTA_RAW = 9100
    const val PERMISSAO_USB = "br.ssc.totem.PERMISSAO_USB"
    private val NAO_SAO_IMPRESSORAS = setOf(
      BluetoothClass.Device.Major.AUDIO_VIDEO, BluetoothClass.Device.Major.PHONE, BluetoothClass.Device.Major.COMPUTER,
      BluetoothClass.Device.Major.WEARABLE, BluetoothClass.Device.Major.HEALTH, BluetoothClass.Device.Major.TOY,
      // teclados, mouses e leitores de código: periféricos de entrada, nunca impressoras
      BluetoothClass.Device.Major.PERIPHERAL,
    )
  }
}
