package br.ssc.totem.servidor

/** As chamadas ao servidor que o laço usa (a real é ConexaoComOServidor; os testes usam uma falsa). */
interface ConexaoDoLaco {
  fun conectar(informacoes: InformacoesDoAparelho): RespostaDaConexao
  fun proximoTrabalho(): TrabalhoDeImpressao?
  fun responder(id: String, resultado: ResultadoDaImpressao)
}
