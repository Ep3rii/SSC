/**
 * @param {HTMLElement} elemento
 * @param {{ comData?: boolean }} [opcoes]
 * @returns {void}
 */
export function mostrarRelogio(elemento, { comData = false } = {}) {
  const atualizar = () => {
    const agora = new Date();
    const hora = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const data = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
    elemento.innerHTML = comData ? `<strong>${hora}</strong><span>${data}</span>` : hora;
  };
  atualizar();
  setInterval(atualizar, 1000);
}
