package br.ssc.totem.impressao

/** As Zebra atuais (ZD, GK, GC, ZT): a senha como imagem em ^GFA (hexadecimal), em papel contínuo (^MNN). */
object ComandosZpl {
  fun daImagem(imagem: ImagemMonocromatica): ByteArray {
    val dados = imagem.todasAsLinhas()
    val hexadecimal = dados.joinToString("") { "%02X".format(it.toInt() and 0xff) }
    val total = dados.size
    return "^XA^MNN^PW${imagem.largura}^LL${imagem.altura}^FO0,0^GFA,$total,$total,${imagem.bytesPorLinha},$hexadecimal^FS^XZ"
      .toByteArray(Charsets.ISO_8859_1)
  }
}
