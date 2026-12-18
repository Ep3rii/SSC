const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const painel = new PainelNoNavegador(4403);
let token = '';
/** @type {{ id: number, nome: string }} */
let profissional;

/** @param {string} iso @param {number} dias @returns {string} */
const somarDias = (iso, dias) => new Date(Date.parse(`${iso}T12:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);
/** @returns {Promise<string>} a data de hoje no navegador */
const hojeNoNavegador = () => painel.pagina.evaluate(() => new Date().toLocaleDateString('sv-SE'));
/** O campo de data vira um botão com calendário; o valor continua no campo original. @param {string} iso */
const escolherDataNaJanela = (iso) => painel.pagina.evaluate((data) => {
  const campo = /** @type {HTMLInputElement} */ (document.querySelector('#ag-data'));
  campo.value = data;
  campo.dispatchEvent(new Event('change', { bubbles: true }));
}, iso);

before(async () => {
  await painel.iniciar();
  await painel.entrarComoAdmin();
  token = await painel.servidor.entrarComoAdmin();
  profissional = (await painel.servidor.pedir('POST', '/api/profissionais', { token, corpo: { nome: 'Dra. Ana' } })).corpo;
});
after(() => painel.parar());

test('dias sem atendimento: vários dias pelo calendário, feriados fixos com um clique e remoção em lote', async () => {
  const { pagina } = painel;
  const hoje = await hojeNoNavegador();
  const [ano, mes] = hoje.split('-').map(Number);
  const proximoMes = `${mes === 12 ? ano + 1 : ano}-${String((mes % 12) + 1).padStart(2, '0')}`;
  await painel.irPara('Agenda');
  await pagina.click('[data-acao="diasSemAtendimento"]');
  await pagina.click('#modal [data-dias="mesSeguinte"]');
  // clique e Shift+clique marcam um período
  await pagina.click(`#modal .escolha-de-dias [data-dia="${proximoMes}-10"]`);
  await pagina.click(`#modal .escolha-de-dias [data-dia="${proximoMes}-12"]`, { modifiers: ['Shift'] });
  assert.equal(await pagina.locator('#modal .escolha-de-dias [data-dia][aria-pressed="true"]').count(), 3);
  await pagina.fill('#modal [name=dia_descricao]', 'Recesso da clínica');
  assert.equal(await pagina.textContent('#modal [data-dias="adicionar"]'), 'Adicionar 3 dias');
  await pagina.click('#modal [data-dias="adicionar"]');
  await pagina.waitForFunction(() => document.querySelectorAll('#modal .lista-de-dias [data-id]').length === 3);
  assert.equal(await pagina.locator(`#modal .escolha-de-dias [data-dia="${proximoMes}-11"].ja-cadastrado`).count(), 1, 'o calendário mostra os já cadastrados');
  await pagina.click('#modal [data-dias="sugerirFeriados"]');
  await pagina.waitForSelector('#modal .lista-de-feriados input[type=checkbox]');
  assert.equal(await pagina.locator('#modal .lista-de-feriados input[type=checkbox]').count(), 9);
  await pagina.click('#modal [data-dias="salvarFeriados"]');
  await pagina.waitForFunction(() => document.querySelectorAll('#modal .lista-de-dias [data-id]').length === 12);
  // um só, pelo botão da linha
  await pagina.click('#modal .lista-de-dias li:has-text("Tiradentes") [data-dias="remover"]');
  await pagina.waitForFunction(() => document.querySelectorAll('#modal .lista-de-dias [data-id]').length === 11);
  // o resto, em lote
  await pagina.check('#modal [name=selecionar_todos]');
  assert.equal(await pagina.textContent('#modal [data-dias="removerSelecionados"]'), 'Remover selecionados (11)');
  await pagina.click('#modal [data-dias="removerSelecionados"]');
  await pagina.waitForSelector('#modal .dias-cadastrados .dica:has-text("Nenhum dia cadastrado")');
  await pagina.click('#modal-ok');
  assert.deepEqual(painel.errosDaPagina, []);
});

test('marcar uma série semanal com uma data em dia sem atendimento: a prévia mostra e só as livres são marcadas', async () => {
  const { pagina, servidor } = painel;
  const primeira = somarDias(await hojeNoNavegador(), 7);
  await servidor.pedir('POST', '/api/dias-sem-atendimento', { token, corpo: { data: somarDias(primeira, 7), descricao: 'Recesso da clínica' } });
  await painel.irPara('Agenda');
  await pagina.click('[data-acao="novoAgendamento"]');
  await pagina.fill('#modal [name=paciente]', 'Marta Semanal');
  await escolherDataNaJanela(primeira);
  await pagina.locator('#ag-horarios .horario:not(:disabled)', { hasText: '09:00' }).click();
  await painel.escolher('Repetir', 'Toda semana');
  await pagina.fill('#modal [name=vezes]', '3');
  await pagina.click('#modal-ok');
  await pagina.waitForSelector('#modal .previa-da-serie li');
  assert.deepEqual(await pagina.locator('#modal .previa-da-serie li').evaluateAll((itens) => itens.map((item) => item.dataset.situacao)), [
    'livre', 'sem_atendimento', 'livre',
  ]);
  assert.match(await pagina.textContent('#modal .previa-da-serie') ?? '', /Recesso da clínica/);
  assert.equal(await pagina.textContent('#modal-ok'), 'Marcar as livres (2)');
  await pagina.click('#modal-ok');
  await painel.esperarAviso('2 consultas marcadas');
  await pagina.waitForSelector('.dia-agenda td:has-text("Marta Semanal")');
  assert.deepEqual(painel.errosDaPagina, []);
});

