// PWA: registra o service worker e controla o convite para "instalar o app".
// Navegadores só permitem PWA em HTTPS (ou no próprio servidor, em localhost). Em HTTP na rede,
// o painel oferece o caminho para o HTTPS da clínica (página /certificado).

/** @typedef {{ seguro: boolean, instalado: boolean, podeInstalar: boolean }} SituacaoDaInstalacao */
/** @typedef {Event & { prompt(): void, userChoice: Promise<{ outcome: string }> }} ConviteParaInstalar */

/** @type {ConviteParaInstalar | null} */
let convite = null;
/** @type {Set<(situacao: SituacaoDaInstalacao) => void>} */
const ouvintes = new Set();

/** @returns {void} */
function avisarOuvintes() {
  ouvintes.forEach((ouvinte) => ouvinte(situacaoDaInstalacao()));
}

/** @returns {SituacaoDaInstalacao} */
export function situacaoDaInstalacao() {
  const modoApp = window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  // Safari do iPhone/iPad informa o modo app só por esta propriedade
  const instalado = modoApp || /** @type {Navigator & { standalone?: boolean }} */ (navigator).standalone === true;
  return { seguro: window.isSecureContext, instalado, podeInstalar: Boolean(convite) };
}

/** @param {(situacao: SituacaoDaInstalacao) => void} ouvinte @returns {void} */
export function aoMudarInstalacao(ouvinte) {
  ouvintes.add(ouvinte);
  ouvinte(situacaoDaInstalacao());
}

/** @returns {Promise<boolean>} true se a pessoa aceitou instalar */
export async function instalarApp() {
  if (!convite) return false;
  convite.prompt();
  const { outcome } = await convite.userChoice;
  convite = null;
  avisarOuvintes();
  return outcome === 'accepted';
}

/** @returns {Promise<string | null>} esta mesma tela pelo HTTPS automático da clínica */
export async function enderecoSeguro() {
  try {
    const situacao = await (await fetch('/api/https')).json();
    if (!situacao.ativo || !situacao.automatico) return null;
    return `https://${location.hostname}:${situacao.porta}${location.pathname}`;
  } catch {
    return null;
  }
}

if ('serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
window.addEventListener('beforeinstallprompt', (evento) => {
  evento.preventDefault();
  convite = /** @type {ConviteParaInstalar} */ (evento);
  avisarOuvintes();
});
window.addEventListener('appinstalled', () => {
  convite = null;
  avisarOuvintes();
});
