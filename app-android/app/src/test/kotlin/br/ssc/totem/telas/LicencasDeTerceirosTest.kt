package br.ssc.totem.telas

import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class LicencasDeTerceirosTest {
  private val texto = File("src/main/assets/${JanelaDasLicencas.ARQUIVO}").readText()

  @Test
  fun `o app leva o aviso da biblioteca do Kotlin com o texto inteiro da Apache 2_0`() {
    assertTrue(texto.contains("kotlin-stdlib"))
    assertTrue(texto.contains("Apache License"))
    assertTrue("o texto completo, até o fim dos termos", texto.contains("END OF TERMS AND CONDITIONS"))
  }
}
