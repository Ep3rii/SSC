const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const { test } = require('node:test');
const { criarZip } = require('../../server/comum/arquivo-zip');
const { gerarPlanilhaXlsx } = require('../../server/comum/planilha-xlsx');

/** Lê um ZIP pelo diretório central (o mesmo caminho do Excel). @param {Buffer} zip @returns {Map<string, string>} */
function lerZip(zip) {
  const arquivos = new Map();
  const fim = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let posicao = zip.readUInt32LE(fim + 16);
  for (let item = 0; item < zip.readUInt16LE(fim + 10); item++) {
    const [metodo, comprimido, tamanhoDoNome, extra, comentario, local] = [
      zip.readUInt16LE(posicao + 10), zip.readUInt32LE(posicao + 20), zip.readUInt16LE(posicao + 28),
      zip.readUInt16LE(posicao + 30), zip.readUInt16LE(posicao + 32), zip.readUInt32LE(posicao + 42),
    ];
    const nome = zip.toString('utf8', posicao + 46, posicao + 46 + tamanhoDoNome);
    const inicio = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const dados = zip.subarray(inicio, inicio + comprimido);
    arquivos.set(nome, (metodo === 8 ? zlib.inflateRawSync(dados) : dados).toString('utf8'));
    posicao += 46 + tamanhoDoNome + extra + comentario;
  }
  return arquivos;
}

test('ZIP: arquivos comprimidos e legíveis de volta, com o CRC certo', () => {
  const zip = criarZip([{ nome: 'a.txt', conteudo: Buffer.from('olá '.repeat(100)) }, { nome: 'pasta/b.xml', conteudo: Buffer.from('<x/>') }]);
  const arquivos = lerZip(zip);
  assert.equal(arquivos.get('a.txt'), 'olá '.repeat(100));
  assert.equal(arquivos.get('pasta/b.xml'), '<x/>');
});

test('planilha: uma aba por tabela, cabeçalho fixo com filtro, números como números e datas como datas', () => {
  const xlsx = gerarPlanilhaXlsx([
    {
      nome: 'Por dia',
      colunas: [{ titulo: 'Data', tipo: 'data', largura: 12 }, { titulo: 'Emitidas', tipo: 'inteiro' }, { titulo: 'Espera média (min)', tipo: 'decimal' }],
      linhas: [['2026-12-01', 3, 10.7], ['2026-12-02', 2, null]],
    },
    { nome: 'Tipos: <N> & "P"', colunas: [{ titulo: 'Tipo', tipo: 'texto' }], linhas: [['=SOMA(1)']] },
  ]);
  const arquivos = lerZip(xlsx);
  assert.ok(arquivos.has('[Content_Types].xml') && arquivos.has('xl/workbook.xml') && arquivos.has('xl/styles.xml'));
  const workbook = arquivos.get('xl/workbook.xml') ?? '';
  assert.match(workbook, /<sheet name="Por dia" sheetId="1" r:id="rId1"\/>/);
  // nome de aba: sem os caracteres que o Excel recusa, e escapado no XML
  assert.match(workbook, /<sheet name="Tipos &lt;N&gt; &amp; &quot;P&quot;" sheetId="2"/);
  const aba = arquivos.get('xl/worksheets/sheet1.xml') ?? '';
  assert.match(aba, /<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"\/>/);
  assert.match(aba, /<autoFilter ref="A1:C3"\/>/);
  // 01/12/2026 = 46357 dias desde 30/12/1899 (o calendário do Excel)
  assert.match(aba, /<c r="A2" s="2"><v>46357<\/v><\/c><c r="B2" s="4"><v>3<\/v><\/c><c r="C2" s="3"><v>10.7<\/v><\/c>/);
  assert.match(aba, /<row r="3">[^]*<c r="B3" s="4"><v>2<\/v><\/c><\/row>/, 'célula sem valor fica vazia');
  // texto que pareceria fórmula fica como texto, nunca vira fórmula
  assert.match(arquivos.get('xl/worksheets/sheet2.xml') ?? '', /<c r="A2" t="inlineStr"><is><t>=SOMA\(1\)<\/t><\/is><\/c>/);
});
