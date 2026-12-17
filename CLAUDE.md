# SSC: regras de desenvolvimento

Código, comentários, commits e mensagens ao usuário em português do Brasil. Antes de concluir qualquer mudança: `npm run verificar` (ESLint, tipos e testes).

## Política de Clean Code (obrigatória)

1. **Tamanho:** arquivos de até 200–300 linhas; funções curtas, com um objetivo, legíveis sem rolagem.
2. **Responsabilidade única:** cada classe, componente ou módulo principal no seu próprio arquivo. Nunca duas classes no mesmo arquivo.
3. **Nomes únicos e buscáveis:** específicos e fáceis de achar com `grep`. Evite `data`, `helper`, `utils`, `handle`, `temp` e abreviações ambíguas.
4. **Comentários de contexto:** explique o porquê de decisões não óbvias, regras de negócio e restrições. Nunca repita o que o código diz.
5. **Tipagem explícita:** JSDoc em parâmetros, retornos e estruturas públicas, com os tipos em `server/tipos.d.ts`. Sem `any`.
6. **DRY:** extraia repetição real de comportamento ou regra. Sem abstração prematura para caso único.
7. **TDD:** escreva ou atualize o teste primeiro (falhando pelo motivo esperado), implemente o mínimo e refatore com os testes verdes.
8. **Pastas previsíveis:** por domínio (`server/senhas`, `server/agendamentos`…). Cada arquivo novo no diretório do seu papel.
9. **Injeção de dependência:** banco, relógio, logger e rede chegam pelo construtor ou por parâmetro. Só `server/aplicacao/compor-componentes.js` instancia e liga as classes.
10. **Sem aninhamento profundo:** guard clauses e retorno antecipado; no máximo 2 níveis.
11. **Erros com contexto:** valor recebido (quando seguro) e formato ou condição esperada.
12. **Formatação:** siga `eslint.config.js` e o estilo existente.
13. **Logs estruturados:** `Logger` com nome do evento e campos. Nunca registre senhas, tokens ou dados de pacientes.

## Situação

- Todo o código segue a política, e o ESLint e o `tsc` a cobram:
  - `tsconfig.json`: o servidor;
  - `tsconfig.web.json`: painel, TV, totem, certificado e `web/shared`;
  - `tsconfig.sw.json`: o service worker;
  - `tsconfig.scripts.json`: o empacotamento.
- Arquivo novo entra no `tsconfig` do seu papel.
- No painel, os tipos ficam em `web/painel/tipos-do-painel.d.ts`, cada tela em `web/painel/telas/<tela>/` e a ligação entre as partes em `web/painel/principal.js`.
- Testes: `test/api` (servidor real), `test/unidade` e `test/navegador` (painel real no Chrome instalado; outro canal com `SSC_NAVEGADOR=msedge`).
- App Android (`app-android/`, Kotlin): a mesma política (um arquivo por classe, KDoc, pastas por domínio); antes de concluir, `npm run verificar:android` (testes da JVM e lint). Só `AppDoTotem` cria e liga as peças do app.
- O `install.sh` e os scripts `.sh` usam funções com `principal`, e o ShellCheck os aprova.
- Ao mudar o empacotamento, gere os pacotes antes e depois e compare o conteúdo deles.
- Ao mudar um arquivo que a página "sem conexão" usa, inclua-o em `ARQUIVOS_ESSENCIAIS` de `web/sw.js` e troque `NOME_DO_CACHE`.
