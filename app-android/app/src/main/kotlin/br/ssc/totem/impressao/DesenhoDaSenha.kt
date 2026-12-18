package br.ssc.totem.impressao

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import java.nio.ByteBuffer

/**
 * Desenha a senha como imagem, na largura da cabeça da impressora (8 pontos por mm), com as mesmas medidas da senha
 * em PDF do programa do computador (programa-de-impressao/pdf-da-senha.js): as duas saem iguais.
 */
class DesenhoDaSenha(private val linguagem: LinguagemDaImpressora) {
  private val pontosPorMm = LinguagemDaImpressora.PONTOS_POR_MM.toFloat()
  private val pontosPorPt = 25.4f / 72f * pontosPorMm

  fun desenhar(senha: SenhaDesenhada): ImagemMonocromatica {
    val largura = linguagem.pontosDeLargura(senha.largura)
    val margemLateral = (linguagem.margemLateralMm(senha.margemMm) * pontosPorMm).toFloat()
    // tela bem mais alta que qualquer senha (30 cm); a imagem final é cortada na altura usada
    val tela = Bitmap.createBitmap(largura, ALTURA_MAXIMA, Bitmap.Config.ALPHA_8)
    val canvas = Canvas(tela).apply { drawColor(Color.TRANSPARENT) }
    var y = (senha.margemMm * pontosPorMm).toFloat()
    for (bloco in senha.blocos) {
      y += (bloco.antesMm * pontosPorMm).toFloat()
      y = when (bloco) {
        is BlocoDaSenha.Texto -> desenharTexto(canvas, bloco, y, largura, margemLateral)
        is BlocoDaSenha.Qr -> desenharQr(canvas, bloco, y, largura)
        is BlocoDaSenha.Tracejado -> desenharTracejado(canvas, y, largura, margemLateral)
        is BlocoDaSenha.Imagem -> desenharImagem(canvas, bloco, y, largura)
      }
    }
    val altura = minOf(ALTURA_MAXIMA, (y + senha.margemMm * 1.5 * pontosPorMm).toInt())
    return paraMonocromatica(tela, altura).also { tela.recycle() }
  }

  private fun pincel(pt: Double, negrito: Boolean) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.BLACK
    typeface = if (negrito) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
    textSize = (pt * pontosPorPt).toFloat()
  }

  private fun desenharTexto(canvas: Canvas, bloco: BlocoDaSenha.Texto, topo: Float, largura: Int, margem: Float): Float {
    val pincel = pincel(bloco.pt, bloco.negrito)
    val texto = if (bloco.espacado) bloco.texto.toList().joinToString(" ") else bloco.texto
    val util = largura - 2 * margem
    var y = topo
    for (linha in QuebraDeLinhas.quebrar(texto, util) { pincel.measureText(it) }) {
      // uma palavra só, maior que o papel (o código da senha num nome de clínica comprido): diminui até caber
      val tamanho = pincel.textSize
      if (pincel.measureText(linha) > util) pincel.textSize = tamanho * util / pincel.measureText(linha)
      canvas.drawText(linha, (largura - pincel.measureText(linha)) / 2, y + pincel.textSize * 0.95f, pincel)
      y += pincel.textSize * ALTURA_DA_LINHA
      pincel.textSize = tamanho
    }
    return y
  }

  /** Módulos de tamanho inteiro: o leitor do celular precisa de quadrados nítidos, sem meio ponto. */
  private fun desenharQr(canvas: Canvas, bloco: BlocoDaSenha.Qr, topo: Float, largura: Int): Float {
    val quantidade = bloco.modulos.size
    val modulo = maxOf(1, (bloco.ladoMm * pontosPorMm / quantidade).toInt())
    val esquerda = (largura - modulo * quantidade) / 2
    val pincel = Paint().apply { color = Color.BLACK }
    for (linha in 0 until quantidade) {
      for (coluna in 0 until quantidade) {
        if (!bloco.preto(coluna, linha)) continue
        val x = (esquerda + coluna * modulo).toFloat()
        val y = topo + linha * modulo
        canvas.drawRect(x, y, x + modulo, y + modulo, pincel)
      }
    }
    return topo + modulo * quantidade
  }

  /**
   * Uma imagem (o logo ou, da 2.39 em diante, o código na Lexend) esticada no tamanho em mm, pelo ponto mais próximo
   * (sem suavizar: a térmica só imprime preto ou branco).
   */
  private fun desenharImagem(canvas: Canvas, bloco: BlocoDaSenha.Imagem, topo: Float, largura: Int): Float {
    val cores = IntArray(bloco.largura * bloco.altura) { if (bloco.preto(it % bloco.largura, it / bloco.largura)) Color.BLACK else Color.TRANSPARENT }
    val logo = Bitmap.createBitmap(cores, bloco.largura, bloco.altura, Bitmap.Config.ARGB_8888)
    val (larguraDoLogo, alturaDoLogo) = (bloco.larguraMm * pontosPorMm).toFloat() to (bloco.alturaMm * pontosPorMm).toFloat()
    val esquerda = (largura - larguraDoLogo) / 2
    canvas.drawBitmap(logo, null, RectF(esquerda, topo, esquerda + larguraDoLogo, topo + alturaDoLogo), Paint())
    logo.recycle()
    return topo + alturaDoLogo
  }

  private fun desenharTracejado(canvas: Canvas, topo: Float, largura: Int, margem: Float): Float {
    val pincel = Paint().apply { color = Color.BLACK }
    var x = margem
    while (x < largura - margem) {
      canvas.drawRect(x, topo, minOf(x + 2 * pontosPorMm, largura - margem), topo + 2, pincel)
      x += 3.5f * pontosPorMm
    }
    return topo + 2
  }

  /** Meio-tom vira preto a partir da metade: o texto suavizado fica legível sem engrossar. */
  private fun paraMonocromatica(tela: Bitmap, altura: Int): ImagemMonocromatica {
    val alfa = ByteBuffer.allocate(tela.rowBytes * tela.height).also { tela.copyPixelsToBuffer(it) }.array()
    val imagem = ImagemMonocromatica(tela.width, altura)
    for (y in 0 until altura) {
      for (x in 0 until tela.width) {
        if ((alfa[y * tela.rowBytes + x].toInt() and 0xff) >= LIMIAR) imagem.pintar(x, y)
      }
    }
    return imagem
  }

  private companion object {
    /** Espaço entre linhas, como no navegador e no PDF. */
    const val ALTURA_DA_LINHA = 1.2f
    const val ALTURA_MAXIMA = 2400
    const val LIMIAR = 128
  }
}
