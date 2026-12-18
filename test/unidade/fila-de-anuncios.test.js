const assert = require('node:assert/strict');
const { test } = require('node:test');

/** Uma TV muda, com destaque curto, que anota a ordem dos anúncios. */
async function tvDeTeste() {
  const { FilaDeAnuncios } = await import('../../web/tv/fila-de-anuncios.js');
  /** @type {string[]} */
  const anunciadas = [];
  const apresentacao = { mostrar: (/** @type {any} */ chamada) => anunciadas.push(`${chamada.codigo}@${chamada.local}`), esconder: () => {} };
  const fila = new FilaDeAnuncios({ apresentacao: () => apresentacao, campainha: {}, voz: {}, somDaTv: () => 'mudo', duracaoDoDestaque: () => 60 });
  const terminar = async () => {
    while (fila.anunciando) await new Promise((pronto) => { setTimeout(pronto, 20); });
  };
  return { fila, anunciadas, terminar };
}

/** @param {number} id @param {string} codigo @param {string} local */
const chamada = (id, codigo, local = 'Guichê 1') => /** @type {any} */ ({ id, codigo, local, fila: 'recepcao' });

test('TV: Rechamar várias vezes enquanto a senha é anunciada não enche a fila de anúncios', async () => {
  const { fila, anunciadas, terminar } = await tvDeTeste();
  fila.anunciar(chamada(1, 'N001'));
  // três cliques no Rechamar durante o anúncio da própria N001
  fila.anunciar(chamada(1, 'N001'));
  fila.anunciar(chamada(1, 'N001'));
  fila.anunciar(chamada(1, 'N001'));
  await terminar();
  assert.deepEqual(anunciadas, ['N001@Guichê 1']);
});

test('TV: a mesma senha esperando a vez entra uma vez só, sem passar à frente das outras', async () => {
  const { fila, anunciadas, terminar } = await tvDeTeste();
  fila.anunciar(chamada(1, 'N001'));
  fila.anunciar(chamada(2, 'N002', 'Guichê 2'));
  fila.anunciar(chamada(3, 'N003', 'Guichê 3'));
  fila.anunciar(chamada(3, 'N003', 'Guichê 3'));
  fila.anunciar(chamada(2, 'N002', 'Guichê 2'));
  await terminar();
  assert.deepEqual(anunciadas, ['N001@Guichê 1', 'N002@Guichê 2', 'N003@Guichê 3']);
});

test('TV: rechamada depois que o anúncio terminou é anunciada de novo', async () => {
  const { fila, anunciadas, terminar } = await tvDeTeste();
  fila.anunciar(chamada(1, 'N001'));
  await terminar();
  fila.anunciar(chamada(1, 'N001'));
  await terminar();
  assert.deepEqual(anunciadas, ['N001@Guichê 1', 'N001@Guichê 1']);
});

test('TV: rechamada logo depois que a senha saiu da tela (na pausa entre chamadas) é anunciada', async () => {
  const { FilaDeAnuncios } = await import('../../web/tv/fila-de-anuncios.js');
  /** @type {string[]} */
  const anunciadas = [];
  let primeira = true;
  const apresentacao = {
    mostrar: (/** @type {any} */ chamada) => anunciadas.push(chamada.codigo),
    // a rechamada chega no instante em que a primeira chamada sai da tela
    esconder: () => {
      if (!primeira) return;
      primeira = false;
      setTimeout(() => fila.anunciar(chamada(1, 'N001')), 0);
    },
  };
  const fila = new FilaDeAnuncios({ apresentacao: () => apresentacao, campainha: {}, voz: {}, somDaTv: () => 'mudo', duracaoDoDestaque: () => 40 });
  fila.anunciar(chamada(1, 'N001'));
  await new Promise((pronto) => { setTimeout(pronto, 800); });
  assert.deepEqual(anunciadas, ['N001', 'N001']);
});
