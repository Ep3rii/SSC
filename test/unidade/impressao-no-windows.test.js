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

/** @param {string} linguagem epl ou zpl @returns {Promise<{ resposta: { ok: boolean, alturaMm?: number }, bytes: Buffer }>} */
async function senhaDiretaNaZebra(linguagem) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-zebra-'));
  const arquivo = path.join(pasta, `senha.${linguagem}`);
  const pedido = path.join(pasta, 'pedido.json');
  const senha = senhaDesenhada({ clinica: 'Clínica', codigo: 'N034', tipo: 'Atendimento Normal', aFrente: 3,
    linkDoCelular: 'http://192.168.0.10:3000/s/abc', quando: new Date(2026, 11, 17, 20, 31), largura: 58 });
  // "linguagem" força o caminho da Zebra (normalmente vem do nome do driver); "arquivo" grava os bytes em vez da fila
  fs.writeFileSync(pedido, JSON.stringify({ impressora: IMPRESSORA_DE_ARQUIVO, documento: 'Senha SSC teste', senha, arquivo, linguagem }));
  try {
    const resposta = JSON.parse((await executarPowershell('imprimir-no-windows.ps1', [pedido])).trim().split(/\r?\n/).at(-1) ?? '{}');
    return { resposta, bytes: fs.existsSync(arquivo) ? fs.readFileSync(arquivo) : Buffer.alloc(0) };
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
}

test('Zebra EPL sem o driver: papel contínuo do tamanho exato da senha e a imagem em GW', { skip: !noWindows && 'só no Windows' }, async () => {
  const { resposta, bytes } = await senhaDiretaNaZebra('epl');
  assert.equal(resposta.ok, true, JSON.stringify(resposta));
  const texto = bytes.toString('latin1');
  // Q1,0 como o driver da Zebra: contínuo, e o comprimento é o da imagem (com Q da altura, ela avançava mais uma senha em branco)
  const [, largura] = /\nq(\d+)\r?\nQ1,0\r?\n/.exec(texto) ?? [];
  assert.equal(Number(largura), 464, 'papel de 58 mm a 203 dpi');
  const gw = /GW0,0,(\d+),(\d+),/.exec(texto);
  assert.ok(gw, 'imagem em GW');
  assert.ok(Math.abs(Number(gw[2]) - (resposta.alturaMm ?? 0) * 8) < 16, `altura ${gw[2]} pontos para ${resposta.alturaMm} mm`);
  const tamanho = Number(gw[1]) * Number(gw[2]);
  const imagem = bytes.subarray(gw.index + gw[0].length, gw.index + gw[0].length + tamanho);
  assert.equal(imagem.length, tamanho);
  // no GW o bit 0 imprime: a senha tem pontos pretos (bits 0) e muito branco (bits 1)
  const pretos = [...imagem].reduce((soma, byte) => soma + 8 - byte.toString(2).replace(/0/g, '').length, 0);
  assert.ok(pretos > 2000 && pretos < tamanho * 8 * 0.4, `${pretos} pontos pretos`);
  assert.match(texto.slice(gw.index + gw[0].length + tamanho), /^\r?\nP1\r?\n$/);
});

test('Zebra ZPL sem o driver: papel contínuo (^MNN) e a imagem em ^GFA', { skip: !noWindows && 'só no Windows' }, async () => {
  const { resposta, bytes } = await senhaDiretaNaZebra('zpl');
  assert.equal(resposta.ok, true, JSON.stringify(resposta));
  assert.match(bytes.toString('latin1'), /^\^XA\^MNN\^PW464\^LL\d+\^FO0,0\^GFA,\d+,\d+,58,[0-9A-F]+\^FS\^XZ$/);
});

test('a linguagem da Zebra sai do nome do driver; outras marcas vão pelo driver', { skip: !noWindows && 'só no Windows' }, async () => {
  const script = path.join(__dirname, '..', '..', 'programa-de-impressao', 'impressao-direta-na-zebra.ps1');
  const comando = `. '${script}'; @('ZDesigner TLP 2844', 'ZDesigner LP 2824 Plus (ZPL)', 'ZDesigner TLP 2844-Z', 'ZDesigner GK420d', 'EPSON TM-T20', 'POS-58') | ForEach-Object { '[' + (Get-LinguagemDaZebra $_) + ']' }`;
  const { execFileSync } = require('node:child_process');
  const saida = execFileSync('powershell.exe', ['-NoProfile', '-Command', comando], { encoding: 'utf8' }).trim().split(/\r?\n/);
  assert.deepEqual(saida, ['[epl]', '[zpl]', '[zpl]', '[zpl]', '[]', '[]']);
});
