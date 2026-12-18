// Tipos compartilhados pelos módulos do empacotamento (scripts/empacotamento).

/** Campos de um evento de registro; nunca senhas nem caminhos de chaves de assinatura. */
export type CamposDoRegistro = Record<string, string | number | boolean>;
export type RegistrarEvento = (evento: string, campos?: CamposDoRegistro) => void;

/** Caminhos e dados fixos de uma execução de "npm run empacotar". */
export interface ContextoDoEmpacotamento {
  /** raiz do repositório */
  raiz: string;
  /** dist/: onde ficam os pacotes prontos */
  dist: string;
  /** dist/tmp: trabalho intermediário, apagado no fim */
  temp: string;
  /** dist/tmp/ssc: a aplicação com as dependências de produção */
  app: string;
  /** versão do package.json (ex.: 2.6.0) */
  versao: string;
  /** linha LTS do Node.js embutida nos pacotes (ex.: 24) */
  /** a versão exata do Node.js embutido (ex.: 24.24.0) */
  versaoDoNode: string;
  registrar: RegistrarEvento;
}

/** Arquivo oficial do Node.js baixado e conferido pelo SHA-256. */
export interface NodeBaixado {
  /** nome publicado em nodejs.org (ex.: node-v24.1.0-linux-x64.tar.gz) */
  arquivo: string;
  /** caminho local do arquivo */
  destino: string;
}

export type BaixarNode = (sufixo: string) => Promise<NodeBaixado>;

/** Resultado da preparação da assinatura digital do instalador do Windows. */
export interface AssinaturaPreparada {
  ligada: boolean;
  /** "-e NOME" para o docker run: os valores vêm do ambiente, não da linha de comando */
  argumentosDoDocker: string[];
}
