// Configurações › TV de chamadas › Voz: a lista vem das vozes em português deste computador. A TV usa a mesma
// se também a tiver (web/tv/regras-da-voz.js); senão, a automática. "Ouvir exemplo" fala aqui, no painel.

const EXEMPLO = 'Senha N 0 0 1. Guichê 1.';

/** @returns {SpeechSynthesisVoice[]} */
const vozesEmPortugues = () => ('speechSynthesis' in window ? speechSynthesis.getVoices().filter(({ lang }) => lang?.startsWith('pt')) : []);

/** @param {HTMLSelectElement} campo @param {string} salva a gravada nas configurações (pode não existir aqui) @returns {void} */
function preencherVozes(campo, salva) {
  const atual = campo.value || salva;
  const nomes = [...new Set([...vozesEmPortugues().map(({ name }) => name), ...(salva ? [salva] : [])])];
  campo.replaceChildren(new Option('Automática (a melhor voz em português da TV)', ''), ...nomes.map((nome) => new Option(nome, nome)));
  campo.value = nomes.includes(atual) ? atual : '';
  campo.dispatchEvent(new Event('change'));
}

/** @param {HTMLFormElement} formulario @returns {void} */
function ouvirExemplo(formulario) {
  if (!('speechSynthesis' in window)) return;
  const nome = /** @type {HTMLSelectElement} */ (formulario.elements.namedItem('tv_voz_nome')).value;
  const velocidade = Number(/** @type {HTMLSelectElement} */ (formulario.elements.namedItem('tv_voz_velocidade')).value) || 0.9;
  const fala = new SpeechSynthesisUtterance(EXEMPLO);
  fala.lang = 'pt-BR';
  fala.rate = velocidade;
  const voz = speechSynthesis.getVoices().find(({ name }) => name === nome);
  if (voz) fala.voice = voz;
  speechSynthesis.cancel();
  speechSynthesis.speak(fala);
}

/** @param {HTMLFormElement} formulario @returns {void} */
export function ligarVozesDaTv(formulario) {
  const campo = /** @type {HTMLSelectElement | null} */ (formulario.querySelector('#voz-da-tv'));
  if (!campo) return;
  const salva = campo.dataset.salva ?? '';
  preencherVozes(campo, salva);
  // o navegador entrega a lista de vozes um pouco depois de abrir a página
  if ('speechSynthesis' in window) speechSynthesis.addEventListener('voiceschanged', () => preencherVozes(campo, salva), { once: true });
  formulario.querySelector('#ouvir-voz')?.addEventListener('click', () => ouvirExemplo(formulario));
}
