/** @import { Profissional } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { registrarAcoes } from '../../nucleo/acoes-de-clique.js';
import { carregarLocais, carregarProfissionais } from '../../nucleo/cadastros-carregados.js';
import { areaDeConteudo } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { estadoVazio } from '../../nucleo/estado-vazio.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { opcoesDeConsultorio } from '../../nucleo/opcoes-de-consultorio.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { botaoEditar, caixaAtivo, situacaoDoCadastro } from './situacao-do-cadastro.js';
import { botaoDeRemocao, carregarRemocao, secaoDeArquivados } from './remocao-de-cadastros.js';
import { camposDoHorario, lerHorario, ligarCamposDoHorario, resumoDoHorario } from './horario-do-profissional.js';

/** @param {Profissional} profissional @returns {string} */
function linhaDoProfissional(profissional) {
  return `
          <tr>
            <td data-rotulo="Nome"><strong>${escaparHtml(profissional.nome)}</strong></td>
            <td data-rotulo="Especialidade">${escaparHtml(profissional.especialidade || '')}</td>
            <td data-rotulo="Consultório">${escaparHtml(profissional.consultorio_nome || 'Qualquer consultório')}</td>
            <td data-rotulo="Atende">${escaparHtml(resumoDoHorario(profissional.horario))}</td>
            <td data-rotulo="Situação">${situacaoDoCadastro(profissional.ativo)}</td>
            <td class="celula-acoes">${botaoEditar('editarProfissional', profissional.id, botaoDeRemocao('profissionais', profissional))}</td>
          </tr>`;
}

/** @returns {Promise<void>} */
export async function desenharProfissionais() {
  await Promise.all([carregarProfissionais(), carregarLocais(), carregarRemocao('profissionais')]);
  const { profissionais } = estadoDoPainel;
  const tabela = profissionais.length ? `<table class="tabela em-cartoes">
        <thead><tr><th>Nome</th><th>Especialidade</th><th>Consultório</th><th>Atende</th><th>Situação</th><th><span class="sr-only">Ações</span></th></tr></thead>
        <tbody>${profissionais.map(linhaDoProfissional).join('')}
        </tbody>
      </table>` : estadoVazio({
    titulo: 'Nenhum profissional cadastrado',
    texto: 'Cadastre quem atende por agendamento (médicos, dentistas, psicólogos…). A agenda só marca consultas para profissionais cadastrados.',
    passo: { rotulo: '+ Novo profissional', perfil: 'gerente', acao: 'editarProfissional' },
  });
  areaDeConteudo().innerHTML = `
    <div class="cabecalho">
      <div><h1>Profissionais</h1><div class="subtitulo">Quem atende por agendamento. O consultório informado recebe a senha do paciente no check-in.</div></div>
      <div class="ferramentas"><button class="btn" data-acao="editarProfissional">+ Novo profissional</button></div>
    </div>
    <div class="cartao">
      ${tabela}
      ${secaoDeArquivados('profissionais')}
    </div>`;
}

/** @param {Profissional | null} profissional null para um profissional novo @returns {void} */
function abrirCadastroDeProfissional(profissional) {
  abrirJanela({
    titulo: profissional ? 'Editar profissional' : 'Novo profissional',
    largo: true,
    corpo: `
      <label>Nome <input name="nome" required maxlength="80" value="${escaparHtml(profissional?.nome || '')}" placeholder="Ex.: Dra. Ana Souza"></label>
      <label>Especialidade / função <input name="especialidade" maxlength="60" value="${escaparHtml(profissional?.especialidade || '')}" placeholder="Ex.: Clínico geral, Dentista, Psicóloga"></label>
      <label>Consultório onde atende <select name="consultorio_id">${opcoesDeConsultorio(profissional?.consultorio_id, { qualquer: true })}</select></label>
      ${camposDoHorario(profissional, estadoDoPainel.configuracao)}
      ${caixaAtivo(profissional)}`,
    aoConfirmar: async (dados) => {
      const { nome, especialidade, consultorio_id: consultorioId, ativo } = dados;
      const corpo = { nome, especialidade, consultorio_id: consultorioId, ativo, horario: lerHorario(dados) };
      await chamarApi(profissional ? `/profissionais/${profissional.id}` : '/profissionais', { metodo: profissional ? 'PUT' : 'POST', corpo });
      mostrarAviso('Profissional salvo.', 'ok');
      await carregarProfissionais();
      renderizar();
    },
  });
  ligarCamposDoHorario();
}

/** @returns {void} */
export function registrarAcoesDeProfissionais() {
  registrarAcoes({
    editarProfissional: ({ id }) => abrirCadastroDeProfissional(estadoDoPainel.profissionais.find((profissional) => profissional.id === Number(id)) ?? null),
  });
}
