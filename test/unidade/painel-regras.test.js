const assert = require('node:assert/strict');
const { test } = require('node:test');

/** @param {string} caminho a partir de web/painel @returns {Promise<any>} */
const importarDoPainel = (caminho) => import(`../../web/painel/${caminho}`);

test('datas: mesmo dia em outro mês respeita o fim do mês e o rótulo diz hoje/ontem/amanhã', async () => {
  const { mesmoDiaEm, rotuloDaData, somarDias, dentroDoLimite, diasDaGrade, paraIso } = await importarDoPainel('componentes/datas-iso.js');
  assert.equal(mesmoDiaEm('2026-01-31', 2026, 1), '2026-02-28');
  assert.equal(somarDias('2026-12-31', 1), '2027-01-01');
  const agora = new Date(2026, 11, 4, 9);
  assert.deepEqual(rotuloDaData('2026-12-04', agora), { principal: 'sex, 4 de dezembro de 2026', curto: 'sex, 04/12/2026', extra: 'hoje' });
  assert.equal(rotuloDaData('2026-12-05', agora).extra, 'amanhã');
  assert.equal(rotuloDaData('', agora).principal, 'Escolher data');
  assert.equal(dentroDoLimite({ min: '2026-01-01', max: '' }, '2025-12-31'), false);
  const grade = diasDaGrade(new Date(2026, 11, 1, 12));
  assert.equal(grade.length, 42);
  assert.equal(paraIso(grade[0]), '2026-11-29');
});

test('agenda: horários oferecidos, encaixe digitado e validação do formato', async () => {
  const { horariosDaAgenda, formatarEncaixe, ehHoraMinuto } = await importarDoPainel('telas/agenda/horarios-da-agenda.js');
  assert.deepEqual(horariosDaAgenda({ agenda_inicio: '08:00', agenda_fim: '09:30', agenda_intervalo: 30 }), ['08:00', '08:30', '09:00']);
  assert.deepEqual(horariosDaAgenda({ agenda_inicio: '08:00', agenda_fim: '08:50', agenda_intervalo: 20 }), ['08:00', '08:20', '08:40']);
  assert.equal(horariosDaAgenda({}).length, 22);
  assert.equal(formatarEncaixe('1a45x'), '14:5');
  assert.equal(formatarEncaixe('14305'), '14:30');
  assert.equal(ehHoraMinuto('24:00'), false);
});

test('atendimento: fila do consultório, senha atual, espera média e agendados', async () => {
  const { resumirAtendimento } = await importarDoPainel('telas/atendimento/resumo-do-atendimento.js');
  const consultorio = { id: 3, nome: 'Consultório 1', tipo: 'consultorio', profissional: null, ativo: 1 };
  const senha = (extra) => ({ id: 0, status: 'aguardando', consultorio_id: null, local_id: null, criada_em: '2026-12-04 10:00:00', chamada_em: null, ...extra });
  const senhas = [
    senha({ id: 1, status: 'finalizada', local_id: 3, chamada_em: '2026-12-04 10:10:00' }),
    senha({ id: 2, status: 'chamada', local_id: 3, chamada_em: '2026-12-04 10:20:00' }),
    senha({ id: 3, consultorio_id: 3 }), senha({ id: 4, consultorio_id: 9 }), senha({ id: 5 }),
  ];
  const agenda = [{ status: 'agendado', consultorio_id: 3 }, { status: 'agendado', consultorio_id: 9 }, { status: 'cancelado', consultorio_id: 3 }];
  const resumo = resumirAtendimento(consultorio, senhas, agenda);
  assert.equal(resumo.atual.id, 2);
  assert.deepEqual(resumo.aguardando.map(({ id }) => id), [3, 5]);
  assert.equal(resumo.paraOutrosConsultorios, 1);
  assert.equal(resumo.atendidos, 1);
  assert.equal(resumo.esperaMedia, 15);
  assert.equal(resumo.agendados.length, 1);
});

