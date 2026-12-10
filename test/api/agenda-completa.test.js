const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { ServidorDeTeste } = require('../apoio/servidor-de-teste');

// 2099-03-02 é uma segunda-feira
const SEGUNDA = '2099-03-02';
const servidor = new ServidorDeTeste(4195);
let token = '';
/** @type {{ id: number }} */
let ana;
/** @type {{ id: number }} */
let rui;
const pedir = (metodo, caminho, corpo, comToken = token) => servidor.pedir(metodo, caminho, { token: comToken, corpo });
const consulta = (extra = {}) => ({ paciente: 'José Lima', telefone: '98 99999-0000', profissional_id: ana.id, data: SEGUNDA, hora: '09:00', ...extra });

before(async () => {
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
  ana = (await pedir('POST', '/api/profissionais', { nome: 'Dra. Ana' })).corpo;
  rui = (await pedir('POST', '/api/profissionais', { nome: 'Dr. Rui' })).corpo;
});
after(() => servidor.parar());

test('dia sem atendimento: avisa as consultas já marcadas, recusa as novas e vale todo ano quando pedido', async () => {
  const marcada = (await pedir('POST', '/api/agendamentos', consulta({ data: '2099-12-25' }))).corpo;
  const natal = await pedir('POST', '/api/dias-sem-atendimento', { data: '2098-12-25', descricao: 'Natal', todo_ano: true });
  assert.equal(natal.status, 200, JSON.stringify(natal.corpo));
  assert.deepEqual(natal.corpo.conflitos.map(({ id, profissional_nome: profissional }) => [id, profissional]), [[marcada.id, 'Dra. Ana']]);
  assert.equal((await pedir('GET', `/api/agendamentos?data=2099-12-25`)).corpo[0].status, 'agendado', 'nada é cancelado sozinho');
  const recusada = await pedir('POST', '/api/agendamentos', consulta({ data: '2099-12-25', hora: '10:00' }));
  assert.equal(recusada.status, 409);
  assert.match(recusada.corpo.erro, /Não há atendimento em 25\/12\/2099 \(Natal\)/);
  assert.equal((await pedir('POST', '/api/dias-sem-atendimento', { data: '2099-12-25', descricao: 'De novo' })).status, 400, 'já cadastrado');
  const noPeriodo = (await pedir('GET', '/api/dias-sem-atendimento/periodo?de=2099-12-01&ate=2100-01-31')).corpo;
  assert.deepEqual(noPeriodo, [{ data: '2099-12-25', descricao: 'Natal' }]);
});

test('feriados nacionais (datas fixas): a sugestão marca os já cadastrados, e o lote pula os repetidos', async () => {
  const sugeridos = (await pedir('GET', '/api/dias-sem-atendimento/feriados-nacionais')).corpo;
  assert.equal(sugeridos.length, 9);
  assert.equal(sugeridos.find(({ descricao }) => descricao === 'Natal').ja_cadastrado, true);
  const lote = await pedir('POST', '/api/dias-sem-atendimento/lote', { dias: sugeridos });
  assert.equal(lote.status, 200, JSON.stringify(lote.corpo));
  assert.equal(lote.corpo.criados.length, sugeridos.length - 1);
  const atendente = await servidor.criarUsuarioPronto(token, { nome: 'Lia', usuario: 'lia', perfil: 'atendente' });
  assert.equal((await pedir('POST', '/api/dias-sem-atendimento', { data: '2099-05-05', descricao: 'X' }, atendente)).status, 403, 'só gerente cadastra');
  assert.equal((await pedir('GET', '/api/dias-sem-atendimento/periodo?de=2099-01-01&ate=2099-01-31', undefined, atendente)).status, 200, 'todos veem');
});

test('vários dias de uma vez (recesso) e remoção em lote, com cada dia na auditoria', async () => {
  const recesso = ['2099-07-06', '2099-07-07', '2099-07-08'].map((data) => ({ data, descricao: 'Recesso de julho' }));
  const { criados } = (await pedir('POST', '/api/dias-sem-atendimento/lote', { dias: recesso })).corpo;
  assert.equal(criados.length, 3);
  const removidos = await pedir('POST', '/api/dias-sem-atendimento/remover', { ids: criados.map(({ id }) => id) });
  assert.equal(removidos.status, 200, JSON.stringify(removidos.corpo));
  assert.equal(removidos.corpo.removidos, 3);
  assert.equal((await pedir('GET', '/api/dias-sem-atendimento/periodo?de=2099-07-01&ate=2099-07-31')).corpo.length, 0);
  assert.equal((await pedir('GET', '/api/admin/auditoria?acao=dia_sem_atendimento_removido')).corpo.itens.length, 3);
  for (const ruim of [{}, { ids: [] }, { ids: ['x'] }]) assert.equal((await pedir('POST', '/api/dias-sem-atendimento/remover', ruim)).status, 400, JSON.stringify(ruim));
  assert.equal((await pedir('POST', '/api/dias-sem-atendimento/remover', { ids: [999999] })).status, 404);
});

