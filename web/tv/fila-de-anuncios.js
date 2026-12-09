/** @import { ChamadaNaTv } from './regras-da-tv.js' */
/** @import { Campainha } from './campainha.js' */
/** @import { VozDaTv } from './voz-da-tv.js' */
import { esperar } from './campainha.js';
import { blocoDaChamada, compactarSeNaoCouber } from './chamadas-na-tela.js';
import { textoDoAnuncio } from './regras-da-tv.js';

/** Tempo mínimo de cada chamada em destaque, mesmo sem voz. */
const DESTAQUE_MINIMO_MS = 6000;
const PAUSA_ENTRE_REPETICOES_MS = 400;
const PAUSA_ENTRE_CHAMADAS_MS = 300;

/** Chamadas seguidas não se atropelam: cada uma tem destaque, campainha e voz (duas vezes), em ordem. */
export class FilaDeAnuncios {
  /** @param {{ destaque: HTMLElement, campainha: Campainha, voz: VozDaTv }} dependencias */
  constructor({ destaque, campainha, voz }) {
    this.destaque = destaque;
    this.campainha = campainha;
    this.voz = voz;
    /** @type {ChamadaNaTv[]} */
    this.pendentes = [];
    this.anunciando = false;
  }

  /** @param {ChamadaNaTv} chamada @returns {void} */
  anunciar(chamada) {
    this.pendentes.push(chamada);
    this.processar();
  }

  /** @returns {Promise<void>} */
  async processar() {
    if (this.anunciando) return;
    this.anunciando = true;
    for (let chamada = this.pendentes.shift(); chamada; chamada = this.pendentes.shift()) await this.anunciarUma(chamada);
    this.anunciando = false;
  }

  /** @param {ChamadaNaTv} chamada @returns {Promise<void>} */
  async anunciarUma(chamada) {
    this.destaque.innerHTML = blocoDaChamada(chamada);
    this.destaque.classList.remove('oculto');
    compactarSeNaoCouber(this.destaque);
    const inicio = Date.now();
    await this.campainha.tocar();
    const texto = textoDoAnuncio(chamada);
    await this.voz.falar(texto);
    await esperar(PAUSA_ENTRE_REPETICOES_MS);
    await this.voz.falar(texto);
    await esperar(Math.max(0, DESTAQUE_MINIMO_MS - (Date.now() - inicio)));
    this.destaque.classList.add('oculto');
    await esperar(PAUSA_ENTRE_CHAMADAS_MS);
  }
}
