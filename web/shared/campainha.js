/** Três notas descendentes (sol, mi, dó): toca antes de cada anúncio da TV e no celular, quando é a vez do paciente. */
const NOTAS = [[784, 0], [659, 0.35], [523, 0.7]];
const DURACAO_MS = 1500;

/** @param {number} ms @returns {Promise<void>} */
export const esperar = (ms) => new Promise((resolver) => { setTimeout(resolver, ms); });

export class Campainha {
  /** @param {{ muda: boolean }} opcoes */
  constructor({ muda }) {
    this.muda = muda;
    /** @type {AudioContext | null} */
    this.contexto = null;
  }

  /** Navegadores só liberam o som depois de um toque ou tecla (ou com a política do quiosque). @returns {void} */
  liberar() {
    const ContextoDeAudio = window.AudioContext || /** @type {typeof window & { webkitAudioContext?: typeof AudioContext }} */ (window).webkitAudioContext;
    if (!this.contexto && ContextoDeAudio) this.contexto = new ContextoDeAudio();
    this.contexto?.resume();
  }

  /** @returns {Promise<void>} termina quando a última nota acaba */
  tocar() {
    const contexto = this.contexto;
    if (!contexto || this.muda) return Promise.resolve();
    const inicio = contexto.currentTime + 0.05;
    for (const [frequencia, atraso] of NOTAS) this.tocarNota(contexto, frequencia, inicio + atraso);
    return esperar(DURACAO_MS);
  }

  /** @param {AudioContext} contexto @param {number} frequencia @param {number} quando @returns {void} */
  tocarNota(contexto, frequencia, quando) {
    const oscilador = contexto.createOscillator();
    const volume = contexto.createGain();
    oscilador.type = 'sine';
    oscilador.frequency.value = frequencia;
    volume.gain.setValueAtTime(0.0001, quando);
    volume.gain.exponentialRampToValueAtTime(0.5, quando + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, quando + 0.9);
    oscilador.connect(volume).connect(contexto.destination);
    oscilador.start(quando);
    oscilador.stop(quando + 1);
  }
}
