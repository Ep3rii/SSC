package br.ssc.totem.telas

import android.content.Context
import android.graphics.Typeface
import android.text.InputType
import android.view.View
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.Spinner
import android.widget.TextView

/** As peças das telas do app, montadas no código: são poucas, e o app fica sem bibliotecas de interface. */
class ElementosDaTela(private val contexto: Context) {
  private val densidade = contexto.resources.displayMetrics.density

  fun dp(valor: Int) = (valor * densidade).toInt()

  fun coluna(espaco: Int = 8) = LinearLayout(contexto).apply {
    orientation = LinearLayout.VERTICAL
    setPadding(dp(espaco), dp(espaco), dp(espaco), dp(espaco))
  }

  fun linha() = LinearLayout(contexto).apply { orientation = LinearLayout.HORIZONTAL }

  fun titulo(texto: String) = TextView(contexto).apply {
    text = texto
    textSize = 20f
    setTypeface(typeface, Typeface.BOLD)
    setPadding(0, dp(20), 0, dp(6))
  }

  fun texto(conteudo: String = "", negrito: Boolean = false) = TextView(contexto).apply {
    text = conteudo
    textSize = 16f
    if (negrito) setTypeface(typeface, Typeface.BOLD)
  }

  fun dica(conteudo: String) = texto(conteudo).apply {
    textSize = 14f
    alpha = 0.75f
  }

  fun campo(dica: String, valor: String?, numerico: Boolean = false) = EditText(contexto).apply {
    hint = dica
    setText(valor.orEmpty())
    isSingleLine = true
    inputType = if (numerico) InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI else InputType.TYPE_CLASS_TEXT
  }

  fun botao(texto: String, aoTocar: () -> Unit) = Button(contexto).apply {
    text = texto
    isAllCaps = false
    setOnClickListener { aoTocar() }
  }

  fun <T> escolha(opcoes: List<T>, escolhida: T, rotulo: (T) -> String, aoEscolher: (T) -> Unit) = Spinner(contexto).apply {
    adapter = ArrayAdapter(contexto, android.R.layout.simple_spinner_dropdown_item, opcoes.map(rotulo))
    setSelection(opcoes.indexOf(escolhida).coerceAtLeast(0))
    onItemSelectedListener = object : android.widget.AdapterView.OnItemSelectedListener {
      override fun onItemSelected(pai: android.widget.AdapterView<*>?, vista: View?, posicao: Int, id: Long) = aoEscolher(opcoes[posicao])
      override fun onNothingSelected(pai: android.widget.AdapterView<*>?) = Unit
    }
  }
}
