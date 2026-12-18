package br.ssc.totem.impressao

import java.io.ByteArrayOutputStream
import java.math.BigDecimal
import java.math.RoundingMode

/**
 * As impressoras de etiqueta TSC, Elgin L42 PRO e as Xprinter de etiqueta: a senha como imagem em BITMAP, numa etiqueta
 * da altura exata dela, em papel contínuo (GAP 0), igual ao programa do computador (impressao-direta.ps1).
 */
object ComandosTspl {
  fun daImagem(imagem: ImagemMonocromatica): ByteArray {
    val saida = ByteArrayOutputStream()
    // 8 pontos por mm: a largura em bytes é a largura em mm
    val alturaMm = BigDecimal(imagem.altura).divide(BigDecimal(LinguagemDaImpressora.PONTOS_POR_MM)).setScale(1, RoundingMode.HALF_UP).stripTrailingZeros()
    val inicio = "SIZE ${imagem.bytesPorLinha} mm,${alturaMm.toPlainString()} mm\r\nGAP 0 mm,0 mm\r\nDIRECTION 1\r\nCLS\r\n" +
      "BITMAP 0,0,${imagem.bytesPorLinha},${imagem.altura},0,"
    saida.write(inicio.toByteArray(Charsets.ISO_8859_1))
    // no BITMAP do TSPL o bit 0 imprime e o 1 fica em branco, como no GW do EPL
    for (y in 0 until imagem.altura) saida.write(imagem.linhaEmBytes(y).map { (it.toInt() xor 0xff).toByte() }.toByteArray())
    saida.write("\r\nPRINT 1,1\r\n".toByteArray(Charsets.ISO_8859_1))
    return saida.toByteArray()
  }
}
