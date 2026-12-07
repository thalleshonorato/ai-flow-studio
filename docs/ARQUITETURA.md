# Arquitetura — AI-FLOW-STUDIO (Universal MCP)

## 1. Visão Geral

O **AI-FLOW-STUDIO** é uma interface visual desacoplada de backend para acompanhar, refinar e aprovar o trabalho de agentes de engenharia em **qualquer projeto** (inclusive multi-repositório) usando **Claude Code**, **Antigravity**, **Cursor** ou **Codex** via **MCP (Model Context Protocol)**.

### Ciclo de Vida Completo na UI
1. **Planejamento (`Blueprint Visual`)**: conclusão arquitetural do agente (`Entrada → 4 Pilares → N Repos`), mapa visual em 4 fases e barra de refinamento/ajustes antes de iniciar.
2. **Teia Macro**: canvas em tela cheia com fios Bézier animados, partículas de energia e crescimento ao vivo conforme os nós mudam de estado.
3. **Detalhe & Código**: trilha lateral + Mini-IDE com syntax highlight Dracula, diffs e perguntas ancoradas em linha (`arquivo:L10–L25`).
4. **Commit & Push (Multi-Repo)**: portão humano para N repositórios com inspetor de diff clicável por arquivo, texto de commit editável, branches editáveis (destino padrão `develop`) e abertura de PRs em lote.

---

## 2. Arquitetura MCP Desacoplada

```text
  [ Claude Code ]  \
  [ Antigravity ]   ├──▶  mcp/server.mjs (stdio JSON-RPC 2.0)
  [ Cursor/Codex ] /              │
                                  ├──▶ .multica/flow-state.json (persistência local)
                                  └──▶ HTTP + SSE Bridge (http://127.0.0.1:4319)
                                            │                    ▲
                                   SSE live │                    │ POST /api/actions
                                   updates  ▼                    │ (ajustes, aprovações,
                                       AI-FLOW-STUDIO ──────┘  commit & push)
```

- **Zero dependências externas no servidor MCP**: `mcp/server.mjs` roda diretamente em Node.js 20+.
- **Dual-Mode automático na UI**: quando o servidor MCP está rodando, a UI muda automaticamente para **MCP Live**; sem o servidor, funciona em **Modo Demo** para simulação local.

---

## 3. Como conectar em qualquer projeto

### Claude Code
```bash
claude mcp add ai-flow-studio -- node /caminho/para/ai-flow-studio/mcp/server.mjs
```
Ou via `.mcp.json` na raiz do projeto:
```json
{
  "mcpServers": {
    "ai-flow-studio": {
      "command": "node",
      "args": ["/caminho/para/ai-flow-studio/mcp/server.mjs"],
      "env": {
        "MULTICA_PROJECT_DIR": "."
      }
    }
  }
}
```

### Antigravity
Adicione ao `mcp_config.json`:
```json
{
  "mcpServers": {
    "ai-flow-studio": {
      "command": "node",
      "args": ["d:/Projetos/ai-flow-studio/mcp/server.mjs"],
      "env": {
        "MULTICA_STUDIO_PORT": "4319"
      }
    }
  }
}
```

### Variáveis de Ambiente
| Variável | Padrão | Descrição |
| :--- | :--- | :--- |
| `MULTICA_STUDIO_PORT` | `4319` | Porta local do HTTP/SSE Bridge |
| `MULTICA_STUDIO_HOST` | `127.0.0.1` | Host do Bridge local |
| `MULTICA_PROJECT_DIR` | `process.cwd()` | Pasta do projeto onde `.multica/flow-state.json` é gravado |
| `VITE_MULTICA_BRIDGE_URL` | `http://127.0.0.1:4319` | URL do Bridge consumida pelo frontend |
