// Opções iguais às validadas pelo servidor (server/configuracoes/configuracoes-padrao.js).
import { escaparHtml } from '../../../shared/escapar-html.js';

const FORMATOS_DO_NOME_NA_TV = [
  ['abreviado', 'Abreviado — "Maria S." (recomendado / LGPD)'], ['completo', 'Completo'],
  ['oculto', 'Não exibir (somente a senha)'], ['campainha', 'Apenas campainha (somente a senha na tela, sem voz)'],
];
const RETENCOES = [[90, '90 dias'], [180, '6 meses'], [365, '1 ano'], [730, '2 anos'], [1825, '5 anos'], [0, 'Nunca apagar']];
const INTERVALOS_MIN = [10, 15, 20, 30, 40, 45, 60];
const INATIVIDADES_MIN = [5, 10, 15, 30, 60];
const HORARIOS_OFERECIDOS = 37;
/** TV e totem: o modo é igual para todos os aparelhos (no painel, cada pessoa escolhe no menu). */
const MODOS_DA_TELA = [['claro', 'Claro'], ['escuro', 'Escuro']];
/** Os mesmos valores de server/configuracoes/configuracoes-padrao.js (VELOCIDADES_DA_VOZ). */
const DURACOES_DO_DESTAQUE = [['4', '4 segundos'], ['6', '6 segundos (padrão)'], ['8', '8 segundos'], ['10', '10 segundos'], ['15', '15 segundos'], ['20', '20 segundos']];
const VELOCIDADES_DA_VOZ = [['0.75', 'Bem devagar'], ['0.9', 'Devagar (padrão)'], ['1', 'Normal'], ['1.15', 'Um pouco rápida'], ['1.3', 'Rápida']];
/** As mesmas telas dos logos próprios (server/aparencia/logo-da-clinica.js). */
const NOMES_DAS_TELAS = [['painel', 'Painel'], ['tv', 'TV'], ['totem', 'Totem'], ['inicio', 'Página inicial'], ['impressao', 'Senha impressa'], ['celular', 'Senha no celular']];

/**
 * @typedef {Record<string, string> & { _versao?: string, _backup?: { ultimo: string | null, dias: number, pasta: string },
 *   _tema?: { ajustes: string[] }, _paletas?: PaletaPronta[], _logos?: { geral: string | null, telas: Record<string, string> },
 *   _endereco_celular_automatico?: string }} ConfiguracoesSalvas
 */
/**
 * Paleta pronta, como o servidor envia (server/aparencia/paletas-prontas.js).
 * @typedef {{ id: string, nome: string, principal: string, destaque: string, terciaria: string }} PaletaPronta
 */

/**
 * Configurações › Totem: uma escolha só para ligar a impressão e dizer quem imprime. Antes eram uma caixa de marcar e uma lista
 * separadas, e a caixa desmarcada deixava qualquer escolha da lista sem efeito, sem que ninguém percebesse.
 */
const IMPRESSAO_DA_SENHA = [
  ['desligada', 'Não imprimir (a senha só aparece na tela)'],
  ['navegador', 'Pelo navegador do totem: impressora ligada no totem (USB) ou instalada nele'],
  ['rede', 'Pelo SSC, sem janela: térmica de rede ou impressora do computador do totem'],
];
const LARGURAS_DO_PAPEL = [['80', '80 mm'], ['58', '58 mm']];
/** As mesmas horas que o servidor aceita (INICIOS_DO_DIA em server/configuracoes/configuracoes-padrao.js). */
const INICIOS_DO_DIA = Array.from({ length: 13 }, (_, hora) => {
  const valor = `${String(hora).padStart(2, '0')}:00`;
  return [valor, hora === 0 ? '00:00 (meia-noite, o padrão)' : valor];
});

/** @param {ConfiguracoesSalvas} salvas @returns {string} */
const escolhaDaImpressao = (salvas) => (salvas.totem_impressao === '0' ? 'desligada' : salvas.totem_modo_impressao || 'navegador');

/**
 * Converte a escolha única nas duas chaves que o servidor guarda. "Não imprimir" mantém o modo salvo, para que ligar de novo
 * volte ao que era.
 * @param {HTMLFormElement} formulario @returns {{ totem_impressao: string, totem_modo_impressao: string }}
 */
export function lerImpressaoDaSenha(formulario) {
  const lista = /** @type {HTMLSelectElement} */ (formulario.elements.namedItem('impressao_da_senha'));
  if (lista.value === 'desligada') return { totem_impressao: '0', totem_modo_impressao: lista.dataset.modoSalvo || 'navegador' };
  return { totem_impressao: '1', totem_modo_impressao: lista.value };
}

/** @param {(string | number)[][]} opcoes [valor, texto] @param {string | number} atual @returns {string} */
const opcoes = (opcoes, atual) => opcoes.map(([valor, texto]) => `<option value="${valor}" ${String(valor) === String(atual) ? 'selected' : ''}>${texto}</option>`).join('');

