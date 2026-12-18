/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { FiltrosDoRelatorio, SenhaParaExportar } from '../tipos' */
const { BOM_UTF8, linhaCsvPadrao } = require('../comum/csv');
const { SEM_FILTROS, condicaoDasSenhas } = require('./filtros-do-relatorio');

// Uma linha por senha, para importar em outro sistema (planilha de BI, sistema da clínica): colunas fixas,
// nomes sem acento, datas AAAA-MM-DD HH:MM:SS, minutos com ponto decimal. Nunca o nome do paciente.
const COLUNAS = [
  'data', 'codigo', 'fila', 'tipo', 'preferencial', 'origem', 'consultorio', 'local_da_chamada', 'situacao',
  'emitida_em', 'chamada_em', 'finalizada_em', 'espera_min', 'atendimento_min', 'vezes_chamada', 'atendente',
];

/** Linhas por pedaço escrito: anos de senhas saem sem montar o arquivo inteiro na memória. */
const LINHAS_POR_PEDACO = 2000;

/**
 * Linha a linha, sem carregar o período inteiro na memória.
 * @param {BancoDeDados} banco @param {{ de: string, ate: string }} periodo já conferido @param {FiltrosDoRelatorio} [filtros]
 * @returns {Iterable<SenhaParaExportar>}
 */
function percorrerSenhasParaExportar(banco, periodo, filtros = SEM_FILTROS) {
  const { sql, parametros } = condicaoDasSenhas(periodo, filtros);
  return banco.percorrer(`
    SELECT s.data, s.codigo, s.fila, t.nome AS tipo,
           -- preferencial pelo botão do totem (tipo) ou marcada no painel (senha de consultório)
           CASE WHEN t.preferencial = 1 OR s.prioridade = 1 THEN 1 ELSE 0 END AS preferencial, s.origem,
           consultorio.nome AS consultorio, chamada.nome AS local_da_chamada, s.status AS situacao,
           s.criada_em AS emitida_em, s.chamada_em, s.finalizada_em,
           ROUND((julianday(s.chamada_em) - julianday(s.criada_em)) * 1440, 1) AS espera_min,
           CASE WHEN s.status = 'finalizada' THEN ROUND((julianday(s.finalizada_em) - julianday(s.chamada_em)) * 1440, 1) END AS atendimento_min,
           s.vezes_chamada, u.nome AS atendente
      FROM senhas s
      LEFT JOIN tipos_de_senha t ON t.id = s.tipo_id
      LEFT JOIN locais consultorio ON consultorio.id = s.consultorio_id
      LEFT JOIN locais chamada ON chamada.id = s.local_id
      LEFT JOIN usuarios u ON u.id = s.chamada_por
     WHERE ${sql} ORDER BY s.criada_em, s.id`, ...parametros);
}

/**
 * @param {BancoDeDados} banco @param {{ de: string, ate: string }} periodo já conferido @param {FiltrosDoRelatorio} [filtros]
 * @returns {SenhaParaExportar[]}
 */
const listarSenhasParaExportar = (banco, periodo, filtros = SEM_FILTROS) => [...percorrerSenhasParaExportar(banco, periodo, filtros)];

/** @param {SenhaParaExportar} senha @returns {string} */
const linhaDaSenha = (senha) => linhaCsvPadrao(COLUNAS.map((coluna) => senha[/** @type {keyof SenhaParaExportar} */ (coluna)]));

/**
 * O CSV em pedaços, na ordem: o cabeçalho (com a marca BOM) e blocos de linhas separadas por CRLF.
 * @param {Iterable<SenhaParaExportar>} senhas @param {(pedaco: string) => void} escrever @returns {void}
 */
function escreverCsvDasSenhas(senhas, escrever) {
  escrever(BOM_UTF8 + COLUNAS.join(','));
  /** @type {string[]} */
  let pedaco = [];
  for (const senha of senhas) {
    pedaco.push(linhaDaSenha(senha));
    if (pedaco.length < LINHAS_POR_PEDACO) continue;
    escrever(`\r\n${pedaco.join('\r\n')}`);
    pedaco = [];
  }
  if (pedaco.length) escrever(`\r\n${pedaco.join('\r\n')}`);
}

/** @param {Iterable<SenhaParaExportar>} senhas @returns {string} */
function gerarCsvDasSenhas(senhas) {
  /** @type {string[]} */
  const pedacos = [];
  escreverCsvDasSenhas(senhas, (pedaco) => pedacos.push(pedaco));
  return pedacos.join('');
}

module.exports = { escreverCsvDasSenhas, gerarCsvDasSenhas, listarSenhasParaExportar, percorrerSenhasParaExportar };
