package br.ssc.totem.servidor

import br.ssc.totem.impressao.SenhaDesenhada
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ManterConectadoTest {
  private val senha = SenhaDesenhada(58, 4.0, emptyList())

  /** Um servidor de mentira: responde a conexão e entrega os trabalhos da fila, um por pedido. */
  private class ServidorFalso(var aprovado: Boolean, val trabalhos: MutableList<TrabalhoDeImpressao>) : ConexaoDoLaco {
    val respostas = mutableListOf<Pair<String, ResultadoDaImpressao>>()
    var conexoes = 0
    override fun conectar(informacoes: InformacoesDoAparelho): RespostaDaConexao {
      conexoes++
      return RespostaDaConexao(aprovado, if (aprovado) 5 else null)
    }
    override fun proximoTrabalho(): TrabalhoDeImpressao? {
      if (!aprovado) throw ErroDoServidor(403, "aguarda aprovação")
      return trabalhos.removeFirstOrNull()
    }
    override fun responder(id: String, resultado: ResultadoDaImpressao) {
      respostas += id to resultado
    }
  }

  private fun laco(servidor: ServidorFalso, voltas: Int, imprimir: (TrabalhoDeImpressao) -> ResultadoDaImpressao, estados: MutableList<EstadoDaLigacao>): ManterConectado {
    var restantes = voltas
    return ManterConectado(
      procurarServidor = { "http://10.0.2.2:3000" },
      criarConexao = { servidor },
      informacoes = { InformacoesDoAparelho("Tablet", "2.31.0", emptyList()) },
      imprimir = imprimir,
      esperar = {},
      ativo = { restantes-- > 0 },
      agora = { 0L },
      aoMudar = { estados += it },
    )
  }

  @Test
  fun `aprovado, imprime cada senha e devolve o resultado ao servidor`() {
    val servidor = ServidorFalso(true, mutableListOf(TrabalhoDeImpressao("t1", "USB · Zebra", senha)))
    val estados = mutableListOf<EstadoDaLigacao>()
    laco(servidor, 4, { ResultadoDaImpressao(true, null, "ok") }, estados).rodar()
    assertEquals(listOf("t1" to ResultadoDaImpressao(true, null, "ok")), servidor.respostas)
    assertEquals(FaseDaLigacao.CONECTADO, estados.last().fase)
    assertEquals(5, estados.last().impressoraDoTotem)
  }

  @Test
  fun `uma falha da impressora vira resposta, sem derrubar o app`() {
    val servidor = ServidorFalso(true, mutableListOf(TrabalhoDeImpressao("t1", "Bluetooth · MPT", senha)))
    laco(servidor, 4, { throw IllegalStateException("socket fechado") }, mutableListOf()).rodar()
    val (_, resultado) = servidor.respostas.single()
    assertEquals(false, resultado.ok)
    assertTrue(resultado.erro!!, resultado.erro!!.contains("socket fechado"))
  }

  @Test
  fun `sem aprovação, avisa a tela e se apresenta de novo`() {
    val servidor = ServidorFalso(false, mutableListOf())
    val estados = mutableListOf<EstadoDaLigacao>()
    laco(servidor, 3, { ResultadoDaImpressao(true, null, "ok") }, estados).rodar()
    assertTrue(servidor.conexoes >= 2)
    assertEquals(FaseDaLigacao.AGUARDANDO_APROVACAO, estados.last().fase)
  }

  @Test
  fun `sem servidor na rede, avisa a tela e procura de novo`() {
    val estados = mutableListOf<EstadoDaLigacao>()
    var voltas = 2
    ManterConectado(
      procurarServidor = { null }, criarConexao = { error("não deve conectar") },
      informacoes = { InformacoesDoAparelho("Tablet", "2.31.0", emptyList()) }, imprimir = { error("não deve imprimir") },
      esperar = {}, ativo = { voltas-- > 0 }, agora = { 0L }, aoMudar = { estados += it },
    ).rodar()
    assertEquals(FaseDaLigacao.SEM_SERVIDOR, estados.last().fase)
  }

  @Test
  fun `aprovado sem impressora escolhida, volta a se apresentar logo, para o totem pegar a impressora assim que o painel a escolher`() {
    var impressora: Int? = null
    val servidor = object : ConexaoDoLaco {
      var conexoes = 0
      override fun conectar(informacoes: InformacoesDoAparelho) = RespostaDaConexao(true, impressora).also { conexoes++ }
      override fun proximoTrabalho(): TrabalhoDeImpressao? = null
      override fun responder(id: String, resultado: ResultadoDaImpressao) = Unit
    }
    val estados = mutableListOf<EstadoDaLigacao>()
    var relogio = 0L
    var voltas = 6
    ManterConectado(
      procurarServidor = { "http://10.0.2.2:3000" }, criarConexao = { servidor },
      informacoes = { InformacoesDoAparelho("Tablet", "2.31.0", emptyList()) }, imprimir = { error("sem senhas") },
      esperar = {}, ativo = { voltas-- > 0 }, agora = { relogio.also { relogio += 20_000L } }, aoMudar = { estados += it },
    ).rodar()
    assertTrue("se apresenta de novo a cada volta sem impressora", servidor.conexoes >= 2)
    impressora = 4
    voltas = 6
    ManterConectado(
      procurarServidor = { "http://10.0.2.2:3000" }, criarConexao = { servidor },
      informacoes = { InformacoesDoAparelho("Tablet", "2.31.0", emptyList()) }, imprimir = { error("sem senhas") },
      esperar = {}, ativo = { voltas-- > 0 }, agora = { relogio.also { relogio += 20_000L } }, aoMudar = { estados += it },
    ).rodar()
    assertEquals(4, estados.last().impressoraDoTotem)
  }
}