test('auditoria: datas invertidas se acertam e a consulta omite campos vazios', async () => {
  const { mudarFiltro, consultaDoFiltro } = await importarDoPainel('telas/auditoria/filtro-da-auditoria.js');
  const { inicioDoPeriodo } = await importarDoPainel('nucleo/periodos.js');
  const filtro = { de: '2026-12-01', ate: '2026-12-04', usuario: '', categoria: '', q: '', pagina: 3 };
  assert.deepEqual(mudarFiltro(filtro, 'de', '2026-12-10'), { ...filtro, de: '2026-12-10', ate: '2026-12-10', pagina: 1 });
  assert.equal(consultaDoFiltro({ ...filtro, usuario: '(sistema)' }), 'de=2026-12-01&ate=2026-12-04&usuario=%28sistema%29&pagina=3');
  assert.equal(inicioDoPeriodo(7, new Date(2026, 11, 4, 12)), '2026-11-28');
});


test('atalhos de período dos relatórios: hoje, últimos dias, este mês e mês passado (inclusive na virada do ano)', async () => {
  const { periodoDoAtalho } = await importarDoPainel('nucleo/periodos.js');
  const dia9 = new Date(2026, 11, 9, 15);
  assert.deepEqual(periodoDoAtalho('hoje', dia9), { de: '2026-12-09', ate: '2026-12-09' });
  assert.deepEqual(periodoDoAtalho('7', dia9), { de: '2026-12-03', ate: '2026-12-09' });
  assert.deepEqual(periodoDoAtalho('mes', dia9), { de: '2026-12-01', ate: '2026-12-09' });
  assert.deepEqual(periodoDoAtalho('mes-passado', dia9), { de: '2026-11-01', ate: '2026-11-30' });
  assert.deepEqual(periodoDoAtalho('mes-passado', new Date(2026, 0, 15)), { de: '2025-12-01', ate: '2025-12-31' });
});

test('novidades da versão: Markdown simples vira HTML seguro (títulos, listas, negrito; nada de HTML de fora)', async () => {
  const { markdownSimplesEmHtml } = await importarDoPainel('nucleo/markdown-simples.js');
  const html = markdownSimplesEmHtml('## SSC 2.14.0\n\n### Rede\n- **Novo:** item <script>alert(1)</script>\n- outro\n\nTexto `código` final.');
  assert.equal(html, '<h3>SSC 2.14.0</h3><h4>Rede</h4><ul><li><strong>Novo:</strong> item &lt;script&gt;alert(1)&lt;/script&gt;</li><li>outro</li></ul>'
    + '<p>Texto <code>código</code> final.</p>');
});

test('Termos de Licença no Atualizar agora: título, citação e link viram HTML seguro, sem link de fora', async () => {
  const { markdownSimplesEmHtml } = await importarDoPainel('nucleo/markdown-simples.js');
  const html = markdownSimplesEmHtml('# Termos de Licença\n\n> **Aviso:** leia\n\nContato: [@Ep3rii](https://github.com/Ep3rii)\n- (a) item');
  assert.equal(html, '<h3>Termos de Licença</h3><p class="citacao"><strong>Aviso:</strong> leia</p><p>Contato: @Ep3rii</p><ul><li>(a) item</li></ul>');
});

test('relatórios: atalhos Ontem e Este ano, e o atalho que corresponde ao período escolhido', async () => {
  const { periodoDoAtalho, atalhoDoPeriodo } = await importarDoPainel('nucleo/periodos.js');
  const dia9 = new Date(2026, 11, 9, 15);
  assert.deepEqual(periodoDoAtalho('ontem', dia9), { de: '2026-12-08', ate: '2026-12-08' });
  assert.deepEqual(periodoDoAtalho('ano', dia9), { de: '2026-01-01', ate: '2026-12-09' });
  assert.equal(atalhoDoPeriodo({ de: '2026-12-03', ate: '2026-12-09' }, dia9), '7');
  assert.equal(atalhoDoPeriodo({ de: '2026-12-02', ate: '2026-12-05' }, dia9), 'personalizado');
});

