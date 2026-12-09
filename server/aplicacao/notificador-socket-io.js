/** @import { Server as ServidorDeTempoReal } from 'socket.io' */
/** @import { Fila, NotificadorDasTelas } from '../tipos' */

/**
 * Todos os aparelhos da rede recebem estes avisos, sem login: nunca envie dados além do que a TV mostra.
 * @implements {NotificadorDasTelas}
 */
class NotificadorSocketIo {
  /** @param {{ tempoReal: ServidorDeTempoReal }} dependencias */
  constructor({ tempoReal }) {
    this.tempoReal = tempoReal;
  }

  /** @param {Fila | 'agenda'} [fila] @returns {void} */
  filaAtualizada(fila) {
    this.tempoReal.emit('atualizacao', { fila });
  }

  /** @param {object} chamada @returns {void} */
  senhaChamada(chamada) {
    this.tempoReal.emit('chamada', chamada);
  }

  /** @returns {void} */
  configuracoesAlteradas() {
    this.tempoReal.emit('config');
  }

  /** @returns {void} */
  redeAlterada() {
    this.tempoReal.emit('rede');
  }
}

module.exports = { NotificadorSocketIo };
