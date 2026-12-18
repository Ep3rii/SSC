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

/** @param {string} linguagem escpos, epl, zpl, tspl ou driver @returns {Promise<{ resposta: { ok: boolean, alturaMm?: number }, bytes: Buffer }>} */
async function senhaDireta(linguagem, logo = null) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-zebra-'));
  const arquivo = path.join(pasta, `senha.${linguagem}`);
  const pedido = path.join(pasta, 'pedido.json');
  const senha = senhaDesenhada({ clinica: 'Clínica', codigo: 'N034', tipo: 'Atendimento Normal', aFrente: 3,
    linkDoCelular: 'http://192.168.0.10:3000/s/abc', quando: new Date(2026, 11, 17, 20, 31), largura: 58, logo });
  // "linguagem" é a escolha do painel (sem ela, vem do nome do driver); "arquivo" grava os bytes em vez da fila
  fs.writeFileSync(pedido, JSON.stringify({ impressora: IMPRESSORA_DE_ARQUIVO, documento: 'Senha SSC teste', senha, arquivo, linguagem }));
  try {
    const resposta = JSON.parse((await executarPowershell('imprimir-no-windows.ps1', [pedido])).trim().split(/\r?\n/).at(-1) ?? '{}');
    return { resposta, bytes: fs.existsSync(arquivo) ? fs.readFileSync(arquivo) : Buffer.alloc(0) };
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
}

test('Zebra EPL sem o driver: papel contínuo do tamanho exato da senha e a imagem em GW', { skip: !noWindows && 'só no Windows' }, async () => {
  const { resposta, bytes } = await senhaDireta('epl');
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
  const { resposta, bytes } = await senhaDireta('zpl');
  assert.equal(resposta.ok, true, JSON.stringify(resposta));
  assert.match(bytes.toString('latin1'), /^\^XA\^MNN\^PW464\^LL\d+\^FO0,0\^GFA,\d+,\d+,58,[0-9A-F]+\^FS\^XZ$/);
});

test('TSPL sem o driver: papel contínuo (GAP 0) do tamanho da senha e a imagem em BITMAP, com o bit 0 para preto', { skip: !noWindows && 'só no Windows' }, async () => {
  const { resposta, bytes } = await senhaDireta('tspl');
  assert.equal(resposta.ok, true, JSON.stringify(resposta));
  const texto = bytes.toString('latin1');
  assert.match(texto, /^SIZE 58 mm,\d+(\.\d+)? mm\r\nGAP 0 mm,0 mm\r\nDIRECTION 1\r\nCLS\r\n/);
  const bitmap = /BITMAP 0,0,(\d+),(\d+),0,/.exec(texto);
  assert.ok(bitmap, 'imagem em BITMAP');
  assert.equal(Number(bitmap[1]), 58);
  const tamanho = Number(bitmap[1]) * Number(bitmap[2]);
  const imagem = bytes.subarray(bitmap.index + bitmap[0].length, bitmap.index + bitmap[0].length + tamanho);
  const pretos = [...imagem].reduce((soma, byte) => soma + 8 - byte.toString(2).replace(/0/g, '').length, 0);
  assert.ok(pretos > 2000 && pretos < tamanho * 8 * 0.4, `${pretos} pontos pretos`);
  assert.match(texto.slice(bitmap.index + bitmap[0].length + tamanho), /^\r\nPRINT 1,1\r\n$/);
});

test('ESC/POS sem o driver: a imagem na largura da cabeça (48 mm no papel de 58), em GS v 0, e o corte', { skip: !noWindows && 'só no Windows' }, async () => {
  const { resposta, bytes } = await senhaDireta('escpos');
  assert.equal(resposta.ok, true, JSON.stringify(resposta));
  assert.deepEqual([...bytes.subarray(0, 2)], [0x1b, 0x40], 'começa por ESC @');
  const inicio = bytes.indexOf(Buffer.from([0x1d, 0x76, 0x30, 0]));
  assert.ok(inicio > 0, 'GS v 0');
  assert.equal(bytes[inicio + 4] | (bytes[inicio + 5] << 8), 48, '384 pontos = 48 bytes por linha');
  assert.ok(bytes.subarray(-4).equals(Buffer.from([0x1d, 0x56, 66, 0])), 'termina cortando o papel');
});

