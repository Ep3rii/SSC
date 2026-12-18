const assert = require('node:assert/strict');
const { test } = require('node:test');

test('TV: opções da URL, ordem das chamadas e texto falado', async () => {
  const { lerOpcoesDaTv, chamadasEmOrdem, textoDoAnuncio, codigoFalado, dataNaTv, mensagemDoRodape } = await import('../../web/tv/regras-da-tv.js');
  assert.deepEqual(lerOpcoesDaTv(new URLSearchParams('fila=consultorio&som=auto')), { filaUnica: 'consultorio', modoDoSom: 'auto', tela: null, estilo: null });
  assert.deepEqual(lerOpcoesDaTv(new URLSearchParams('fila=x&som=y')), { filaUnica: null, modoDoSom: 'manual', tela: null, estilo: null });
  assert.equal(lerOpcoesDaTv(new URLSearchParams('tela=tv-da-recepcao')).tela, 'tv-da-recepcao');
  assert.equal(lerOpcoesDaTv(new URLSearchParams('tela=../x')).tela, null, 'só letras minúsculas, números e hífens');
  const chamada = (id, fila, chamadaEm) => ({ id, fila, chamada_em: chamadaEm });
  const filas = { recepcao: [chamada(1, 'recepcao', '2026-12-04 10:00:05')], consultorio: [chamada(2, 'consultorio', '2026-12-04 10:00:05'), chamada(3, 'consultorio', '2026-12-04 09:00:00')] };
  assert.deepEqual(chamadasEmOrdem(filas, null).map(({ id }) => id), [2, 1, 3]);
  assert.deepEqual(chamadasEmOrdem(filas, 'recepcao').map(({ id }) => id), [1]);
  assert.equal(codigoFalado('N012'), 'N, 12');
  // prefixo de 2 letras: a voz soletra as duas, sem ler como palavra
  assert.equal(codigoFalado('PD007'), 'P D, 7');
  assert.equal(textoDoAnuncio({ fila: 'consultorio', primeiro_nome: 'Maria', codigo: 'C003', local: 'Consultório 2' }), 'Maria, senha C, 3, Consultório 2.');
  assert.equal(textoDoAnuncio({ fila: 'recepcao', primeiro_nome: null, codigo: 'P001', local: null }), 'Senha P, 1.');
  assert.equal(dataNaTv(new Date(2026, 11, 4)), 'sex, 04 dez');
  assert.equal(mensagemDoRodape(true, 'off'), 'Fique atento à TV');
  assert.equal(mensagemDoRodape(true, 'manual', 'campainha'), 'Fique atento à TV', 'TV cadastrada só com campainha não promete voz');
  assert.equal(mensagemDoRodape(true, 'manual', 'padrao'), 'Fique atento à TV e ao chamado por voz');
});

test('TV cadastrada: anuncia só as chamadas dos seus locais e da fila escolhida', async () => {
  const { anunciaNestaTv } = await import('../../web/tv/regras-da-tv.js');
  const doGuiche1 = { fila: 'recepcao', local_id: 1 };
  assert.equal(anunciaNestaTv(doGuiche1, { filaUnica: null, tela: null }), true, 'sem TV cadastrada: todas');
  assert.equal(anunciaNestaTv(doGuiche1, { filaUnica: null, tela: { locais: null } }), true, 'TV com todos os locais');
  assert.equal(anunciaNestaTv(doGuiche1, { filaUnica: null, tela: { locais: [2, 3] } }), false);
  assert.equal(anunciaNestaTv(doGuiche1, { filaUnica: null, tela: { locais: [1] } }), true);
  assert.equal(anunciaNestaTv(doGuiche1, { filaUnica: 'consultorio', tela: { locais: [1] } }), false, 'a fila da URL também vale');
});

test('totem: textos da senha e tempo na tela', async () => {
  const { pessoasAFrente, tipoDoAtendimento, segundosNaTelaDaSenha, tituloDoRodape } = await import('../../web/totem/textos-do-totem.js');
  assert.equal(pessoasAFrente(0), 'Você é o próximo!');
  assert.equal(pessoasAFrente(1), '1 pessoa à sua frente');
  assert.equal(tipoDoAtendimento({ prioridade: 1 }), 'Atendimento Preferencial');
  assert.equal(tipoDoAtendimento({ prioridade: 0, tipo_nome: 'Exames' }), 'Exames');
  assert.equal(segundosNaTelaDaSenha(false), 20);
  assert.equal(tituloDoRodape(false), 'Guarde o número da sua senha');
});

