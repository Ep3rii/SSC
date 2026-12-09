// Opções iguais às validadas pelo servidor (server/configuracoes/configuracoes-padrao.js).
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataBrasileira } from '../../../shared/formatos-de-data.js';

const FORMATOS_DO_NOME_NA_TV = [
  ['abreviado', 'Abreviado — "Maria S." (recomendado / LGPD)'], ['completo', 'Completo'],
  ['oculto', 'Não exibir (somente a senha)'], ['campainha', 'Apenas campainha (somente a senha na tela, sem voz)'],
];
const RETENCOES = [[90, '90 dias'], [180, '6 meses'], [365, '1 ano'], [730, '2 anos'], [1825, '5 anos'], [0, 'Nunca apagar']];
const INTERVALOS_MIN = [10, 15, 20, 30, 40, 45, 60];
const INATIVIDADES_MIN = [5, 10, 15, 30, 60];
const HORARIOS_OFERECIDOS = 37;

/**
 * @typedef {Record<string, string> & { _versao?: string, _backup?: { ultimo: string | null, dias: number, pasta: string },
 *   _tema?: { ajustes: string[] }, _paletas?: PaletaPronta[] }} ConfiguracoesSalvas
 */
/**
 * Paleta pronta, como o servidor envia (server/aparencia/paletas-prontas.js).
 * @typedef {{ id: string, nome: string, principal: string, destaque: string, terciaria: string }} PaletaPronta
 */

/** @param {(string | number)[][]} opcoes [valor, texto] @param {string | number} atual @returns {string} */
const opcoes = (opcoes, atual) => opcoes.map(([valor, texto]) => `<option value="${valor}" ${String(valor) === String(atual) ? 'selected' : ''}>${texto}</option>`).join('');

/** Horas cheias e meias de 05:00 a 23:00. @param {string} atual @returns {string} */
function opcoesDeHora(atual) {
  const horas = Array.from({ length: HORARIOS_OFERECIDOS }, (_, posicao) => `${String(5 + Math.floor(posicao / 2)).padStart(2, '0')}:${posicao % 2 ? '30' : '00'}`);
  return opcoes(horas.map((hora) => [hora, hora]), atual);
}

/** @param {string} nome @param {string} rotulo @param {string} valor @returns {string} */
const caixaDeMarcar = (nome, rotulo, valor) => `<label class="linha-check"><input type="checkbox" name="${nome}" ${valor === '1' ? 'checked' : ''}> ${rotulo}</label>`;

/** @param {ConfiguracoesSalvas} salvas @returns {string} */
export function secoesDaClinicaTvETotem(salvas) {
  return `
      <fieldset>
        <legend>Clínica</legend>
        <label>Nome da clínica <input name="nome_clinica" required maxlength="80" value="${escaparHtml(salvas.nome_clinica)}"></label>
      </fieldset>
      <fieldset>
        <legend>TV de chamadas</legend>
      <label>Nome do paciente na TV (senhas de consultório)
        <select name="tv_nome_formato">${opcoes(FORMATOS_DO_NOME_NA_TV, salvas.tv_nome_formato)}</select>
      </label>
      ${caixaDeMarcar('tv_voz', 'Anunciar chamadas por voz na TV', salvas.tv_voz)}
      </fieldset>
      <fieldset>
        <legend>Totem</legend>
        <label>Mensagem abaixo de "Bem-vindo(a)!" <input name="totem_mensagem" maxlength="120" value="${escaparHtml(salvas.totem_mensagem)}" placeholder="Escolha o tipo de atendimento"></label>
        ${caixaDeMarcar('totem_impressao', 'Imprimir senha no totem', salvas.totem_impressao)}
      </fieldset>`;
}

/** @param {ConfiguracoesSalvas} salvas @returns {string} */
export function secaoDaAgenda(salvas) {
  return `
      <fieldset>
        <legend>Agenda</legend>
        <p class="dica">Horários oferecidos ao marcar uma consulta. Fora deles ainda é possível marcar um encaixe.</p>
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
  const backup = salvas._backup;
  const ultimo = backup?.ultimo ? `último em <strong>${dataBrasileira(backup.ultimo)}</strong>` : '<strong>ainda não feito</strong>';
  return `
      <fieldset class="secao-larga">
        <legend>Privacidade (LGPD), segurança e backup</legend>
        <div class="duas-colunas">
        <div>
        <label>Apagar nomes e contatos de pacientes depois de
          <select name="retencao_dias">${opcoes(RETENCOES, salvas.retencao_dias)}</select>
        </label>
        <p class="dica">Senhas e agendamentos mais antigos que o prazo ficam sem o nome, o telefone, o documento e as observações. Os números dos relatórios continuam.</p>
        <label>Bloquear o painel após ficar sem uso por
          <select name="inatividade_min">${opcoes(INATIVIDADES_MIN.map((minutos) => [minutos, `${minutos} minutos`]), salvas.inatividade_min)}</select>
        </label>
        <p class="dica">Sem teclado, mouse ou toque nesse tempo, a sessão é encerrada e a tela pede a senha de novo. Fechar o navegador também exige a senha, e cada login vale no máximo 12 horas.</p>
        </div>
        <div class="bloco-backup">
          <span class="rotulo-campo">Backup automático</span>
          <p class="dica">Todo dia, ${ultimo}. Guarda os últimos ${backup?.dias || 14} dias na pasta:</p>
          <code class="caminho-backup">${escaparHtml(backup?.pasta || '')}</code>
          <p class="dica">Copie essa pasta para fora deste computador regularmente (HD externo ou nuvem da clínica).</p>
        </div>
        </div>
      </fieldset>`;
}
