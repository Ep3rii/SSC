// Painel (PC): atendimento, agenda, emissão de senhas e administração.
// Este arquivo só liga as partes: cada tela, componente e regra fica no seu módulo.
import { chamarApi, apagarLoginGuardadoPorVersaoAntiga } from '../shared/cliente-da-api.js';
import { calendarioAberto } from './componentes/calendario-do-campo.js';
import { iniciarCamposDeData } from './componentes/campo-de-data.js';
import { seletorAberto } from './componentes/painel-do-seletor.js';
import { iniciarSeletoresDeOpcoes } from './componentes/seletor-de-opcoes.js';
import { iniciarBotaoInstalarApp } from './layout/botao-instalar-app.js';
import { iniciarGavetaDoMenu } from './layout/gaveta-do-menu.js';
import { iniciarMenuRecolhivel, montarMenu } from './layout/menu-lateral.js';
import { iniciarAcoesDeClique, registrarAcoes } from './nucleo/acoes-de-clique.js';
import { aplicarEscalaDoTexto } from './nucleo/escala-do-texto.js';
import { carregarProfissionais } from './nucleo/cadastros-carregados.js';
import { estadoDoPainel } from './nucleo/estado-do-painel.js';
import { podeSairDaTela } from './nucleo/alteracoes-pendentes.js';
import { fecharJanela, iniciarJanelaModal, janelaAberta } from './nucleo/janela-modal.js';
import { atualizarAoVivo, iniciarRedesenhoAdiado, registrarTelas, renderizar, telaAberta } from './nucleo/renderizacao.js';
import { conectarTempoReal } from './nucleo/tempo-real.js';
import { configurarTratamentoDeErros, executarComTratamento } from './nucleo/tratamento-de-erros.js';
import { registrarAcoesDoAvisoDeAtualizacao } from './sessao/aviso-de-atualizacao.js';
import { abrirMenuLateral, iniciarEscolhaDeTema } from './sessao/escolha-de-tema.js';
import { ligarMenuSuspenso } from './nucleo/menu-suspenso.js';
import { elemento } from './nucleo/elementos-da-pagina.js';
import { mostrarAvisoDeRede } from './sessao/aviso-de-rede.js';
import { abrirSobreOSsc } from './layout/sobre-o-ssc.js';
import { configurarEntrada, encerrarSessao, entrarNoPainel, mostrarNomeDaClinica, sairDoPainel } from './sessao/entrada-no-painel.js';
import { bloquearTela, definirLimite, iniciarControleDeInatividade, telaBloqueada } from './sessao/inatividade.js';
import { abrirTrocaDeSenha, exigirTrocaDeSenha } from './sessao/senha-propria.js';
import { iniciarTelaDeLogin } from './sessao/tela-de-login.js';
import { registrarAcoesDaAgenda } from './telas/agenda/acoes-da-agenda.js';
import { registrarAcoesDoAtendimento } from './telas/atendimento/acoes-do-atendimento.js';
import { atualizarIndicadorDeConexao, mostrarSituacaoDaConexao } from './telas/atendimento/conexao-na-tela.js';
import { ligarAtalhosDoAtendimento } from './telas/atendimento/atalhos-do-atendimento.js';
import { atualizarCronometro } from './telas/atendimento/cronometro.js';
import { iniciarFechamentoDoMenuDeLocal } from './telas/atendimento/seletor-de-local.js';
import { registrarAcoesDaAuditoria } from './telas/auditoria/tela-auditoria.js';
import { registrarAcoesDeLocais } from './telas/cadastros/tela-locais.js';
import { registrarAcoesDeTvs } from './telas/tvs/tela-tvs.js';
import { registrarAcoesDeProfissionais } from './telas/cadastros/tela-profissionais.js';
import { registrarAcoesDeTiposDeSenha } from './telas/cadastros/tela-tipos-de-senha.js';
import { registrarAcoesDeUsuarios } from './telas/cadastros/tela-usuarios.js';
import { registrarAcoesDeRemocao } from './telas/cadastros/remocao-de-cadastros.js';
import { registrarAcoesDeEmissao } from './telas/emitir/tela-emitir.js';
import { ITENS_DO_MENU, telasDoMenu } from './telas/lista-de-telas.js';
import { registrarAcoesDosRelatorios } from './telas/relatorios/tela-relatorios.js';

/** Os tempos de espera mudam com o relógio, mesmo sem novas senhas. */
const ATUALIZAR_ATENDIMENTO_MS = 30_000;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let atualizacaoAgendada;

