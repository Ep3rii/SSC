package br.ssc.totem.impressao

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ComandosDasImpressorasTest {
  /** 10 × 2 pontos: a primeira linha com o 1º e o 9º pontos pretos, a segunda toda branca. */
  private val imagem = ImagemMonocromatica(10, 2).apply {
    pintar(0, 0)
    pintar(8, 0)
  }

  private fun ByteArray.comoTexto() = String(this, Charsets.ISO_8859_1)

  @Test
  fun `a imagem empacota 8 pontos por byte, do bit mais alto, com 1 para preto`() {
    assertEquals(2, imagem.bytesPorLinha)
    assertArrayEquals(byteArrayOf(0x80.toByte(), 0x80.toByte()), imagem.linhaEmBytes(0))
    assertArrayEquals(byteArrayOf(0, 0), imagem.linhaEmBytes(1))
  }

  @Test
  fun `ESC POS manda a imagem em GS v 0 e corta o papel`() {
    val bytes = ComandosEscPos.daImagem(imagem)
    val cabecalho = byteArrayOf(0x1d, 0x76, 0x30, 0, 2, 0, 2, 0)
    val inicio = bytes.indexOfSequencia(cabecalho)
    assertTrue("GS v 0 com 2 bytes por linha e 2 linhas", inicio >= 0)
    assertArrayEquals(byteArrayOf(0x80.toByte(), 0x80.toByte(), 0, 0), bytes.copyOfRange(inicio + 8, inicio + 12))
    assertTrue("corte no fim (GS V 66)", bytes.indexOfSequencia(byteArrayOf(0x1d, 0x56, 66)) > inicio)
  }

  @Test
  fun `ESC POS divide imagens altas em faixas, para o buffer das impressoras pequenas`() {
    val alta = ImagemMonocromatica(8, 600)
    val bytes = ComandosEscPos.daImagem(alta)
    val faixas = generateSequence(bytes.indexOfSequencia(byteArrayOf(0x1d, 0x76, 0x30, 0))) { anterior ->
      bytes.indexOfSequencia(byteArrayOf(0x1d, 0x76, 0x30, 0), anterior + 1).takeIf { it >= 0 }
    }.toList()
    assertEquals(3, faixas.size)
  }

  @Test
  fun `EPL manda o papel contínuo e a imagem em GW, com o bit 0 para preto`() {
    val bytes = ComandosEpl.daImagem(imagem)
    val texto = bytes.comoTexto()
    assertTrue(texto, texto.contains("\nN\n"))
    assertTrue(texto, texto.contains("q10\n"))
    assertTrue("contínuo, com o comprimento da imagem (como o driver da Zebra)", texto.contains("Q1,0\n"))
    val inicio = texto.indexOf("GW0,0,2,2,") + "GW0,0,2,2,".length
    assertArrayEquals(byteArrayOf(0x7f, 0x7f, 0xff.toByte(), 0xff.toByte()), bytes.copyOfRange(inicio, inicio + 4))
    assertTrue(texto, texto.endsWith("\nP1\n"))
  }

  @Test
  fun `TSPL manda papel contínuo do tamanho da imagem e o BITMAP com o bit 0 para preto`() {
    val bytes = ComandosTspl.daImagem(imagem)
    val texto = bytes.comoTexto()
    assertTrue(texto, texto.startsWith("SIZE 2 mm,0.3 mm\r\nGAP 0 mm,0 mm\r\nDIRECTION 1\r\nCLS\r\nBITMAP 0,0,2,2,0,"))
    val inicio = texto.indexOf("BITMAP 0,0,2,2,0,") + "BITMAP 0,0,2,2,0,".length
    assertArrayEquals(byteArrayOf(0x7f, 0x7f, 0xff.toByte(), 0xff.toByte()), bytes.copyOfRange(inicio, inicio + 4))
    assertTrue(texto, texto.endsWith("\r\nPRINT 1,1\r\n"))
  }

  @Test
  fun `ZPL manda a imagem em GFA hexadecimal no papel contínuo`() {
    val texto = ComandosZpl.daImagem(imagem).comoTexto()
    assertEquals("^XA^MNN^PW10^LL2^FO0,0^GFA,4,4,2,80800000^FS^XZ", texto)
  }

  @Test
  fun `a resposta do sensor de papel do ESC POS diz se falta ou está acabando`() {
    assertEquals(SituacaoDoPapel.OK, ComandosEscPos.situacaoDoPapel(0x12))
    assertEquals(SituacaoDoPapel.POUCO_PAPEL, ComandosEscPos.situacaoDoPapel(0x1e))
    assertEquals(SituacaoDoPapel.SEM_PAPEL, ComandosEscPos.situacaoDoPapel(0x72))
  }

  @Test
  fun `a linguagem sai do nome da impressora, e o padrão é ESC POS`() {
    assertEquals(LinguagemDaImpressora.EPL, LinguagemDaImpressora.provavel("Zebra TLP2844"))
    assertEquals(LinguagemDaImpressora.EPL, LinguagemDaImpressora.provavel("LP 2824 Plus"))
    assertEquals(LinguagemDaImpressora.ZPL, LinguagemDaImpressora.provavel("ZD220"))
    assertEquals("as -Z e as que dizem ZPL falam ZPL", LinguagemDaImpressora.ZPL, LinguagemDaImpressora.provavel("Zebra TLP 2844-Z"))
    assertEquals(LinguagemDaImpressora.ZPL, LinguagemDaImpressora.provavel("LP 2824 Plus (ZPL)"))
    assertEquals(LinguagemDaImpressora.ZPL, LinguagemDaImpressora.provavel("Zebra GK420d"))
    assertEquals(LinguagemDaImpressora.ESC_POS, LinguagemDaImpressora.provavel("MPT-II"))
    assertEquals(LinguagemDaImpressora.ESC_POS, LinguagemDaImpressora.provavel("Elgin i9"))
    assertEquals(LinguagemDaImpressora.TSPL, LinguagemDaImpressora.provavel("TSC TE200"))
    assertEquals(LinguagemDaImpressora.TSPL, LinguagemDaImpressora.provavel("ELGIN L42PRO"))
    assertEquals(LinguagemDaImpressora.TSPL, LinguagemDaImpressora.provavel("Xprinter XP-365B"))
    assertEquals("a Argox PPLB é compatível com EPL", LinguagemDaImpressora.EPL, LinguagemDaImpressora.provavel("Argox OS-214 plus"))
    assertEquals("XP-58 é térmica de cupom", LinguagemDaImpressora.ESC_POS, LinguagemDaImpressora.provavel("Xprinter XP-58"))
  }

  @Test
  fun `a largura em pontos e a margem dependem da linguagem e do papel`() {
    assertEquals(384, LinguagemDaImpressora.ESC_POS.pontosDeLargura(58))
    assertEquals(576, LinguagemDaImpressora.ESC_POS.pontosDeLargura(80))
    assertEquals(464, LinguagemDaImpressora.EPL.pontosDeLargura(58))
    assertEquals(640, LinguagemDaImpressora.ZPL.pontosDeLargura(80))
  }
}

/** A posição da sequência dentro dos bytes, a partir de [desde]; -1 se não houver. */
fun ByteArray.indexOfSequencia(sequencia: ByteArray, desde: Int = 0): Int =
  (desde..size - sequencia.size).firstOrNull { inicio -> sequencia.indices.all { this[inicio + it] == sequencia[it] } } ?: -1