test('bloqueio de horário: avisa a consulta atingida, recusa as novas só daquele profissional, e fica na auditoria', async () => {
  const atingida = (await pedir('POST', '/api/agendamentos', consulta({ hora: '08:30' }))).corpo;
  const fora = (await pedir('POST', '/api/agendamentos', consulta({ hora: '11:00' }))).corpo;
  const criado = await pedir('POST', '/api/bloqueios', {
    profissional_id: ana.id, data_inicio: SEGUNDA, dia_inteiro: false, hora_inicio: '08:00', hora_fim: '10:00', motivo: 'Cirurgia',
  });
  assert.equal(criado.status, 200, JSON.stringify(criado.corpo));
  assert.deepEqual(criado.corpo.conflitos.map(({ id }) => id), [atingida.id]);
  assert.notEqual(fora.id, atingida.id);
  const recusada = await pedir('POST', '/api/agendamentos', consulta({ hora: '09:30' }));
  assert.equal(recusada.status, 409);
  assert.match(recusada.corpo.erro, /bloqueado.*Cirurgia/);
  assert.equal((await pedir('POST', '/api/agendamentos', consulta({ hora: '09:30', profissional_id: rui.id }))).status, 200, 'o outro profissional atende');
  assert.equal((await pedir('POST', '/api/agendamentos', consulta({ hora: '10:00' }))).status, 200, 'o fim do bloqueio é livre');
  const ruins = [{ hora_inicio: '10:00', hora_fim: '08:00' }, { data_fim: '2099-01-01' }, { motivo: '' }, { profissional_id: 999 }];
  for (const ruim of ruins) {
    const corpo = { profissional_id: ana.id, data_inicio: SEGUNDA, dia_inteiro: false, hora_inicio: '08:00', hora_fim: '10:00', motivo: 'X', ...ruim };
    assert.equal((await pedir('POST', '/api/bloqueios', corpo)).status, 400, JSON.stringify(ruim));
  }
  const { itens } = (await pedir('GET', '/api/admin/auditoria?acao=bloqueio_criado')).corpo;
  assert.match(itens[0].detalhe, /Dra\. Ana, 02\/03\/2099, 08:00 às 10:00 \(Cirurgia\)/);
  await pedir('DELETE', `/api/bloqueios/${criado.corpo.bloqueio.id}`);
  assert.equal((await pedir('POST', '/api/agendamentos', consulta({ hora: '09:30' }))).status, 200, 'removido, o horário volta');
  assert.equal((await pedir('GET', '/api/admin/auditoria?acao=bloqueio_removido')).corpo.itens.length, 1);
});

test('editar o telefone de uma consulta num dia que virou feriado continua possível', async () => {
  const marcada = (await pedir('GET', '/api/agendamentos?data=2099-12-25')).corpo[0];
  const editada = await pedir('PUT', `/api/agendamentos/${marcada.id}`, { ...marcada, telefone: '98 98888-1111' });
  assert.equal(editada.status, 200, JSON.stringify(editada.corpo));
  assert.equal((await pedir('PUT', `/api/agendamentos/${marcada.id}`, { ...marcada, hora: '15:00' })).status, 409, 'mudar o horário, não');
});

test('série semanal: a prévia mostra cada data; a confirmação marca só as livres, com a mesma série', async () => {
  // dia 9 de março: bloqueio de férias do Dr. Rui; dia 16: já ocupado
  await pedir('POST', '/api/bloqueios', { profissional_id: rui.id, data_inicio: '2099-03-09', motivo: 'Férias' });
  await pedir('POST', '/api/agendamentos', consulta({ profissional_id: rui.id, data: '2099-03-16', hora: '14:00', paciente: 'Outra' }));
  const pedido = consulta({ profissional_id: rui.id, hora: '14:00', repetir: 'semanal', vezes: 4 });
  const previa = await pedir('POST', '/api/agendamentos/serie/previa', pedido);
  assert.equal(previa.status, 200, JSON.stringify(previa.corpo));
  assert.deepEqual(previa.corpo.datas.map(({ data, situacao }) => [data, situacao]), [
    ['2099-03-02', 'livre'], ['2099-03-09', 'bloqueada'], ['2099-03-16', 'ocupada'], ['2099-03-23', 'livre'],
  ]);
  const serie = await pedir('POST', '/api/agendamentos/serie', pedido);
  assert.equal(serie.status, 200, JSON.stringify(serie.corpo));
  assert.deepEqual(serie.corpo.criadas.map(({ data }) => data), ['2099-03-02', '2099-03-23']);
  assert.ok(serie.corpo.criadas.every(({ serie_id: serieId }) => serieId === serie.corpo.serie_id));
  assert.equal(serie.corpo.puladas.length, 2);
  for (const ruim of [{ vezes: 1 }, { vezes: 53 }, { repetir: 'diario' }]) {
    assert.equal((await pedir('POST', '/api/agendamentos/serie/previa', { ...pedido, ...ruim })).status, 400, JSON.stringify(ruim));
  }
  const { itens } = (await pedir('GET', '/api/admin/auditoria?acao=serie_criada')).corpo;
  assert.match(itens[0].detalhe, /2 consultas \(toda semana\), a partir de 02\/03\/2099 às 14:00, Dr\. Rui/);
});

