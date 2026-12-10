// Relatórios › Metas: o que dá a cor de alerta aos indicadores. Vazio = sem meta (o cartão não fica laranja).
/** @import { DadosDoFormulario, MetasDoRelatorio } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { renderizar } from '../../nucleo/renderizacao.js';

/** [campo, rótulo, limite, unidade] */
const CAMPOS = [
  ['espera_recepcao', 'Espera média na recepção', 600, 'minutos'], ['espera_consultorio', 'Espera média no consultório', 600, 'minutos'],
  ['fila', 'Pessoas ainda na fila', 999, 'pessoas'], ['faltas', 'Taxa de faltas na agenda', 100, '%'],
];

/** @param {MetasDoRelatorio} metas @returns {void} */
export function abrirMetas(metas) {
  const campos = CAMPOS.map(([campo, rotulo, limite, unidade]) => `
      <label>${rotulo} <span class="dica">(até quanto é aceitável, em ${unidade})</span>
        <input type="number" name="${campo}" min="1" max="${limite}" step="1" inputmode="numeric" value="${metas[/** @type {keyof MetasDoRelatorio} */ (campo)] ?? ''}" placeholder="Sem meta">
      </label>`).join('');
  abrirJanela({
    titulo: 'Metas dos indicadores', ok: 'Salvar metas',
    corpo: `<p class="dica">Acima da meta, o cartão fica em alerta. Deixe vazio para não ter meta: o número aparece sem cor de alerta.</p>
      <div class="grade formulario">${campos}</div>`,
    aoConfirmar: async (/** @type {DadosDoFormulario} */ dados) => {
      await chamarApi('/relatorios/metas', { metodo: 'PUT', corpo: dados });
      mostrarAviso('Metas salvas.', 'ok');
      renderizar();
    },
  });
}
