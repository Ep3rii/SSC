// Totem: o paciente retira a senha da recepção, num dos tipos cadastrados no painel.
import { encaixarTexto } from '../shared/encaixar-texto.js';
import { chamarApi } from '../shared/cliente-da-api.js';
import { registrarErroNoConsole } from '../shared/erros-no-console.js';
import { corDoTipoValida } from '../shared/cor-do-tipo.js';
import { aplicarMarcaDaClinica } from '../shared/marca-da-clinica.js';
import { aplicarModo } from '../shared/modo-claro-escuro.js';
import '../shared/pwa.js';
import { mostrarRelogio } from '../shared/relogio-na-tela.js';
import { imprimirSenha } from './impressao-da-senha.js';
import { svgSeguro } from './qr-da-senha.js';
import { desenharOpcoesDoTotem, pedidoDoBotao } from './opcoes-do-totem.js';
import { elementoDoTotem, TelaDoTotem } from './tela-do-totem.js';
import {
  avisoDaImpressao, impressoraDoEndereco, pessoasAFrente, segundosNaTelaDaSenha, textoDoErroParaOPaciente, tipoDoAtendimento, tituloDoRodape, totemNoApp,
} from './textos-do-totem.js';
import { VersaoDoServidor } from '../shared/versao-do-servidor.js';

/** Uma pessoa idosa lê três linhas e decide o que fazer: 6 s eram pouco. */
const SEGUNDOS_NA_TELA_DE_ERRO = 15;
/**
 * O servidor espera a impressão (até 20 s com o programa do computador do totem) antes de responder; passado isso,
 * o totem desiste e mostra o erro, em vez de ficar preso em "Gerando sua senha…".
 */
const PRAZO_DA_SENHA_MS = 30_000;
/** Dois toques seguidos no totem (pacientes diferentes) caem no limite de 1,5 s do servidor: o segundo espera e repete. */
const ESPERA_DO_LIMITE_MS = 1600;
/** Espera a tela da senha aparecer antes de abrir a impressão. */
const ATRASO_DA_IMPRESSAO_MS = 100;

const tela = new TelaDoTotem();
const versaoDoServidor = new VersaoDoServidor();
/** pelaRede: quem imprime é o servidor, na térmica de rede; o totem não abre a janela de impressão. */
const configuracao = { nomeDaClinica: 'SSC', comImpressao: true, pelaRede: false, carregada: false };
const IMPRESSORA_DESTE_TOTEM = impressoraDoEndereco(location.search);
const NO_APP = totemNoApp(location.search);

/** No app do tablet, é sempre o servidor quem imprime. @param {string | undefined} modo totem_modo_impressao @returns {boolean} */
const servidorImprime = (modo) => NO_APP || modo === 'rede';

/** @returns {Promise<void>} */
async function carregarConfiguracao() {
  try {
    /**
     * @type {{ versao?: string, nome_clinica: string, totem_mensagem: string, totem_impressao: boolean, totem_modo_impressao?: string,
     *   totem_papel?: string, totem_tema: string,
     *   logo_da_clinica: string | null, nomes?: Record<string, string>, tipos_de_senha: [] }}
     */
    const publica = await chamarApi('/config');
    // versão nova do SSC: recarrega quando ninguém estiver usando o totem
    versaoDoServidor.conferir(publica.versao, () => !tela.ocupada());
    aplicarMarcaDaClinica(publica, { tela: 'totem', recarregarCores: configuracao.carregada });
    aplicarModo(publica.totem_tema);
    configuracao.carregada = true;
    // um paciente no meio da escolha não vê os botões mudarem: a troca espera a volta ao início
    if (!tela.ocupada()) desenharOpcoesDoTotem(publica.tipos_de_senha);
    else tela.aoVoltarAoInicio(() => desenharOpcoesDoTotem(publica.tipos_de_senha));
    // a senha impressa pode ter um nome próprio (ex.: a razão social)
    Object.assign(configuracao, {
      nomeDaClinica: publica.nomes?.impressao ?? publica.nome_clinica, comImpressao: publica.totem_impressao,
      pelaRede: servidorImprime(publica.totem_modo_impressao),
    });
    // a largura da senha impressa acompanha o papel (totem.css: .papel-58)
    document.body.classList.toggle('papel-58', publica.totem_papel === '58');
    elementoDoTotem('#nome-clinica').textContent = publica.nomes?.totem ?? publica.nome_clinica;
    encaixarTexto(elementoDoTotem('#nome-clinica'));
    elementoDoTotem('#mensagem').textContent = publica.totem_mensagem || 'Escolha o tipo de atendimento';
    elementoDoTotem('#rodape-titulo').textContent = tituloDoRodape(publica.totem_impressao);
    document.title = `${publica.nomes?.totem || publica.nome_clinica} - Totem`;
  } catch (erro) {
    registrarErroNoConsole('totem_configuracao_falhou', erro);
  }
}

/** @import { AcompanhamentoDaSenha } from './qr-da-senha.js' */

/** O QR fica na tela junto com a senha; sem ele (desligado ou erro), some. @param {AcompanhamentoDaSenha | null | undefined} acompanhar @returns {void} */
function mostrarQrDaSenha(acompanhar) {
  const svg = acompanhar ? svgSeguro(acompanhar.qr_svg) : '';
  elementoDoTotem('#senha-qr').classList.toggle('oculto', !svg);
  elementoDoTotem('#senha-qr-imagem').innerHTML = svg;
  elementoDoTotem('#senha-qr-wifi').textContent = acompanhar?.wifi ? ` · Wi-Fi: ${acompanhar.wifi}` : '';
}

