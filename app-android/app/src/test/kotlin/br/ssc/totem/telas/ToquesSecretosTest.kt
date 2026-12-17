package br.ssc.totem.telas

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ToquesSecretosTest {
  private val toques = ToquesSecretos(ladoDoCanto = 100f)

  @Test
  fun `cinco toques no canto em até 3 segundos abrem as configurações`() {
    val abriu = (0 until 5).map { toques.registrar(10f, 10f, it * 500L) }
    assertEquals(listOf(false, false, false, false, true), abriu)
  }

  @Test
  fun `toques lentos ou fora do canto não contam`() {
    repeat(4) { toques.registrar(10f, 10f, it * 1000L) }
    assertFalse(toques.registrar(10f, 10f, 4000L))
    repeat(4) { toques.registrar(10f, 10f, 10_000L + it * 100L) }
    assertFalse("um toque fora do canto recomeça a contagem", toques.registrar(500f, 10f, 10_500L))
    assertFalse(toques.registrar(10f, 10f, 10_600L))
  }

  @Test
  fun `depois de abrir, a contagem recomeça`() {
    repeat(5) { toques.registrar(10f, 10f, it * 100L) }
    assertFalse(toques.registrar(10f, 10f, 600L))
    repeat(3) { toques.registrar(10f, 10f, 700L + it * 100L) }
    assertTrue(toques.registrar(10f, 10f, 1100L))
  }
}
