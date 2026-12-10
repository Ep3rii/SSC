/** Ícones de traço 24x24; a cor vem do texto em volta. @type {Record<string, string>} */
const DESENHOS = {
  atendimento: '<path d="M4 7h16M4 12h16M4 17h10"/>',
  agenda: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  emitir: '<path d="M4 7.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2V10a2 2 0 0 0 0 4v2.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V14a2 2 0 0 0 0-4Z"/><path d="M12 9.5v5M9.5 12h5"/>',
  senhas: '<path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>',
  relatorios: '<path d="M5 20v-6M12 20V5M19 20v-9"/>',
  locais: '<path d="M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21M3.5 21h17M14.5 12.5h.01"/>',
  tipos: '<path d="M4 6.5h16v4a2 2 0 0 0 0 3v4H4v-4a2 2 0 0 0 0-3Z"/><path d="M9 10h6M9 14h4"/>',
  tvs: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  usuarios: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0M16 4.6a3.5 3.5 0 0 1 0 6.8M21 20a6 6 0 0 0-3.5-5.5"/>',
  config: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/>',
  auditoria: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.6 7.5 9.5 4.3-.9 7.5-4.9 7.5-9.5V6Z"/><path d="m9 12 2 2 4-4"/>',
  profissionais: '<circle cx="12" cy="7.5" r="3.5"/><path d="M5 20.5a7 7 0 0 1 14 0M12 14.5v4M10 16.5h4"/>',
  guiche: '<rect x="3" y="4" width="18" height="12" rx="2.5"/><path d="M8 20h8M12 16v4"/>',
  abaixo: '<path d="m6 9 6 6 6-6"/>',
  anterior: '<path d="m15 6-6 6 6 6"/>',
  proximo: '<path d="m9 6 6 6-6 6"/>',
};

/** @param {string} nome @returns {string} SVG */
export function desenharIcone(nome) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${DESENHOS[nome]}</svg>`;
}