test('"Pelo driver" vale até para uma Zebra: a senha passa pelo driver do Windows', { skip: !noWindows && 'só no Windows' }, async () => {
  const { resposta, bytes } = await senhaDireta('driver');
  assert.equal(resposta.ok, true, JSON.stringify(resposta));
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-', 'a Microsoft Print to PDF recebeu pelo driver');
});

test('o logo da senha sai em cima, no tamanho em mm (11 mm de altura no papel de 58, mais 1 mm até o nome)', { skip: !noWindows && 'só no Windows' }, async () => {
  const logo = { largura: 48, altura: 12, pontos: Buffer.alloc(6 * 12, 0xff).toString('base64') };
  const sem = await senhaDireta('epl');
  const com = await senhaDireta('epl', logo);
  assert.equal(com.resposta.ok, true, JSON.stringify(com.resposta));
  assert.ok(Math.abs((com.resposta.alturaMm ?? 0) - (sem.resposta.alturaMm ?? 0) - 12) < 0.5, `${sem.resposta.alturaMm} -> ${com.resposta.alturaMm}`);
  /** @param {Buffer} bytes @returns {number} os bytes de pontos pretos (no GW, bits 0) */
  const pretos = (bytes) => [...bytes].filter((byte) => byte === 0).length;
  assert.ok(pretos(com.bytes) > pretos(sem.bytes) + 1000, 'o retângulo preto do logo');
});

test('a linguagem sai do nome do driver; outras marcas vão pelo driver', { skip: !noWindows && 'só no Windows' }, async () => {
  const script = path.join(__dirname, '..', '..', 'programa-de-impressao', 'impressao-direta.ps1');
  const drivers = ['ZDesigner TLP 2844', 'ZDesigner LP 2824 Plus (ZPL)', 'ZDesigner TLP 2844-Z', 'ZDesigner GK420d', 'EPSON TM-T20', 'POS-58',
    'TSC TE200', 'ELGIN L42PRO', 'Xprinter XP-365B', 'Argox OS-214 plus PPLB', 'Argox OS-214 plus PPLA', 'Xprinter XP-58'];
  const comando = `. '${script}'; @(${drivers.map((nome) => `'${nome}'`).join(', ')}) | ForEach-Object { '[' + (Get-LinguagemDaImpressora $_) + ']' }`;
  const { execFileSync } = require('node:child_process');
  const saida = execFileSync('powershell.exe', ['-NoProfile', '-Command', comando], { encoding: 'utf8' }).trim().split(/\r?\n/);
  assert.deepEqual(saida, ['[epl]', '[zpl]', '[zpl]', '[zpl]', '[]', '[]', '[tspl]', '[tspl]', '[tspl]', '[epl]', '[]', '[]']);
});

test('Windows de verdade: da 2.39 em diante, o logo e o código na Lexend saem como duas imagens, pelo driver', { skip: !noWindows && 'só no Windows' }, async () => {
  const { senhaParaOPrograma } = require('../../server/impressoras/senha-desenhada');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-impressao-'));
  const arquivo = path.join(pasta, 'senha.pdf');
  const pedido = path.join(pasta, 'pedido.json');
  const logo = { largura: 48, altura: 12, pontos: Buffer.alloc(6 * 12, 0xff).toString('base64') };
  const senha = senhaParaOPrograma({ clinica: 'Clínica São José', codigo: 'I010', tipo: 'Atendimento Idoso', aFrente: 2,
    linkDoCelular: null, quando: new Date(2026, 11, 18, 9, 5), largura: 80, logo }, '2.39.0');
  assert.equal(senha.blocos.filter((bloco) => bloco.tipo === 'imagem').length, 2);
  fs.writeFileSync(pedido, JSON.stringify({ impressora: IMPRESSORA_DE_ARQUIVO, documento: 'Senha SSC teste', senha, arquivo }));
  try {
    const resposta = JSON.parse((await executarPowershell('imprimir-no-windows.ps1', [pedido])).trim().split(/\r?\n/).at(-1) ?? '{}');
    assert.equal(resposta.ok, true, JSON.stringify(resposta));
    assert.ok(fs.readFileSync(arquivo).subarray(0, 5).toString() === '%PDF-');
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});
