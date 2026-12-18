package br.ssc.totem.telas

import android.app.Activity
import android.text.InputType
import android.view.View
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import br.ssc.totem.seguranca.SenhaDasConfiguracoes

/** A parte das configurações que define ou remove o PIN que protege esta tela. */
class SecaoDoPin(private val atividade: Activity, private val elementos: ElementosDaTela, private val senha: SenhaDasConfiguracoes) {
  private lateinit var situacao: TextView
  private lateinit var remover: View

  fun montar(tela: LinearLayout) {
    tela.addView(elementos.titulo("PIN das configurações"))
    tela.addView(elementos.dica("Sem PIN, quem souber os toques no canto abre esta tela e pode trocar o servidor do tablet. Com PIN, 5 erros " +
      "seguidos travam por 1 minuto. Esqueceu o PIN? Apague os dados do SSC Totem nas configurações do Android e aprove o tablet de novo no painel."))
    situacao = elementos.texto()
    tela.addView(situacao)
    // digitado duas vezes: um PIN salvo com erro de digitação trancaria a recepção fora desta tela
    val novo = campoDoPin("Novo PIN (4 a 8 algarismos)")
    val repetido = campoDoPin("Repita o PIN")
    tela.addView(novo)
    tela.addView(repetido)
    tela.addView(elementos.botao("Salvar o PIN") { salvar(novo, repetido) })
    remover = elementos.botao("Remover o PIN") {
      senha.remover()
      avisar("PIN removido: as configurações abrem só com os toques no canto.")
      atualizar()
    }
    tela.addView(remover)
    atualizar()
  }

  private fun salvar(novo: EditText, repetido: EditText) {
    val pin = novo.text.toString()
    if (pin != repetido.text.toString()) {
      avisar("Os dois PINs não são iguais. Digite de novo.")
      return
    }
    runCatching { senha.definir(pin) }
      .onSuccess {
        novo.setText("")
        repetido.setText("")
        avisar("PIN salvo. Da próxima vez, as configurações vão pedir o PIN.")
        atualizar()
      }
      .onFailure { avisar(it.message ?: "PIN inválido.") }
  }

  private fun campoDoPin(dica: String) = elementos.campo(dica, null).apply {
    inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD
  }

  private fun atualizar() {
    val definida = senha.definida()
    situacao.text = if (definida) "Esta tela está protegida por PIN." else "Sem PIN."
    remover.visibility = if (definida) View.VISIBLE else View.GONE
  }

  private fun avisar(mensagem: String) = Toast.makeText(atividade, mensagem, Toast.LENGTH_LONG).show()
}
