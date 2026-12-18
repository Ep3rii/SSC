// O momento da chamada no estilo padrão: a senha em tela cheia, sobre tudo, enquanto a TV anuncia.
/** @import { ChamadaNaTv } from './regras-da-tv.js' */
import { blocoDaChamada, compactarSeNaoCouber } from './chamadas-na-tela.js';

export class DestaqueEmTelaCheia {
  /** @param {{ elemento: HTMLElement }} dependencias */
  constructor({ elemento }) {
    this.elemento = elemento;
  }

  /** @param {ChamadaNaTv} chamada @returns {void} */
  mostrar(chamada) {
    this.elemento.innerHTML = blocoDaChamada(chamada);
    this.elemento.classList.remove('oculto');
    compactarSeNaoCouber(this.elemento);
  }

  /** @returns {void} */
  esconder() {
    this.elemento.classList.add('oculto');
  }
}
