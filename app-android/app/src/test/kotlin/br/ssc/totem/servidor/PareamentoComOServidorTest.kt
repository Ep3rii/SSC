package br.ssc.totem.servidor

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PareamentoComOServidorTest {
  /** Gerado pelo servidor (emitirAutoridadeDaClinica), com a impressão digital que o Node calcula para ele. */
  private val autoridade = javaClass.getResource("/autoridade-de-teste.pem")!!.readText()
  private val impressaoDigital = "DC:39:94:FF:2B:63:A7:F3:B9:B4:71:98:2B:43:D2:2D:F0:74:33:44:60:BC:63:48:86:60:D5:50:6A:D5:B8:00"

  /** O servidor visto pelo HTTP: o que /api/https responde e o certificado que entrega. */
  private fun servidor(https: String, pem: String = autoridade) = PareamentoComOServidor { url ->
    if (url.endsWith("/api/https")) https else pem
  }

  @Test
  fun `impressao digital no mesmo formato que o servidor informa`() {
    assertEquals(impressaoDigital, CertificadoDaClinica.impressaoDigital(CertificadoDaClinica.doPem(autoridade)))
  }

  @Test
  fun `codigo de verificacao igual ao do servidor para o mesmo certificado e id`() {
    // o mesmo par está em test/unidade/canal-do-servidor.test.js
    assertEquals("E06-9C2", CertificadoDaClinica.codigoDeVerificacao("certificado de exemplo".toByteArray(), "6f1c2b1e-1111-4a5b-9c3d-000000000001"))
  }

  @Test
  fun `primeiro contato fixa o certificado e passa para a porta HTTPS no mesmo IP`() {
    val canal = servidor("""{"automatico":true,"porta":3001,"impressao_digital":"$impressaoDigital"}""").preparar("http://192.168.0.10:3000", null)
    assertEquals("https://192.168.0.10:3001", canal.base)
    assertEquals(autoridade, canal.autoridadePem)
    assertTrue(canal.nova)
  }

  @Test
  fun `primeiro contato recusa certificado que nao bate com a impressao digital`() {
    val erro = runCatching { servidor("""{"automatico":true,"porta":3001,"impressao_digital":"AA:BB"}""").preparar("http://192.168.0.10:3000", null) }
    assertTrue(erro.exceptionOrNull()?.message.orEmpty().contains("não confere"))
  }

  @Test
  fun `servidor sem HTTPS automatico e app sem pareamento segue em HTTP`() {
    val canal = servidor("""{"ativo":false,"automatico":false}""").preparar("http://192.168.0.10:3000", null)
    assertEquals("http://192.168.0.10:3000", canal.base)
    assertNull(canal.autoridadePem)
    assertFalse(canal.nova)
  }

  @Test
  fun `depois do pareamento nunca volta ao HTTP`() {
    val erro = runCatching { servidor("""{"automatico":false}""").preparar("http://192.168.0.10:3000", autoridade) }
    assertTrue(erro.exceptionOrNull()?.message.orEmpty().contains("não oferece a conexão segura"))
  }

  @Test
  fun `depois do pareamento usa o certificado fixado e nao baixa outro`() {
    val canal = servidor("""{"automatico":true,"porta":8443,"impressao_digital":"outra"}""", "não é certificado").preparar("http://ssc-recepcao:3000", autoridade)
    assertEquals("https://ssc-recepcao:8443", canal.base)
    assertFalse(canal.nova)
    assertTrue(canal.fabrica != null)
  }
}