test('"Todo o histórico": do primeiro dia com dados até hoje, e reconhecido de volta no seletor', async () => {
  const { periodoDoSeletor, atalhoComHistorico, ATALHOS_COM_HISTORICO } = await importarDoPainel('nucleo/periodos.js');
  const dia9 = new Date(2026, 11, 9, 15);
  assert.deepEqual(ATALHOS_COM_HISTORICO.slice(-2).map(([codigo]) => codigo), ['tudo', 'personalizado']);
  assert.deepEqual(periodoDoSeletor('tudo', '2024-03-15', dia9), { de: '2024-03-15', ate: '2026-12-09' });
  assert.deepEqual(periodoDoSeletor('tudo', null, dia9), { de: '2026-12-09', ate: '2026-12-09' });
  assert.deepEqual(periodoDoSeletor('ontem', '2024-03-15', dia9), { de: '2026-12-08', ate: '2026-12-08' });
  assert.equal(atalhoComHistorico({ de: '2024-03-15', ate: '2026-12-09' }, '2024-03-15', dia9), 'tudo');
  assert.equal(atalhoComHistorico({ de: '2026-12-03', ate: '2026-12-09' }, '2024-03-15', dia9), '7');
  assert.equal(atalhoComHistorico({ de: '2024-03-15', ate: '2026-12-01' }, '2024-03-15', dia9), 'personalizado');
  // instalação nova: o histórico começa hoje, e o seletor continua mostrando "Hoje"
  assert.equal(atalhoComHistorico({ de: '2026-12-09', ate: '2026-12-09' }, '2026-12-09', dia9), 'hoje');
});

test('relatórios: comparação neutra, em palavras, contra ontem, o dia anterior ou o período anterior', async () => {
  const { textoDaComparacao, referenciaDaComparacao } = await importarDoPainel('telas/relatorios/comparacao.js');
  const ontem = referenciaDaComparacao({ de: '2026-12-10', ate: '2026-12-10' }, '2026-12-10');
  assert.deepEqual(ontem, { que: 'que ontem', de: 'de ontem', legenda: 'Comparação com o dia anterior, usando os mesmos filtros.' });
  assert.equal(referenciaDaComparacao({ de: '2026-12-05', ate: '2026-12-05' }, '2026-12-10').que, 'que o dia anterior');
  assert.deepEqual(referenciaDaComparacao({ de: '2026-12-04', ate: '2026-12-10' }, '2026-12-10'), {
    que: 'que o período anterior', de: 'do período anterior', legenda: 'Comparação com os 7 dias anteriores, usando os mesmos filtros.',
  });
  assert.equal(textoDaComparacao(12, 5, {}, ontem), '7 a mais que ontem');
  assert.equal(textoDaComparacao(1, 4, {}, ontem), '3 a menos que ontem');
  assert.equal(textoDaComparacao(5, 5, {}, ontem), 'Mesmo número de ontem');
  assert.equal(textoDaComparacao(15, 20, { formato: 'minutos', curto: 'Espera' }, ontem), 'Espera 5\u00a0min menor que ontem');
  assert.equal(textoDaComparacao(21.5, 20, { formato: 'minutos', curto: 'Atendimento' }, ontem), 'Atendimento 1\u00a0min 30\u00a0s maior que ontem');
  assert.equal(textoDaComparacao(20, 20, { formato: 'minutos', curto: 'Espera' }, ontem), 'Mesmo tempo de ontem');
  assert.equal(textoDaComparacao(12, 15, { formato: 'porcento' }, ontem), '3 pontos a menos que ontem');
  assert.equal(textoDaComparacao(5, null, {}, ontem), 'Sem dados anteriores');
  assert.equal(textoDaComparacao(null, 5, {}, ontem), 'Sem dados anteriores');
});

