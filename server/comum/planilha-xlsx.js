// Planilha do Excel (.xlsx) sem biblioteca externa: o .xlsx é um ZIP de XMLs (formato Office Open XML).
// Uma aba por tabela, cabeçalho em negrito, fixo e com filtro; números e datas como valores de verdade.
const { criarZip } = require('./arquivo-zip');

/** @typedef {'texto' | 'inteiro' | 'decimal' | 'data'} TipoDaColuna */
/** @typedef {{ titulo: string, tipo: TipoDaColuna, largura?: number }} ColunaDaPlanilha */
/**
 * Célula com tipo próprio, diferente do da coluna (ex.: a data do período na aba Resumo).
 * @typedef {{ tipo: TipoDaColuna, valor: string | number }} CelulaComTipo
 */
/** @typedef {string | number | null | CelulaComTipo} ValorDaCelula */
/** @typedef {{ nome: string, colunas: ColunaDaPlanilha[], linhas: ValorDaCelula[][] }} AbaDaPlanilha */

const ESPACO = {
  main: 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
  relacoes: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  pacote: 'http://schemas.openxmlformats.org/package/2006/relationships',
};
const TIPO_DO_CONTEUDO = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
// estilos (índices de cellXfs em styles.xml): 1 cabeçalho, 2 data (formato 14 = data curta do sistema), 3 decimal, 4 inteiro
const ESTILO = { cabecalho: 1, data: 2, decimal: 3, inteiro: 4 };
/** Dias entre 30/12/1899 (início do calendário do Excel) e 1/1/1970. */
const DIAS_ATE_1970 = 25569;
const CARACTERES_PROIBIDOS_NO_NOME = /[[\]:*?/\\]/g;
/** Caracteres de controle não cabem em XML; tabulação e quebras de linha ficam. @param {string} texto @returns {string} */
const semControle = (texto) => [...texto].filter((letra) => letra.charCodeAt(0) >= 32 || '\t\n\r'.includes(letra)).join('');

/** @param {unknown} valor @returns {string} */
const xml = (valor) => semControle(String(valor)).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** O Excel aceita até 31 caracteres e recusa [ ] : * ? / \ no nome da aba. @param {string} nome @returns {string} */
const nomeDaAba = (nome) => nome.replace(CARACTERES_PROIBIDOS_NO_NOME, '').trim().slice(0, 31) || 'Planilha';

/** @param {number} indice 0 = A @returns {string} */
function letraDaColuna(indice) {
  let letras = '';
  for (let resto = indice + 1; resto > 0; resto = Math.floor((resto - 1) / 26)) letras = String.fromCharCode(65 + ((resto - 1) % 26)) + letras;
  return letras;
}

/** @param {string} iso AAAA-MM-DD @returns {number} número de série do Excel */
const serialDaData = (iso) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000 + DIAS_ATE_1970;

/** @param {ValorDaCelula} conteudo @param {TipoDaColuna} tipoDaColuna @param {string} referencia ex.: B3 @returns {string} */
function celula(conteudo, tipoDaColuna, referencia) {
  const [valor, tipo] = conteudo !== null && typeof conteudo === 'object' ? [conteudo.valor, conteudo.tipo] : [conteudo, tipoDaColuna];
  if (valor === null || valor === undefined || valor === '') return '';
  // texto entra como texto embutido: nunca vira fórmula, mesmo começando com "="
  if (tipo === 'texto') return `<c r="${referencia}" t="inlineStr"><is><t>${xml(valor)}</t></is></c>`;
  if (tipo === 'data') return `<c r="${referencia}" s="${ESTILO.data}"><v>${serialDaData(String(valor))}</v></c>`;
  return `<c r="${referencia}" s="${tipo === 'decimal' ? ESTILO.decimal : ESTILO.inteiro}"><v>${Number(valor)}</v></c>`;
}

/** @param {AbaDaPlanilha} aba @returns {string} */
function xmlDaAba({ colunas, linhas }) {
  const ultima = `${letraDaColuna(colunas.length - 1)}${linhas.length + 1}`;
  const larguras = colunas.map(({ titulo, largura }, indice) => (
    `<col min="${indice + 1}" max="${indice + 1}" width="${largura ?? Math.max(12, titulo.length + 4)}" customWidth="1"/>`)).join('');
  const cabecalho = colunas.map(({ titulo }, indice) => (
    `<c r="${letraDaColuna(indice)}1" t="inlineStr" s="${ESTILO.cabecalho}"><is><t>${xml(titulo)}</t></is></c>`)).join('');
  const corpo = linhas.map((linha, numero) => `<row r="${numero + 2}">${linha.map((valor, indice) => (
    celula(valor, colunas[indice].tipo, `${letraDaColuna(indice)}${numero + 2}`))).join('')}</row>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="${ESPACO.main}" xmlns:r="${ESPACO.relacoes}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${larguras}</cols><sheetData><row r="1">${cabecalho}</row>${corpo}</sheetData><autoFilter ref="A1:${ultima}"/></worksheet>`;
}

const ESTILOS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="${ESPACO.main}"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.0"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EEF5"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="1" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/** @param {AbaDaPlanilha[]} abas @returns {Buffer} o arquivo .xlsx */
function gerarPlanilhaXlsx(abas) {
  const nomes = abas.map(({ nome }) => nomeDaAba(nome));
  const tipos = abas.map((_, indice) => `<Override PartName="/xl/worksheets/sheet${indice + 1}.xml" ContentType="${TIPO_DO_CONTEUDO}.worksheet+xml"/>`).join('');
  // o filtro de cada aba precisa estar nomeado no livro, senão o Excel avisa que "reparou" o arquivo
  const filtros = abas.map(({ colunas, linhas }, indice) => (
    `<definedName name="_xlnm._FilterDatabase" localSheetId="${indice}" hidden="1">'${xml(nomes[indice].replace(/'/g, "''"))}'!$A$1:$${letraDaColuna(colunas.length - 1)}$${linhas.length + 1}</definedName>`)).join('');
  const arquivos = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TIPO_DO_CONTEUDO}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TIPO_DO_CONTEUDO}.styles+xml"/>${tipos}</Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${ESPACO.pacote}"><Relationship Id="rId1" Type="${ESPACO.relacoes}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="${ESPACO.main}" xmlns:r="${ESPACO.relacoes}"><sheets>${nomes.map((nome, indice) => `<sheet name="${xml(nome)}" sheetId="${indice + 1}" r:id="rId${indice + 1}"/>`).join('')}</sheets><definedNames>${filtros}</definedNames></workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${ESPACO.pacote}">${abas.map((_, indice) => `<Relationship Id="rId${indice + 1}" Type="${ESPACO.relacoes}/worksheet" Target="worksheets/sheet${indice + 1}.xml"/>`).join('')}<Relationship Id="rId${abas.length + 1}" Type="${ESPACO.relacoes}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': ESTILOS,
    ...Object.fromEntries(abas.map((aba, indice) => [`xl/worksheets/sheet${indice + 1}.xml`, xmlDaAba(aba)])),
  };
  return criarZip(Object.entries(arquivos).map(([nome, conteudo]) => ({ nome, conteudo: Buffer.from(conteudo, 'utf8') })));
}

module.exports = { gerarPlanilhaXlsx };
