/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { Relogio, SituacaoParaOCelular, StatusDaSenha } from '../tipos' */
const { dataLocal } = require('../comum/data-hora-local');
const { ErroHttp } = require('../comum/erro-http');

/** @typedef {{ id: number, codigo: string, fila: string, prioridade: number, status: StatusDaSenha, data: string, consultorio_id: number | null,
 *   vezes_chamada: number, local_nome: string | null, consultorio_nome: string | null }} SenhaAcompanhada */

const SENHA_COM_LOCAIS = `SELECT s.id, s.codigo, s.fila, s.prioridade, s.status, s.data, s.consultorio_id, s.vezes_chamada,
    l.nome AS local_nome, c.nome AS consultorio_nome
  FROM senhas s LEFT JOIN locais l ON l.id = s.local_id LEFT JOIN locais c ON c.id = s.consultorio_id`;
/** Um encaminhamento leva a outro no máximo algumas vezes; o limite evita laço num banco adulterado. */
const ENCAMINHAMENTOS_SEGUIDOS = 5;

/** @type {Record<StatusDaSenha, SituacaoParaOCelular['situacao']>} */
const SITUACAO_DO_STATUS = {
  aguardando: 'aguardando', chamada: 'chamada', em_atendimento: 'em_atendimento', finalizada: 'concluida', ausente: 'ausente', cancelada: 'cancelada',
};

/** A página /fila do celular: a senha pelo token do QR, seguindo o encaminhamento ao consultório. Nunca o nome do paciente. */
class ConsultaDoAcompanhamento {
  /** @param {{ banco: BancoDeDados, relogio: Relogio }} dependencias */
  constructor({ banco, relogio }) {
    this.banco = banco;
    this.relogio = relogio;
  }

  /** @param {string} token @returns {SituacaoParaOCelular} */
  situacao(token) {
    /** @type {SenhaAcompanhada | undefined} */
    const original = this.banco.buscarUm(`${SENHA_COM_LOCAIS} WHERE s.token_publico = ?`, token);
    if (!original) throw new ErroHttp(404, 'Senha não encontrada: confira se o QR code foi lido inteiro.');
    if (original.data !== dataLocal(this.relogio())) throw new ErroHttp(410, 'Esta senha não é mais válida: as senhas valem só no dia em que foram retiradas.');
    const atual = this.seguirEncaminhamento(original);
    const encaminhada = atual.id !== original.id && atual.status === 'aguardando';
    return {
      codigo: atual.codigo,
      situacao: encaminhada ? 'encaminhada' : SITUACAO_DO_STATUS[atual.status],
      a_frente: atual.status === 'aguardando' ? this.contarAFrente(atual) : 0,
      local: encaminhada ? atual.consultorio_nome : atual.local_nome,
      espera_media_min: this.esperaMediaDeHoje(atual.fila),
      // cada rechamada aumenta: o celular avisa de novo
      chamadas: atual.vezes_chamada,
    };
  }

  /** O paciente encaminhado passa a ter a senha do consultório. @param {SenhaAcompanhada} senha @returns {SenhaAcompanhada} */
  seguirEncaminhamento(senha) {
    let atual = senha;
    for (let vez = 0; vez < ENCAMINHAMENTOS_SEGUIDOS; vez += 1) {
      /** @type {SenhaAcompanhada | undefined} */
      const seguinte = this.banco.buscarUm(`${SENHA_COM_LOCAIS} WHERE s.senha_origem_id = ? ORDER BY s.id DESC LIMIT 1`, atual.id);
      if (!seguinte) return atual;
      atual = seguinte;
    }
    return atual;
  }

  /** Na mesma fila (e no mesmo consultório), as que serão chamadas antes. @param {SenhaAcompanhada} senha @returns {number} */
  contarAFrente({ id, fila, prioridade, data, consultorio_id: consultorio }) {
    return this.banco.contar(`SELECT COUNT(*) AS total FROM senhas
      WHERE data = ? AND fila = ? AND status = 'aguardando' AND (prioridade > ? OR (prioridade = ? AND id < ?))
        AND (? IS NULL OR consultorio_id IS NULL OR consultorio_id = ?)`, data, fila, prioridade, prioridade, id, consultorio, consultorio);
  }

  /** Da retirada da senha até a chamada, nas chamadas de hoje desta fila. @param {string} fila @returns {number} minutos */
  esperaMediaDeHoje(fila) {
    /** @type {{ media: number | null } | undefined} */
    const linha = this.banco.buscarUm(`SELECT AVG((julianday(chamada_em) - julianday(criada_em)) * 1440) AS media FROM senhas
      WHERE data = ? AND fila = ? AND chamada_em IS NOT NULL`, dataLocal(this.relogio()), fila);
    return Math.max(0, Math.round(linha?.media ?? 0));
  }
}

module.exports = { ConsultaDoAcompanhamento };
