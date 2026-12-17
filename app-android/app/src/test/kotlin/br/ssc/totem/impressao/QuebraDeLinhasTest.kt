package br.ssc.totem.impressao

import org.junit.Assert.assertEquals
import org.junit.Test

class QuebraDeLinhasTest {
  @Test
  fun `junta as palavras enquanto cabem, com uma letra valendo 1`() {
    assertEquals(listOf("Clínica", "São José"), QuebraDeLinhas.quebrar("Clínica São José", 9f) { it.length.toFloat() })
    assertEquals(listOf("Odontologia"), QuebraDeLinhas.quebrar("Odontologia", 4f) { it.length.toFloat() })
  }
}
