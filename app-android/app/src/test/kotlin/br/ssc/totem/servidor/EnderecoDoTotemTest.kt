package br.ssc.totem.servidor

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class EnderecoDoTotemTest {
  @Test
  fun `o totem do app avisa que é o app e leva a impressora do tablet quando o painel já escolheu`() {
    assertEquals("http://10.0.0.5:3000/totem/?app=android", EnderecoDoTotem.para(EstadoDaLigacao(FaseDaLigacao.AGUARDANDO_APROVACAO, "http://10.0.0.5:3000")))
    assertEquals(
      "http://10.0.0.5:3000/totem/?app=android&impressora=7",
      EnderecoDoTotem.para(EstadoDaLigacao(FaseDaLigacao.CONECTADO, "http://10.0.0.5:3000", impressoraDoTotem = 7)),
    )
  }

  @Test
  fun `sem servidor achado, não há totem para abrir`() {
    assertNull(EnderecoDoTotem.para(EstadoDaLigacao(FaseDaLigacao.PROCURANDO)))
  }
}
