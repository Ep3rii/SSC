/** @import { GrupoDoMenu, TelaDoPainel, UsuarioDoPainel } from '../tipos-do-painel' */
import { encaixarTexto } from '../../shared/encaixar-texto.js';
import { chamarApi, tokenDaSessao } from '../../shared/cliente-da-api.js';
import { aplicarMarcaDaClinica } from '../../shared/marca-da-clinica.js';
import { montarMenu } from '../layout/menu-lateral.js';
import { carregarLocais, carregarProfissionais } from '../nucleo/cadastros-carregados.js';
import { elemento } from '../nucleo/elementos-da-pagina.js';
import { ROTULO_DO_PERFIL, estadoDoPainel, perfilDoNivel, usuarioTemPerfil } from '../nucleo/estado-do-painel.js';
import { fecharJanela } from '../nucleo/janela-modal.js';
import { renderizar, telasRegistradas } from '../nucleo/renderizacao.js';
import { esconderAvisoDeAtualizacao, mostrarAvisoDeAtualizacao } from './aviso-de-atualizacao.js';
import { esconderAvisoDeBackup, vigiarBackup } from './aviso-de-backup.js';
import { esconderAvisoDeRede, mostrarAvisoDeRede } from './aviso-de-rede.js';
import { iniciarInatividade, pararInatividade, telaBloqueada } from './inatividade.js';
import { exigirTrocaDeSenha } from './senha-propria.js';

/** @type {{ itensDoMenu: (TelaDoPainel | GrupoDoMenu)[], aoEntrar: () => void }} */
const configuracaoDaEntrada = { itensDoMenu: [], aoEntrar: () => {} };

/** @param {typeof configuracaoDaEntrada} configuracao @returns {void} */
export function configurarEntrada(configuracao) {
  Object.assign(configuracaoDaEntrada, configuracao);
}

/** @param {UsuarioDoPainel} usuario @returns {void} */
function mostrarUsuario({ nome, perfil }) {
  const partesDoNome = nome.trim().split(/\s+/);
  const iniciais = ((partesDoNome[0]?.[0] || '') + (partesDoNome.length > 1 ? partesDoNome[partesDoNome.length - 1][0] : '')).toUpperCase();
  elemento('#usuario-nome').textContent = nome;
  elemento('#usuario-perfil').textContent = ROTULO_DO_PERFIL[perfil];
  elemento('#usuario-iniciais').textContent = iniciais;
  elemento('#topo-iniciais').textContent = iniciais;
  mostrarNomeDaClinica();
}

/** O nome da clínica em destaque; o do SSC fica no texto menor abaixo dele. @param {{ recarregarCores?: boolean }} [opcoes] @returns {void} */
export function mostrarNomeDaClinica(opcoes = {}) {
  const { nomes, nome_clinica: geral } = estadoDoPainel.configuracao;
  // "Sem nome" no painel: o menu e o login mostram só o logo
  const nome = nomes?.painel ?? geral ?? 'SSC';
  elemento('#app-clinica').textContent = nome;
  elemento('#topo-clinica').textContent = nome;
  // nome comprido: a fonte diminui até caber nas linhas do menu e da barra do topo
  encaixarTexto(elemento('#app-clinica'));
  encaixarTexto(elemento('#topo-clinica'));
  aplicarMarcaDaClinica(estadoDoPainel.configuracao, { ...opcoes, tela: 'painel' });
}

/** @returns {void} */
function ligarBloqueioPorInatividade() {
  iniciarInatividade(estadoDoPainel.configuracao.inatividade_min, {
    usuario: () => estadoDoPainel.usuario,
    // nada de dados de pacientes à vista: fecha janelas e painéis abertos (a tela fica coberta e inerte)
    aoBloquear: () => {
      fecharJanela({ forcar: true });
      document.querySelectorAll('.seletor-painel, .data-painel').forEach((painel) => painel.remove());
    },
    aoDesbloquear: (usuario) => {
      estadoDoPainel.usuario = usuario;
      entrarNoPainel();
    },
    aoTrocarUsuario: () => sairDoPainel(),
  });
}

/** @returns {Promise<void>} */
export async function entrarNoPainel() {
  const usuario = estadoDoPainel.usuario;
  if (!usuario) return;
  elemento('#tela-login').classList.add('oculto');
  elemento('#tela-app').classList.remove('oculto');
  mostrarUsuario(usuario);
  ligarBloqueioPorInatividade();
  if (usuario.trocar_senha) {
    exigirTrocaDeSenha(() => entrarNoPainel());
    return;
  }
  await Promise.all([carregarLocais(), carregarProfissionais()]);
  const permitida = telasRegistradas().some(({ id, nivel }) => id === estadoDoPainel.telaAtual && usuarioTemPerfil(perfilDoNivel(nivel)));
  if (!permitida) estadoDoPainel.telaAtual = 'atendimento';
  montarMenu(configuracaoDaEntrada.itensDoMenu);
  renderizar();
  configuracaoDaEntrada.aoEntrar();
  mostrarAvisoDeRede(telaBloqueada());
  mostrarAvisoDeAtualizacao();
  vigiarBackup();
}

/** Volta à tela de login sem avisar o servidor (sessão já encerrada ou perdida). @returns {void} */
export function sairDoPainel() {
  esconderAvisoDeRede();
  esconderAvisoDeAtualizacao();
  esconderAvisoDeBackup();
  pararInatividade();
  tokenDaSessao.apagar();
  estadoDoPainel.usuario = null;
  elemento('#tela-app').classList.add('oculto');
  elemento('#tela-login').classList.remove('oculto');
  fecharJanela();
}

/** @returns {Promise<void>} */
export async function encerrarSessao() {
  await chamarApi('/auth/logout', { metodo: 'POST' }).catch(() => {});
  fecharJanela({ forcar: true });
  sairDoPainel();
}
