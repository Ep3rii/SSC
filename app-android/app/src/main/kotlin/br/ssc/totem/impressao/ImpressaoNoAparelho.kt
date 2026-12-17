package br.ssc.totem.impressao

import br.ssc.totem.servidor.ImpressoraInformada
import br.ssc.totem.servidor.ResultadoDaImpressao
import br.ssc.totem.servidor.TrabalhoDeImpressao

/**
 * Imprime a senha numa impressora do tablet: desenha, traduz para a linguagem dela e envia. Nas térmicas ESC/POS,
 * pergunta antes pelo papel; sem papel, a senha nem sai, e o totem mostra o aviso.
 */
class ImpressaoNoAparelho(
  private val impressoras: ImpressorasDoAparelho,
  private val linguagemDe: (ImpressoraDoAparelho) -> LinguagemDaImpressora,
) {
  fun imprimir(trabalho: TrabalhoDeImpressao): ResultadoDaImpressao {
    val impressora = impressoras.listar().firstOrNull { it.nome == trabalho.impressora }
      ?: return ResultadoDaImpressao(false, "A impressora \"${trabalho.impressora}\" não está ligada ao tablet do totem.".take(200), null)
    return imprimirEm(impressora, trabalho.senha)
  }

  fun imprimirEm(impressora: ImpressoraDoAparelho, senha: SenhaDesenhada): ResultadoDaImpressao {
    val linguagem = linguagemDe(impressora)
    val comandos = linguagem.comandos(DesenhoDaSenha(linguagem).desenhar(senha))
    impressoras.abrir(impressora).use { canal ->
      val papel = if (linguagem == LinguagemDaImpressora.ESC_POS) perguntarPeloPapel(canal) else SituacaoDoPapel.SEM_RESPOSTA
      if (papel == SituacaoDoPapel.SEM_PAPEL) return ResultadoDaImpressao(false, "A impressora está sem papel.", null)
      canal.escrever(comandos)
      return ResultadoDaImpressao(true, null, if (papel == SituacaoDoPapel.POUCO_PAPEL) "pouco_papel" else "ok")
    }
  }

  /** A lista que vai ao painel; a primeira é a sugerida ao aprovar o tablet. */
  fun paraOServidor(): List<ImpressoraInformada> = impressoras.listar().mapIndexed { indice, impressora ->
    ImpressoraInformada(impressora.nome, indice == 0, "pronta")
  }

  private fun perguntarPeloPapel(canal: CanalDaImpressora): SituacaoDoPapel {
    canal.escrever(ComandosEscPos.PEDIDO_DA_SITUACAO_DO_PAPEL)
    val resposta = canal.ler(ESPERA_DA_SITUACAO_MS) ?: return SituacaoDoPapel.SEM_RESPOSTA
    return ComandosEscPos.situacaoDoPapel(resposta)
  }

  private companion object {
    const val ESPERA_DA_SITUACAO_MS = 800
  }
}
