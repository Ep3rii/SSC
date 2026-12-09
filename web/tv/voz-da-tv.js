/** Alguns navegadores nunca avisam o fim da fala: o anúncio continua depois deste tempo. */
const ESPERA_MINIMA_MS = 4000;
const MS_POR_LETRA = 110;

/** Sintetizador de voz do sistema, em português do Brasil. */
export class VozDaTv {
  /** @param {{ muda: boolean, vozLigada: () => boolean }} opcoes */
  constructor({ muda, vozLigada }) {
    this.muda = muda;
    this.vozLigada = vozLigada;
    this.disponivel = 'speechSynthesis' in window;
    /** @type {SpeechSynthesisVoice | null} */
    this.voz = null;
    if (!this.disponivel) return;
    this.escolherVoz();
    speechSynthesis.onvoiceschanged = () => this.escolherVoz();
  }

  /** Vozes do Google e da Microsoft soam mais naturais que as genéricas. @returns {void} */
  escolherVoz() {
    const vozes = speechSynthesis.getVoices();
    this.voz = vozes.find(({ lang, name }) => lang === 'pt-BR' && /google|microsoft/i.test(name))
      ?? vozes.find(({ lang }) => lang === 'pt-BR') ?? vozes.find(({ lang }) => lang?.startsWith('pt')) ?? null;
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
      if (this.voz) fala.voice = this.voz;
      fala.rate = 0.9;
      const limite = setTimeout(resolver, Math.max(ESPERA_MINIMA_MS, texto.length * MS_POR_LETRA));
      fala.onend = () => { clearTimeout(limite); resolver(); };
      fala.onerror = fala.onend;
      speechSynthesis.speak(fala);
    });
  }
}