/** @param {{ rotulo: string, codigo: string, tipo: string, classeDoTipo: string, informacao: string, cor?: string | null }} textos @returns {void} */
function mostrarResultado({ rotulo, codigo, tipo, classeDoTipo, informacao, cor }) {
  elementoDoTotem('#senha-rotulo').textContent = rotulo;
  const codigoNaTela = elementoDoTotem('#senha-codigo');
  codigoNaTela.textContent = codigo;
  // prefixo de 2 letras (MM001): o código diminui até caber na largura do totem; de novo quando a Lexend, mais
  // larga que a letra de reserva, terminar de carregar (a primeira senha logo depois de abrir o totem)
  encaixarTexto(codigoNaTela, { menor: 32, somenteLargura: true });
  document.fonts.load('700 1em Lexend').then(() => encaixarTexto(codigoNaTela, { menor: 32, somenteLargura: true }), () => {});
  elementoDoTotem('#senha-tipo').textContent = tipo;
  elementoDoTotem('#senha-tipo').className = `tipo ${classeDoTipo}`;
  // a cor do texto acompanha o botão tocado (mesma lista de cores legíveis)
  elementoDoTotem('#senha-tipo').style.color = corDoTipoValida(cor);
  elementoDoTotem('#senha-info').textContent = informacao;
  tela.mostrar('resultado');
}

/**
 * Erro em tela cheia, legível de pé, com o que fazer em linguagem do dia a dia (o motivo técnico fica no console).
 * @param {unknown} erro @returns {void}
 */
function mostrarErro(erro) {
  registrarErroNoConsole('totem_senha_falhou', erro);
  elementoDoTotem('#resultado').classList.add('erro');
  mostrarQrDaSenha(null);
  elementoDoTotem('#senha-aviso-impressao').classList.add('oculto');
  mostrarResultado({
    rotulo: 'NÃO FOI POSSÍVEL GERAR A SENHA', codigo: '', tipo: textoDoErroParaOPaciente(erro), classeDoTipo: 'erro',
    informacao: 'Toque em "Tentar de novo" ou procure a recepção.',
  });
  tela.voltarEm(SEGUNDOS_NA_TELA_DE_ERRO, 'Tentar de novo');
}

/**
 * @typedef {{ codigo: string, prioridade: number, tipo_nome: string | null, tipo_cor: string | null, a_frente: number,
 *   acompanhar?: AcompanhamentoDaSenha | null, impressao?: { ok: boolean, erro: string | null } | null }} SenhaDoTotem
 */

/** @param {HTMLElement} botao @returns {Promise<SenhaDoTotem>} repete uma vez, em silêncio, se caiu no limite de 1,5 s */
async function pedirSenha(botao) {
  const pedir = () => /** @type {Promise<SenhaDoTotem>} */ (chamarApi('/totem/senha', {
    metodo: 'POST', corpo: { ...pedidoDoBotao(botao), impressora: IMPRESSORA_DESTE_TOTEM, pelo_app: NO_APP }, prazoMs: PRAZO_DA_SENHA_MS,
  }));
  try {
    return await pedir();
  } catch (erro) {
    if (/** @type {{ status?: number }} */ (erro)?.status !== 429) throw erro;
    await new Promise((pronto) => { setTimeout(pronto, ESPERA_DO_LIMITE_MS); });
    return pedir();
  }
}

/** @param {HTMLElement} botao o tipo de senha tocado @returns {Promise<void>} */
async function emitirSenha(botao) {
  tela.bloquearOpcoes(botao);
  try {
    const senha = await pedirSenha(botao);
    mostrarResultado({
      rotulo: 'SUA SENHA', codigo: senha.codigo, tipo: tipoDoAtendimento(senha),
      classeDoTipo: senha.prioridade ? 'preferencial' : 'normal', informacao: pessoasAFrente(senha.a_frente), cor: senha.tipo_cor,
    });
    mostrarQrDaSenha(senha.acompanhar);
    const aviso = avisoDaImpressao(senha.impressao);
    elementoDoTotem('#senha-aviso-impressao').textContent = aviso;
    elementoDoTotem('#senha-aviso-impressao').classList.toggle('oculto', !aviso);
    if (configuracao.comImpressao && !configuracao.pelaRede) setTimeout(() => imprimirSenha(senha, configuracao.nomeDaClinica), ATRASO_DA_IMPRESSAO_MS);
    // sem a senha impressa, o paciente precisa de mais tempo para guardar o número
    tela.voltarEm(segundosNaTelaDaSenha(configuracao.comImpressao && !aviso, Boolean(senha.acompanhar)));
  } catch (erro) {
    mostrarErro(erro);
  }
}

mostrarRelogio(elementoDoTotem('#relogio'));
// os botões são redesenhados quando os tipos mudam: um ouvinte só, no contêiner
elementoDoTotem('.opcoes').addEventListener('click', (evento) => {
  const botao = /** @type {HTMLElement} */ (evento.target).closest('.opcao');
  if (botao instanceof HTMLButtonElement && !botao.disabled && tela.aceitaToque()) emitirSenha(botao);
});
elementoDoTotem('#voltar').addEventListener('click', () => tela.voltarAoInicio());
// em tela de toque, segurar o dedo abriria o menu do navegador
document.addEventListener('contextmenu', (evento) => evento.preventDefault());
const canal = io();
// sem conexão, o paciente sabe antes de tocar: as opções ficam paradas, com o que fazer
canal.on('disconnect', () => tela.marcarForaDoAr(true));
canal.on('connect', () => {
  tela.marcarForaDoAr(false);
  carregarConfiguracao();
});
canal.on('config', carregarConfiguracao);
carregarConfiguracao();
