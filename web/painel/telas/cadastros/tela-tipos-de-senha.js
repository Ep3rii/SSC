/** @import { TipoDeSenha } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { registrarAcoes } from '../../nucleo/acoes-de-clique.js';
import { carregarTiposDeSenha } from '../../nucleo/cadastros-carregados.js';
import { areaDeConteudo } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { estiloDaCorDoTipo } from '../../nucleo/tipo-da-senha.js';
import { botaoEditar, caixaAtivo, situacaoDoCadastro } from './situacao-do-cadastro.js';
import { botaoDeRemocao, carregarRemocao, secaoDeArquivados } from './remocao-de-cadastros.js';

/** Iguais às de server/tipos-de-senha/cores-dos-tipos.js (o servidor recusa outras). [cor, nome] */
const CORES_DOS_TIPOS = [
  ['#1F5FD6', 'Azul'], ['#0A7D6B', 'Verde'], ['#0E7C86', 'Turquesa'], ['#6B3FA0', 'Roxo'],
  ['#B0264F', 'Vinho'], ['#B45309', 'Laranja'], ['#3E5C76', 'Grafite'], ['#0B2A4A', 'Marinho'],
];

/** @param {string | null | undefined} atual @returns {string} */
function opcoesDeCor(atual) {
  const automatica = `<option value="" ${atual ? '' : 'selected'} data-detalhe="A próxima cor livre da lista (o primeiro comum fica azul e o primeiro preferencial, na cor de destaque)">Automática</option>`;
  return automatica + CORES_DOS_TIPOS.map(([cor, nome]) => `<option value="${cor}" ${cor === atual ? 'selected' : ''}>${nome}</option>`).join('');
}

/** @param {TipoDeSenha} tipo @returns {string} */
function linhaDoTipo(tipo) {
  const marcador = tipo.preferencial ? 'preferencial' : 'normal';
  return `
          <tr>
            <td data-rotulo="Prefixo" class="codigo"><span class="senha-com-tipo"><i class="ponto ${marcador}"${estiloDaCorDoTipo(tipo.cor)}></i>${escaparHtml(tipo.letra)}</span><div class="dica">${escaparHtml(tipo.letra)}001, ${escaparHtml(tipo.letra)}002…</div></td>
            <td data-rotulo="Nome no totem"><strong>${escaparHtml(tipo.nome)}</strong>${tipo.descricao ? `<div class="dica">${escaparHtml(tipo.descricao)}</div>` : ''}</td>
            <td data-rotulo="Fila">${tipo.preferencial ? 'Preferencial' : 'Comum'}</td>
            <td data-rotulo="Ordem">${tipo.ordem ?? ''}</td>
            <td data-rotulo="Situação">${situacaoDoCadastro(tipo.ativo)}</td>
            <td class="celula-acoes">${botaoEditar('editarTipoDeSenha', tipo.id, botaoDeRemocao('tipos-de-senha', tipo))}</td>
          </tr>`;
}

/** @returns {Promise<void>} */
export async function desenharTiposDeSenha() {
  await Promise.all([carregarTiposDeSenha(), carregarRemocao('tipos-de-senha')]);
  areaDeConteudo().innerHTML = `
    <div class="cabecalho">
      <div><h1>Tipos de senha</h1><div class="subtitulo">Cada tipo vira um botão no totem. Preferenciais são chamados antes dos comuns; entre si, por ordem de chegada.</div></div>
      <div class="ferramentas"><button class="btn" data-acao="editarTipoDeSenha">+ Novo tipo</button></div>
    </div>
    <div class="cartao">
      <table class="tabela em-cartoes">
        <thead><tr><th>Prefixo</th><th>Nome no totem</th><th>Fila</th><th>Ordem</th><th>Situação</th><th><span class="sr-only">Ações</span></th></tr></thead>
        <tbody>${estadoDoPainel.tiposDeSenha.map(linhaDoTipo).join('')}
        </tbody>
      </table>
      <p class="dica nota-rodape">O prefixo C é das senhas de consultório. Para tirar um tipo do totem, desmarque "Ativo"; inativo, ele pode ser excluído (sem senhas) ou arquivado (com senhas).</p>
      ${secaoDeArquivados('tipos-de-senha')}
    </div>`;
}

/** Tipo novo começa comum, ativo e no fim do totem. @param {TipoDeSenha | null} tipo @returns {TipoDeSenha} */
function tipoParaEditar(tipo) {
  const proximaOrdem = Math.max(0, ...estadoDoPainel.tiposDeSenha.map(({ ordem }) => ordem ?? 0)) + 1;
  return tipo ?? { id: 0, nome: '', letra: '', descricao: '', preferencial: 0, ativo: 1, ordem: proximaOrdem, cor: null };
}

/** @param {TipoDeSenha | null} existente null para um tipo novo @returns {void} */
function abrirCadastroDeTipo(existente) {
  const tipo = tipoParaEditar(existente);
  abrirJanela({
    titulo: existente ? 'Editar tipo de senha' : 'Novo tipo de senha',
    corpo: `
      <label>Nome no totem <input name="nome" required maxlength="40" value="${escaparHtml(tipo.nome)}" placeholder="Ex.: Exames, Retorno, Vacinação"></label>
      <label>Descrição (texto menor do botão, opcional)
        <input name="descricao" maxlength="120" value="${escaparHtml(tipo.descricao)}" placeholder="Ex.: Coleta e entrega de resultados"></label>
      <div class="linha-campos">
        <label>Prefixo do código <input name="letra" required maxlength="2" pattern="[A-Za-z]{1,2}" title="1 ou 2 letras" value="${escaparHtml(tipo.letra)}" class="campo-letra"><span class="dica">1 ou 2 letras. Ex.: E → E001; EX → EX001</span></label>
        <label>Ordem no totem <input name="ordem" type="number" min="1" max="99" value="${tipo.ordem}">
          <span class="dica">Posição do botão (1 = o primeiro). Se já houver um tipo nela, os outros andam uma casa.</span></label>
      </div>
      <label>Cor do botão no totem <select name="cor">${opcoesDeCor(tipo.cor)}</select></label>
      <label class="linha-check"><input type="checkbox" name="preferencial" ${tipo.preferencial ? 'checked' : ''}> Preferencial (chamado antes dos comuns)</label>
      ${caixaAtivo(existente)}`,
    aoConfirmar: async (dados) => {
      await chamarApi(existente ? `/tipos-de-senha/${tipo.id}` : '/tipos-de-senha', { metodo: existente ? 'PUT' : 'POST', corpo: dados });
      mostrarAviso('Tipo de senha salvo. O totem já mostra a mudança.', 'ok');
      renderizar();
    },
  });
}

/** @returns {void} */
export function registrarAcoesDeTiposDeSenha() {
  registrarAcoes({
    editarTipoDeSenha: ({ id }) => abrirCadastroDeTipo(estadoDoPainel.tiposDeSenha.find((tipo) => tipo.id === Number(id)) ?? null),
  });
}
