package br.ssc.totem.impressao

import java.io.ByteArrayOutputStream

/**
 * As impressoras de etiqueta Zebra mais antigas (TLP/LP 2844, 2824): a senha como imagem em GW, numa "etiqueta" do
 * tamanho exato dela, em papel contínuo, que é o rolo térmico dos totens. Q1,0 como o driver da Zebra: o comprimento
 * é o da imagem (com Q da altura, a TLP 2844 avançava mais uma senha em branco).
 */
object ComandosEpl {
  fun daImagem(imagem: ImagemMonocromatica): ByteArray {
    val saida = ByteArrayOutputStream()
    // a quebra de linha antes do N termina qualquer comando que tenha ficado pela metade na impressora
    saida.write("\nN\nq${imagem.largura}\nQ1,0\nGW0,0,${imagem.bytesPorLinha},${imagem.altura},".toByteArray(Charsets.ISO_8859_1))
    // no GW do EPL o bit 0 imprime e o 1 fica em branco: o contrário do ESC/POS e do ZPL
    for (y in 0 until imagem.altura) saida.write(imagem.linhaEmBytes(y).map { (it.toInt() xor 0xff).toByte() }.toByteArray())
    saida.write("\nP1\n".toByteArray(Charsets.ISO_8859_1))
    return saida.toByteArray()
  }
}