test('bloquear horário: a grade mostra o horário riscado, com o motivo', async () => {
  const { pagina } = painel;
  const dia = somarDias(await hojeNoNavegador(), 3);
  await painel.irPara('Agenda');
  await pagina.click('[data-acao="bloquearHorario"]');
  await pagina.evaluate((data) => {
    const campo = /** @type {HTMLInputElement} */ (document.querySelector('#modal [name=data_inicio]'));
    campo.value = data;
    campo.dispatchEvent(new Event('change', { bubbles: true }));
  }, dia);
  await pagina.uncheck('#modal [name=dia_inteiro]');
  await pagina.fill('#modal [name=hora_inicio]', '08:00');
  await pagina.fill('#modal [name=hora_fim]', '10:00');
  await pagina.fill('#modal [name=motivo]', 'Cirurgia');
  await pagina.click('#modal-ok');
  await painel.esperarAviso('Horário bloqueado');
  await pagina.click('[data-acao="novoAgendamento"]');
  await escolherDataNaJanela(dia);
  const riscado = pagina.locator('#ag-horarios .horario.bloqueado', { hasText: '08:30' });
  await riscado.waitFor();
  assert.equal(await riscado.isDisabled(), true);
  assert.match(await riscado.getAttribute('title') ?? '', /Cirurgia/);
  await pagina.click('#modal [data-acao="fecharModal"]');
  assert.deepEqual(painel.errosDaPagina, []);
});

test('a grade que não carregou diz isso e oferece "Tentar de novo", em vez de mostrar tudo livre', async () => {
  const { pagina } = painel;
  const dia = somarDias(await hojeNoNavegador(), 4);
  await painel.irPara('Agenda');
  let falhar = true;
  await pagina.route('**/api/agendamentos?data=*', (rota) => (falhar ? rota.abort('internetdisconnected') : rota.continue()));
  await pagina.click('[data-acao="novoAgendamento"]');
  await escolherDataNaJanela(dia);
  await pagina.waitForSelector('#ag-horarios .falha-da-grade');
  assert.equal(await pagina.locator('#ag-horarios .horario').count(), 0, 'nenhum horário aparece como livre');
  falhar = false;
  await pagina.click('#ag-horarios [data-grade="tentar"]');
  await pagina.locator('#ag-horarios .horario', { hasText: '09:00' }).waitFor();
  await pagina.unroute('**/api/agendamentos?data=*');
  await pagina.click('#modal [data-acao="fecharModal"]');
  // a falha de rede foi provocada: sai da lista para não contar nos testes seguintes
  const inesperados = painel.errosDaPagina.filter((erro) => !/ERR_INTERNET_DISCONNECTED/.test(erro));
  painel.errosDaPagina.splice(0, Infinity, ...inesperados);
  assert.deepEqual(inesperados, []);
});

test('desmarcar uma consulta avisa quem está na lista de espera, e "Encaixar" marca a pessoa no horário vago', async () => {
  const { pagina, servidor } = painel;
  const amanha = somarDias(await hojeNoNavegador(), 1);
  await servidor.pedir('POST', '/api/lista-de-espera', { token, corpo: { paciente: 'Paula Espera', telefone: '98 96666-3333', periodo: 'qualquer' } });
  await servidor.pedir('POST', '/api/agendamentos', { token, corpo: { paciente: 'Vai Desmarcar', profissional_id: profissional.id, data: amanha, hora: '10:00' } });
  await painel.irPara('Agenda');
  await pagina.waitForSelector('.lista-de-espera li:has-text("Paula Espera")');
  await pagina.click(`[data-acao="diaCalendario"][data-data="${amanha}"]`);
  await pagina.click('[data-acao="statusAgendamento"][data-status="cancelado"]');
  await pagina.click('#modal-ok:has-text("Desmarcar")');
  await painel.esperarAviso('Horário liberado: 1 pessoa na lista de espera para Dra. Ana');
  await pagina.click('.aviso .aviso-acao');
  await pagina.waitForSelector('.lista-de-espera li.combina:has-text("Paula Espera")');
  await pagina.click('.lista-de-espera li.combina [data-acao="encaixarEspera"]');
  assert.equal(await pagina.inputValue('#modal [name=paciente]'), 'Paula Espera');
  assert.equal(await pagina.inputValue('#ag-hora'), '10:00');
  await pagina.click('#modal-ok');
  await painel.esperarAviso('Agendado');
  await pagina.waitForSelector('.dia-agenda td:has-text("Paula Espera")');
  await pagina.waitForFunction(() => !document.querySelector('.lista-de-espera li.aguardando'));
  assert.deepEqual(painel.errosDaPagina, []);
});
