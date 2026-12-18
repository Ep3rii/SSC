// Um formulário com alterações ainda não salvas (Configurações): trocar de tela ou fechar o navegador pergunta antes.
// Antes, sair descartava tudo em silêncio, e a pessoa achava que tinha salvado.
import { confirmar } from './confirmacao.js';

/** @type {string | null} onde há alteração pendente, com a preposição (ex.: "nas Configurações"); null: nada */
let pendente = null;

/** @param {BeforeUnloadEvent} evento @returns {void} */
function avisarAoFecharONavegador(evento) {
  if (!pendente) return;
  evento.preventDefault();
  // navegadores antigos só pedem a confirmação com o returnValue preenchido
  evento.returnValue = '';
}
window.addEventListener('beforeunload', avisarAoFecharONavegador);

/** @param {string} onde ex.: "nas Configurações" @returns {void} */
export function marcarPendente(onde) {
  pendente = onde;
}

/** Salvou, ou a tela foi redesenhada com o que está gravado. @returns {void} */
export function limparPendente() {
  pendente = null;
}

/** @returns {boolean} */
export const haPendente = () => pendente !== null;

/** @returns {Promise<boolean>} true se pode sair da tela (nada pendente, ou a pessoa decidiu descartar) */
export async function podeSairDaTela() {
  if (!pendente) return true;
  const sair = await confirmar({
    titulo: 'Sair sem salvar?', ok: 'Sair sem salvar', cancelar: 'Voltar', perigo: true,
    mensagem: `As mudanças ${pendente} ainda não foram salvas e serão perdidas.`,
  });
  if (sair) limparPendente();
  return sair;
}
