const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { test } = require('node:test');
const { abrirBanco, prepararBanco } = require('../../server/banco/abrir-banco');
const { RepositorioDeSessoes } = require('../../server/autenticacao/repositorio-de-sessoes');
const { RepositorioDeConfiguracoes } = require('../../server/configuracoes/repositorio-de-configuracoes');

test('sessões: o banco guarda só o SHA-256 do token; quem tem um backup não consegue entrar com ele', () => {
  const banco = abrirBanco(fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-sessoes-')));
  const sessoes = new RepositorioDeSessoes({ banco, configuracoes: new RepositorioDeConfiguracoes({ banco }), relogio: () => new Date() });
  banco.executar("INSERT INTO usuarios (nome, usuario, senha_hash, perfil) VALUES ('Admin', 'admin', 'x', 'admin')");
  const token = sessoes.criar(1);
  const guardado = banco.buscarUm('SELECT token FROM sessoes').token;
  assert.notEqual(guardado, token);
  assert.equal(guardado, crypto.createHash('sha256').update(token).digest('hex'));
  assert.equal(sessoes.buscar(token)?.usuario.usuario, 'admin');
  assert.equal(sessoes.buscar(guardado), null, 'o valor do banco (ou de um backup) não abre sessão');
  sessoes.registrarUso(token, 0);
  sessoes.encerrar(token);
  assert.equal(banco.contar('SELECT COUNT(*) AS total FROM sessoes'), 0);
});

test('ao atualizar, as sessões antigas (com o token puro no banco) são encerradas uma vez', () => {
  const conexao = new DatabaseSync(':memory:');
  const banco = prepararBanco(conexao);
  banco.executar("INSERT INTO usuarios (nome, usuario, senha_hash, perfil) VALUES ('Admin', 'admin', 'x', 'admin')");
  banco.executar("DELETE FROM config WHERE chave = 'sessoes_com_hash'");
  banco.executar("INSERT INTO sessoes (token, usuario_id, criado_em) VALUES ('a', 1, '2026-12-18 10:00:00')");
  prepararBanco(conexao);
  assert.equal(banco.contar('SELECT COUNT(*) AS total FROM sessoes'), 0);
  banco.executar("INSERT INTO sessoes (token, usuario_id, criado_em) VALUES ('b', 1, '2026-12-18 10:00:00')");
  prepararBanco(conexao);
  assert.equal(banco.contar('SELECT COUNT(*) AS total FROM sessoes'), 1, 'só na primeira vez');
});
