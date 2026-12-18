// Depois de Rechamar, o botão espera a TV anunciar (campainha e voz duas vezes): três cliques seguidos enchiam a TV
// com mais de 40 s de anúncios repetidos. A TV também junta as repetidas (web/tv/fila-de-anuncios.js).

/** Uma chamada na TV: campainha, voz duas vezes e o destaque. */
export const ESPERA_DO_RECHAMAR_MS = 15_000;

/** @type {{ id: number, ate: number } | null} */
let travado = null;

/** @param {number} id a senha rechamada @param {() => void} aoLiberar redesenha a tela, para o botão voltar @returns {void} */
export function travarRechamar(id, aoLiberar) {
  travado = { id, ate: Date.now() + ESPERA_DO_RECHAMAR_MS };
  setTimeout(aoLiberar, ESPERA_DO_RECHAMAR_MS + 50);
}

/** O servidor recusou a rechamada: o botão volta na hora. @returns {void} */
export function liberarRechamar() {
  travado = null;
}

/** @param {number} id @returns {boolean} se a senha foi rechamada há pouco */
export const rechamarTravado = (id) => travado !== null && travado.id === id && Date.now() < travado.ate;
