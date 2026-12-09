/** @import { SituacaoDaInstalacao } from '../../shared/pwa.js' */
import { mostrarAviso } from '../../shared/avisos-na-tela.js';
import { aoMudarInstalacao, enderecoSeguro, instalarApp } from '../../shared/pwa.js';
import { elemento } from '../nucleo/elementos-da-pagina.js';

/** Em HTTPS abre o convite do navegador; em HTTP na rede leva à página do certificado da clínica. @returns {void} */
export function iniciarBotaoInstalarApp() {
  const botao = /** @type {HTMLButtonElement} */ (elemento('#btn-app'));
  /** @type {string | null} */
  let enderecoHttps = null;
  /** @type {SituacaoDaInstalacao} */
  let situacao = { seguro: false, instalado: false, podeInstalar: false };
  /** @param {SituacaoDaInstalacao} [nova] @returns {void} */
  const atualizar = (nova = situacao) => {
    situacao = nova;
    botao.hidden = situacao.instalado || !(situacao.podeInstalar || (!situacao.seguro && Boolean(enderecoHttps)));
    botao.title = situacao.podeInstalar ? 'Instalar o SSC como aplicativo neste computador' : 'Usar o SSC como aplicativo (requer o HTTPS da clínica)';
  };
  enderecoSeguro().then((endereco) => {
    enderecoHttps = endereco;
    atualizar();
  });
  aoMudarInstalacao(atualizar);
  botao.addEventListener('click', async () => {
    if (!situacao.podeInstalar) {
      window.open('/certificado/', '_blank', 'noopener');
      return;
    }
    if (await instalarApp()) mostrarAviso('App instalado.', 'ok');
  });
}
