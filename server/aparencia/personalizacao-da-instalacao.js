/** @import { Componentes } from '../aplicacao/compor-componentes' */
const fs = require('node:fs');
const path = require('node:path');
const { validarConfiguracoes } = require('../configuracoes/validar-configuracoes');

// O instalador (Windows ou Linux) deixa na pasta de dados o que foi escolhido na instalação.
// O servidor aplica ao iniciar e apaga os arquivos: numa atualização sem escolhas, nada muda.
const ARQUIVO_DAS_ESCOLHAS = 'personalizacao-da-instalacao.json';
const INICIO_DO_ARQUIVO_DO_LOGO = 'personalizacao-logo.';
const CHAVES_ESCOLHIDAS_NA_INSTALACAO = ['nome_clinica', 'paleta', 'cor_principal', 'cor_destaque', 'cor_terciaria'];

/** @param {string} pastaDeDados @returns {string[]} */
const arquivosDaPersonalizacao = (pastaDeDados) => fs.readdirSync(pastaDeDados)
  .filter((nome) => nome === ARQUIVO_DAS_ESCOLHAS || nome.startsWith(INICIO_DO_ARQUIVO_DO_LOGO))
  .map((nome) => path.join(pastaDeDados, nome));

/** @param {string} arquivo @param {Componentes} componentes @returns {string} o que foi aplicado */
function aplicarArquivo(arquivo, { configuracoes, logoDaClinica }) {
  if (path.basename(arquivo) !== ARQUIVO_DAS_ESCOLHAS) {
    logoDaClinica.salvar(fs.readFileSync(arquivo));
    return 'logo';
  }
  const escolhas = JSON.parse(fs.readFileSync(arquivo, 'utf8').replace(/^\uFEFF/, ''));
  const informadas = Object.fromEntries(CHAVES_ESCOLHIDAS_NA_INSTALACAO.filter((chave) => escolhas[chave]).map((chave) => [chave, escolhas[chave]]));
  configuracoes.salvar(validarConfiguracoes(informadas));
  return Object.keys(informadas).join(', ');
}

/**
 * Cada arquivo vale por si: um logo recusado não impede o nome e as cores. Arquivo com problema
 * também é apagado, para não ser tentado de novo a cada reinício.
 * @param {Componentes} componentes
 * @returns {void}
 */
function aplicarPersonalizacaoDaInstalacao(componentes) {
  const { ambiente, auditoria, logger } = componentes;
  const aplicados = [];
  for (const arquivo of arquivosDaPersonalizacao(ambiente.pastaDeDados)) {
    try {
      aplicados.push(aplicarArquivo(arquivo, componentes));
    } catch (erro) {
      logger.erro('personalizacao_da_instalacao_recusada', erro, { arquivo: path.basename(arquivo) });
    }
    fs.rmSync(arquivo, { force: true });
  }
  if (aplicados.length) auditoria.registrar({ acao: 'personalizacao_da_instalacao', detalhe: aplicados.join(', ') });
}

module.exports = { aplicarPersonalizacaoDaInstalacao };
