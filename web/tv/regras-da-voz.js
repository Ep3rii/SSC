// Qual voz do sistema a TV usa: a escolhida em Configurações (pelo nome), se este aparelho a tiver; senão a
// automática: Google ou Microsoft em pt-BR (soam mais naturais), outra pt-BR, ou qualquer português.

/** @typedef {{ name: string, lang: string }} VozDisponivel */

/**
 * @template {VozDisponivel} V
 * @param {V[]} vozes as do aparelho (speechSynthesis.getVoices())
 * @param {string} nomeEscolhido vazio = automática
 * @returns {V | null}
 */
export function escolherVozDaTv(vozes, nomeEscolhido) {
  const escolhida = nomeEscolhido ? vozes.find(({ name }) => name === nomeEscolhido) : undefined;
  return escolhida
    ?? vozes.find(({ lang, name }) => lang === 'pt-BR' && /google|microsoft/i.test(name))
    ?? vozes.find(({ lang }) => lang === 'pt-BR') ?? vozes.find(({ lang }) => lang?.startsWith('pt')) ?? null;
}
