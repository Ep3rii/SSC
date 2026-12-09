import { chamarApi } from '../../shared/cliente-da-api.js';
import { escaparHtml } from '../../shared/escapar-html.js';
import { elemento } from '../nucleo/elementos-da-pagina.js';
import { usuarioTemPerfil } from '../nucleo/estado-do-painel.js';

/** @typedef {{ alerta: { anterior: string, atual: string } | null, porta: number, protocolo: string }} SituacaoDaRede */

/**
 * O IP do servidor mudou: o administrador precisa corrigir o endereço nos aparelhos.
 * @param {boolean} telaBloqueada
 * @returns {Promise<void>}
 */
export async function mostrarAvisoDeRede(telaBloqueada) {
  const faixa = elemento('#faixa-rede');
  /** @type {SituacaoDaRede | null} */
  const situacao = usuarioTemPerfil('admin') && !telaBloqueada ? await /** @type {Promise<SituacaoDaRede>} */ (chamarApi('/admin/rede')).catch(() => null) : null;
  const alerta = situacao?.alerta;
  faixa.classList.toggle('oculto', !alerta);
  if (!situacao || !alerta) return;
  const base = escaparHtml(`${situacao.protocolo}://${alerta.atual}:${situacao.porta}`);
  faixa.innerHTML = `<p><strong>O IP deste servidor mudou</strong> de ${escaparHtml(alerta.anterior)} para ${escaparHtml(alerta.atual)}. Corrija o endereço nos aparelhos:
    TV <code>${base}/tv</code>, totem <code>${base}/totem</code> e outros computadores <code>${base}/painel</code>.</p>
    <button class="btn pequeno secundario" data-acao="redeCiente">Já atualizei os aparelhos</button>`;
}

/** @returns {void} */
export function esconderAvisoDeRede() {
  elemento('#faixa-rede').classList.add('oculto');
}
