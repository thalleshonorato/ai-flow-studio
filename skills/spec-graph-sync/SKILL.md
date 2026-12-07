---
name: spec-graph-sync
description: Conecta qualquer agente (Claude Code, Antigravity, Cursor, Codex) ao AI-FLOW-STUDIO via MCP para conduzir Planejamento, Teia Macro ao vivo, Revisão Agêntica e Commit & Push Multi-Repo em qualquer projeto.
---

# Skill: Spec Graph Sync (Universal MCP Flow)

## Objetivo
Permitir que **qualquer agente MCP** (Claude Code, Antigravity, Cursor, Codex) publique em tempo real no **AI-FLOW-STUDIO** todo o ciclo de desenvolvimento de qualquer projeto:
**Planejamento (Blueprint Visual) → Codificação (Teia Macro + Detalhe) → Revisão Agêntica → Commit & Push (Multi-Repo)**.

## Ferramentas MCP Disponíveis (`ai-flow-studio`)

1. `flow_init_plan` — Inicializa o plano da atividade (`featureId`, `title`, `specPath`, `branch`, `runtime`, `nodes[]`).
2. `flow_update_node` — Atualiza `status` (`pending` | `in_progress` | `done` | `blocked`), `summary`, `duration`, `files`, `fileChanges` (com diffs), `diff`, `tests`, `reviewChecks` e `reviewScore`.
3. `flow_append_log` — Envia logs/ações em tempo real para o console e beacon superior da UI.
4. `flow_set_git_release` — Popula o portão humano **Commit & Push** com N repositórios (`repoReleases[]`), arquivos + diffs, mensagens de commit e PRs (branch padrão `develop`).
5. `flow_poll_human_actions` — Consulta ações enviadas pelo usuário na UI (`plan_adjustment`, `plan_approved`, `code_question`, `chat_message`, `git_release_confirmed`).
6. `flow_get_state` — Lê o estado atual persistido em `.multica/flow-state.json`.

## Fluxo Obrigatório

### Fase 1 — Planejamento (Blueprint Visual)
- Ler a solicitação do usuário e as specs (`specs/feature.md`, etc.) + identificar todos os repositórios impactados.
- Chamar `flow_init_plan` com os nós técnicos (`db` | `adapter` | `domain` | `api` | `test`), sempre encerrando com `agentic-review` (`layer: "review"`) e `git-push` (`layer: "git"`).
- Aguardar/consultar `flow_poll_human_actions` para incorporar eventuais `plan_adjustment` e receber `plan_approved` antes de iniciar a codificação.

### Fase 2 — Codificação (Teia Macro + Mini-IDE)
- Ao iniciar cada etapa: chamar `flow_update_node(nodeId, { status: "in_progress", duration: "rodando..." })` e `flow_append_log`.
- Ao concluir cada etapa: chamar `flow_update_node` com `status: "done"`, `fileChanges[]` reais (extraídos do `git diff`), `diff: { add, del }` e `tests: { passed, total }`.
- Periodicamente verificar `flow_poll_human_actions` para responder dúvidas ancoradas em código (`code_question`) ou mensagens no console (`chat_message`).

### Fase 3 — Revisão Agêntica
- Ativar o nó `agentic-review` (`stage: "revisao_agentica"`), auditar aderência à spec, segurança, arquitetura e cobertura de testes, e publicar `reviewChecks[]` + `reviewScore` via `flow_update_node`.

### Fase 4 — Commit & Push Multi-Repo (Portão Humano)
- Chamar `flow_set_git_release` com todos os repositórios alterados (`baseBranch: "develop"`, arquivos com `lines[]` de diff, mensagem Conventional Commit sugerida e título do PR).
- Aguardar `git_release_confirmed` via `flow_poll_human_actions`, respeitando os arquivos selecionados, mensagens de commit e nomes de branch editados pelo usuário antes de executar `git commit`, `git push` e abertura dos PRs.