/** @returns {void} */
function registrarAcoesGerais() {
  registrarAcoes({
    aba: async ({ id }) => {
      if (id !== estadoDoPainel.telaAtual && !(await podeSairDaTela())) return;
      estadoDoPainel.telaAtual = id ?? 'atendimento';
      localStorage.setItem('ssc_aba', estadoDoPainel.telaAtual);
      montarMenu(ITENS_DO_MENU);
      renderizar();
    },
    fecharModal: () => fecharJanela(),
    sair: () => executarComTratamento(async () => { if (await podeSairDaTela()) await encerrarSessao(); }),
    trocarSenha: () => abrirTrocaDeSenha(),
    sobre: () => executarComTratamento(abrirSobreOSsc),
    redeCiente: () => executarComTratamento(async () => {
      await chamarApi('/admin/rede/ciente', { metodo: 'POST' });
      await mostrarAvisoDeRede(telaBloqueada());
    }),
  });
  [registrarAcoesDoAtendimento, registrarAcoesDaAgenda, registrarAcoesDeEmissao, registrarAcoesDosRelatorios, registrarAcoesDeLocais, registrarAcoesDeTvs,
    registrarAcoesDeProfissionais, registrarAcoesDeTiposDeSenha, registrarAcoesDeUsuarios, registrarAcoesDeRemocao,
    registrarAcoesDaAuditoria, registrarAcoesDoAvisoDeAtualizacao,
  ].forEach((registrar) => registrar());
}

/** @param {string | undefined} fila @returns {void} */
function aoAtualizarFila(fila) {
  if (fila === 'agenda') carregarProfissionais().catch(() => {});
  if (!telaAberta()?.aoVivo || !estadoDoPainel.usuario || telaBloqueada()) return;
  // várias mudanças seguidas viram um único redesenho
  clearTimeout(atualizacaoAgendada);
  atualizacaoAgendada = setTimeout(atualizarAoVivo, 250);
}

let ficouSemConexao = false;

/** Na volta da conexão, a tela ao vivo busca o que mudou enquanto estava fora (senhas chamadas em outros guichês). @returns {void} */
function aoMudarConexao() {
  atualizarIndicadorDeConexao();
  mostrarSituacaoDaConexao();
  if (!estadoDoPainel.conectado) {
    ficouSemConexao = true;
    return;
  }
  if (!ficouSemConexao) return;
  ficouSemConexao = false;
  if (telaAberta()?.aoVivo && estadoDoPainel.usuario && !telaBloqueada()) atualizarAoVivo();
}

/** @returns {void} */
function ligarTempoReal() {
  conectarTempoReal({
    aoAtualizarFila,
    aoMudarConexao,
    aoMudarRede: () => mostrarAvisoDeRede(telaBloqueada()),
    aoMudarConfiguracao: async () => {
      estadoDoPainel.configuracao = await chamarApi('/config');
      definirLimite(estadoDoPainel.configuracao.inatividade_min);
      mostrarNomeDaClinica({ recarregarCores: true });
    },
  });
}

/** @returns {void} */
function iniciarPainel() {
  aplicarEscalaDoTexto();
  iniciarEscolhaDeTema();
  // tocar no usuário abre Trocar senha e Sair
  ligarMenuSuspenso(elemento('#botao-usuario'), elemento('#menu-do-usuario'), { aoAbrir: abrirMenuLateral });
  apagarLoginGuardadoPorVersaoAntiga();
  const painelFlutuanteAberto = () => seletorAberto() || calendarioAberto() || Boolean(document.querySelector('.data-painel, .seletor-painel'));
  configurarTratamentoDeErros({
    aoExpirarPorInatividade: () => { bloquearTela({ avisarServidor: false }); },
    telaBloqueada,
    aoPerderSessao: sairDoPainel,
    aoExigirTrocaDeSenha: () => exigirTrocaDeSenha(() => entrarNoPainel()),
  });
  registrarTelas(telasDoMenu(), { painelFlutuanteAberto: () => seletorAberto() || calendarioAberto(), telaBloqueada });
  configurarEntrada({ itensDoMenu: ITENS_DO_MENU, aoEntrar: ligarTempoReal });
  iniciarSeletoresDeOpcoes();
  iniciarCamposDeData();
  iniciarJanelaModal(painelFlutuanteAberto);
  iniciarMenuRecolhivel();
  iniciarGavetaDoMenu();
  iniciarBotaoInstalarApp();
  iniciarControleDeInatividade();
  iniciarRedesenhoAdiado();
  iniciarFechamentoDoMenuDeLocal();
  registrarAcoesGerais();
  iniciarAcoesDeClique();
  ligarAtalhosDoAtendimento({
    ativo: () => Boolean(estadoDoPainel.usuario) && estadoDoPainel.telaAtual === 'atendimento' && estadoDoPainel.conectado && !janelaAberta() && !telaBloqueada(),
  });
  setInterval(atualizarCronometro, 1000);
  setInterval(() => { if (estadoDoPainel.usuario && estadoDoPainel.telaAtual === 'atendimento') atualizarAoVivo(); }, ATUALIZAR_ATENDIMENTO_MS);
  iniciarTelaDeLogin();
}

iniciarPainel();
