package br.ssc.totem.telas

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import br.ssc.totem.AppDoTotem
import br.ssc.totem.BuildConfig
import br.ssc.totem.impressao.ImpressoraDoAparelho
import br.ssc.totem.impressao.ImpressorasDoAparelho
import br.ssc.totem.impressao.SenhaDeTeste
import br.ssc.totem.servidor.EstadoDaLigacao
import br.ssc.totem.servidor.FaseDaLigacao

/** As configurações do app, para a recepção: servidor, nome no painel, impressoras, modo quiosque e PIN. */
class ConfiguracoesActivity : Activity() {
  private val app get() = application as AppDoTotem
  private val elementos by lazy { ElementosDaTela(this) }
  private val secaoDoPin by lazy { SecaoDoPin(this, elementos, app.senhaDasConfiguracoes) }
  private val listaDeImpressoras by lazy { ListaDeImpressoras(elementos, app.preferencias, ::imprimirTeste, ::removerDaRede) }
  private lateinit var situacao: TextView
  private lateinit var impressoras: LinearLayout
  private var papelDoTeste = 80
  private val aoMudar: (EstadoDaLigacao) -> Unit = { situacao.text = textoDaSituacao(it) + textoDaConexao(it) }

  override fun onCreate(estadoSalvo: Bundle?) {
    super.onCreate(estadoSalvo)
    val tela = elementos.coluna(16)
    montarServidor(tela)
    montarImpressoras(tela)
    montarQuiosque(tela)
    secaoDoPin.montar(tela)
    tela.addView(elementos.botao("Voltar ao totem") { finish() })
    tela.addView(elementos.dica("SSC Totem ${BuildConfig.VERSION_NAME} · aparelho ${app.preferencias.identidade().id.take(8)}"))
    tela.addView(elementos.botao("Licenças de terceiros") { JanelaDasLicencas(this, elementos).abrir() })
    // a partir do Android 15 o app desenha por baixo das barras: a tela de configurações deixa o espaço delas
    setContentView(ScrollView(this).apply { fitsSystemWindows = true; addView(tela) })
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !app.impressoras.podeUsarBluetooth()) {
      requestPermissions(arrayOf(Manifest.permission.BLUETOOTH_CONNECT), PEDIDO_DO_BLUETOOTH)
    }
    app.aoMudarALigacao(aoMudar)
  }

  override fun onResume() {
    super.onResume()
    atualizarImpressoras()
  }

  override fun onDestroy() {
    app.pararDeOuvir(aoMudar)
    super.onDestroy()
  }

  override fun onRequestPermissionsResult(pedido: Int, permissoes: Array<out String>, resultados: IntArray) = atualizarImpressoras()

  private fun montarServidor(tela: LinearLayout) {
    tela.addView(elementos.titulo("Servidor do SSC"))
    situacao = elementos.texto()
    tela.addView(situacao)
    val endereco = elementos.campo("Endereço (vazio: procurar na rede)", app.preferencias.servidorDigitado?.removePrefix("http://"), numerico = true)
    val nome = elementos.campo("Nome deste tablet no painel", app.preferencias.nomeDoAparelho)
    tela.addView(endereco)
    tela.addView(elementos.dica("Ex.: 192.168.0.10 ou 192.168.0.10:3000"))
    tela.addView(nome)
    tela.addView(elementos.botao("Salvar e conectar") {
      app.preferencias.servidorDigitado = AppDoTotem.normalizarServidor(endereco.text.toString())
      app.preferencias.nomeDoAparelho = nome.text.toString()
      app.reiniciarLigacao()
      Toast.makeText(this, "Salvo. Conectando ao servidor…", Toast.LENGTH_SHORT).show()
    })
  }

  private fun montarImpressoras(tela: LinearLayout) {
    tela.addView(elementos.titulo("Impressoras deste tablet"))
    tela.addView(elementos.dica("Depois de aprovar o tablet no painel (Configurações › Impressoras do totem), escolha lá a impressora da senha. " +
      "Aqui, confira a linguagem de cada uma com o teste."))
    tela.addView(elementos.escolha(listOf(80, 58), papelDoTeste, { "Papel do teste: $it mm" }) { papelDoTeste = it })
    impressoras = elementos.coluna(0)
    tela.addView(impressoras)
    tela.addView(elementos.botao("Atualizar a lista") { atualizarImpressoras() })
    val enderecoDeRede = elementos.campo("IP da impressora de rede (porta 9100)", null, numerico = true)
    tela.addView(enderecoDeRede)
    tela.addView(elementos.botao("Adicionar impressora de rede") {
      val digitado = enderecoDeRede.text.toString().trim()
      if (digitado.isEmpty()) return@botao
      val comPorta = if (digitado.contains(':')) digitado else "$digitado:${ImpressorasDoAparelho.PORTA_RAW}"
      app.preferencias.impressorasDeRede = app.preferencias.impressorasDeRede + comPorta
      enderecoDeRede.setText("")
      atualizarImpressoras()
      app.reiniciarLigacao()
    })
  }

  private fun montarQuiosque(tela: LinearLayout) {
    tela.addView(elementos.titulo("Modo quiosque"))
    tela.addView(elementos.dica("Para o totem abrir sozinho ao ligar o tablet, e o botão Início voltar a ele, escolha o SSC Totem como app de início " +
      "(Configurações do Android › Apps › Apps padrão › App de início). Fixar na tela impede o paciente de sair do totem."))
    val fixar = elementos.botao("") {}
    val rotular = { fixar.text = if (app.preferencias.fixarNaTela) "Soltar o totem da tela" else "Fixar o totem na tela" }
    fixar.setOnClickListener {
      app.preferencias.fixarNaTela = !app.preferencias.fixarNaTela
      if (!app.preferencias.fixarNaTela) runCatching { stopLockTask() }
      rotular()
    }
    rotular()
    tela.addView(fixar)
    tela.addView(elementos.botao("Abrir as configurações do Android") { startActivity(Intent(Settings.ACTION_SETTINGS)) })
  }

  private fun atualizarImpressoras() = listaDeImpressoras.preencher(impressoras, app.impressoras.listar(), app.impressoras.diagnostico())

  private fun imprimirTeste(impressora: ImpressoraDoAparelho) {
    app.impressoras.pedirPermissaoUsb(impressora)
    val senha = SenhaDeTeste.para(papelDoTeste, app.preferencias.linguagem(impressora), impressora.nome)
    Toast.makeText(this, "Imprimindo o teste…", Toast.LENGTH_SHORT).show()
    Thread {
      val resultado = runCatching { app.impressao.imprimirEm(impressora, senha) }
      val mensagem = resultado.fold({ if (it.ok) "Teste enviado à impressora." else it.erro.orEmpty() }, { it.message ?: "A impressora não imprimiu." })
      runOnUiThread { Toast.makeText(this, mensagem, Toast.LENGTH_LONG).show() }
    }.start()
  }

  private fun removerDaRede(impressora: ImpressoraDoAparelho) {
    app.preferencias.impressorasDeRede = app.preferencias.impressorasDeRede - impressora.endereco
    atualizarImpressoras()
    app.reiniciarLigacao()
  }

  private fun textoDaSituacao(estado: EstadoDaLigacao) = when (estado.fase) {
    FaseDaLigacao.CONECTADO -> "Conectado a ${estado.servidor}." + (estado.impressoraDoTotem?.let { "" } ?: " O painel ainda não escolheu a impressora deste tablet.")
    FaseDaLigacao.AGUARDANDO_APROVACAO -> "Achado em ${estado.servidor}. Aprove este tablet no painel: Configurações › Impressoras do totem."
    FaseDaLigacao.SEM_SERVIDOR -> "Servidor não encontrado na rede. Digite o endereço abaixo."
    FaseDaLigacao.FALHA -> "Sem conexão com ${estado.servidor}: ${estado.mensagem.orEmpty()}"
    FaseDaLigacao.PROCURANDO -> "Procurando o servidor na rede…"
  }

  /** O código precisa ser o mesmo que o painel mostra ao lado deste tablet (Configurações › Impressoras do totem). */
  private fun textoDaConexao(estado: EstadoDaLigacao): String {
    val codigo = app.codigoDeVerificacao()
    if (codigo != null) return "\nConexão segura. Código de verificação: $codigo (confira se é o mesmo no painel)."
    return if (estado.fase == FaseDaLigacao.CONECTADO || estado.fase == FaseDaLigacao.AGUARDANDO_APROVACAO) {
      "\nConexão sem criptografia: o servidor não usa o HTTPS automático."
    } else {
      ""
    }
  }

  private companion object {
    const val PEDIDO_DO_BLUETOOTH = 1
  }
}
