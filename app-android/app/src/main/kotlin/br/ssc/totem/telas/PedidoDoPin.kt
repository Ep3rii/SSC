package br.ssc.totem.telas

import android.app.Activity
import android.app.AlertDialog
import android.text.InputType
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.Toast
import br.ssc.totem.seguranca.ResultadoDoPin
import br.ssc.totem.seguranca.SenhaDasConfiguracoes

/** Antes de abrir as configurações (pelos toques secretos ou pelo botão Configurar), pede o PIN, se houver um. */
class PedidoDoPin(private val atividade: Activity, private val elementos: ElementosDaTela, private val senha: SenhaDasConfiguracoes) {
  fun pedir(aoAcertar: () -> Unit) {
    if (!senha.definida()) {
      aoAcertar()
      return
    }
    val campo = EditText(atividade).apply {
      hint = "PIN"
      isSingleLine = true
      inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD
    }
    val moldura = FrameLayout(atividade).apply {
      setPadding(elementos.dp(24), elementos.dp(8), elementos.dp(24), 0)
      addView(campo)
    }
    AlertDialog.Builder(atividade)
      .setTitle("PIN das configurações")
      .setView(moldura)
      .setPositiveButton("Abrir") { _, _ -> responder(senha.conferir(campo.text.toString()), aoAcertar) }
      .setNegativeButton("Voltar", null)
      .show()
    campo.requestFocus()
  }

  private fun responder(resultado: ResultadoDoPin, aoAcertar: () -> Unit) = when (resultado) {
    ResultadoDoPin.Certo -> aoAcertar()
    is ResultadoDoPin.Errado -> avisar("PIN errado. ${textoDasTentativas(resultado.tentativasRestantes)} antes de travar.")
    is ResultadoDoPin.Bloqueado -> avisar("Muitas tentativas erradas. Tente de novo em ${textoDoTempo(resultado.segundos)}.")
  }

  private fun textoDasTentativas(restantes: Int) = if (restantes == 1) "Resta 1 tentativa" else "Restam $restantes tentativas"

  private fun textoDoTempo(segundos: Long) = if (segundos < 60) "$segundos segundos" else "${(segundos + 59) / 60} min"

  private fun avisar(mensagem: String) = Toast.makeText(atividade, mensagem, Toast.LENGTH_LONG).show()
}
