const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { executarPowershell } = require('../../programa-de-impressao/comandos-do-sistema');
const { senhaDesenhada } = require('../../server/impressoras/senha-desenhada');

const IMPRESSORA_DE_ARQUIVO = 'Microsoft Print to PDF';
const noWindows = process.platform === 'win32';

test('Windows de verdade: o script desenha a senha pelo driver e a lista de impressoras sai em JSON', { skip: !noWindows && 'só no Windows' }, async () => {
  const lista = JSON.parse(await executarPowershell('listar-impressoras-do-windows.ps1', []));
  assert.ok(Array.isArray(lista));
  assert.ok(lista.every((impressora) => typeof impressora.nome === 'string' && typeof impressora.padrao === 'boolean'));
  assert.ok(!lista.some((impressora) => impressora.nome === IMPRESSORA_DE_ARQUIVO), 'a que pede um arquivo fica fora da lista');

  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-impressao-'));
  const arquivo = path.join(pasta, 'senha.pdf');
  const pedido = path.join(pasta, 'pedido.json');
  const senha = senhaDesenhada({ clinica: 'Clínica São José', codigo: 'N017', tipo: 'Atendimento Normal', aFrente: 2,
    linkDoCelular: 'http://192.168.0.10:3000/s/abc', quando: new Date(2026, 11, 17, 9, 5), largura: 58 });
  // a "Microsoft Print to PDF" grava o arquivo em vez de pedir o nome: o mesmo caminho do driver de uma impressora de verdade
  fs.writeFileSync(pedido, JSON.stringify({ impressora: IMPRESSORA_DE_ARQUIVO, documento: 'Senha SSC teste', senha, arquivo }));
  try {
    const resposta = JSON.parse((await executarPowershell('imprimir-no-windows.ps1', [pedido])).trim().split(/\r?\n/).at(-1) ?? '{}');
    assert.equal(resposta.ok, true, JSON.stringify(resposta));
    assert.ok(resposta.alturaMm > 70 && resposta.alturaMm < 140, `altura ${resposta.alturaMm}`);
    assert.ok(fs.readFileSync(arquivo).subarray(0, 5).toString() === '%PDF-');
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});

test('Windows de verdade: impressora que não existe responde o motivo, sem imprimir', { skip: !noWindows && 'só no Windows' }, async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-impressao-'));
  const pedido = path.join(pasta, 'pedido.json');
  const senha = senhaDesenhada({ clinica: '', codigo: 'N001', tipo: 'Normal', aFrente: null, linkDoCelular: null, quando: new Date(), largura: 80 });
  fs.writeFileSync(pedido, JSON.stringify({ impressora: 'Impressora que não existe', documento: 'Senha SSC teste', senha }));
  try {
    const resposta = JSON.parse((await executarPowershell('imprimir-no-windows.ps1', [pedido])).trim().split(/\r?\n/).at(-1) ?? '{}');
    assert.deepEqual(resposta, { ok: false, motivo: 'nao_encontrada' });
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});
