// PWA: registra o service worker e controla o convite para "instalar o app".
// Navegadores só permitem PWA em HTTPS (ou no próprio servidor, em localhost). Em HTTP na rede,
// o painel oferece o caminho para o HTTPS da clínica (página /certificado).
let convite = null;
const ouvintes = new Set();
const avisar = () => ouvintes.forEach((f) => f(estadoInstalacao()));

export function estadoInstalacao() {
  const instalado = window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;
  return { seguro: window.isSecureContext, instalado, podeInstalar: !!convite };
}

export function aoMudarInstalacao(f) { ouvintes.add(f); f(estadoInstalacao()); }

export async function instalarApp() {
  if (!convite) return false;
  convite.prompt();
  const { outcome } = await convite.userChoice;
  convite = null;
  avisar();
  return outcome === 'accepted';
}

/** Endereço HTTPS desta mesma tela, quando o servidor oferece HTTPS automático. */
export async function enderecoSeguro() {
  try {
    const r = await (await fetch('/api/https')).json();
    if (!r.ativo || !r.automatico) return null;
    return `https://${location.hostname}:${r.porta}${location.pathname}`;
  } catch { return null; }
}

if ('serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); convite = e; avisar(); });
window.addEventListener('appinstalled', () => { convite = null; avisar(); });
