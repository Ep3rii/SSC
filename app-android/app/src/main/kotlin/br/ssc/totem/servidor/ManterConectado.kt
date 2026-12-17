package br.ssc.totem.servidor

/**
 * Mantém o app ligado ao servidor: procura, apresenta-se, espera a aprovação e imprime as senhas. Qualquer falha de
 * rede recomeça pela busca (o endereço salvo vem primeiro, então a volta é rápida). Mesmo comportamento do programa
 * do computador (programa-de-impressao/manter-conectado.js). Roda numa thread própria: as chamadas bloqueiam.
 */
class ManterConectado(
  private val procurarServidor: () -> String?,
  private val criarConexao: (String) -> ConexaoDoLaco,
  private val informacoes: () -> InformacoesDoAparelho,
  private val imprimir: (TrabalhoDeImpressao) -> ResultadoDaImpressao,
  private val esperar: (Long) -> Unit,
  private val ativo: () -> Boolean,
  private val agora: () -> Long,
  private val aoMudar: (EstadoDaLigacao) -> Unit,
) {
  fun rodar() {
    while (ativo()) {
      aoMudar(EstadoDaLigacao(FaseDaLigacao.PROCURANDO))
      val endereco = procurarServidor()
      if (endereco == null) {
        aoMudar(EstadoDaLigacao(FaseDaLigacao.SEM_SERVIDOR))
        esperar(ESPERA_SEM_SERVIDOR_MS)
        continue
      }
      try {
        atenderEnquantoConectado(endereco)
      } catch (erro: Exception) {
        aoMudar(EstadoDaLigacao(FaseDaLigacao.FALHA, endereco, mensagem = erro.message))
        esperar(ESPERA_DEPOIS_DE_FALHA_MS)
      }
    }
  }

  private fun atenderEnquantoConectado(endereco: String) {
    val conexao = criarConexao(endereco)
    var apresentadoEm: Long? = null
    var intervalo = REAPRESENTAR_A_CADA_MS
    while (ativo()) {
      val ultima = apresentadoEm
      if (ultima == null || agora() - ultima > intervalo) {
        val resposta = apresentar(conexao, endereco)
        apresentadoEm = if (resposta == null) null else agora()
        // sem impressora escolhida no painel, pergunta de novo logo: o totem do app passa a usá-la em segundos
        intervalo = if (resposta?.impressoraDoTotem == null) REAPRESENTAR_SEM_IMPRESSORA_MS else REAPRESENTAR_A_CADA_MS
        continue
      }
      try {
        atenderProximo(conexao)
      } catch (erro: ErroDoServidor) {
        // 403: o aparelho foi excluído ou ainda não aprovado no painel; volta a se apresentar
        if (erro.status != 403) throw erro
        apresentadoEm = null
        esperar(ESPERA_DA_APROVACAO_MS)
      }
    }
  }

  /** @return a resposta, se aprovado; null sem aprovação (depois de esperar um pouco) */
  private fun apresentar(conexao: ConexaoDoLaco, endereco: String): RespostaDaConexao? {
    val resposta = conexao.conectar(informacoes())
    if (resposta.aprovado) {
      aoMudar(EstadoDaLigacao(FaseDaLigacao.CONECTADO, endereco, resposta.impressoraDoTotem))
      return resposta
    }
    aoMudar(EstadoDaLigacao(FaseDaLigacao.AGUARDANDO_APROVACAO, endereco))
    esperar(ESPERA_DA_APROVACAO_MS)
    return null
  }

  /** Uma falha da impressora vira resposta ao servidor; nunca derruba o laço. */
  private fun atenderProximo(conexao: ConexaoDoLaco) {
    val trabalho = conexao.proximoTrabalho() ?: return
    val resultado = try {
      imprimir(trabalho)
    } catch (erro: Exception) {
      ResultadoDaImpressao(false, "A impressora ${trabalho.impressora} não imprimiu: ${erro.message ?: erro.javaClass.simpleName}".take(200), null)
    }
    conexao.responder(trabalho.id, resultado)
  }

  private companion object {
    /** A lista de impressoras vai de novo ao servidor de tempos em tempos: uma impressora ligada depois aparece no painel. */
    const val REAPRESENTAR_A_CADA_MS = 5 * 60_000L
    const val REAPRESENTAR_SEM_IMPRESSORA_MS = 15_000L
    const val ESPERA_DA_APROVACAO_MS = 10_000L
    const val ESPERA_DEPOIS_DE_FALHA_MS = 5_000L
    const val ESPERA_SEM_SERVIDOR_MS = 30_000L
  }
}
