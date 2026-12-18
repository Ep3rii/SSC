// TV: mostra e anuncia as chamadas da recepção (totem) e dos consultórios (painel).
// Opções de URL em regras-da-tv.js (lerOpcoesDaTv).
/** @import { ChamadaNaTv, ChamadasDasFilas, ConfiguracaoDaTv, EstiloDaTv } from './regras-da-tv.js' */
import { encaixarTexto } from '../shared/encaixar-texto.js';
import { chamarApi } from '../shared/cliente-da-api.js';
import { registrarErroNoConsole } from '../shared/erros-no-console.js';
import { ajustarPlacasDosLogos, aplicarMarcaDaClinica } from '../shared/marca-da-clinica.js';
import { aplicarModo } from '../shared/modo-claro-escuro.js';
import '../shared/pwa.js';
import { AvisosNaTv } from './avisos-na-tv.js';
import { Campainha } from '../shared/campainha.js';
import { ChamadasNaTela } from './chamadas-na-tela.js';
import { ChamadasAnunciadas } from './chamadas-anunciadas.js';
import { ConexaoDaTv } from './conexao-da-tv.js';
import { VersaoDoServidor } from '../shared/versao-do-servidor.js';
import { DestaqueEmTelaCheia } from './destaque-em-tela-cheia.js';
import { FaixaSerena } from './faixa-serena.js';
import { FilaDeAnuncios } from './fila-de-anuncios.js';
import { QuadroDeGuiches } from './quadro-de-guiches.js';
import { anunciaNestaTv, chamadasEmOrdem, dataNaTv, lerOpcoesDaTv, mensagemDoRodape } from './regras-da-tv.js';
import { VozDaTv } from './voz-da-tv.js';

/** Garante dados atualizados mesmo se algum aviso do servidor se perder. */
const ATUALIZAR_SEMPRE_MS = 30_000;
/** Os avisos mudam de um dia para o outro (período); a TV fica ligada dias seguidos. */
const ATUALIZAR_AVISOS_MS = 5 * 60_000;
/** Várias mudanças seguidas viram uma única consulta. */
const AGRUPAR_MUDANCAS_MS = 300;

/** @param {string} seletor @returns {HTMLElement} */
const elemento = (seletor) => /** @type {HTMLElement} */ (document.querySelector(seletor));

const { filaUnica, modoDoSom, tela, estilo: estiloDoEndereco } = lerOpcoesDaTv(new URLSearchParams(location.search));
const configuracao = { vozLigada: true, carregada: false, vozVelocidade: 0.9, vozNome: '', destaqueMs: 6000 };
/**
 * A TV cadastrada (?tela=), como o servidor a devolve em /api/tv; configuracao null = todas as chamadas.
 * @type {{ configuracao: ConfiguracaoDaTv | null, desconhecida: boolean }}
 */
const estadoDaTela = { configuracao: null, desconhecida: false };
const campainha = new Campainha({ muda: modoDoSom === 'off' });
const voz = new VozDaTv({
  muda: modoDoSom === 'off', vozLigada: () => configuracao.vozLigada,
  preferencias: () => ({ velocidade: configuracao.vozVelocidade, nome: configuracao.vozNome }),
});
const quadro = new QuadroDeGuiches({ elemento: elemento('#quadro') });
const faixa = new FaixaSerena({
  agora: elemento('#faixa-agora'), anteriores: elemento('#faixa-anteriores'), palco: elemento('.palco'), cartao: elemento('#cartao-da-chamada'),
});
/** Como cada estilo mostra a chamada enquanto ela é anunciada. */
const apresentacoes = { padrao: new DestaqueEmTelaCheia({ elemento: elemento('#destaque') }), guiches: quadro, serena: faixa };
/** @type {EstiloDaTv} o do cadastro da TV (ou do endereço), como o servidor devolve */
let estiloAtual = 'padrao';
const anuncios = new FilaDeAnuncios({
  apresentacao: () => apresentacoes[estiloAtual], campainha, voz, somDaTv: () => estadoDaTela.configuracao?.som ?? 'padrao',
  duracaoDoDestaque: () => configuracao.destaqueMs,
});
const chamadasNaTela = new ChamadasNaTela({ atual: elemento('#atual'), historico: elemento('#historico') });
const anunciadas = new ChamadasAnunciadas({ agora: () => new Date() });
const conexao = new ConexaoDaTv({ mostrar: mostrarSemConexao });
const versaoDoServidor = new VersaoDoServidor();
const avisos = new AvisosNaTv({
  area: elemento('#aviso'),
  aoMudar: (mostrando) => {
    elemento('.palco').classList.toggle('com-aviso', mostrando);
    chamadasNaTela.mostrarComAviso(mostrando);
  },
});
/** @type {ReturnType<typeof setTimeout> | undefined} */
let atualizacaoAgendada;

