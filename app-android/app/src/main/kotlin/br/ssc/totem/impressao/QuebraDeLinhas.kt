package br.ssc.totem.impressao

/** Quebra o texto nas palavras para caber na largura; uma palavra maior que a largura fica sozinha na linha. */
object QuebraDeLinhas {
  fun quebrar(texto: String, largura: Float, medir: (String) -> Float): List<String> {
    val linhas = mutableListOf<String>()
    for (palavra in texto.split(' ')) {
      val ultima = linhas.lastOrNull()
      if (ultima != null && medir("$ultima $palavra") <= largura) linhas[linhas.lastIndex] = "$ultima $palavra" else linhas += palavra
    }
    return linhas
  }
}
