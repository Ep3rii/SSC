package br.ssc.totem.servidor

import br.ssc.totem.impressao.BlocoDaSenha
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MensagensDoServidorTest {
  @Test
  fun `o trabalho traz a impressora e a senha desenhada, trecho por trecho`() {
    val json = JSONObject("""{"id":"t1","impressora":"Bluetooth · MPT-II","senha":{"largura":58,"margemMm":4,"blocos":[
      {"tipo":"texto","texto":"SUA SENHA","pt":8.5,"negrito":true,"antesMm":4,"espacado":true},
      {"tipo":"qr","modulos":["101","010","101"],"ladoMm":24,"antesMm":4},
      {"tipo":"tracejado","antesMm":4}]}}""")
    val trabalho = TrabalhoDeImpressao.doJson(json)
    assertEquals("t1", trabalho.id)
    assertEquals("Bluetooth · MPT-II", trabalho.impressora)
    assertEquals(58, trabalho.senha.largura)
    val texto = trabalho.senha.blocos[0] as BlocoDaSenha.Texto
    assertTrue(texto.negrito && texto.espacado)
    assertEquals(8.5, texto.pt, 0.0)
    val qr = trabalho.senha.blocos[1] as BlocoDaSenha.Qr
    assertTrue(qr.preto(0, 0))
    assertFalse(qr.preto(1, 0))
    assertTrue(trabalho.senha.blocos[2] is BlocoDaSenha.Tracejado)
  }

  @Test
  fun `o logo vem em pontos, com o tamanho em mm`() {
    val json = JSONObject("""{"id":"t3","impressora":"x","senha":{"largura":58,"margemMm":4,"blocos":[
      {"tipo":"imagem","largura":16,"altura":2,"pontos":"/wD/AA==","larguraMm":44,"alturaMm":11,"antesMm":0}]}}""")
    val logo = TrabalhoDeImpressao.doJson(json).senha.blocos[0] as BlocoDaSenha.Imagem
    assertEquals(16, logo.largura)
    assertEquals(11.0, logo.alturaMm, 0.0)
    assertTrue(logo.preto(0, 0))
    assertFalse("a segunda metade da linha é branca", logo.preto(8, 0))
  }

  @Test
  fun `um trecho desconhecido é ignorado, para servidores mais novos não quebrarem o app`() {
    val json = JSONObject("""{"id":"t2","impressora":"x","senha":{"largura":80,"margemMm":4,"blocos":[{"tipo":"logo","antesMm":1}]}}""")
    assertEquals(0, TrabalhoDeImpressao.doJson(json).senha.blocos.size)
  }

  @Test
  fun `o resultado e as informações do aparelho vão no formato do programa de impressão`() {
    val resultado = ResultadoDaImpressao(ok = false, erro = "Sem papel.", situacao = "ok").paraJson()
    assertEquals(false, resultado.getBoolean("ok"))
    assertEquals("Sem papel.", resultado.getString("erro"))
    assertEquals("ok", resultado.getString("situacao"))
    val informacoes = InformacoesDoAparelho("Tablet da recepção", "2.31.0", listOf(ImpressoraInformada("USB · Zebra", true, "pronta"))).paraJson()
    assertEquals("android", informacoes.getString("sistema"))
    assertEquals("USB · Zebra", informacoes.getJSONArray("impressoras").getJSONObject(0).getString("nome"))
  }

  @Test
  fun `na conexão, o totem usa a impressora padrão deste aparelho, ou a primeira`() {
    val resposta = RespostaDaConexao.doJson(JSONObject("""{"aprovado":true,"impressoras":[{"id":3,"padrao":false},{"id":7,"padrao":true}]}"""))
    assertTrue(resposta.aprovado)
    assertEquals(7, resposta.impressoraDoTotem)
    assertEquals(null, RespostaDaConexao.doJson(JSONObject("""{"aprovado":false}""")).impressoraDoTotem)
  }
}