/** @returns {void} */
function mostrarRelogio() {
  const agora = new Date();
  // no topo e na faixa da recepção serena
  document.querySelectorAll('[data-relogio="data"]').forEach((data) => { data.textContent = dataNaTv(agora); });
  const hora = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  document.querySelectorAll('[data-relogio="hora"]').forEach((campo) => { campo.textContent = hora; });
}

/** @returns {Promise<void>} */
async function atualizarChamadas() {
  try {
    /** @type {ChamadasDasFilas} */
    const chamadas = await chamarApi(`/tv${consultaDaTv()}`);
    estadoDaTela.configuracao = chamadas.tela ?? null;
    estadoDaTela.desconhecida = Boolean(chamadas.tela_desconhecida);
    const emOrdem = chamadasEmOrdem(chamadas, filaUnica);
    chamadasNaTela.desenhar(emOrdem);
    aplicarEstilo(chamadas, emOrdem);
    mostrarRodape();
    anunciadas.perdidas(emOrdem).forEach(anunciarNestaTv);
    conexao.atualizou();
  } catch (erro) {
    registrarErroNoConsole('tv_atualizacao_falhou', erro);
    conexao.falhou();
  }
}

/**
 * Sem o servidor, as chamadas na tela podem estar velhas: esmaecem, e o aviso diz até quando valem.
 * @param {string | null} atualizado ex.: "Atualizado às 14:05"; null: conectada
 * @returns {void}
 */
function mostrarSemConexao(atualizado) {
  document.body.classList.toggle('tv-sem-conexao', atualizado !== null);
  elemento('#conexao').classList.toggle('oculto', atualizado === null);
  elemento('#conexao-hora').textContent = atualizado ?? '';
}

/** ?tela= (a TV cadastrada) e ?estilo= (o desenho, numa TV sem cadastro). @returns {string} */
function consultaDaTv() {
  const consulta = new URLSearchParams();
  if (tela) consulta.set('tela', tela);
  if (estiloDoEndereco) consulta.set('estilo', estiloDoEndereco);
  // sem URLSearchParams.size: os navegadores de TV antigos (Chromium < 113) não o têm e perderiam ?tela= e ?estilo=
  const texto = consulta.toString();
  return texto ? `?${texto}` : '';
}

/**
 * O estilo vem com as chamadas: muda na hora quando o cadastro da TV muda.
 * @param {ChamadasDasFilas} chamadas @param {ChamadaNaTv[]} emOrdem @returns {void}
 */
function aplicarEstilo(chamadas, emOrdem) {
  estiloAtual = chamadas.estilo ?? 'padrao';
  document.body.dataset.estilo = estiloAtual;
  avisos.definirSempre(estiloAtual === 'serena');
  if (estiloAtual === 'guiches') quadro.desenhar(chamadas.postos ?? []);
  if (estiloAtual === 'serena') faixa.desenhar(emOrdem);
  ajustarPlacasDosLogos();
}

/** @returns {Promise<void>} */
async function atualizarAvisos() {
  try {
    avisos.definir(await chamarApi(`/tv/avisos${tela ? `?tela=${encodeURIComponent(tela)}` : ''}`));
  } catch (erro) {
    registrarErroNoConsole('tv_avisos_falharam', erro);
  }
}

/** A mensagem depende da voz (Configurações) e do som da TV cadastrada. @returns {void} */
function mostrarRodape() {
  elemento('#mensagem-rodape').textContent = mensagemDoRodape(configuracao.vozLigada, modoDoSom, estadoDaTela.configuracao?.som);
  elemento('#aviso-da-tela').classList.toggle('oculto', !estadoDaTela.desconhecida);
}

/** @returns {void} */
function atualizarEmBreve() {
  clearTimeout(atualizacaoAgendada);
  atualizacaoAgendada = setTimeout(atualizarChamadas, AGRUPAR_MUDANCAS_MS);
}

