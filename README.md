# AI-FLOW-STUDIO

Interface visual universal (via **MCP**) para acompanhar, refinar e aprovar o ciclo completo de desenvolvimento de agentes de IA (**Claude Code**, **Antigravity**, **Cursor**, **Codex**) em **qualquer projeto** — inclusive multi-repositório.

## Fluxo Completo (4 Fases)
1. **Planejamento (`Blueprint Visual`)** — Conclusão arquitetural do agente (`Entrada → 4 Pilares → N Repos`), mapa visual em 4 fases e barra de ajustes antes de iniciar.
2. **Teia Macro** — Canvas em tela cheia com fios Bézier animados, partículas de energia e crescimento ao vivo conforme cada etapa é executada.
3. **Detalhe & Código** — Trilha lateral + Mini-IDE Dracula com diffs e perguntas ancoradas em linhas de código (`arquivo:L10–L25`).
4. **Commit & Push (Multi-Repo)** — Portão humano para **N repositórios** simultâneos, inspetor de diff clicável por arquivo, mensagem de commit editável, branches editáveis (destino padrão `develop`) e abertura de PRs em lote.

---

## Instalação Rápida (Tudo-em-1: MCP + UI no mesmo processo)

O servidor MCP (`mcp/server.mjs`) já serve automaticamente a UI compilada (`dist/`) em **`http://127.0.0.1:4319`** — não é necessário rodar Vite separadamente.

```bash
git clone https://github.com/thalleshonorato/ai-flow-studio.git AI-FLOW-STUDIO
cd AI-FLOW-STUDIO
npm install
npm run build
```

### Conectar no Claude Code (em qualquer projeto)
```bash
claude mcp add ai-flow-studio -- node /caminho/absoluto/para/AI-FLOW-STUDIO/mcp/server.mjs
```
Ou adicione em `.mcp.json` na raiz do projeto alvo:
```json
{
  "mcpServers": {
    "ai-flow-studio": {
      "command": "node",
      "args": ["/caminho/absoluto/para/AI-FLOW-STUDIO/mcp/server.mjs"],
      "env": {
        "AI_FLOW_PROJECT_DIR": "."
      }
    }
  }
}
```

### Conectar no Antigravity
Adicione ao `mcp_config.json`:
```json
{
  "mcpServers": {
    "ai-flow-studio": {
      "command": "node",
      "args": ["/caminho/absoluto/para/AI-FLOW-STUDIO/mcp/server.mjs"],
      "env": {
        "AI_FLOW_PORT": "4319"
      }
    }
  }
}
```

Assim que o agente iniciar o MCP, abra **`http://127.0.0.1:4319`** no navegador — a UI detecta a conexão automaticamente e muda para **MCP Live**.

---

## Ferramentas MCP Expostas (`ai-flow-studio`)
- `flow_init_plan` — Inicializa o plano da feature (**Blueprint Visual** + **Teia Macro**).
- `flow_update_node` — Atualiza status, resumo, arquivos, diffs, testes e `reviewChecks` ao vivo.
- `flow_append_log` — Envia logs e eventos para o console e beacon superior.
- `flow_set_git_release` — Preenche o portão **Commit & Push** com N repositórios, diffs e PRs (`baseBranch: "develop"`).
- `flow_poll_human_actions` — Lê ações humanas enviadas pela UI (`plan_adjustment`, `plan_approved`, `code_question`, `chat_message`, `git_release_confirmed`).
- `flow_get_state` — Retorna o estado atual salvo em `.ai-flow/flow-state.json`.

> **Skill incluída**: copie [skills/spec-graph-sync/SKILL.md](./skills/spec-graph-sync/SKILL.md) para o seu agente saber conduzir automaticamente todas as 4 fases via MCP.

---

## Desenvolvimento Local (Modo Demo)
```bash
npm run dev
```
Sem o servidor MCP ativo, a UI funciona em **Modo Demo** com os botões **Avançar 1 passo** e **Auto**.
