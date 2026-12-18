package br.ssc.totem

import android.app.Application
import android.os.Handler
import android.os.Looper
import br.ssc.totem.impressao.ImpressaoNoAparelho
import br.ssc.totem.impressao.ImpressorasDoAparelho
import br.ssc.totem.seguranca.SenhaDasConfiguracoes
import br.ssc.totem.servidor.BuscaDoServidor
import br.ssc.totem.servidor.CanalDoServidor
import br.ssc.totem.servidor.CertificadoDaClinica
import br.ssc.totem.servidor.ConexaoComOServidor
import br.ssc.totem.servidor.EnderecosDaBusca
import br.ssc.totem.servidor.EstadoDaLigacao
import br.ssc.totem.servidor.FaseDaLigacao
import br.ssc.totem.servidor.InformacoesDoAparelho
import br.ssc.totem.servidor.ManterConectado
import br.ssc.totem.servidor.PareamentoComOServidor

/**
 * Liga as peças do app (o único lugar que as cria) e mantém a ligação com o servidor numa thread própria enquanto o
 * app estiver aberto. O totem fica sempre na frente, então o Android não encerra o processo.
 */
class AppDoTotem : Application() {
  lateinit var preferencias: PreferenciasDoApp
    private set
  lateinit var impressoras: ImpressorasDoAparelho
    private set
  lateinit var impressao: ImpressaoNoAparelho
    private set
  lateinit var senhaDasConfiguracoes: SenhaDasConfiguracoes
    private set

  @Volatile
  var estado = EstadoDaLigacao(FaseDaLigacao.PROCURANDO)
    private set
  private val ouvintes = mutableListOf<(EstadoDaLigacao) -> Unit>()
  private val principal = Handler(Looper.getMainLooper())
  private val pareamento = PareamentoComOServidor(PareamentoComOServidor::lerPorHttp)

  /** Trocar o servidor nas configurações começa outra ligação; a anterior para na próxima volta do laço. */
  @Volatile
  private var geracao = 0

  override fun onCreate() {
    super.onCreate()
    preferencias = PreferenciasDoApp(this)
    impressoras = ImpressorasDoAparelho(this) { preferencias.impressorasDeRede }
    impressao = ImpressaoNoAparelho(impressoras) { preferencias.linguagem(it) }
    senhaDasConfiguracoes = SenhaDasConfiguracoes(preferencias, System::currentTimeMillis)
    reiniciarLigacao()
  }

  fun aoMudarALigacao(ouvinte: (EstadoDaLigacao) -> Unit) {
    ouvintes += ouvinte
    ouvinte(estado)
  }

  fun pararDeOuvir(ouvinte: (EstadoDaLigacao) -> Unit) {
    ouvintes -= ouvinte
  }

  fun reiniciarLigacao() {
    val minha = ++geracao
    val ativo = { geracao == minha }
    val laco = ManterConectado(
      procurarServidor = { procurarServidor() },
      criarConexao = { ConexaoComOServidor(canalPara(it), preferencias.identidade()) },
      informacoes = { InformacoesDoAparelho(preferencias.nomeDoAparelho, BuildConfig.VERSION_NAME, impressao.paraOServidor()) },
      imprimir = { impressao.imprimir(it) },
      esperar = { ms -> esperarEnquanto(ms, ativo) },
      ativo = ativo,
      agora = { System.currentTimeMillis() },
      aoMudar = { novo -> if (ativo()) publicar(novo) },
    )
    Thread({ laco.rodar() }, "ssc-ligacao-$minha").apply { isDaemon = true }.start()
  }

  private fun procurarServidor(): String? {
    preferencias.servidorDigitado?.let { return it }
    return BuscaDoServidor.procurar(preferencias.servidorAchado, { pareamento.confere(it, preferencias.autoridadeDoServidor) })
      ?.also { preferencias.servidorAchado = it }
  }

  /** No primeiro contato fixa o certificado da clínica; depois, só o usa. Roda na thread da ligação. */
  private fun canalPara(endereco: String): CanalDoServidor {
    val canal = pareamento.preparar(endereco, preferencias.autoridadeDoServidor)
    if (canal.nova) preferencias.autoridadeDoServidor = canal.autoridadePem
    return canal
  }

  /** O código que o painel mostra ao lado deste tablet; null enquanto não estiver pareado. */
  fun codigoDeVerificacao(): String? = preferencias.autoridadeDoServidor?.let {
    CertificadoDaClinica.codigoDeVerificacao(CertificadoDaClinica.doPem(it).encoded, preferencias.identidade().id)
  }

  /** Durante a busca, o totem continua no servidor de antes: a tela só muda quando outro servidor é achado. */
  private fun publicar(novo: EstadoDaLigacao) {
    estado = if (novo.servidor == null) novo.copy(servidor = estado.servidor, impressoraDoTotem = estado.impressoraDoTotem) else novo
    principal.post { ouvintes.toList().forEach { it(estado) } }
  }

  private fun esperarEnquanto(ms: Long, ativo: () -> Boolean) {
    val ate = System.currentTimeMillis() + ms
    while (ativo() && System.currentTimeMillis() < ate) Thread.sleep(200)
  }

  companion object {
    fun normalizarServidor(digitado: String) = EnderecosDaBusca.normalizar(digitado)
  }
}