test('avisos na TV: só depois de 20 s sem chamada, e cada um pela sua duração, em revezamento', async () => {
  const { avisoDoMomento, podeMostrarAvisos, INTERVALO_SEM_CHAMADA_MS } = await import('../../web/tv/regras-dos-avisos.js');
  assert.equal(INTERVALO_SEM_CHAMADA_MS, 20_000);
  assert.equal(podeMostrarAvisos({ agora: 100_000, ultimaChamadaEm: 85_000, quantos: 2 }), false, 'chamada há 15 s');
  assert.equal(podeMostrarAvisos({ agora: 100_000, ultimaChamadaEm: 80_000, quantos: 2 }), true);
  assert.equal(podeMostrarAvisos({ agora: 100_000, ultimaChamadaEm: 0, quantos: 0 }), false, 'sem avisos');
  const duracoes = [{ duracao: 10 }, { duracao: 5 }];
  assert.equal(avisoDoMomento(duracoes, 0), 0);
  assert.equal(avisoDoMomento(duracoes, 9_999), 0);
  assert.equal(avisoDoMomento(duracoes, 10_000), 1);
  assert.equal(avisoDoMomento(duracoes, 14_999), 1);
  assert.equal(avisoDoMomento(duracoes, 15_000), 0, 'volta ao primeiro');
  assert.equal(avisoDoMomento(duracoes, 15_000 * 7 + 11_000), 1);
});

test('programação na TV: intervalo escolhido, horários pelo relógio da TV e frequência espalhada na rodada', async () => {
  const { podeMostrarAvisos, noHorario, montarRodada } = await import('../../web/tv/regras-dos-avisos.js');
  assert.equal(podeMostrarAvisos({ agora: 100_000, ultimaChamadaEm: 80_000, quantos: 2, intervaloMs: 45_000 }), false, 'intervalo de 45 s');
  assert.equal(podeMostrarAvisos({ agora: 130_000, ultimaChamadaEm: 80_000, quantos: 2, intervaloMs: 45_000 }), true);
  assert.equal(noHorario(null, '03:00'), true, 'sem horário: o dia todo');
  const manhaETarde = /** @type {[string, string][]} */ ([['07:00', '12:00'], ['13:00', '17:00']]);
  assert.equal(noHorario(manhaETarde, '07:00'), true);
  assert.equal(noHorario(manhaETarde, '12:00'), false, 'o fim não entra');
  assert.equal(noHorario(manhaETarde, '12:30'), false);
  assert.equal(noHorario(manhaETarde, '16:59'), true);
  const rodada = montarRodada([{ id: 1, frequencia: 1 }, { id: 2, frequencia: 3 }, { id: 3, frequencia: 2 }]);
  assert.deepEqual(rodada.map(({ id }) => id), [1, 2, 3, 2, 3, 2], 'as repetições vêm depois de cada passada, não grudadas');
});

test('totem com impressora de rede: a impressora vem do endereço; a falha vira um aviso para a recepção', async () => {
  const { impressoraDoEndereco, avisoDaImpressao } = await import('../../web/totem/textos-do-totem.js');
  assert.equal(impressoraDoEndereco('?impressora=3'), 3);
  assert.equal(impressoraDoEndereco('?tema=escuro&impressora=12'), 12);
  assert.equal(impressoraDoEndereco(''), null);
  assert.equal(impressoraDoEndereco('?impressora=abc'), null);
  const { totemNoApp } = await import('../../web/totem/textos-do-totem.js');
  assert.equal(totemNoApp('?app=android&impressora=4'), true, 'o app SSC Totem abre o totem com ?app=android');
  assert.equal(totemNoApp('?impressora=4'), false);
  assert.equal(avisoDaImpressao(null), '', 'pelo navegador: nada a avisar');
  assert.equal(avisoDaImpressao({ ok: true, erro: null }), '');
  assert.equal(avisoDaImpressao({ ok: false, erro: 'A impressora 10.0.0.5 está sem papel.' }),
    'Sua senha não foi impressa. Mostre este número na recepção.', 'o motivo técnico fica no painel, não com o paciente');
});

