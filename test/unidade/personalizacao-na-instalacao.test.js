const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { conferirEscolhas } = require('../../server/instalacao/escolhas-da-instalacao');

const PROGRAMA = path.join(__dirname, '..', '..', 'server', 'instalacao', 'personalizar-na-instalacao.js');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

/** @returns {{ pasta: string, logo: string }} */
function pastasDeTeste() {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-personalizacao-'));
  const logo = path.join(pasta, 'logo da clínica.png');
  fs.writeFileSync(logo, PNG);
  return { pasta, logo };
}

/** @param {string[]} argumentos @param {{ entrada?: string, ambiente?: Record<string, string> }} [opcoes] */
const executar = (argumentos, { entrada = '', ambiente = {} } = {}) => spawnSync(process.execPath, [PROGRAMA, ...argumentos], {
  input: entrada, encoding: 'utf8', env: { ...process.env, ...ambiente },
});

test('escolhas: vazias não mudam nada; paleta por número ou nome; cor só #RRGGBB', () => {
  assert.deepEqual(conferirEscolhas({}), { escolhas: {}, logo: null, problemas: [] });
  assert.deepEqual(conferirEscolhas({ nome: ' Clínica Sol ', paleta: '4' }).escolhas, { nome_clinica: 'Clínica Sol', paleta: 'vinho' });
  assert.equal(conferirEscolhas({ paleta: 'Grafite' }).escolhas.paleta, 'grafite');
  const personalizada = conferirEscolhas({ paleta: 'personalizada', corPrincipal: '#123456', corDestaque: '#0a7d6b' });
  assert.deepEqual(personalizada.escolhas, { paleta: 'personalizada', cor_principal: '#123456', cor_destaque: '#0A7D6B' });
  // o instalador do Windows manda o nome da lista ("Personalizada") e as três cores
  const tresCores = conferirEscolhas({ paleta: 'Personalizada', corPrincipal: '#123456', corDestaque: '#0A7D6B', corTerciaria: '#8c5a0f' });
  assert.deepEqual(tresCores.escolhas, { paleta: 'personalizada', cor_principal: '#123456', cor_destaque: '#0A7D6B', cor_terciaria: '#8C5A0F' });
  assert.match(conferirEscolhas({ paleta: 'personalizada', corTerciaria: '#12ZZ56' }).problemas[0], /Cor terciária inválida/);
  // cores mandadas junto com uma paleta pronta são ignoradas (os campos do Windows sempre vão preenchidos)
  assert.deepEqual(conferirEscolhas({ paleta: 'Vinho', corPrincipal: '#123456', corTerciaria: '#8C5A0F' }).escolhas, { paleta: 'vinho' });
  const ruins = conferirEscolhas({ paleta: '99', corPrincipal: 'azul', logo: 'C:/nao/existe.png' });
  assert.equal(ruins.problemas.length, 2);
  assert.deepEqual(ruins.escolhas, {});
});

test('logo: só PNG, JPEG, WebP ou SVG de até 1 MB', () => {
  const { pasta, logo } = pastasDeTeste();
  assert.equal(conferirEscolhas({ logo }).logo, logo);
  const grande = path.join(pasta, 'grande.png');
  fs.writeFileSync(grande, Buffer.alloc(1024 * 1024 + 1));
  const svg = path.join(pasta, 'logo.svg');
  fs.writeFileSync(svg, '<svg xmlns="http://www.w3.org/2000/svg"/>');
  assert.equal(conferirEscolhas({ logo: svg }).logo, svg);
  const gif = path.join(pasta, 'logo.gif');
  fs.writeFileSync(gif, 'GIF89a');
  for (const ruim of [grande, gif]) assert.equal(conferirEscolhas({ logo: ruim }).problemas.length, 1, ruim);
  fs.rmSync(pasta, { recursive: true, force: true });
});

test('programa: com --perguntar, lê as respostas e deixa os arquivos para o servidor aplicar', () => {
  const { pasta, logo } = pastasDeTeste();
  const resultado = executar(['--pasta-de-dados', pasta, '--perguntar'], { entrada: `Clínica Bem Estar\n${logo}\n4\n` });
  assert.equal(resultado.status, 0, resultado.stderr);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(pasta, 'personalizacao-da-instalacao.json'), 'utf8')), { nome_clinica: 'Clínica Bem Estar', paleta: 'vinho' });
  assert.deepEqual(fs.readFileSync(path.join(pasta, 'personalizacao-logo.png')), PNG);
  assert.match(resultado.stdout, /Vinho/);
  fs.rmSync(pasta, { recursive: true, force: true });
});

test('programa: sem perguntas usa as variáveis SSC_*, e sem nada informado não cria arquivos', () => {
  const { pasta } = pastasDeTeste();
  executar(['--pasta-de-dados', pasta]);
  assert.equal(fs.existsSync(path.join(pasta, 'personalizacao-da-instalacao.json')), false);
  const resultado = executar(['--pasta-de-dados', pasta], { ambiente: { SSC_NOME_CLINICA: 'Odonto Feliz', SSC_PALETA: 'oceano' } });
  assert.equal(resultado.status, 0, resultado.stderr);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(pasta, 'personalizacao-da-instalacao.json'), 'utf8')), { nome_clinica: 'Odonto Feliz', paleta: 'oceano' });
  fs.rmSync(pasta, { recursive: true, force: true });
});

test('programa: resposta inválida é avisada e não interrompe a instalação', () => {
  const { pasta } = pastasDeTeste();
  const resultado = executar(['--pasta-de-dados', pasta, '--perguntar'], { entrada: '\n/nao/existe.png\n42\n' });
  assert.equal(resultado.status, 0);
  assert.match(resultado.stdout, /Logo não encontrado/);
  assert.equal(fs.existsSync(path.join(pasta, 'personalizacao-da-instalacao.json')), false);
  fs.rmSync(pasta, { recursive: true, force: true });
});
