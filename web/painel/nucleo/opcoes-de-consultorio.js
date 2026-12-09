import { escaparHtml } from '../../shared/escapar-html.js';
import { estadoDoPainel, profissionaisDoConsultorio } from './estado-do-painel.js';

/**
 * <option>s dos consultórios ativos, com os profissionais de cada um como detalhe.
 * @param {number | string | null | undefined} selecionado
 * @param {{ qualquer?: boolean }} [opcoes] qualquer: a opção vazia significa "qualquer consultório"
 * @returns {string}
 */
export function opcoesDeConsultorio(selecionado, { qualquer = false } = {}) {
  const vazia = qualquer ? '<option value="">Qualquer consultório</option>' : '<option value="">— não definido —</option>';
  const consultorios = estadoDoPainel.locais.filter(({ tipo, ativo }) => tipo === 'consultorio' && ativo).map((local) => {
    const detalhe = profissionaisDoConsultorio(local.id) || local.profissional || '';
    const marcado = Number(selecionado) === local.id ? 'selected' : '';
    return `<option value="${local.id}" data-detalhe="${escaparHtml(detalhe)}" ${marcado}>${escaparHtml(local.nome)}</option>`;
  });
  return [vazia, ...consultorios].join('');
}