test('totem: o paciente nunca lê a mensagem técnica nem "Erro 502"', async () => {
  const { textoDoErroParaOPaciente } = await import('../../web/totem/textos-do-totem.js');
  assert.equal(textoDoErroParaOPaciente({ status: 0, message: 'Sem conexão com o servidor.' }), 'O totem está sem conexão com o sistema da clínica.');
  for (const erro of [{ status: 502, message: 'Erro 502' }, { status: 400, message: 'Nenhuma impressora cadastrada: cadastre em Configurações' }, null]) {
    assert.equal(textoDoErroParaOPaciente(erro), 'O sistema da clínica não conseguiu gerar a senha agora.');
  }
});

test('voz da TV: a escolhida pelo nome, se a TV tiver; senão a automática (Google ou Microsoft em pt-BR)', async () => {
  const { escolherVozDaTv } = await import('../../web/tv/regras-da-voz.js');
  const vozes = [
    { name: 'English', lang: 'en-US' }, { name: 'Português genérico', lang: 'pt-BR' },
    { name: 'Microsoft Daniel - Portuguese (Brazil)', lang: 'pt-BR' }, { name: 'Microsoft Maria - Portuguese (Brazil)', lang: 'pt-BR' },
  ];
  assert.equal(escolherVozDaTv(vozes, 'Microsoft Maria - Portuguese (Brazil)')?.name, 'Microsoft Maria - Portuguese (Brazil)');
  assert.equal(escolherVozDaTv(vozes, '')?.name, 'Microsoft Daniel - Portuguese (Brazil)', 'automática');
  assert.equal(escolherVozDaTv(vozes, 'Voz que só existe no painel')?.name, 'Microsoft Daniel - Portuguese (Brazil)', 'sem a escolhida, a automática');
  assert.equal(escolherVozDaTv([{ name: 'Portugal', lang: 'pt-PT' }], '')?.name, 'Portugal');
  assert.equal(escolherVozDaTv([], ''), null);
});

test('TV: etiquetas da chamada (preferencial, repetida) e o tempo desde a chamada no histórico', async () => {
  const { etiquetasDaChamada, tempoDesdeAChamada } = await import('../../web/tv/regras-da-tv.js');
  assert.deepEqual(etiquetasDaChamada({ prioridade: 1, vezes_chamada: 1 }), ['Preferencial']);
  assert.deepEqual(etiquetasDaChamada({ prioridade: 0, vezes_chamada: 2 }), ['Chamando novamente']);
  assert.deepEqual(etiquetasDaChamada({ prioridade: 1, vezes_chamada: 3 }), ['Preferencial', 'Chamando novamente']);
  assert.deepEqual(etiquetasDaChamada({ prioridade: 0, vezes_chamada: 1 }), []);
  const agora = new Date(2026, 11, 17, 10, 30, 20);
  assert.equal(tempoDesdeAChamada('2026-12-17 10:30:00', agora), 'agora');
  assert.equal(tempoDesdeAChamada('2026-12-17 10:29:00', agora), 'há 1 min');
  assert.equal(tempoDesdeAChamada('2026-12-17 10:05:10', agora), 'há 25 min');
  assert.equal(tempoDesdeAChamada('2026-12-17 08:10:00', agora), 'há 2 h');
  assert.equal(tempoDesdeAChamada(null, agora), '');
  assert.equal(tempoDesdeAChamada('2026-12-17 10:31:00', agora), 'agora', 'relógio da TV um pouco atrasado');
});

test('TV: estilo pelo endereço e colunas do painel de guichês', async () => {
  const { lerOpcoesDaTv, colunasDoQuadro } = await import('../../web/tv/regras-da-tv.js');
  assert.equal(lerOpcoesDaTv(new URLSearchParams('estilo=guiches')).estilo, 'guiches');
  assert.equal(lerOpcoesDaTv(new URLSearchParams('estilo=serena')).estilo, 'serena');
  assert.equal(lerOpcoesDaTv(new URLSearchParams('estilo=neon')).estilo, null);
  assert.equal(lerOpcoesDaTv(new URLSearchParams('')).estilo, null);
  // TV deitada: uma linha até 3; 2x2; 3 colunas até 6; 4 colunas depois
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 12].map((quantos) => colunasDoQuadro(quantos, false)), [1, 2, 3, 2, 3, 3, 4, 4, 4]);
  // TV em pé: uma coluna até 2, depois duas, e três a partir de 9
  assert.deepEqual([1, 2, 3, 6, 9, 12].map((quantos) => colunasDoQuadro(quantos, true)), [1, 1, 2, 2, 3, 3]);
});

