package br.ssc.totem.seguranca

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class SenhaDasConfiguracoesTest {
  /** A guarda na memória, no lugar das preferências do Android. */
  private class NaMemoria : SenhaGuardada {
    override var resumoDoPin: String? = null
    override var salDoPin: String? = null
    override var errosDoPin: Int = 0
    override var pinBloqueadoAte: Long = 0
  }

  private var agora = 1_000_000L
  private val guardada = NaMemoria()
  private val senha = SenhaDasConfiguracoes(guardada) { agora }

  @Test
  fun `sem PIN, as configurações abrem direto`() {
    assertFalse(senha.definida())
    assertEquals(ResultadoDoPin.Certo, senha.conferir(""))
  }

  @Test
  fun `o PIN fica guardado só como resumo com sal, e o certo abre`() {
    senha.definir("2580")
    assertTrue(senha.definida())
    assertNotEquals("2580", guardada.resumoDoPin)
    assertFalse("o resumo não contém o PIN", guardada.resumoDoPin.orEmpty().contains("2580"))
    assertEquals(ResultadoDoPin.Certo, senha.conferir("2580"))
    val primeiroSal = guardada.salDoPin
    senha.definir("2580")
    assertNotEquals("cada definição sorteia outro sal", primeiroSal, guardada.salDoPin)
  }

  @Test
  fun `PIN de 4 a 8 algarismos`() {
    assertThrows(IllegalArgumentException::class.java) { senha.definir("123") }
    assertThrows(IllegalArgumentException::class.java) { senha.definir("123456789") }
    assertThrows(IllegalArgumentException::class.java) { senha.definir("12a4") }
    assertFalse(senha.definida())
  }

  @Test
  fun `cinco erros seguidos travam por um minuto, e a série seguinte trava pelo dobro`() {
    senha.definir("2580")
    val erros = (1..5).map { senha.conferir("0000") }
    assertEquals(ResultadoDoPin.Errado(4), erros.first())
    assertEquals(ResultadoDoPin.Bloqueado(60), erros.last())
    assertEquals("travado, nem o certo abre", ResultadoDoPin.Bloqueado(60), senha.conferir("2580"))
    agora += 60_000
    repeat(4) { senha.conferir("1111") }
    assertEquals(ResultadoDoPin.Bloqueado(120), senha.conferir("1111"))
    agora += 120_000
    assertEquals(ResultadoDoPin.Certo, senha.conferir("2580"))
    assertEquals("o certo zera a contagem", ResultadoDoPin.Errado(4), senha.conferir("0000"))
  }

  @Test
  fun `relógio do tablet adiantado e depois corrigido não deixa o totem travado por dias`() {
    senha.definir("2580")
    guardada.pinBloqueadoAte = agora + 30L * 24 * 60 * 60 * 1000
    assertEquals(ResultadoDoPin.Certo, senha.conferir("2580"))
  }

  @Test
  fun `remover o PIN volta a abrir direto`() {
    senha.definir("2580")
    senha.remover()
    assertFalse(senha.definida())
    assertEquals(ResultadoDoPin.Certo, senha.conferir("9999"))
  }
}
