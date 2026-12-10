/** @import { ChamadaNaTv, SomDaTv } from './regras-da-tv.js' */
/** @import { Campainha } from '../shared/campainha.js' */
/** @import { VozDaTv } from './voz-da-tv.js' */
import { esperar } from '../shared/campainha.js';
import { blocoDaChamada, compactarSeNaoCouber } from './chamadas-na-tela.js';
import { textoDoAnuncio } from './regras-da-tv.js';

/** Tempo mínimo de cada chamada em destaque, mesmo sem voz. */
const DESTAQUE_MINIMO_MS = 6000;
const PAUSA_ENTRE_REPETICOES_MS = 400;
const PAUSA_ENTRE_CHAMADAS_MS = 300;

/** Chamadas seguidas não se atropelam: cada uma tem destaque, campainha e voz (duas vezes), em ordem. */
export class FilaDeAnuncios {
  /** @param {{ destaque: HTMLElement, campainha: Campainha, voz: VozDaTv, somDaTv: () => SomDaTv }} dependencias somDaTv: o da TV cadastrada */
  constructor({ destaque, campainha, voz, somDaTv }) {
    this.destaque = destaque;
    this.campainha = campainha;
    this.voz = voz;
    this.somDaTv = somDaTv;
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
    await this.tocarSom(chamada);
    await esperar(Math.max(0, DESTAQUE_MINIMO_MS - (Date.now() - inicio)));
    this.destaque.classList.add('oculto');
    await esperar(PAUSA_ENTRE_CHAMADAS_MS);
  }

  /** "Sem som" só mostra; "Só campainha" não fala. @param {ChamadaNaTv} chamada @returns {Promise<void>} */
  async tocarSom(chamada) {
    const som = this.somDaTv();
    if (som === 'mudo') return;
    await this.campainha.tocar();
    if (som === 'campainha') return;
    const texto = textoDoAnuncio(chamada);
    await this.voz.falar(texto);
    await esperar(PAUSA_ENTRE_REPETICOES_MS);
    await this.voz.falar(texto);
  }
}
