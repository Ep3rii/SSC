package br.ssc.totem

import android.app.Application
import android.os.Handler
import android.os.Looper
import br.ssc.totem.impressao.ImpressaoNoAparelho
import br.ssc.totem.impressao.ImpressorasDoAparelho
import br.ssc.totem.servidor.BuscaDoServidor
import br.ssc.totem.servidor.ConexaoComOServidor
import br.ssc.totem.servidor.EnderecosDaBusca
import br.ssc.totem.servidor.EstadoDaLigacao
import br.ssc.totem.servidor.FaseDaLigacao
import br.ssc.totem.servidor.InformacoesDoAparelho
import br.ssc.totem.servidor.ManterConectado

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

  @Volatile
  var estado = EstadoDaLigacao(FaseDaLigacao.PROCURANDO)
    private set
  private val ouvintes = mutableListOf<(EstadoDaLigacao) -> Unit>()
  private val principal = Handler(Looper.getMainLooper())

  /** Trocar o servidor nas configurações começa outra ligação; a anterior para na próxima volta do laço. */
  @Volatile
  private var geracao = 0

  override fun onCreate() {
    super.onCreate()
    preferencias = PreferenciasDoApp(this)
    impressoras = ImpressorasDoAparelho(this) { preferencias.impressorasDeRede }
    impressao = ImpressaoNoAparelho(impressoras) { preferencias.linguagem(it) }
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
      criarConexao = { ConexaoComOServidor(it, preferencias.identidade()) },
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
    return BuscaDoServidor.procurar(preferencias.servidorAchado)?.also { preferencias.servidorAchado = it }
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
    /** O endereço do totem no servidor, com a impressora deste tablet quando o painel já escolheu uma. */
    fun enderecoDoTotem(estado: EstadoDaLigacao): String? {
      val servidor = estado.servidor ?: return null
      return "$servidor/totem/" + (estado.impressoraDoTotem?.let { "?impressora=$it" } ?: "")
    }

    fun normalizarServidor(digitado: String) = EnderecosDaBusca.normalizar(digitado)
  }
}
