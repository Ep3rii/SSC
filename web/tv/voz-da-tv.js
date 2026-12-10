import { escolherVozDaTv } from './regras-da-voz.js';

/** Alguns navegadores nunca avisam o fim da fala: o anúncio continua depois deste tempo. */
const ESPERA_MINIMA_MS = 4000;
const MS_POR_LETRA = 110;

/** Sintetizador de voz do sistema, em português do Brasil. */
export class VozDaTv {
  /**
   * @param {{ muda: boolean, vozLigada: () => boolean, preferencias?: () => { velocidade: number, nome: string } }} opcoes
   *   preferencias: as de Configurações › TV, lidas a cada fala (mudam sem recarregar a TV)
   */
  constructor({ muda, vozLigada, preferencias = () => ({ velocidade: 0.9, nome: '' }) }) {
    this.muda = muda;
    this.vozLigada = vozLigada;
    this.preferencias = preferencias;
    this.disponivel = 'speechSynthesis' in window;
  }

  /** Uma fala vazia libera a voz junto com o som. @returns {void} */
  liberar() {
    if (this.disponivel) speechSynthesis.speak(new SpeechSynthesisUtterance(''));
  }

  /** @param {string} texto @returns {Promise<void>} */
  falar(texto) {
    if (!this.disponivel || !this.vozLigada() || this.muda) return Promise.resolve();
    return new Promise((resolver) => {
      const fala = new SpeechSynthesisUtterance(texto);
      fala.lang = 'pt-BR';
      const { velocidade, nome } = this.preferencias();
      const voz = escolherVozDaTv(speechSynthesis.getVoices(), nome);
      if (voz) fala.voice = voz;
      fala.rate = velocidade;
      const limite = setTimeout(resolver, Math.max(ESPERA_MINIMA_MS, texto.length * MS_POR_LETRA));
      fala.onend = () => { clearTimeout(limite); resolver(); };
      fala.onerror = fala.onend;
      speechSynthesis.speak(fala);
    });
  }
}