/** Horas cheias e meias de 05:00 a 23:00. @param {string} atual @returns {string} */
function opcoesDeHora(atual) {
  const horas = Array.from({ length: HORARIOS_OFERECIDOS }, (_, posicao) => `${String(5 + Math.floor(posicao / 2)).padStart(2, '0')}:${posicao % 2 ? '30' : '00'}`);
  return opcoes(horas.map((hora) => [hora, hora]), atual);
}

/** @param {string} nome @param {string} rotulo @param {string} valor @returns {string} */
const caixaDeMarcar = (nome, rotulo, valor) => `<label class="linha-check"><input type="checkbox" name="${nome}" ${valor === '1' ? 'checked' : ''}> ${rotulo}</label>`;

/** @param {string} tela @param {string} rotulo @param {ConfiguracoesSalvas} salvas @returns {string} */
function campoDoNomeDaTela(tela, rotulo, salvas) {
  const semNome = (salvas.nomes_ocultos ?? '').split(',').includes(tela);
  return `
          <div class="nome-da-tela">
            <label>${rotulo} <input name="nome_${tela}" maxlength="80" value="${escaparHtml(salvas[`nome_${tela}`] ?? '')}" placeholder="${escaparHtml(salvas.nome_clinica)}" ${semNome ? 'disabled' : ''}></label>
            <label class="linha-check"><input type="checkbox" name="sem_nome_${tela}" data-sem-nome="${tela}" ${semNome ? 'checked' : ''}> Sem nome</label>
          </div>`;
}

/** As telas marcadas "Sem nome", como o servidor guarda (separadas por vírgula). @param {HTMLFormElement} formulario @returns {string} */
export const lerNomesOcultos = (formulario) => [...formulario.querySelectorAll('[data-sem-nome]:checked')]
  .map((caixa) => /** @type {HTMLElement} */ (caixa).dataset.semNome).join(',');

/** "Sem nome" desativa o campo daquela tela. @param {HTMLFormElement} formulario @returns {void} */
export function ligarNomesDasTelas(formulario) {
  formulario.querySelectorAll('[data-sem-nome]').forEach((caixa) => caixa.addEventListener('change', () => {
    const campo = /** @type {HTMLInputElement} */ (formulario.elements.namedItem(`nome_${/** @type {HTMLElement} */ (caixa).dataset.semNome}`));
    campo.disabled = /** @type {HTMLInputElement} */ (caixa).checked;
  }));
}

/** QR para acompanhar pelo celular: só funciona se o celular alcançar o servidor (mesma rede). @param {ConfiguracoesSalvas} salvas @returns {string} */
const camposDoQrDaSenha = (salvas) => `
        ${caixaDeMarcar('totem_qr', 'Mostrar e imprimir um QR code para acompanhar a senha pelo celular', salvas.totem_qr)}
        <div class="campos-do-qr">
          <p class="dica">Funciona só se o celular do paciente estiver na mesma rede do servidor do SSC. Muitas redes de visitantes isolam os
            celulares: teste com o seu antes de ligar.</p>
          <label>Endereço para o celular <span class="dica">Vazio, usa o IP atual do servidor.</span>
            <input name="endereco_celular" maxlength="128" value="${escaparHtml(salvas.endereco_celular ?? '')}" placeholder="${escaparHtml(salvas._endereco_celular_automatico ?? 'http://IP:PORTA')}"></label>
          <label>Nome do Wi-Fi para o paciente (opcional) <input name="wifi_paciente" maxlength="40" value="${escaparHtml(salvas.wifi_paciente ?? '')}" placeholder="Ex.: Clínica Sol Visitantes"></label>
        </div>`;

