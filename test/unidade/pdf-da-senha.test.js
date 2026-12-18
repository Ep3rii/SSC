const assert = require('node:assert/strict');
const { test } = require('node:test');
const { pdfDaSenha } = require('../../programa-de-impressao/pdf-da-senha');
const { senhaDesenhada } = require('../../server/impressoras/senha-desenhada');

const DADOS = { clinica: 'Clínica São José', codigo: 'N017', tipo: 'Atendimento Normal', aFrente: 0, linkDoCelular: 'http://192.168.0.10:3000/s/abc', quando: new Date(2026, 11, 17, 9, 5) };
const PONTOS_POR_MM = 72 / 25.4;

test('PDF de uma página, na largura do papel e na altura da senha, com os textos acentuados', () => {
  const { pdf, alturaMm } = pdfDaSenha(senhaDesenhada({ ...DADOS, largura: 58 }));
  const texto = pdf.toString('latin1');
  assert.ok(texto.startsWith('%PDF-1.4'));
  assert.ok(texto.trimEnd().endsWith('%%EOF'));
  assert.equal(texto.match(/\/Type \/Page\b/g)?.length, 1);
  const [, largura, altura] = texto.match(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/) ?? [];
  assert.equal(Math.round(Number(largura) / PONTOS_POR_MM), 58);
  assert.equal(Math.round(Number(altura) / PONTOS_POR_MM), Math.round(alturaMm));
  assert.ok(alturaMm > 70 && alturaMm < 140, `altura ${alturaMm}`);
  assert.ok(texto.includes('(Cl\xednica S\xe3o Jos\xe9)'), 'acentos na codificação WinAnsi');
  assert.ok(texto.includes('(N017)'));
  assert.ok(texto.includes(' re f'), 'o QR desenhado com quadrados');
});

test('papel de 80 mm e senha sem QR: mais larga e mais curta; parênteses do texto escapados', () => {
  const { pdf, alturaMm } = pdfDaSenha(senhaDesenhada({ ...DADOS, clinica: 'Clínica (Centro)', linkDoCelular: null, largura: 80 }));
  const texto = pdf.toString('latin1');
  assert.equal(Math.round(Number(texto.match(/\/MediaBox \[0 0 ([\d.]+)/)?.[1]) / PONTOS_POR_MM), 80);
  assert.ok(alturaMm < 100);
  assert.ok(texto.includes('(Cl\xednica \\(Centro\\))'));
  assert.ok(!texto.includes(' re f'));
});

test('texto mais largo que o papel quebra em duas linhas, sem cortar', () => {
  const longo = 'Clínica de Especialidades Médicas Integradas do Centro';
  const { pdf } = pdfDaSenha(senhaDesenhada({ ...DADOS, clinica: longo, largura: 58 }));
  const texto = pdf.toString('latin1');
  assert.ok(!texto.includes(`(${Buffer.from(longo, 'latin1').toString('latin1')})`));
  assert.ok(texto.includes('(Cl\xednica de Especialidades'), texto.slice(0, 50));
});

test('Linux: o logo e o código em Lexend, cada um na sua imagem do PDF', () => {
  const { senhaParaOPrograma } = require('../../server/impressoras/senha-desenhada');
  const logo = { largura: 8, altura: 1, pontos: Buffer.from([0xff]).toString('base64') };
  const texto = pdfDaSenha(senhaParaOPrograma({ ...DADOS, largura: 80, logo }, '2.39.0')).pdf.toString('latin1');
  assert.match(texto, /\/XObject << \/Im1 7 0 R \/Im2 8 0 R >>/);
  assert.match(texto, /\/Im1 Do/);
  assert.match(texto, /\/Im2 Do/);
  assert.equal(texto.match(/\/Subtype \/Image/g)?.length, 2);
  assert.ok(!texto.includes('(N017)'));
});