test('relatórios: tempos por extenso, sem separar o número da unidade numa quebra de linha', async () => {
  const { formatarTempo: comEspacoFixo } = await importarDoPainel('telas/relatorios/tempos.js');
  assert.equal(comEspacoFixo(26.5), '26\u00a0min 30\u00a0s');
  /** @param {number} minutos */
  const formatarTempo = (minutos) => comEspacoFixo(minutos).replaceAll('\u00a0', ' ');
  assert.equal(formatarTempo(58.1), '58 min 6 s');
  assert.equal(formatarTempo(12), '12 min');
  assert.equal(formatarTempo(0.75), '45 s');
  assert.equal(formatarTempo(0), '0 s');
  assert.equal(formatarTempo(65.5), '1 h 5 min');
  assert.equal(formatarTempo(120), '2 h');
});

test('relatórios: o filtro de profissional não vale com a recepção, um guichê ou um tipo de senha', async () => {
  const { motivoSemProfissional } = await importarDoPainel('telas/relatorios/regras-dos-filtros.js');
  const locais = [{ id: 1, nome: 'Guichê 1', tipo: 'guiche' }, { id: 2, nome: 'Consultório 1', tipo: 'consultorio' }];
  const filtros = { fila: '', tipo_id: '', local_id: '', usuario_id: '', profissional_id: '' };
  assert.equal(motivoSemProfissional(filtros, locais), null);
  assert.equal(motivoSemProfissional({ ...filtros, fila: 'consultorio', local_id: '2' }, locais), null);
  assert.match(motivoSemProfissional({ ...filtros, fila: 'recepcao' }, locais) ?? '', /recepção/);
  assert.match(motivoSemProfissional({ ...filtros, local_id: '1' }, locais) ?? '', /guichê/);
  assert.match(motivoSemProfissional({ ...filtros, tipo_id: '3' }, locais) ?? '', /tipo de senha/);
});

test('TVs › programação dos avisos: resumo, avisos de cada TV e tempo da rodada de hoje', async () => {
  const { resumoDaProgramacao, avisosDaTv, rodadaDeHoje, duracaoPorExtenso, textoDosDias } = await importarDoPainel('telas/tvs/regras-da-programacao.js');
  assert.equal(resumoDaProgramacao({ dias: null, horarios: null, frequencia: 1 }), 'Todos os dias, o dia todo');
  assert.equal(resumoDaProgramacao({ dias: [1, 2, 3, 4, 5], horarios: [['07:00', '12:00'], ['13:30', '17:00']], frequencia: 2 }),
    'Seg a sex, 7h–12h e 13h30–17h · 2× por rodada');
  assert.equal(textoDosDias([1, 3, 5]), 'Seg, Qua e Sex');
  const base = { ativo: 1, inicio: null, fim: null, dias: null, horarios: null, frequencia: 1, duracao: 10 };
  const avisos = [
    { ...base, id: 1, tvs: null }, { ...base, id: 2, tvs: [7], frequencia: 3, duracao: 20 }, { ...base, id: 3, tvs: [8] },
    { ...base, id: 4, tvs: null, ativo: 0 }, { ...base, id: 5, tvs: null, dias: [0] }, { ...base, id: 6, tvs: null, fim: '2026-12-01' },
  ];
  assert.deepEqual(avisosDaTv(avisos, 7).map(({ id }) => id), [1, 2, 4, 5, 6]);
  // quinta-feira, 17/12/2026: na TV 7, o 1 (10 s) e o 2 (20 s, 3×) estão no ar
  assert.deepEqual(rodadaDeHoje(avisosDaTv(avisos, 7), '2026-12-17', 4), { quantos: 2, segundos: 70 });
  assert.equal(duracaoPorExtenso(70), '1 min 10 s');
  assert.equal(duracaoPorExtenso(45), '45 s');
});
