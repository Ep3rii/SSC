/** @import { ChamadaNaTv, SomDaTv } from './regras-da-tv.js' */
/** @import { Campainha } from '../shared/campainha.js' */
/** @import { VozDaTv } from './voz-da-tv.js' */
import { esperar } from '../shared/campainha.js';
import { textoDoAnuncio } from './regras-da-tv.js';

/**
 * Como o estilo da TV mostra a chamada enquanto ela é anunciada: a tela cheia (padrão), o bloco do local que cresce
 * (painel de guichês) ou o cartão sobre os avisos (recepção serena).
 * @typedef {{ mostrar: (chamada: ChamadaNaTv) => void, esconder: () => Promise<void> | void }} ApresentacaoDaChamada
 */

const PAUSA_ENTRE_REPETICOES_MS = 400;
const PAUSA_ENTRE_CHAMADAS_MS = 300;

/** Chamadas seguidas não se atropelam: cada uma tem destaque, campainha e voz (duas vezes), em ordem. */
export class FilaDeAnuncios {
  /**
   * @param {{ apresentacao: () => ApresentacaoDaChamada, campainha: Campainha, voz: VozDaTv, somDaTv: () => SomDaTv,
   *   duracaoDoDestaque: () => number }} dependencias
   *   apresentacao: a do estilo de agora (o cadastro da TV pode mudar com ela aberta); somDaTv: o da TV cadastrada;
   *   duracaoDoDestaque: o tempo mínimo de cada chamada em destaque, em ms (Configurações), mesmo sem voz
   */
  constructor({ apresentacao, campainha, voz, somDaTv, duracaoDoDestaque }) {
    this.duracaoDoDestaque = duracaoDoDestaque;
    this.apresentacao = apresentacao;
    this.campainha = campainha;
    this.voz = voz;
    this.somDaTv = somDaTv;
    /** @type {ChamadaNaTv[]} */
    this.pendentes = [];
    this.anunciando = false;
    /** @type {ChamadaNaTv | null} a que está na tela agora */
    this.atual = null;
  }

  /**
   * Rechamar várias vezes seguidas não enche a TV: a senha que está sendo anunciada, ou que já espera a vez, no mesmo
   * local, não entra de novo (três cliques eram mais de 40 s de anúncios repetidos).
   * @param {ChamadaNaTv} chamada @returns {void}
   */
  anunciar(chamada) {
    const mesma = (/** @type {ChamadaNaTv | null} */ outra) => outra !== null && outra.id === chamada.id && outra.local === chamada.local;
    if (mesma(this.atual) || this.pendentes.some(mesma)) return;
    this.pendentes.push(chamada);
    this.processar();
  }

  /** @returns {Promise<void>} */
  async processar() {
    if (this.anunciando) return;
    this.anunciando = true;
    for (let chamada = this.pendentes.shift(); chamada; chamada = this.pendentes.shift()) {
      this.atual = chamada;
      await this.anunciarUma(chamada);
    }
    this.anunciando = false;
  }

  /** @param {ChamadaNaTv} chamada @returns {Promise<void>} */
  async anunciarUma(chamada) {
    const apresentacao = this.apresentacao();
    apresentacao.mostrar(chamada);
    const inicio = Date.now();
    await this.tocarSom(chamada);
    await esperar(Math.max(0, this.duracaoDoDestaque() - (Date.now() - inicio)));
    await apresentacao.esconder();
    // fora da tela, a senha pode ser rechamada de novo: a pausa entre as chamadas não a segura
    this.atual = null;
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