test('TV: a chamada fica em destaque pelo tempo configurado, mesmo sem som', async () => {
  const { FilaDeAnuncios } = await import('../../web/tv/fila-de-anuncios.js');
  /** @type {string[]} */
  const passos = [];
  let mostradaEm = 0;
  let duracao = 0;
  const apresentacao = {
    mostrar: () => { mostradaEm = Date.now(); passos.push('mostrar'); },
    esconder: () => { duracao = Date.now() - mostradaEm; passos.push('esconder'); },
  };
  const fila = new FilaDeAnuncios({ apresentacao: () => apresentacao, campainha: {}, voz: {}, somDaTv: () => 'mudo', duracaoDoDestaque: () => 120 });
  await fila.anunciarUma({ id: 1, codigo: 'N001', local: 'Guichê 1' });
  assert.deepEqual(passos, ['mostrar', 'esconder']);
  assert.ok(duracao >= 110 && duracao < 3000, `destaque de ${duracao} ms, esperado cerca de 120 ms`);
});

test('TV: chamadas perdidas numa queda de rede são anunciadas na volta, só as recentes e uma vez cada', async () => {
  const { ChamadasAnunciadas } = await import('../../web/tv/chamadas-anunciadas.js');
  let agora = new Date(2026, 11, 18, 10, 5, 0);
  const anunciadas = new ChamadasAnunciadas({ agora: () => agora });
  const chamada = (id, chamadaEm, vezes = 1) => ({ id, codigo: `N00${id}`, chamada_em: chamadaEm, vezes_chamada: vezes });
  // ao abrir a TV, o que já estava na tela não é anunciado de novo
  assert.deepEqual(anunciadas.perdidas([chamada(1, '2026-12-18 10:04:50')]), []);
  // anunciada pelo tempo real: não volta a ser anunciada pela consulta
  assert.equal(anunciadas.registrar(chamada(2, '2026-12-18 10:05:00')), true);
  assert.equal(anunciadas.registrar(chamada(2, '2026-12-18 10:05:00')), false, 'a mesma chamada só uma vez');
  agora = new Date(2026, 11, 18, 10, 8, 0);
  const lista = [chamada(5, '2026-12-18 10:07:40'), chamada(4, '2026-12-18 10:07:10'), chamada(3, '2026-12-18 10:02:00'), chamada(2, '2026-12-18 10:05:00')];
  assert.deepEqual(anunciadas.perdidas(lista).map(({ id }) => id), [4, 5], 'da mais antiga para a mais nova; a de 6 min atrás não');
  assert.deepEqual(anunciadas.perdidas(lista), [], 'já anunciadas');
  // rechamada (vezes_chamada maior) perdida também é anunciada
  assert.deepEqual(anunciadas.perdidas([chamada(4, '2026-12-18 10:07:55', 2)]).map(({ id }) => id), [4]);
});

test('TV e totem: depois de uma atualização do SSC, recarregam sozinhos quando estiverem livres', async () => {
  const { VersaoDoServidor } = await import('../../web/shared/versao-do-servidor.js');
  let recarregou = 0;
  /** @type {(() => void) | null} */
  let proximaConferencia = null;
  let livre = false;
  const versao = new VersaoDoServidor({ recarregar: () => { recarregou += 1; }, aguardar: (tarefa) => { proximaConferencia = tarefa; } });
  versao.conferir('2.40.0', () => livre);
  versao.conferir('2.40.0', () => livre);
  assert.equal(recarregou, 0, 'a mesma versão: nada a fazer');
  versao.conferir('2.41.0', () => livre);
  assert.equal(recarregou, 0, 'ocupada (anunciando, paciente no totem): espera');
  livre = true;
  proximaConferencia?.();
  assert.equal(recarregou, 1);
  versao.conferir(undefined, () => true);
  assert.equal(recarregou, 1, 'servidor antigo, sem a versão: não recarrega');
});