/** @returns {Promise<void>} */
async function carregarConfiguracao() {
  try {
    /**
     * @type {{ versao?: string, nome_clinica: string, tv_voz: boolean, tv_voz_velocidade?: number, tv_voz_nome?: string,
     *   tv_destaque_ms?: number, tv_tema: string, tv_intervalo_avisos?: number, logo_da_clinica: string | null, nomes?: Record<string, string> }}
     */
    const publica = await chamarApi('/config');
    // versão nova do SSC: recarrega quando não houver chamada sendo anunciada
    versaoDoServidor.conferir(publica.versao, () => !anuncios.anunciando && anuncios.pendentes.length === 0);
    // na primeira carga as cores já vieram com a página; depois, só recarrega quando a configuração muda
    aplicarMarcaDaClinica(publica, { tela: 'tv', recarregarCores: configuracao.carregada });
    aplicarModo(publica.tv_tema);
    ajustarPlacasDosLogos();
    configuracao.carregada = true;
    configuracao.vozLigada = publica.tv_voz;
    configuracao.vozVelocidade = Number(publica.tv_voz_velocidade) || 0.9;
    configuracao.vozNome = publica.tv_voz_nome ?? '';
    configuracao.destaqueMs = Number(publica.tv_destaque_ms) || 6000;
    avisos.definirIntervalo(Number(publica.tv_intervalo_avisos));
    elemento('#nome-clinica').textContent = publica.nomes?.tv ?? publica.nome_clinica;
    // a faixa e as boas-vindas da recepção serena
    document.querySelectorAll('[data-nome-da-clinica]').forEach((nome) => { nome.textContent = publica.nomes?.tv ?? publica.nome_clinica; });
    encaixarTexto(elemento('#nome-clinica'));
    // a TV parada mostra o nome e o logo da clínica, que só chegam agora
    chamadasNaTela.desenhar(chamadasNaTela.ultimas);
    mostrarRodape();
    document.title = `${publica.nomes?.tv || publica.nome_clinica} - TV`;
  } catch (erro) {
    registrarErroNoConsole('tv_configuracao_falhou', erro);
  }
}

/** @returns {void} */
function liberarSom() {
  campainha.liberar();
  voz.liberar();
}

/**
 * O navegador já deixa tocar sem um toque? (Chrome em modo quiosque com a política de som, ou um site em que a TV já
 * foi tocada antes.) Um contexto de áudio novo nasce "running" quando deixa, e "suspended" quando não.
 * @returns {boolean}
 */
function somJaPermitido() {
  const ContextoDeAudio = window.AudioContext || /** @type {typeof window & { webkitAudioContext?: typeof AudioContext }} */ (window).webkitAudioContext;
  if (!ContextoDeAudio) return false;
  const contexto = new ContextoDeAudio();
  const permitido = contexto.state === 'running';
  contexto.close().catch(() => {});
  return permitido;
}

/**
 * Sem a opção ?som=auto do quiosque, o navegador exige um toque ou tecla para liberar o som. As chamadas continuam
 * na tela: uma faixa pequena pede o toque. Antes, uma camada cobria a TV inteira, e uma TV ligada (ou recarregada
 * depois de uma atualização do SSC) não mostrava nenhuma chamada até alguém tocar nela.
 * @returns {void}
 */
function pedirToqueParaAtivarOSom() {
  if (somJaPermitido()) {
    liberarSom();
    return;
  }
  const aviso = elemento('#ativar-som');
  aviso.classList.remove('oculto');
  // o cabeçalho muda de altura com a TV em pé e com o logo da clínica
  const posicionar = () => { aviso.style.top = `${(document.querySelector('.topo')?.getBoundingClientRect().bottom ?? 0) + 12}px`; };
  posicionar();
  window.addEventListener('resize', posicionar);
  const ativar = () => {
    liberarSom();
    aviso.classList.add('oculto');
    document.removeEventListener('keydown', ativar);
    document.removeEventListener('pointerdown', ativar);
    window.removeEventListener('resize', posicionar);
  };
  document.addEventListener('pointerdown', ativar);
  document.addEventListener('keydown', ativar);
}

/** @param {ChamadaNaTv} chamada @returns {void} */
function anunciarNestaTv(chamada) {
  if (!anunciaNestaTv(chamada, { filaUnica, tela: estadoDaTela.configuracao })) return;
  avisos.registrarChamada();
  anuncios.anunciar(chamada);
}

/** @returns {void} */
function ligarTempoReal() {
  const canal = io();
  canal.on('connect', () => {
    conexao.voltou();
    carregarConfiguracao();
    atualizarChamadas();
    atualizarAvisos();
  });
  canal.on('disconnect', () => conexao.caiu());
  canal.on('atualizacao', atualizarEmBreve);
  // o cadastro da TV também chega pelo aviso de configuração: recarrega as chamadas com a configuração nova
  canal.on('config', () => {
    carregarConfiguracao();
    atualizarChamadas();
    atualizarAvisos();
  });
  canal.on('chamada', (/** @type {ChamadaNaTv} */ chamada) => {
    atualizarEmBreve();
    if (anunciadas.registrar(chamada)) anunciarNestaTv(chamada);
  });
}

mostrarRelogio();
setInterval(mostrarRelogio, 1000);
ligarTempoReal();
setInterval(atualizarChamadas, ATUALIZAR_SEMPRE_MS);
setInterval(atualizarAvisos, ATUALIZAR_AVISOS_MS);
avisos.iniciar();
if (modoDoSom === 'manual') pedirToqueParaAtivarOSom();
if (modoDoSom === 'auto') liberarSom();
