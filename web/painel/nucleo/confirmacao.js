// Confirmações com botões que dizem o que fazem ("Cancelar a senha N012" / "Manter na fila"), no lugar do
// window.confirm do navegador, cujo botão "Cancelar" quer dizer "não": "Cancelar esta senha?" virava uma armadilha.
import { escaparHtml } from '../../shared/escapar-html.js';
import { abrirJanela } from './janela-modal.js';

/**
 * @param {{ titulo: string, mensagem?: string, ok: string, cancelar?: string, perigo?: boolean }} opcoes mensagem: texto simples
 * @returns {Promise<boolean>} true se a pessoa confirmou; false se fechou, cancelou ou apertou Esc
 */
export function confirmar({ titulo, mensagem = '', ok, cancelar = 'Voltar', perigo = false }) {
  return new Promise((resolver) => {
    let confirmado = false;
    document.addEventListener('ssc:janela-fechada', () => resolver(confirmado), { once: true });
    abrirJanela({
      titulo, ok, cancelar, perigo,
      corpo: mensagem ? `<p>${escaparHtml(mensagem).replaceAll('\n', '<br>')}</p>` : '',
      aoConfirmar: async () => { confirmado = true; },
    });
  });
}