/** @param {ConfiguracoesSalvas} salvas @returns {string} */
export function secoesDaClinicaTvETotem(salvas) {
  return `
      <fieldset>
        <legend>Clínica</legend>
        <label>Nome da clínica <input name="nome_clinica" required maxlength="80" value="${escaparHtml(salvas.nome_clinica)}"></label>
        <span class="rotulo-campo">Nome em cada tela <span class="dica">Opcional. Vazio, a tela usa o nome da clínica; "Sem nome" não mostra nenhum.</span></span>
        <div class="nomes-das-telas">${NOMES_DAS_TELAS.map(([tela, rotulo]) => campoDoNomeDaTela(tela, rotulo, salvas)).join('')}
        </div>
        <label>O dia de atendimento começa às <select name="inicio_do_dia">${opcoes(INICIOS_DO_DIA, salvas.inicio_do_dia || '00:00')}</select></label>
        <p class="dica">Para clínicas que atendem de madrugada. Com 06:00, as senhas tiradas até as 5h59 ainda contam no dia anterior: a fila não some
          à meia-noite e a numeração só recomeça às 6h. Os relatórios contam cada senha no dia de atendimento dela.</p>
      </fieldset>
      <fieldset>
        <legend>TV de chamadas</legend>
      <label>Nome do paciente na TV (senhas de consultório)
        <select name="tv_nome_formato">${opcoes(FORMATOS_DO_NOME_NA_TV, salvas.tv_nome_formato)}</select>
      </label>
      ${caixaDeMarcar('tv_voz', 'Anunciar chamadas por voz na TV', salvas.tv_voz)}
      <div class="grade formulario voz-da-tv">
        <label>Velocidade da voz <select name="tv_voz_velocidade">${opcoes(VELOCIDADES_DA_VOZ, salvas.tv_voz_velocidade || '0.9')}</select></label>
        <label>Voz <select name="tv_voz_nome" id="voz-da-tv" data-salva="${escaparHtml(salvas.tv_voz_nome || '')}"><option value="">Automática</option></select></label>
      </div>
      <p class="dica">As vozes da lista são as deste computador. A TV usa a mesma se também a tiver; senão, a automática (a melhor voz em português da TV).</p>
      <div><button type="button" class="btn secundario pequeno" id="ouvir-voz">Ouvir exemplo</button></div>
      <label>Tempo da chamada em destaque <select name="tv_destaque_segundos">${opcoes(DURACOES_DO_DESTAQUE, salvas.tv_destaque_segundos || '6')}</select></label>
      <p class="dica">Quanto tempo a senha chamada fica em destaque na TV. Se a voz demorar mais, a chamada fica até a voz terminar.</p>
      <label>Modo da TV <select name="tv_tema">${opcoes(MODOS_DA_TELA, salvas.tv_tema)}</select></label>
      </fieldset>
      <fieldset>
        <legend>Totem</legend>
        <label>Mensagem abaixo de "Bem-vindo(a)!" <input name="totem_mensagem" maxlength="120" value="${escaparHtml(salvas.totem_mensagem)}" placeholder="Escolha o tipo de atendimento"></label>
        <label>Impressão da senha
          <select name="impressao_da_senha" data-modo-salvo="${escaparHtml(salvas.totem_modo_impressao || 'navegador')}">${opcoes(IMPRESSAO_DA_SENHA, escolhaDaImpressao(salvas))}</select>
        </label>
        <label>Largura do papel <select name="totem_papel">${opcoes(LARGURAS_DO_PAPEL, salvas.totem_papel || '80')}</select></label>
        <p class="dica">A largura vale para a impressão pelo navegador. No modo quiosque, o navegador usa o papel padrão do driver: em Preferências de impressão da impressora, deixe o papel com essa largura, em pé (retrato).</p>
        <label>Modo do totem <select name="totem_tema">${opcoes(MODOS_DA_TELA, salvas.totem_tema)}</select></label>
        ${camposDoQrDaSenha(salvas)}
      </fieldset>`;
}

/** @param {ConfiguracoesSalvas} salvas @returns {string} */
export function secaoDaAgenda(salvas) {
  return `
      <fieldset>
        <legend>Agenda</legend>
        <p class="dica">Horários oferecidos ao marcar uma consulta. Fora deles ainda é possível marcar um encaixe.
          Feriados e recessos ficam na Agenda, no botão "Dias sem atendimento".</p>
      <div class="grade formulario">
        <label>Primeiro horário <select name="agenda_inicio">${opcoesDeHora(salvas.agenda_inicio)}</select></label>
        <label>Último horário termina às <select name="agenda_fim">${opcoesDeHora(salvas.agenda_fim)}</select></label>
        <label>Duração de cada consulta
          <select name="agenda_intervalo">${opcoes(INTERVALOS_MIN.map((minutos) => [minutos, `${minutos} minutos`]), salvas.agenda_intervalo)}</select>
        </label>
      </div>
      </fieldset>`;
}

/** @param {ConfiguracoesSalvas} salvas @returns {string} */
export function secaoDePrivacidadeESeguranca(salvas) {
  return `
      <fieldset class="secao-larga">
        <legend>Privacidade (LGPD) e segurança</legend>
        <div class="duas-colunas">
        <div>
        <label>Apagar nomes e contatos de pacientes depois de
          <select name="retencao_dias">${opcoes(RETENCOES, salvas.retencao_dias)}</select>
        </label>
        <p class="dica">Senhas e agendamentos mais antigos que o prazo ficam sem o nome, o telefone, o documento e as observações. Os números dos relatórios continuam.</p>
        </div>
        <div>
        <label>Bloquear o painel após ficar sem uso por
          <select name="inatividade_min">${opcoes(INATIVIDADES_MIN.map((minutos) => [minutos, `${minutos} minutos`]), salvas.inatividade_min)}</select>
        </label>
        <p class="dica">Sem teclado, mouse ou toque nesse tempo, a sessão é encerrada e a tela pede a senha de novo. Fechar o navegador também exige a senha, e cada login vale no máximo 12 horas.</p>
        </div>
        </div>
      </fieldset>`;
}
