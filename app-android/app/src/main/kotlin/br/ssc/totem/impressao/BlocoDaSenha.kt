package br.ssc.totem.impressao

import org.json.JSONObject
import java.util.Base64

/** Um trecho da senha desenhada pelo servidor (server/impressoras/senha-desenhada.js), de cima para baixo. */
sealed class BlocoDaSenha(val antesMm: Double) {
  /** Texto centralizado; [espacado]: com espaço entre as letras ("S U A  S E N H A"). */
  class Texto(val texto: String, val pt: Double, val negrito: Boolean, val espacado: Boolean, antesMm: Double) : BlocoDaSenha(antesMm)

  /** O QR do celular: cada texto de [modulos] é uma linha de '0' e '1'. */
  class Qr(val modulos: List<String>, val ladoMm: Double, antesMm: Double) : BlocoDaSenha(antesMm) {
    fun preto(coluna: Int, linha: Int): Boolean = modulos[linha][coluna] == '1'
  }

  /** O logo da clínica em pontos (o painel o desenhou), esticado no tamanho em mm. 8 pontos por byte, 1 = preto. */
  class Imagem(val largura: Int, val altura: Int, private val pontos: ByteArray, val larguraMm: Double, val alturaMm: Double, antesMm: Double) :
    BlocoDaSenha(antesMm) {
    fun preto(x: Int, y: Int): Boolean = pontos[y * ((largura + 7) / 8) + x / 8].toInt() and (0x80 ushr (x % 8)) != 0
  }

  /** A linha tracejada de corte. */
  class Tracejado(antesMm: Double) : BlocoDaSenha(antesMm)

  companion object {
    /** null para um tipo que esta versão do app não conhece: um servidor mais novo não quebra a impressão. */
    fun doJson(json: JSONObject): BlocoDaSenha? {
      val antesMm = json.optDouble("antesMm", 0.0)
      return when (json.optString("tipo")) {
        "texto" -> Texto(json.getString("texto"), json.getDouble("pt"), json.optBoolean("negrito"), json.optBoolean("espacado"), antesMm)
        "qr" -> json.getJSONArray("modulos").let { linhas -> Qr(List(linhas.length()) { linhas.getString(it) }, json.getDouble("ladoMm"), antesMm) }
        "tracejado" -> Tracejado(antesMm)
        "imagem" -> Imagem(
          json.getInt("largura"), json.getInt("altura"), Base64.getDecoder().decode(json.getString("pontos")),
          json.getDouble("larguraMm"), json.getDouble("alturaMm"), antesMm,
        )
        else -> null
      }
    }
  }
}
