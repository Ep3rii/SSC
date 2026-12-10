/** @param {number | undefined} ativo @returns {string} */
export const situacaoDoCadastro = (ativo) => (ativo ? 'Ativo' : '<span class="selo cancelado">Inativo</span>');

/** @param {string} acao @param {number} id @param {string} [extra] ex.: o botão Excluir ou Arquivar do inativo @returns {string} */
export const botaoEditar = (acao, id, extra = '') => `<div class="acoes"><button class="btn pequeno secundario" data-acao="${acao}" data-id="${id}">Editar</button>${extra}</div>`;

/** Caixa "Ativo": marcada em cadastro novo. @param {{ ativo?: number } | null} registro @returns {string} */
export const caixaAtivo = (registro) => `<label class="linha-check"><input type="checkbox" name="ativo" ${!registro || registro.ativo ? 'checked' : ''}> Ativo</label>`;
