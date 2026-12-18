// Configurações › Perfis de aparência: conjuntos salvos de nome da clínica, cores, modos da TV e do totem e
// logos, trocados com um clique. Um ativo por vez. Cada ação vale na hora, fora do "Salvar configurações".
/** @import { DadosDoFormulario, ResumoDoPerfilDeAparencia, SituacaoDosPerfisDeAparencia } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';

const API = '/admin/aparencia/perfis';
const NOME_DO_MODO = { claro: 'claro', escuro: 'escuro' };

/** @returns {string} a seção vazia; a lista chega por carregarPerfisDeAparencia */
export const secaoDePerfisDeAparencia = () => `
    <section id="secao-perfis" class="cartao secao-perfis">
      <div class="topo-da-secao">
        <h2>Perfis de aparência</h2>
        <div class="acoes-da-secao"><button type="button" class="btn" data-perfil="criar">Salvar aparência atual como perfil</button></div>
      </div>
      <p class="dica">Um perfil guarda o nome da clínica (geral e de cada tela), as cores, o modo da TV e do totem e os logos.
        Aplicar um perfil troca tudo isso de uma vez, em todas as telas.</p>
      <div class="conteudo-dos-perfis"><p class="dica">Lendo os perfis…</p></div>
    </section>`;

/** @param {ResumoDoPerfilDeAparencia} perfil @param {boolean} ativo @param {boolean} alterado @returns {string} */
function cartaoDoPerfil({ id, nome, nome_clinica: nomeDaClinica, cores, modos, logo }, ativo, alterado) {
  const selo = ativo ? `<span class="selo-perfil-ativo">${alterado ? 'Ativo, com mudanças' : 'Ativo'}</span>` : '';
  const imagem = logo ? `<img src="${escaparHtml(logo)}" alt="">` : '<span class="dica">Logo do SSC</span>';
  const modoDa = (/** @type {string} */ modo) => NOME_DO_MODO[/** @type {'claro' | 'escuro'} */ (modo)] ?? 'claro';
  return `
        <li class="cartao-perfil${ativo ? ' ativo' : ''}" data-id="${id}">
          <div class="logo-do-perfil">${imagem}</div>
          <div class="dados-do-perfil">
            <strong>${escaparHtml(nome)}</strong> ${selo}
            <span class="dica">${escaparHtml(nomeDaClinica)}</span>
            <span class="amostras">${cores.map((cor) => `<i style="background:${escaparHtml(cor)}"></i>`).join('')}</span>
            <span class="dica">TV no modo ${modoDa(modos.tv)} · totem no modo ${modoDa(modos.totem)}</span>
          </div>
          <div class="acoes">
            ${ativo && !alterado ? '' : `<button type="button" class="btn pequeno" data-perfil="aplicar" data-id="${id}">Aplicar</button>`}
            <button type="button" class="btn secundario pequeno" data-perfil="atualizar" data-id="${id}">Atualizar</button>
            <button type="button" class="btn secundario pequeno" data-perfil="renomear" data-id="${id}">Renomear</button>
            <button type="button" class="btn secundario pequeno" data-perfil="excluir" data-id="${id}">Excluir</button>
          </div>
        </li>`;
}

/** @param {SituacaoDosPerfisDeAparencia} situacao @returns {string} */
function conteudoDosPerfis({ perfis, ativo, alterado }) {
  if (!perfis.length) {
    return '<p class="dica">Nenhum perfil ainda. Deixe a aparência como quer acima e clique em "Salvar aparência atual como perfil".</p>';
  }
  const doAtivo = perfis.find(({ id }) => id === ativo);
  const aviso = doAtivo && alterado
    ? `<p class="aviso-tema" role="note">A aparência mudou desde que o perfil "${escaparHtml(doAtivo.nome)}" foi aplicado. Use "Atualizar" nele para guardar as mudanças.</p>`
    : '';
  return `${aviso}
      <ul class="lista-de-perfis">${perfis.map((perfil) => cartaoDoPerfil(perfil, perfil.id === ativo, alterado)).join('')}</ul>`;
}

/** A última lista recebida: as janelas mostram o nome do perfil e se a aparência atual está guardada. */
/** @type {SituacaoDosPerfisDeAparencia} */
let ultimaSituacao = { perfis: [], ativo: null, alterado: false };

/** @param {SituacaoDosPerfisDeAparencia} situacao @returns {void} */
function mostrarPerfis(situacao) {
  ultimaSituacao = situacao;
  const conteudo = document.querySelector('#secao-perfis .conteudo-dos-perfis');
  if (conteudo) conteudo.innerHTML = conteudoDosPerfis(situacao);
}

/** @returns {Promise<void>} */
export async function carregarPerfisDeAparencia() {
  mostrarPerfis(/** @type {SituacaoDosPerfisDeAparencia} */ (await chamarApi(API)));
}

/** @param {string} id @returns {string} */
const nomeDoPerfil = (id) => ultimaSituacao.perfis.find((perfil) => String(perfil.id) === id)?.nome ?? '';

