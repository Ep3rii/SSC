const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { test } = require('node:test');
const { BancoDeDados } = require('../../server/banco/banco-de-dados');
const { devolverArquivosDoBackup, guardarArquivosNoBackup } = require('../../server/manutencao/arquivos-da-instalacao');

/** @param {string} pasta @param {Record<string, string>} arquivos caminho relativo → conteúdo */
function criarArquivos(pasta, arquivos) {
  for (const [caminho, conteudo] of Object.entries(arquivos)) {
    fs.mkdirSync(path.dirname(path.join(pasta, caminho)), { recursive: true });
    fs.writeFileSync(path.join(pasta, caminho), conteudo);
  }
}

const DA_CLINICA = {
  'marca/logo-da-clinica': 'png do logo', 'marca/perfis/1/logo-tv': 'logo do perfil', 'midia-da-tv/campanha.mp4': 'vídeo',
  'https/ac.crt': 'certificado da autoridade', 'https/ac.key': 'chave da autoridade',
};

test('o backup leva os logos, a mídia da TV e a autoridade; num computador novo, eles voltam e o certificado do servidor é refeito', () => {
  const servidorAntigo = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-arquivos-antigo-'));
  criarArquivos(servidorAntigo, { ...DA_CLINICA, 'https/servidor.crt': 'do antigo', 'rede.json': '{}', 'logs/ssc.out.log': 'log' });
  const backup = path.join(servidorAntigo, 'backup.db');
  new DatabaseSync(backup).close();
  guardarArquivosNoBackup(backup, servidorAntigo);

  const servidorNovo = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-arquivos-novo-'));
  criarArquivos(servidorNovo, { 'https/ac.crt': 'autoridade nova', 'https/ac.key': 'chave nova', 'https/servidor.crt': 'do novo', 'https/servidor.key': 'x' });
  const banco = new BancoDeDados(new DatabaseSync(backup));
  assert.deepEqual(devolverArquivosDoBackup(banco, servidorNovo), { arquivos: 5, certificado: true });
  for (const [caminho, conteudo] of Object.entries(DA_CLINICA)) assert.equal(fs.readFileSync(path.join(servidorNovo, caminho), 'utf8'), conteudo, caminho);
  assert.equal(fs.existsSync(path.join(servidorNovo, 'https/servidor.crt')), false, 'refeito pela autoridade restaurada');
  assert.equal(fs.existsSync(path.join(servidorNovo, 'rede.json')), false, 'a rede é de cada computador');
  assert.equal(fs.existsSync(path.join(servidorNovo, 'logs')), false);
  assert.equal(banco.buscarUm("SELECT name FROM sqlite_master WHERE name = 'arquivos_do_backup'"), undefined, 'a tabela sai do banco em uso');
  banco.conexao.close();
});

test('backup anterior à 2.45 (sem os arquivos) restaura só o banco; caminho adulterado não é gravado', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-arquivos-adulterado-'));
  const banco = new BancoDeDados(new DatabaseSync(path.join(pasta, 'b.db')));
  assert.deepEqual(devolverArquivosDoBackup(banco, pasta), { arquivos: 0, certificado: false });
  banco.executarScript('CREATE TABLE arquivos_do_backup (caminho TEXT PRIMARY KEY, conteudo BLOB NOT NULL)');
  for (const caminho of ['../fora.txt', 'marca/../../fora.txt', 'server/index.js', 'marca/logo-da-clinica']) {
    banco.executar('INSERT INTO arquivos_do_backup (caminho, conteudo) VALUES (?, ?)', caminho, Buffer.from('x'));
  }
  assert.deepEqual(devolverArquivosDoBackup(banco, path.join(pasta, 'dados')), { arquivos: 1, certificado: false });
  assert.equal(fs.existsSync(path.join(pasta, 'fora.txt')), false);
  assert.equal(fs.existsSync(path.join(pasta, 'dados', 'server')), false);
  banco.conexao.close();
});
