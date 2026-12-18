const net = require('node:net');

/** DLE EOT 4: a impressora responde um byte com a situação do sensor de papel. */
const PEDIDO_DA_SITUACAO_DO_PAPEL = Buffer.from([0x10, 0x04, 0x04]);
/** Bits 5 e 6: o papel acabou. Bits 2 e 3: está acabando. */
const SEM_PAPEL = 0x60;
const POUCO_PAPEL = 0x0c;

/** GS I 67: o nome do modelo (Epson, Elgin e outras); a resposta termina num byte zero. */
const PEDIDO_DO_MODELO = Buffer.from([0x1d, 0x49, 0x43]);

/** @typedef {'ok' | 'pouco_papel' | 'sem_papel' | 'sem_resposta'} SituacaoDoPapel */

/**
 * Térmica de rede (porta 9100, "RAW"): o servidor manda a senha pronta, sem janela e sem o navegador do totem.
 * Antes, pergunta pelo papel; impressoras que não respondem a esse comando imprimem mesmo assim.
 */
class ImpressoraDeRede {
  /**
   * @param {{ tempoLimiteMs?: number, esperaDaSituacaoMs?: number, tempoDaBuscaMs?: number }} [opcoes] tempoDaBuscaMs: na rede local,
   *   quem não responde nesse tempo não é impressora (a busca testa 253 endereços)
   */
  constructor({ tempoLimiteMs = 5000, esperaDaSituacaoMs = 800, tempoDaBuscaMs = 700 } = {}) {
    this.tempoLimiteMs = tempoLimiteMs;
    this.esperaDaSituacaoMs = esperaDaSituacaoMs;
    this.tempoDaBuscaMs = tempoDaBuscaMs;
  }

  /** @param {string} endereco @param {number} porta @param {number} [tempoMs] @returns {Promise<net.Socket>} */
  conectar(endereco, porta, tempoMs = this.tempoLimiteMs) {
    return new Promise((resolver, recusar) => {
      const conexao = net.connect({ host: endereco, port: porta });
      const desistir = () => {
        conexao.destroy();
        recusar(new Error(`A impressora ${endereco}:${porta} não respondeu. Confira se está ligada e na rede.`));
      };
      conexao.setTimeout(tempoMs, desistir);
      conexao.once('error', desistir);
      conexao.once('connect', () => {
        // depois de conectar, um erro (impressora desligada ou reiniciada no meio, RST) sem ouvinte derrubaria o
        // servidor inteiro: ele só é anotado, e cada operação termina pelo "close" que vem em seguida
        conexao.removeAllListeners('error');
        conexao.on('error', () => {});
        resolver(conexao);
      });
    });
  }

  /** @param {net.Socket} conexao @returns {Promise<SituacaoDoPapel>} */
  perguntarPeloPapel(conexao) {
    return new Promise((resolver) => {
      const semResposta = setTimeout(() => { conexao.removeAllListeners('data'); resolver('sem_resposta'); }, this.esperaDaSituacaoMs);
      conexao.once('close', () => { clearTimeout(semResposta); resolver('sem_resposta'); });
      conexao.once('data', (resposta) => {
        clearTimeout(semResposta);
        const situacao = resposta[0] ?? 0;
        if (situacao & SEM_PAPEL) resolver('sem_papel');
        else resolver(situacao & POUCO_PAPEL ? 'pouco_papel' : 'ok');
      });
      conexao.write(PEDIDO_DA_SITUACAO_DO_PAPEL);
    });
  }

  /** A porta só aceita a conexão e fecha: nada é impresso. @param {string} endereco @param {number} porta @returns {Promise<boolean>} */
  async portaAberta(endereco, porta) {
    try {
      (await this.conectar(endereco, porta, this.tempoDaBuscaMs)).destroy();
      return true;
    } catch {
      return false;
    }
  }

  /** @param {string} endereco @param {number} porta @returns {Promise<string | null>} ex.: "TM-T20"; null se a impressora não informar */
  async modelo(endereco, porta) {
    const conexao = await this.conectar(endereco, porta);
    try {
      const resposta = await new Promise((resolver) => {
        /** @type {Buffer[]} */
        const partes = [];
        const fim = setTimeout(() => resolver(Buffer.concat(partes)), this.esperaDaSituacaoMs);
        conexao.once('close', () => { clearTimeout(fim); resolver(Buffer.concat(partes)); });
        conexao.on('data', (trecho) => {
          partes.push(trecho);
          if (trecho.includes(0)) { clearTimeout(fim); resolver(Buffer.concat(partes)); }
        });
        conexao.write(PEDIDO_DO_MODELO);
      });
      // a resposta começa com "_" e termina em zero; só os caracteres imprimíveis contam
      const texto = /** @type {Buffer} */ (resposta).toString('latin1').replace(/^_/, '').replace(/[^\x20-\x7e]/g, '').trim();
      return texto ? texto.slice(0, 40) : null;
    } finally {
      conexao.destroy();
    }
  }

  /** @param {string} endereco @param {number} porta @returns {Promise<SituacaoDoPapel>} lança se a impressora não responder */
  async situacao(endereco, porta) {
    const conexao = await this.conectar(endereco, porta);
    try {
      return await this.perguntarPeloPapel(conexao);
    } finally {
      conexao.destroy();
    }
  }

  /** @param {string} endereco @param {number} porta @param {Buffer} cupom @returns {Promise<SituacaoDoPapel>} */
  async imprimir(endereco, porta, cupom) {
    const conexao = await this.conectar(endereco, porta);
    try {
      const papel = await this.perguntarPeloPapel(conexao);
      // sem o endereço: o motivo também aparece no totem, para o paciente
      if (papel === 'sem_papel') throw new Error('A impressora está sem papel.');
      const caiu = new Error(`A impressora ${endereco}:${porta} encerrou a conexão no meio da impressão. Confira se está ligada e imprima de novo.`);
      if (conexao.destroyed) throw caiu;
      await new Promise((terminar, recusar) => {
        conexao.once('close', () => recusar(caiu));
        conexao.end(cupom, (/** @type {unknown[]} */ ...erro) => (erro[0] ? recusar(caiu) : terminar(undefined)));
      });
      return papel;
    } finally {
      conexao.destroy();
    }
  }
}

module.exports = { ImpressoraDeRede };
