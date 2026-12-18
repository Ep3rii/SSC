package br.ssc.totem.telas

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import br.ssc.totem.AppDoTotem
import br.ssc.totem.servidor.EnderecoDoTotem
import br.ssc.totem.servidor.EstadoDaLigacao
import br.ssc.totem.servidor.FaseDaLigacao

/**
 * O totem: a página /totem/ do servidor em tela cheia. Enquanto o servidor não é achado, mostra o que está
 * acontecendo e um botão para configurar; depois, as configurações só abrem pelo gesto escondido (ToquesSecretos).
 * Nos dois caminhos, com PIN definido, ele é pedido antes (PedidoDoPin).
 */
class TotemActivity : Activity() {
  private val app get() = application as AppDoTotem
  private val elementos by lazy { ElementosDaTela(this) }
  private val toques by lazy { ToquesSecretos(elementos.dp(80).toFloat()) }
  private val pedidoDoPin by lazy { PedidoDoPin(this, elementos, app.senhaDasConfiguracoes) }
  private lateinit var navegador: WebView
  private lateinit var aviso: LinearLayout
  private lateinit var textoDoAviso: TextView
  private var enderecoCarregado: String? = null
  private val aoMudar: (EstadoDaLigacao) -> Unit = { mostrar(it) }

  override fun onCreate(estadoSalvo: Bundle?) {
    super.onCreate(estadoSalvo)
    navegador = criarNavegador()
    textoDoAviso = elementos.texto().apply { gravity = Gravity.CENTER; textSize = 22f }
    aviso = elementos.coluna(32).apply {
      gravity = Gravity.CENTER
      setBackgroundColor(Color.WHITE)
      addView(textoDoAviso)
      addView(elementos.botao("Configurar") { abrirConfiguracoes() })
    }
    setContentView(FrameLayout(this).apply { addView(navegador); addView(aviso) })
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      // o "voltar" do Android não tira o paciente do totem
      onBackInvokedDispatcher.registerOnBackInvokedCallback(0) {}
    }
    app.aoMudarALigacao(aoMudar)
    // sem a permissão, as impressoras Bluetooth pareadas nem aparecem na lista que vai ao painel
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !app.impressoras.podeUsarBluetooth()) {
      requestPermissions(arrayOf(Manifest.permission.BLUETOOTH_CONNECT), PEDIDO_DO_BLUETOOTH)
    }
  }

  override fun onResume() {
    super.onResume()
    ModoQuiosque.aplicar(window)
    if (app.preferencias.fixarNaTela) runCatching { startLockTask() }
  }

  override fun onWindowFocusChanged(temFoco: Boolean) {
    super.onWindowFocusChanged(temFoco)
    if (temFoco) ModoQuiosque.aplicar(window)
  }

  override fun onDestroy() {
    app.pararDeOuvir(aoMudar)
    navegador.destroy()
    super.onDestroy()
  }

  @Deprecated("Android 12 e anteriores")
  @Suppress("DEPRECATION")
  @SuppressLint("MissingSuperCall")
  override fun onBackPressed() = Unit

  override fun dispatchTouchEvent(evento: MotionEvent): Boolean {
    if (evento.actionMasked == MotionEvent.ACTION_DOWN && toques.registrar(evento.x, evento.y, SystemClock.uptimeMillis())) {
      abrirConfiguracoes()
      return true
    }
    return super.dispatchTouchEvent(evento)
  }

  @SuppressLint("SetJavaScriptEnabled") // a página é a do servidor do SSC da clínica
  private fun criarNavegador() = WebView(this).apply {
    settings.javaScriptEnabled = true
    settings.domStorageEnabled = true
    settings.mediaPlaybackRequiresUserGesture = false
    settings.textZoom = 100
    webViewClient = object : WebViewClient() {
      /** O WebView termina também a página de erro: só uma carga sem falha esconde o aviso. */
      private var falhou = false

      override fun onPageStarted(vista: WebView, endereco: String, icone: Bitmap?) {
        falhou = false
      }

      override fun onReceivedError(vista: WebView, pedido: WebResourceRequest, erro: WebResourceError) {
        if (!pedido.isForMainFrame) return
        falhou = true
        mostrarAviso("Sem conexão com o servidor do SSC.\nTentando de novo…", false)
        // tenta de novo daqui a pouco, no mesmo endereço
        postDelayed({ enderecoCarregado?.let { loadUrl(it) } }, NOVA_TENTATIVA_MS)
      }

      override fun onPageFinished(vista: WebView, endereco: String) {
        if (!falhou && enderecoCarregado != null) aviso.visibility = View.GONE
      }
    }
  }

  private fun mostrar(estado: EstadoDaLigacao) {
    val endereco = EnderecoDoTotem.para(estado)
    if (endereco == null) {
      mostrarAviso(textoDaFase(estado), true)
      return
    }
    if (endereco == enderecoCarregado) return
    enderecoCarregado = endereco
    navegador.loadUrl(endereco)
  }

  private fun textoDaFase(estado: EstadoDaLigacao) = when (estado.fase) {
    FaseDaLigacao.SEM_SERVIDOR -> "O servidor do SSC não foi encontrado na rede.\nConfira o Wi-Fi do tablet ou digite o endereço do servidor."
    FaseDaLigacao.FALHA -> "Sem conexão com o servidor do SSC: ${estado.mensagem.orEmpty()}"
    else -> "Procurando o servidor do SSC na rede…"
  }

  private fun mostrarAviso(texto: String, comBotao: Boolean) {
    textoDoAviso.text = texto
    aviso.getChildAt(1).visibility = if (comBotao) View.VISIBLE else View.GONE
    aviso.visibility = View.VISIBLE
  }

  private fun abrirConfiguracoes() = pedidoDoPin.pedir { startActivity(Intent(this, ConfiguracoesActivity::class.java)) }

  private companion object {
    const val NOVA_TENTATIVA_MS = 10_000L
    const val PEDIDO_DO_BLUETOOTH = 1
  }
}
