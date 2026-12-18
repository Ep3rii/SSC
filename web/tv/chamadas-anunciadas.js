// As chamadas que esta TV já anunciou. Com a rede caída na hora da chamada, o aviso do tempo real se perde: na volta
// (e na consulta periódica), a TV anuncia as chamadas recentes que não anunciou, para o paciente não perder a vez.
/** @import { ChamadaNaTv } from './regras-da-tv.js' */
import { momentoDaChamada } from './regras-da-tv.js';

/** Chamada mais antiga que isto já passou: anunciá-la confundiria quem chegou depois. */
const CHAMADA_RECENTE_MS = 2 * 60_000;

/** @param {ChamadaNaTv} chamada @returns {string} cada rechamada é um anúncio novo */
const chaveDoAnuncio = ({ id, vezes_chamada: vezes }) => `${id}:${vezes}`;

export class ChamadasAnunciadas {
  /** @param {{ agora: () => Date }} dependencias */
  constructor({ agora }) {
    this.agora = agora;
    /** @type {Set<string>} */
    this.anunciadas = new Set();
    /** a primeira lista (ao abrir a TV) só é guardada: o que já estava na tela não se anuncia de novo */
    this.conhecida = false;
  }

  /** @param {ChamadaNaTv} chamada @returns {boolean} se é nova (ainda não anunciada) */
  registrar(chamada) {
    const chave = chaveDoAnuncio(chamada);
    if (this.anunciadas.has(chave)) return false;
    this.anunciadas.add(chave);
    return true;
  }

  /**
   * As chamadas recentes que esta TV não anunciou, da mais antiga para a mais nova, já marcadas como anunciadas.
   * @param {ChamadaNaTv[]} chamadas as que a TV mostra (da consulta ao servidor) @returns {ChamadaNaTv[]}
   */
  perdidas(chamadas) {
    if (!this.conhecida) {
      this.conhecida = true;
      chamadas.forEach((chamada) => this.registrar(chamada));
      return [];
    }
    const limite = this.agora().getTime() - CHAMADA_RECENTE_MS;
    return chamadas
      .filter((chamada) => (momentoDaChamada(chamada.chamada_em)?.getTime() ?? 0) >= limite)
      .sort((primeira, segunda) => (primeira.chamada_em ?? '').localeCompare(segunda.chamada_em ?? ''))
      .filter((chamada) => this.registrar(chamada));
  }
}