/** @param {string} [atual] @returns {string} */
const campoDoNome = (atual = '') => `
      <label>Nome do perfil <input name="nome" required maxlength="40" value="${escaparHtml(atual)}" placeholder="Ex.: Dia a dia, Campanha de vacinação"></label>`;

/** Aplicado o perfil, o painel e o formulário mostram a aparência nova. @returns {Promise<void>} */
async function redesenharComAAparenciaNova() {
  estadoDoPainel.configuracao = await chamarApi('/config');
  renderizar();
}

/** @typedef {{ titulo: string, ok: string, corpo: string, perigo?: boolean, aoConfirmar: (dados: DadosDoFormulario) => Promise<void> }} JanelaDoPerfil */

/**
 * Criar e atualizar guardam o que está na tela: gravam o formulário acima antes.
 * @param {string} id @param {() => Promise<void>} salvarFormulario @returns {Record<string, JanelaDoPerfil>}
 */
const janelasQueGuardamAAparencia = (id, salvarFormulario) => ({
  criar: {
    titulo: 'Salvar aparência atual como perfil', ok: 'Salvar perfil', corpo: `
      <p>O perfil guarda o que está nas Configurações agora: nome da clínica e de cada tela, cores, modo da TV e do totem e logos.</p>${campoDoNome()}`,
    aoConfirmar: async (dados) => {
      const novo = String(dados.nome ?? '');
      await salvarFormulario();
      mostrarPerfis(await chamarApi(API, { metodo: 'POST', corpo: { nome: novo } }));
      mostrarAviso(`Perfil "${novo.trim()}" salvo. Ele é o perfil ativo agora.`, 'ok');
    },
  },
  atualizar: {
    // o título da janela é texto puro (textContent); só o corpo é HTML
    titulo: `Atualizar o perfil "${nomeDoPerfil(id)}"?`, ok: 'Atualizar', corpo: `
      <p>O perfil passa a guardar a aparência que está nas Configurações agora, no lugar da que tinha.</p>`,
    aoConfirmar: async () => {
      await salvarFormulario();
      mostrarPerfis(await chamarApi(`${API}/${id}/atualizar`, { metodo: 'POST' }));
      mostrarAviso(`Perfil "${nomeDoPerfil(id)}" atualizado com a aparência atual.`, 'ok');
    },
  },
});

const AVISO_SEM_PERFIL = '<p class="aviso-tema" role="note">A aparência atual não está guardada em nenhum perfil. Se quiser voltar a ela depois, salve-a como perfil antes.</p>';

/** @param {string} id @returns {Record<string, JanelaDoPerfil>} */
const janelasDoPerfil = (id) => ({
  aplicar: {
    titulo: `Aplicar o perfil "${nomeDoPerfil(id)}"?`, ok: 'Aplicar', corpo: `
      <p>O nome da clínica, as cores, os modos e os logos passam a ser os deste perfil em todas as telas, na hora.</p>
      ${ultimaSituacao.ativo === null || ultimaSituacao.alterado ? AVISO_SEM_PERFIL : ''}`,
    aoConfirmar: async () => {
      mostrarPerfis(await chamarApi(`${API}/${id}/aplicar`, { metodo: 'POST' }));
      await redesenharComAAparenciaNova();
      mostrarAviso(`Perfil "${nomeDoPerfil(id)}" aplicado. As telas abertas já mudaram.`, 'ok');
    },
  },
  renomear: {
    titulo: 'Renomear perfil', ok: 'Renomear', corpo: campoDoNome(nomeDoPerfil(id)),
    aoConfirmar: async (dados) => {
      mostrarPerfis(await chamarApi(`${API}/${id}`, { metodo: 'PUT', corpo: { nome: String(dados.nome ?? '') } }));
      mostrarAviso('Perfil renomeado.', 'ok');
    },
  },
  excluir: {
    titulo: `Excluir o perfil "${nomeDoPerfil(id)}"?`, ok: 'Excluir', perigo: true, corpo: `
      <p>Só o perfil sai da lista: a aparência que está nas telas agora continua como está.</p>`,
    aoConfirmar: async () => {
      mostrarPerfis(await chamarApi(`${API}/${id}`, { metodo: 'DELETE' }));
      mostrarAviso('Perfil excluído.', 'ok');
    },
  },
});

/** @param {() => Promise<void>} salvarFormulario @returns {void} */
export function ligarSecaoDePerfisDeAparencia(salvarFormulario) {
  document.getElementById('secao-perfis')?.addEventListener('click', (evento) => {
    const botao = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (evento.target).closest('[data-perfil]'));
    if (!botao) return;
    const id = botao.dataset.id ?? '';
    const janela = { ...janelasQueGuardamAAparencia(id, salvarFormulario), ...janelasDoPerfil(id) }[botao.dataset.perfil ?? ''];
    if (janela) abrirJanela(janela);
  });
  executarComTratamento(carregarPerfisDeAparencia);
}
