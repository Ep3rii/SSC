// TV: mostra e anuncia as chamadas da recepção (totem) e dos consultórios (painel).
// Opções de URL em regras-da-tv.js (lerOpcoesDaTv).
/** @import { ChamadaNaTv, ChamadasDasFilas, ConfiguracaoDaTv } from './regras-da-tv.js' */
import { encaixarTexto } from '../shared/encaixar-texto.js';
import { chamarApi } from '../shared/cliente-da-api.js';
import { registrarErroNoConsole } from '../shared/erros-no-console.js';
import { aplicarMarcaDaClinica } from '../shared/marca-da-clinica.js';
import { aplicarModo } from '../shared/modo-claro-escuro.js';
import '../shared/pwa.js';
import { AvisosNaTv } from './avisos-na-tv.js';
import { Campainha } from '../shared/campainha.js';
import { ChamadasNaTela } from './chamadas-na-tela.js';
import { FilaDeAnuncios } from './fila-de-anuncios.js';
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

const { filaUnica, modoDoSom, tela } = lerOpcoesDaTv(new URLSearchParams(location.search));
const configuracao = { vozLigada: true, carregada: false, vozVelocidade: 0.9, vozNome: '' };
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
const anuncios = new FilaDeAnuncios({ destaque: elemento('#destaque'), campainha, voz, somDaTv: () => estadoDaTela.configuracao?.som ?? 'padrao' });
const chamadasNaTela = new ChamadasNaTela({ atual: elemento('#atual'), historico: elemento('#historico') });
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
  elemento('#data').textContent = dataNaTv(agora);
  elemento('#hora').textContent = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

/** @returns {Promise<void>} */
async function atualizarChamadas() {
  try {
    /** @type {ChamadasDasFilas} */
    const chamadas = await chamarApi(`/tv${tela ? `?tela=${encodeURIComponent(tela)}` : ''}`);
    estadoDaTela.configuracao = chamadas.tela ?? null;
    estadoDaTela.desconhecida = Boolean(chamadas.tela_desconhecida);
    chamadasNaTela.desenhar(chamadasEmOrdem(chamadas, filaUnica));
    mostrarRodape();
  } catch (erro) {
    registrarErroNoConsole('tv_atualizacao_falhou', erro);
  }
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
     * @type {{ nome_clinica: string, tv_voz: boolean, tv_voz_velocidade?: number, tv_voz_nome?: string, tv_tema: string,
     *   tv_intervalo_avisos?: number, logo_da_clinica: string | null, nomes?: Record<string, string> }}
     */
    const publica = await chamarApi('/config');
    // na primeira carga as cores já vieram com a página; depois, só recarrega quando a configuração muda
    aplicarMarcaDaClinica(publica, { tela: 'tv', recarregarCores: configuracao.carregada });
    aplicarModo(publica.tv_tema);
    configuracao.carregada = true;
    configuracao.vozLigada = publica.tv_voz;
    configuracao.vozVelocidade = Number(publica.tv_voz_velocidade) || 0.9;
    configuracao.vozNome = publica.tv_voz_nome ?? '';
    avisos.definirIntervalo(Number(publica.tv_intervalo_avisos));
    elemento('#nome-clinica').textContent = publica.nomes?.tv ?? publica.nome_clinica;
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

/** Sem a opção ?som=auto do quiosque, o navegador exige um toque ou tecla para liberar o som. @returns {void} */
function pedirToqueParaAtivarOSom() {
  const aviso = elemento('#ativar-som');
  aviso.classList.remove('oculto');
  const ativar = () => {
    liberarSom();
    aviso.classList.add('oculto');
    document.removeEventListener('keydown', ativar);
  };
  aviso.addEventListener('click', ativar);
  document.addEventListener('keydown', ativar);
}

/** @returns {void} */
function ligarTempoReal() {
  const canal = io();
  canal.on('connect', () => {
    elemento('#conexao').classList.add('oculto');
    carregarConfiguracao();
    atualizarChamadas();
    atualizarAvisos();
  });
  canal.on('disconnect', () => elemento('#conexao').classList.remove('oculto'));
  canal.on('atualizacao', atualizarEmBreve);
  // o cadastro da TV também chega pelo aviso de configuração: recarrega as chamadas com a configuração nova
  canal.on('config', () => {
    carregarConfiguracao();
    atualizarChamadas();
    atualizarAvisos();
  });
  canal.on('chamada', (/** @type {ChamadaNaTv} */ chamada) => {
    atualizarEmBreve();
    if (!anunciaNestaTv(chamada, { filaUnica, tela: estadoDaTela.configuracao })) return;
    avisos.registrarChamada();
    anuncios.anunciar(chamada);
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
