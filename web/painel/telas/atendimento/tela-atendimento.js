/** @import { Agendamento, LocalDeAtendimento, Senha } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataIsoLocal } from '../../../shared/formatos-de-data.js';
import { consultasNaTela } from '../../nucleo/consultas-na-tela.js';
import { areaDeConteudo } from '../../nucleo/elementos-da-pagina.js';
import { localDesteComputador, profissionaisDoConsultorio } from '../../nucleo/estado-do-painel.js';
import { rotuloDoTipo } from '../../nucleo/tipo-da-senha.js';
import { dicaDosAtalhos } from './atalhos-do-atendimento.js';
import { indicadorDeConexao } from './conexao-na-tela.js';
import { atualizarCronometro } from './cronometro.js';
import { atendimentoNaTela } from './estado-do-atendimento.js';
import { cartaoDaFila, cartaoDosAgendados } from './listas-do-atendimento.js';
import { resumirAtendimento } from './resumo-do-atendimento.js';
import { blocoDaSenhaAtual, botoesDaSenhaAtual } from './senha-em-atendimento.js';
import { estadoVazio } from '../../nucleo/estado-vazio.js';
import { ligarSeletorDeLocal, opcoesDeLocal, seletorDeLocal } from './seletor-de-local.js';

/** Primeira vez neste computador: escolher o guichê ou consultório. @returns {void} */
function desenharEscolhaDoLocal() {
  areaDeConteudo().innerHTML = `
      <div class="cabecalho"><div><h1>Atendimento</h1><div class="subtitulo">${indicadorDeConexao()}</div></div></div>
      <section class="cartao escolha-local">
        <h2>Em qual local você está atendendo?</h2>
        <p class="dica escolha-dica">A escolha fica salva neste computador. Para trocar depois, clique no nome do local no topo da tela.</p>
        ${opcoesDeLocal() || estadoVazio({
    titulo: 'Nenhum guichê ou consultório cadastrado',
    texto: 'Cadastre os guichês da recepção e os consultórios com os nomes que devem aparecer na TV. Depois, cada computador escolhe aqui onde atende.',
    passo: { rotulo: 'Cadastrar guichês e consultórios', perfil: 'gerente', tela: 'locais' },
  })}
      </section>`;
  ligarSeletorDeLocal();
}

/** @param {LocalDeAtendimento} local @param {ReturnType<typeof resumirAtendimento>} resumo @returns {string} */
function cabecalhoDoAtendimento(local, { aguardando, atendidos, esperaMedia }) {
  const profissionais = profissionaisDoConsultorio(local.id) || local.profissional;
  return `
    <div class="cabecalho">
      <div>
        <h1>Atendimento</h1>
        <div class="subtitulo">${seletorDeLocal()}${profissionais ? `<span>${escaparHtml(profissionais)}</span>` : ''}${indicadorDeConexao()}</div>
      </div>
      <div class="numeros">
        <div><strong>${aguardando.length}</strong><span>Na fila</span></div>
        <div><strong>${atendidos}</strong><span>Atendidos hoje</span></div>
        <div><strong>${esperaMedia === null ? '—' : `${esperaMedia} min`}</strong><span>Espera média</span></div>
      </div>
    </div>`;
}

/** @param {LocalDeAtendimento} local @param {ReturnType<typeof resumirAtendimento>} resumo @returns {string} */
function cartaoDaSenhaAtual(local, { atual, proxima, fila }) {
  return `
      <section class="cartao painel-atual">
        ${blocoDaSenhaAtual(atual, local.nome)}
        <button class="btn btn-chamar" data-acao="proxima" aria-keyshortcuts="P" ${proxima ? '' : 'disabled'}>
          ${atual ? 'Finalizar e chamar próxima' : 'Chamar próxima'}
          <small>${proxima ? `${escaparHtml(proxima.codigo)} · ${rotuloDoTipo(proxima)}` : 'Ninguém aguardando'}</small>
        </button>
        ${botoesDaSenhaAtual(atual, fila)}
      </section>`;
}

/** @returns {Promise<void>} */
export async function desenharAtendimento() {
  const local = localDesteComputador();
  if (!local) return desenharEscolhaDoLocal();
  const fila = local.tipo === 'guiche' ? 'recepcao' : 'consultorio';
  const [senhas, agenda] = await Promise.all([
    /** @type {Promise<Senha[]>} */ (chamarApi(`/senhas?fila=${fila}`)),
    /** @type {Promise<Agendamento[]>} */ (chamarApi(`/agendamentos?data=${dataIsoLocal()}`)),
  ]);
  const resumo = resumirAtendimento(local, senhas, agenda);
  Object.assign(atendimentoNaTela, { atual: resumo.atual, fila, proxima: resumo.proxima, aguardando: resumo.aguardando, agendados: resumo.agendados });
  consultasNaTela.lista = resumo.agendados;
  areaDeConteudo().innerHTML = `${cabecalhoDoAtendimento(local, resumo)}
    <div class="atendimento">
      ${cartaoDaSenhaAtual(local, resumo)}
      <div class="coluna-dir">
        ${cartaoDaFila(resumo.aguardando, resumo.paraOutrosConsultorios)}
        ${cartaoDosAgendados(resumo.agendados, fila)}
      </div>
    </div>`;
  const painelAtual = areaDeConteudo().querySelector('.painel-atual');
  painelAtual?.insertAdjacentHTML('beforeend', dicaDosAtalhos(painelAtual));
  ligarSeletorDeLocal();
  return atualizarCronometro();
}