test('série: "esta e as próximas" altera e desmarca as seguintes; "só esta" mexe só nela', async () => {
  const pedido = consulta({ paciente: 'Maria Série', profissional_id: rui.id, data: '2099-04-06', hora: '16:00', repetir: 'semanal', vezes: 3 });
  const { criadas } = (await pedir('POST', '/api/agendamentos/serie', pedido)).corpo;
  const [primeira, segunda] = criadas;
  const alterada = await pedir('PUT', `/api/agendamentos/${segunda.id}`, { ...segunda, hora: '16:30', telefone: '98 97777-2222', serie: 'proximas' });
  assert.equal(alterada.status, 200, JSON.stringify(alterada.corpo));
  assert.equal(alterada.corpo.outras_alteradas, 1);
  const depois = (await pedir('GET', '/api/agendamentos?de=2099-04-01&ate=2099-04-30')).corpo.filter(({ paciente }) => paciente === 'Maria Série');
  assert.deepEqual(depois.map(({ data, hora }) => [data, hora]), [['2099-04-06', '16:00'], ['2099-04-13', '16:30'], ['2099-04-20', '16:30']]);
  await pedir('PUT', `/api/agendamentos/${primeira.id}`, { ...primeira, observacoes: 'só nesta' });
  const cancelada = await pedir('POST', `/api/agendamentos/${segunda.id}/status`, { status: 'cancelado', serie: 'proximas' });
  assert.equal(cancelada.corpo.alteradas, 2);
  const situacoes = (await pedir('GET', '/api/agendamentos?de=2099-04-01&ate=2099-04-30')).corpo.filter(({ paciente }) => paciente === 'Maria Série');
  assert.deepEqual(situacoes.map(({ status }) => status), ['agendado', 'cancelado', 'cancelado']);
});

test('lista de espera: o horário que vaga aponta quem combina, e o encaixe encerra o pedido', async () => {
  const quer = await pedir('POST', '/api/lista-de-espera', {
    paciente: 'Paula Espera', telefone: '98 96666-3333', profissional_id: ana.id, periodo: 'manha', dias_semana: [1, 3],
  });
  assert.equal(quer.status, 200, JSON.stringify(quer.corpo));
  await pedir('POST', '/api/lista-de-espera', { paciente: 'Só Tarde', periodo: 'tarde' });
  for (const ruim of [{ paciente: '' }, { paciente: 'X', periodo: 'noite' }, { paciente: 'X', dias_semana: [9] }, { paciente: 'X', profissional_id: 999 }]) {
    assert.equal((await pedir('POST', '/api/lista-de-espera', ruim)).status, 400, JSON.stringify(ruim));
  }
  const vaga = (await pedir('POST', '/api/agendamentos', consulta({ data: '2099-03-04', hora: '08:00', paciente: 'Vai Desmarcar' }))).corpo;
  const desmarcada = await pedir('POST', `/api/agendamentos/${vaga.id}/status`, { status: 'cancelado' });
  assert.deepEqual(desmarcada.corpo.horario_liberado, { profissional_id: ana.id, profissional_nome: 'Dra. Ana', data: '2099-03-04', hora: '08:00', interessados: 1 });
  const interessados = (await pedir('GET', `/api/lista-de-espera/interessados?profissional_id=${ana.id}&data=2099-03-04&hora=08:00`)).corpo;
  assert.deepEqual(interessados, [quer.corpo.id]);
  const encaixe = await pedir('POST', '/api/agendamentos', consulta({ data: '2099-03-04', hora: '08:00', paciente: 'Paula Espera', lista_de_espera_id: quer.corpo.id }));
  assert.equal(encaixe.status, 200, JSON.stringify(encaixe.corpo));
  const pedido = (await pedir('GET', '/api/lista-de-espera')).corpo.find(({ id }) => id === quer.corpo.id);
  assert.equal(pedido.situacao, 'encaixado');
  assert.equal(pedido.agendamento_id, encaixe.corpo.id);
  const outraVez = await pedir('POST', '/api/agendamentos', consulta({ data: '2099-03-04', hora: '08:30', lista_de_espera_id: quer.corpo.id }));
  assert.equal(outraVez.status, 400, 'pedido encerrado não encaixa de novo');
  const { itens } = (await pedir('GET', '/api/admin/auditoria?acao=espera_criada')).corpo;
  assert.ok(itens.every(({ detalhe }) => !/Paula|Tarde/.test(detalhe)), 'a auditoria não guarda o nome do paciente');
});
