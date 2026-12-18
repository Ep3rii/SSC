/** @import { BancoDeDados } from './banco-de-dados' */
const { permitirVideoNosAvisos } = require('./migracao-dos-avisos');

/** @param {BancoDeDados} banco @param {string} tabela @param {string} coluna @returns {boolean} */
function temColuna(banco, tabela, coluna) {
  /** @type {{ name: string }[]} */
  const colunas = banco.buscarTodos(`PRAGMA table_info(${tabela})`);
  return colunas.some(({ name }) => name === coluna);
}

/** @param {BancoDeDados} banco @param {string} tabela @param {string} coluna @param {string} definicao @returns {boolean} true se criou */
function criarColunaSeFaltar(banco, tabela, coluna, definicao) {
  if (temColuna(banco, tabela, coluna)) return false;
  banco.executarScript(`ALTER TABLE ${tabela} ADD COLUMN ${coluna} ${definicao}`);
  return true;
}

/**
 * O agendamento já foi por consultório: cada consultório com profissional informado vira um profissional.
 * @param {BancoDeDados} banco
 * @returns {void}
 */
function converterConsultoriosEmProfissionais(banco) {
  /** @type {{ id: number, profissional: string }[]} */
  const consultorios = banco.buscarTodos(`SELECT id, profissional FROM locais
     WHERE tipo = 'consultorio' AND profissional IS NOT NULL AND trim(profissional) <> ''`);
  for (const { id, profissional } of consultorios) {
    const { idInserido } = banco.executar('INSERT INTO profissionais (nome, consultorio_id) VALUES (?, ?)', profissional.trim(), id);
    banco.executar('UPDATE agendamentos SET profissional_id = ? WHERE consultorio_id = ? AND profissional_id IS NULL', idInserido, id);
  }
}

/**
 * Até a 2.40 o banco guardava o token puro; desde a 2.41, só o hash (repositorio-de-sessoes.js). As sessões antigas
 * são encerradas uma vez: quem estava logado entra de novo.
 * @param {BancoDeDados} banco @returns {void}
 */
function encerrarSessoesSemHash(banco) {
  if (banco.buscarUm("SELECT valor FROM config WHERE chave = 'sessoes_com_hash'")) return;
  banco.executar('DELETE FROM sessoes');
  banco.executar("INSERT INTO config (chave, valor) VALUES ('sessoes_com_hash', '1')");
}

/** @param {BancoDeDados} banco @returns {void} */
function migrarBancoAntigo(banco) {
  if (criarColunaSeFaltar(banco, 'agendamentos', 'profissional_id', 'INTEGER REFERENCES profissionais(id)')) {
    converterConsultoriosEmProfissionais(banco);
  }
  criarColunaSeFaltar(banco, 'usuarios', 'trocar_senha', 'INTEGER NOT NULL DEFAULT 0');
  criarColunaSeFaltar(banco, 'sessoes', 'ultimo_uso', 'TEXT');
  criarColunaSeFaltar(banco, 'auditoria', 'hash_anterior', 'TEXT');
  criarColunaSeFaltar(banco, 'auditoria', 'hash', 'TEXT');
  criarColunaSeFaltar(banco, 'senhas', 'tipo_id', 'INTEGER REFERENCES tipos_de_senha(id)');
  criarColunaSeFaltar(banco, 'tipos_de_senha', 'cor', 'TEXT');
  criarColunaSeFaltar(banco, 'senhas', 'token_publico', 'TEXT');
  criarColunaSeFaltar(banco, 'agendamentos', 'serie_id', 'INTEGER');
  criarColunaSeFaltar(banco, 'profissionais', 'horario', 'TEXT');
  // arquivado: inativo com histórico, fora das listas e dos filtros (v2.25)
  for (const tabela of ['profissionais', 'locais', 'tipos_de_senha', 'usuarios']) criarColunaSeFaltar(banco, tabela, 'arquivado', 'INTEGER NOT NULL DEFAULT 0');
  // impressora num computador do totem, pelo programa de impressão (v2.30)
  criarColunaSeFaltar(banco, 'impressoras', 'programa_id', 'TEXT');
  criarColunaSeFaltar(banco, 'impressoras', 'impressora_local', 'TEXT');
  // de onde o programa se apresentou (v2.41)
  criarColunaSeFaltar(banco, 'programas_de_impressao', 'ip', 'TEXT');
  // se o programa se apresentou pela conexão segura (v2.42)
  criarColunaSeFaltar(banco, 'programas_de_impressao', 'conexao_segura', 'INTEGER NOT NULL DEFAULT 0');
  // o desenho da tela de cada TV (v2.35)
  criarColunaSeFaltar(banco, 'tvs', 'estilo', "TEXT NOT NULL DEFAULT 'padrao'");
  // como o programa do computador imprime: pelo driver ou direto numa linguagem (v2.33)
  criarColunaSeFaltar(banco, 'impressoras', 'linguagem', "TEXT NOT NULL DEFAULT 'automatico'");
  // vídeo e programação nos avisos da TV (v2.28)
  permitirVideoNosAvisos(banco);
  encerrarSessoesSemHash(banco);
  // só depois das colunas: os índices podem depender das que acabaram de ser criadas
  banco.executarScript(`
    CREATE INDEX IF NOT EXISTS idx_agendamentos_prof ON agendamentos (profissional_id, data);
    CREATE INDEX IF NOT EXISTS idx_auditoria_usuario ON auditoria (usuario, quando);
    CREATE INDEX IF NOT EXISTS idx_auditoria_acao ON auditoria (acao, quando);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_senhas_token ON senhas (token_publico);
    CREATE INDEX IF NOT EXISTS idx_agendamentos_serie ON agendamentos (serie_id, data);`);
}

module.exports = { migrarBancoAntigo };
