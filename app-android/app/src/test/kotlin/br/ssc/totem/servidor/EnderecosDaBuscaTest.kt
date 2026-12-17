package br.ssc.totem.servidor

import org.junit.Assert.assertEquals
import org.junit.Test

class EnderecosDaBuscaTest {
  @Test
  fun `o salvo vem primeiro, depois a rede de cada IP privado, sem repetir`() {
    val enderecos = EnderecosDaBusca.paraProcurar("http://192.168.0.9:3000", listOf("192.168.0.20", "8.8.8.8", "fe80::1"), listOf(3000))
    assertEquals("http://192.168.0.9:3000", enderecos.first())
    assertEquals(254, enderecos.size)
    assertEquals("http://192.168.0.1:3000", enderecos[1])
  }

  @Test
  fun `cada porta é tentada em cada endereço`() {
    val enderecos = EnderecosDaBusca.paraProcurar(null, listOf("10.0.2.15"), listOf(3000, 8080))
    assertEquals(listOf("http://10.0.2.1:3000", "http://10.0.2.1:8080"), enderecos.take(2))
  }

  @Test
  fun `o endereço digitado vira http com a porta 3000 quando falta`() {
    assertEquals("http://192.168.0.9:3000", EnderecosDaBusca.normalizar("192.168.0.9"))
    assertEquals("http://servidor:8080", EnderecosDaBusca.normalizar(" http://servidor:8080/ "))
    assertEquals(null, EnderecosDaBusca.normalizar("   "))
  }
}
