package br.ssc.totem

import android.content.Context
import android.os.Build
import android.provider.Settings
import br.ssc.totem.impressao.ImpressoraDoAparelho
import br.ssc.totem.impressao.LinguagemDaImpressora
import br.ssc.totem.servidor.IdentidadeDoAparelho
import java.security.SecureRandom
import java.util.UUID

/** O que o app guarda no tablet: a identidade, o servidor, o nome no painel, as impressoras de rede e as linguagens. */
class PreferenciasDoApp(private val contexto: Context) {
  private val guardadas = contexto.getSharedPreferences("ssc-totem", Context.MODE_PRIVATE)

  /** Criada uma vez; reinstalar o app cria outra, e o tablet aparece de novo no painel aguardando aprovação. */
  @Synchronized
  fun identidade(): IdentidadeDoAparelho {
    val id = guardadas.getString("id", null)
    val segredo = guardadas.getString("segredo", null)
    if (id != null && segredo != null) return IdentidadeDoAparelho(id, segredo)
    val nova = IdentidadeDoAparelho(UUID.randomUUID().toString(), ByteArray(32).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) })
    guardadas.edit().putString("id", nova.id).putString("segredo", nova.segredo).apply()
    return nova
  }

  /** Digitado nas configurações; vazio: o app procura o servidor na rede. */
  var servidorDigitado: String?
    get() = guardadas.getString("servidor_digitado", null)
    set(valor) = guardadas.edit().putString("servidor_digitado", valor).apply()

  /** O último servidor achado na rede: a próxima busca começa por ele. */
  var servidorAchado: String?
    get() = guardadas.getString("servidor_achado", null)
    set(valor) = guardadas.edit().putString("servidor_achado", valor).apply()

  var nomeDoAparelho: String
    get() = guardadas.getString("nome", null) ?: nomeDoSistema()
    set(valor) = guardadas.edit().putString("nome", valor.trim().take(63).ifEmpty { null }).apply()

  /** "ip:porta" de cada impressora de rede cadastrada no app. */
  var impressorasDeRede: List<String>
    get() = guardadas.getString("impressoras_de_rede", "").orEmpty().split('\n').filter { it.isNotBlank() }
    set(valor) = guardadas.edit().putString("impressoras_de_rede", valor.distinct().joinToString("\n")).apply()

  fun linguagem(impressora: ImpressoraDoAparelho): LinguagemDaImpressora =
    guardadas.getString("linguagem:${impressora.chave}", null)?.let { salva -> LinguagemDaImpressora.entries.firstOrNull { it.name == salva } }
      ?: LinguagemDaImpressora.provavel(impressora.nome)

  fun definirLinguagem(impressora: ImpressoraDoAparelho, linguagem: LinguagemDaImpressora) =
    guardadas.edit().putString("linguagem:${impressora.chave}", linguagem.name).apply()

  /** Fixar o totem na tela (o Android pede a confirmação na primeira vez). */
  var fixarNaTela: Boolean
    get() = guardadas.getBoolean("fixar_na_tela", false)
    set(valor) = guardadas.edit().putBoolean("fixar_na_tela", valor).apply()

  private fun nomeDoSistema(): String = Settings.Global.getString(contexto.contentResolver, Settings.Global.DEVICE_NAME)
    ?.takeIf { it.isNotBlank() } ?: "Tablet ${Build.MODEL}"
}
