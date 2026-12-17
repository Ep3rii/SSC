package br.ssc.totem.impressao

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** A senha do "Imprimir teste" das configurações do app: mostra se a linguagem e o papel escolhidos estão certos. */
object SenhaDeTeste {
  fun para(larguraDoPapelMm: Int, linguagem: LinguagemDaImpressora, impressora: String): SenhaDesenhada {
    val (titulo, codigo, texto) = if (larguraDoPapelMm == 58) Triple(8.5, 36.0, 8.0) else Triple(10.0, 50.0, 9.5)
    val quando = SimpleDateFormat("dd/MM/yyyy HH:mm", Locale.forLanguageTag("pt-BR")).format(Date())
    return SenhaDesenhada(
      larguraDoPapelMm, 4.0,
      listOf(
        BlocoDaSenha.Texto("SSC Totem", titulo, true, true, 0.0),
        BlocoDaSenha.Texto("TESTE", codigo, true, false, 2.0),
        BlocoDaSenha.Texto("Papel de $larguraDoPapelMm mm · ${linguagem.nome}", texto, false, false, 1.0),
        BlocoDaSenha.Texto(impressora, texto, false, false, 1.0),
        BlocoDaSenha.Tracejado(4.0),
        BlocoDaSenha.Texto(quando, texto, false, false, 3.0),
      ),
    )
  }
}
