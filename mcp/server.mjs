#!/usr/bin/env node
/**
 * AI-FLOW-STUDIO — Universal MCP Server + Local HTTP/SSE Bridge
 *
 * Works with ANY project and ANY MCP-capable backend:
 *   - Claude Code
 *   - Google Antigravity
 *   - Cursor / Windsurf / Codex / Gemini CLI
 *
 * Architecture:
 *   Agent (stdio JSON-RPC 2.0) <--> mcp/server.mjs <--> HTTP/SSE Bridge (127.0.0.1:4319) <--> React UI
 *
 * Zero external dependencies — runs directly on Node.js 20+.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '../dist');

const PORT = Number(process.env.AI_FLOW_PORT || process.env.MULTICA_STUDIO_PORT || 4319);
const HOST = process.env.AI_FLOW_HOST || process.env.MULTICA_STUDIO_HOST || '127.0.0.1';
const PROJECT_DIR = process.env.AI_FLOW_PROJECT_DIR || process.env.MULTICA_PROJECT_DIR || process.cwd();
const RUNNER_PREF = (process.env.AI_FLOW_RUNNER || 'auto').toLowerCase(); // auto | claude | agy | off
const STATE_DIR = path.join(PROJECT_DIR, '.ai-flow');
const STATE_FILE = path.join(STATE_DIR, 'flow-state.json');
const SESSION_FILE = path.join(STATE_DIR, 'session.json');

/** True when another mcp/server.mjs instance already owns PORT; tool calls proxy to it over HTTP */
let isBridgeProxy = false;

/** @type {import('node:child_process').ChildProcess | null} */
let activeRunnerProcess = null;

/** Persisted CLI conversation session ID so every stage reuses the exact same chat (--resume) */
let cliSessionId = loadSessionIdFromDisk();

function loadSessionIdFromDisk() {
  try {
    if (fs.existsSync(SESSION_FILE)) {
      const data = JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8'));
      return typeof data.sessionId === 'string' ? data.sessionId : null;
    }
  } catch {
    // Ignore
  }
  return null;
}

function saveSessionIdToDisk(sessionId) {
  if (!sessionId) return;
  cliSessionId = sessionId;
  try {
    fs.mkdirSync(STATE_DIR, { recursive: true });
    fs.writeFileSync(
      SESSION_FILE,
      JSON.stringify({ sessionId, updatedAt: new Date().toISOString() }, null, 2),
      'utf8'
    );
  } catch {
    // Non-fatal
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

/** @type {Set<http.ServerResponse>} */
const sseClients = new Set();

/** @type {any[]} */
const humanActionInbox = [];

/** @type {any[]} */
let consoleEntries = [];

/** @type {any | null} */
let flowState = loadStateFromDisk();

/** @type {'idle' | 'planning' | 'ready'} */
let planningStatus = flowState ? 'ready' : 'idle';

/** @type {string | null} */
let activePrompt = flowState?.prompt || null;

function nowTime() {
  return new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function discoverSpecFiles() {
  const candidates = [];
  const specsDir = path.join(PROJECT_DIR, 'specs');
  try {
    if (fs.existsSync(specsDir) && fs.statSync(specsDir).isDirectory()) {
      for (const name of fs.readdirSync(specsDir)) {
        if (name.endsWith('.md')) candidates.push(`specs/${name}`);
      }
    }
  } catch {
    // Ignore read errors
  }
  return candidates;
}

function normalizeNode(raw, index) {
  const fileChanges = Array.isArray(raw.fileChanges) ? raw.fileChanges : [];
  const files = Array.isArray(raw.files)
    ? raw.files
    : fileChanges.map((f) => f.path).filter(Boolean);
  return {
    id: raw.id || `step-${index + 1}`,
    stepNumber: raw.stepNumber || String(index + 1).padStart(2, '0'),
    title: raw.title || `Etapa ${index + 1}`,
    layer: raw.layer || 'domain',
    status: raw.status || 'pending',
    dependsOn: Array.isArray(raw.dependsOn) ? raw.dependsOn : [],
    position: raw.position || { x: 100 + index * 240, y: 200 },
    approach: Array.isArray(raw.approach) ? raw.approach : [],
    summary: raw.summary || '',
    files,
    fileChanges,
    diff: raw.diff || { add: 0, del: 0 },
    tests: raw.tests || { passed: 0, total: 0 },
    language: raw.language || 'ts',
    snippet: raw.snippet || '',
    duration: raw.duration || '—',
    agent: raw.agent || 'Coder-AI',
    ...(raw.reviewChecks ? { reviewChecks: raw.reviewChecks } : {}),
    ...(raw.reviewScore !== undefined ? { reviewScore: raw.reviewScore } : {}),
    ...(raw.repoReleases ? { repoReleases: raw.repoReleases } : {}),
  };
}

function loadStateFromDisk() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      return JSON.parse(raw);
    }
  } catch {
    // Ignore corrupted state file
  }
  return null;
}

function saveStateToDisk() {
  if (!flowState) return;
  try {
    fs.mkdirSync(STATE_DIR, { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify(flowState, null, 2), 'utf8');
  } catch {
    // Non-fatal if directory is read-only
  }
}

function broadcastEvent(type, payload) {
  const frame = `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(frame);
    } catch {
      sseClients.delete(res);
    }
  }
}

function appendLog(entry) {
  const item = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowTime(),
    agent: entry.agent || 'Agent',
    kind: entry.kind || 'log',
    text: entry.text || '',
    ...(entry.codeRef ? { codeRef: entry.codeRef } : {}),
  };
  consoleEntries = [...consoleEntries.slice(-199), item];
  broadcastEvent('console', item);
  return item;
}

// ---------------------------------------------------------------------------
// 1A. Background CLI Agent Runner (spawns Claude Code / Antigravity / custom CLI)
// ---------------------------------------------------------------------------

function commandExists(cmd) {
  const checker = process.platform === 'win32' ? 'where' : 'which';
  const res = spawnSync(checker, [cmd], { stdio: 'ignore', shell: process.platform === 'win32' });
  return res.status === 0;
}

function resolveBinary(bin) {
  if (commandExists(bin)) return bin;
  if (process.platform === 'win32') {
    const home = process.env.USERPROFILE || '';
    const appData = process.env.APPDATA || '';
    const localAppData = process.env.LOCALAPPDATA || '';
    const candidates = [
      path.join(appData, 'npm', `${bin}.cmd`),
      path.join(home, '.local', 'bin', `${bin}.exe`),
      path.join(localAppData, 'Programs', 'antigravity', 'bin', `${bin}.cmd`),
    ];
    for (const c of candidates) {
      if (c && fs.existsSync(c)) return c;
    }
  }
  return null;
}

function resolveRunnerCommand(prompt) {
  if (RUNNER_PREF === 'off') return null;

  if (process.env.AI_FLOW_AGENT_CMD) {
    const raw = process.env.AI_FLOW_AGENT_CMD.replace('{{prompt}}', prompt);
    return { label: 'Custom CLI', command: raw, args: [], useShell: true };
  }

  const order =
    RUNNER_PREF === 'claude'
      ? ['claude']
      : RUNNER_PREF === 'agy'
        ? ['agy']
        : ['claude', 'agy'];

  for (const bin of order) {
    const resolved = resolveBinary(bin);
    if (resolved) {
      if (bin === 'claude') {
        const args = [];
        if (cliSessionId) {
          args.push('--resume', cliSessionId);
        } else if (flowState) {
          // Plan was started manually in terminal — attach to the most recent session in PROJECT_DIR
          args.push('--continue');
        }
        args.push(
          '-p',
          prompt,
          '--output-format',
          'stream-json',
          '--verbose',
          '--permission-mode',
          'bypassPermissions'
        );
        return {
          label: 'Claude Code',
          bin: 'claude',
          command: resolved,
          args,
          useShell: process.platform === 'win32',
        };
      }
      if (bin === 'agy') {
        return {
          label: 'Antigravity CLI',
          bin: 'agy',
          command: resolved,
          args: ['--prompt', prompt],
          useShell: process.platform === 'win32',
        };
      }
    }
  }
  return null;
}

function spawnBackgroundAgent(phaseLabel, fullPrompt, onFailureReset) {
  if (activeRunnerProcess) {
    appendLog({
      agent: 'Runner',
      kind: 'log',
      text: 'Já existe um agente em execução em background. Aguardando conclusão...',
    });
    return;
  }

  const runner = resolveRunnerCommand(fullPrompt);
  if (!runner) {
    appendLog({
      agent: 'Runner',
      kind: 'log',
      text: 'Nenhum CLI (claude / agy) encontrado no PATH. Aguardando agente conectado via chat chamar flow_poll_human_actions.',
    });
    return;
  }

  appendLog({
    agent: runner.label,
    kind: 'tool',
    text: cliSessionId
      ? `Retomando sessão ${cliSessionId.slice(0, 8)}… (${phaseLabel}) em ${PROJECT_DIR}`
      : `Iniciando nova sessão ${runner.label} (${phaseLabel}) em ${PROJECT_DIR}...`,
  });

  try {
    const child = spawn(runner.command, runner.args, {
      cwd: PROJECT_DIR,
      env: { ...process.env, AI_FLOW_PORT: String(PORT), AI_FLOW_PROJECT_DIR: PROJECT_DIR },
      shell: runner.useShell,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    activeRunnerProcess = child;

    const pipeStream = (stream, kind) => {
      if (!stream) return;
      const lineReader = readline.createInterface({ input: stream, crlfDelay: Infinity });
      lineReader.on('line', (line) => {
        const clean = line.trim();
        if (!clean) return;

        // Parse Claude stream-json events cleanly and capture session_id for --resume
        if (runner.bin === 'claude' && clean.startsWith('{')) {
          try {
            const evt = JSON.parse(clean);
            if (evt.session_id && evt.session_id !== cliSessionId) {
              saveSessionIdToDisk(evt.session_id);
            }
            if (evt.type === 'assistant' && Array.isArray(evt.message?.content)) {
              for (const block of evt.message.content) {
                if (block.type === 'text' && block.text?.trim()) {
                  const txt = block.text.trim();
                  appendLog({
                    agent: runner.label,
                    kind: 'agent',
                    text: txt.length > 260 ? `${txt.slice(0, 260)}...` : txt,
                  });
                } else if (block.type === 'tool_use' && block.name) {
                  appendLog({
                    agent: runner.label,
                    kind: 'tool',
                    text: `Executando tool: ${block.name}`,
                  });
                }
              }
            }
            return;
          } catch {
            // Fall through to plain line logging
          }
        }

        appendLog({
          agent: runner.label,
          kind,
          text: clean.length > 260 ? `${clean.slice(0, 260)}...` : clean,
        });
      });
    };

    pipeStream(child.stdout, 'log');
    pipeStream(child.stderr, 'tool');

    child.on('error', (err) => {
      activeRunnerProcess = null;
      appendLog({
        agent: runner.label,
        kind: 'log',
        text: `Erro ao iniciar ${runner.label}: ${err.message}`,
      });
      onFailureReset?.();
    });

    child.on('close', (code) => {
      activeRunnerProcess = null;
      appendLog({
        agent: runner.label,
        kind: 'log',
        text: `${runner.label} finalizado (exit code ${code ?? 0}).`,
      });
      if (code !== 0) {
        onFailureReset?.();
      }
    });
  } catch (err) {
    activeRunnerProcess = null;
    appendLog({
      agent: 'Runner',
      kind: 'log',
      text: `Falha ao spawnar agente em background: ${err instanceof Error ? err.message : String(err)}`,
    });
    onFailureReset?.();
  }
}

// ---------------------------------------------------------------------------
// 1. Local HTTP + SSE Bridge (connects the React UI to this MCP Server)
// ---------------------------------------------------------------------------

function startHttpBridge() {
  const server = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);

    if (req.method === 'GET' && url.pathname === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: true,
          projectDir: PROJECT_DIR,
          hasState: Boolean(flowState),
          runtime: flowState?.runtime || 'MCP Connected',
        })
      );
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/state') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          flow: flowState,
          consoleEntries,
          pendingActions: humanActionInbox.length,
          projectDir: PROJECT_DIR,
          specFiles: discoverSpecFiles(),
          planningStatus,
          activePrompt,
        })
      );
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      res.write(
        `event: snapshot\ndata: ${JSON.stringify({
          flow: flowState,
          consoleEntries,
          projectDir: PROJECT_DIR,
          specFiles: discoverSpecFiles(),
          planningStatus,
          activePrompt,
        })}\n\n`
      );
      sseClients.add(res);
      req.on('close', () => sseClients.delete(res));
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/mcp-tool') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        try {
          const { name, arguments: toolArgs } = JSON.parse(body || '{}');
          const result = handleToolCall(name, toolArgs || {});
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(result));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) })
          );
        }
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/actions') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        try {
          const action = JSON.parse(body || '{}');
          const record = {
            id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            receivedAt: new Date().toISOString(),
            ...action,
          };
          humanActionInbox.push(record);

          // Mirror human action into console stream for immediate UI feedback
          if (action.type === 'start_planning') {
            planningStatus = 'planning';
            activePrompt = action.prompt || '';
            broadcastEvent('planning_status', { planningStatus, activePrompt });
            appendLog({
              agent: 'Você',
              kind: 'user',
              text: `[Iniciar Planejamento] ${action.prompt || ''}`,
            });

            const agentPrompt = [
              action.prompt || 'Analise o projeto e planeje a feature.',
              '',
              'INSTRUÇÃO OBRIGATÓRIA MCP (ai-flow-studio):',
              '1. Leia os arquivos de spec do projeto (specs/feature.md, specs/especificacao-tecnica.md, etc.) e a estrutura do código.',
              '2. Chame a ferramenta MCP `flow_init_plan` do servidor `ai-flow-studio` com featureId, title, specPath, branch, runtime, prompt, requirements[], pillars[], repos[] e nodes[] (incluindo agentic-review e git-push).',
              '3. Envie logs curtos de progresso via `flow_append_log` enquanto analisa.',
              '4. Pare após publicar o plano e aguarde aprovação humana.',
            ].join('\n');

            spawnBackgroundAgent('Planejamento', agentPrompt, () => {
              if (!flowState) {
                planningStatus = 'idle';
                broadcastEvent('planning_status', { planningStatus, activePrompt });
              }
            });
          } else if (action.type === 'plan_adjustment') {
            appendLog({
              agent: 'Você',
              kind: 'user',
              text: action.stepTitle
                ? `[Ajuste · ${action.stepTitle}] ${action.text}`
                : `[Ajuste no Plano] ${action.text}`,
            });

            if (process.env.AI_FLOW_AUTO_EXEC !== '0') {
              const adjPrompt = [
                action.stepTitle
                  ? `O usuário pediu um ajuste na etapa "${action.stepTitle}": "${action.text}"`
                  : `O usuário pediu um ajuste no plano geral: "${action.text}"`,
                'Atualize o plano no AI-FLOW-STUDIO via `flow_init_plan` ou `flow_update_node` refletindo esse ajuste e confirme via `flow_append_log`. Não inicie a codificação ainda.',
              ].join('\n');
              spawnBackgroundAgent('Ajuste no Plano', adjPrompt);
            }
          } else if (action.type === 'plan_approved') {
            if (flowState) {
              flowState.stage = 'codificacao';
              saveStateToDisk();
              broadcastEvent('state', flowState);
            }
            appendLog({
              agent: 'Você',
              kind: 'user',
              text: 'Plano aprovado na UI — agente liberado para iniciar codificação.',
            });

            if (process.env.AI_FLOW_AUTO_EXEC !== '0') {
              const codePrompt = [
                'O plano foi aprovado pelo usuário no AI-FLOW-STUDIO!',
                '1. Chame `flow_get_state` e `flow_poll_human_actions` no MCP `ai-flow-studio` para ler o plano e eventuais ajustes.',
                '2. Implemente cada etapa em ordem, chamando `flow_update_node` (in_progress -> done com files, fileChanges e tests) e `flow_append_log` em tempo real.',
                '3. Execute a Revisão Agêntica atualizando `agentic-review`.',
                '4. Ao final, chame `flow_set_git_release` com os arquivos alterados, diff e mensagem de commit para a branch `develop` e aguarde confirmação humana.',
              ].join('\n');
              spawnBackgroundAgent('Codificação', codePrompt);
            }
          } else if (action.type === 'code_question' || action.type === 'chat_message') {
            appendLog({
              agent: 'Você',
              kind: 'user',
              codeRef: action.codeRef,
              text: action.text || '',
            });

            if (process.env.AI_FLOW_AUTO_EXEC !== '0') {
              const chatPrompt = [
                action.codeRef
                  ? `O usuário enviou uma solicitação ancorada em ${action.codeRef}: "${action.text}"`
                  : `Mensagem do usuário no console do AI-FLOW-STUDIO: "${action.text}"`,
                'Responda de forma objetiva e publique sua resposta via `flow_append_log` (kind: "agent"). Se envolver alteração de código, atualize o nó correspondente via `flow_update_node`.',
              ].join('\n');
              spawnBackgroundAgent('Chat / Código', chatPrompt);
            }
          } else if (action.type === 'git_release_confirmed') {
            if (flowState) {
              const gitNode = flowState.nodes?.find((n) => n.layer === 'git');
              if (gitNode) {
                gitNode.status = 'done';
                gitNode.repoReleases = action.repos || gitNode.repoReleases;
              }
              flowState.stage = 'pronto_para_pr';
              saveStateToDisk();
              broadcastEvent('state', flowState);
            }
            const includedRepos = (action.repos || []).filter((r) => r.included);
            appendLog({
              agent: 'Você',
              kind: 'user',
              text: `Commit & Push confirmado para ${includedRepos.length} repositório(s).`,
            });

            if (process.env.AI_FLOW_AUTO_EXEC !== '0' && includedRepos.length > 0) {
              const gitSummary = includedRepos
                .map(
                  (r) =>
                    `- Repo: ${r.repoName} | Branch: ${r.branch} -> ${r.baseBranch} | Abrir PR: ${r.openPr} (draft: ${r.draftPr}) | Título PR: ${r.prTitle}\n  Arquivos: ${(r.files || [])
                      .filter((f) => f.selected)
                      .map((f) => f.path)
                      .join(', ')}\n  Mensagem de commit:\n${r.commitMessage}`
                )
                .join('\n\n');
              const releasePrompt = [
                'O usuário confirmou o Commit, Push e abertura de PRs no AI-FLOW-STUDIO!',
                'Execute exatamente conforme validado abaixo e registre cada passo via `flow_append_log`:',
                gitSummary,
              ].join('\n\n');
              spawnBackgroundAgent('Commit & Push', releasePrompt);
            }
          }

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, id: record.id }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: String(err) }));
        }
      });
      return;
    }

    if (url.pathname.startsWith('/api/')) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not found' }));
      return;
    }

    // Serve built React UI (dist/) directly from this single process
    if (req.method === 'GET') {
      if (!fs.existsSync(DIST_DIR)) {
        res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          '<h1>AI-FLOW-STUDIO</h1><p>Build da UI não encontrado em <code>dist/</code>. Execute <code>npm run build</code> na pasta do AI-FLOW-STUDIO.</p>'
        );
        return;
      }

      const relPath = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
      const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.join(DIST_DIR, safePath);

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';

      try {
        const content = fs.readFileSync(filePath);
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(content);
      } catch {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('Internal server error');
      }
      return;
    }

    res.writeHead(405, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Method not allowed' }));
  });

  server.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE') {
      isBridgeProxy = true;
      process.stderr.write(
        `[ai-flow-studio-mcp] Port ${PORT} already active — running in Proxy Mode forwarding to http://${HOST}:${PORT}\n`
      );
      return;
    }
    process.stderr.write(`[ai-flow-studio-mcp] Bridge port ${PORT} notice: ${err.message}\n`);
  });

  server.listen(PORT, HOST, () => {
    process.stderr.write(
      `[ai-flow-studio-mcp] Live UI Bridge listening at http://${HOST}:${PORT} (project: ${PROJECT_DIR})\n`
    );
  });

  return server;
}

// ---------------------------------------------------------------------------
// 2. MCP Tool Definitions (Universal contract for Claude Code, Antigravity, etc.)
// ---------------------------------------------------------------------------

const TOOLS = [
  {
    name: 'flow_init_plan',
    description:
      'Initialize a new feature activity plan in AI-FLOW-STUDIO (Planejamento + Teia Macro). Call this at the start of any coding task after reading requirements/specs.',
    inputSchema: {
      type: 'object',
      required: ['featureId', 'title', 'nodes'],
      properties: {
        featureId: { type: 'string', description: 'Short ID, e.g. FEAT-142 or ISSUE-88' },
        title: { type: 'string', description: 'Concise feature title' },
        specPath: { type: 'string', description: 'Path to spec doc, e.g. specs/feature.md' },
        branch: { type: 'string', description: 'Git feature branch name' },
        runtime: {
          type: 'string',
          description: 'Backend name shown in UI, e.g. "Claude Code" or "Antigravity"',
        },
        stage: {
          type: 'string',
          enum: ['codificacao', 'revisao_agentica', 'commit_push', 'pronto_para_pr'],
        },
        nodes: {
          type: 'array',
          description: 'Ordered DAG nodes (coding steps, agentic-review, and git-push)',
          items: { type: 'object' },
        },
      },
    },
  },
  {
    name: 'flow_update_node',
    description:
      'Update the status, summary, files, diff lines, tests, or review checks of a step node in real time. The UI animates the Living Web immediately.',
    inputSchema: {
      type: 'object',
      required: ['nodeId'],
      properties: {
        nodeId: { type: 'string' },
        status: { type: 'string', enum: ['pending', 'in_progress', 'done', 'blocked'] },
        summary: { type: 'string' },
        duration: { type: 'string' },
        approach: { type: 'array', items: { type: 'string' } },
        files: { type: 'array', items: { type: 'string' } },
        fileChanges: { type: 'array', items: { type: 'object' } },
        diff: {
          type: 'object',
          properties: { add: { type: 'number' }, del: { type: 'number' } },
        },
        tests: {
          type: 'object',
          properties: { passed: { type: 'number' }, total: { type: 'number' } },
        },
        reviewChecks: { type: 'array', items: { type: 'object' } },
        reviewScore: { type: 'number' },
        stage: {
          type: 'string',
          enum: ['codificacao', 'revisao_agentica', 'commit_push', 'pronto_para_pr'],
        },
      },
    },
  },
  {
    name: 'flow_append_log',
    description:
      'Stream a live log, tool execution, or agent message to the AI-FLOW-STUDIO console and top live beacon.',
    inputSchema: {
      type: 'object',
      required: ['text'],
      properties: {
        agent: { type: 'string', description: 'Agent role name, e.g. Coder-Core, Planner-AI' },
        kind: { type: 'string', enum: ['log', 'tool', 'agent'] },
        text: { type: 'string' },
      },
    },
  },
  {
    name: 'flow_set_git_release',
    description:
      'Populate the Multi-Repo Commit & Push human approval gate with N repositories, changed files + diffs, editable commit messages, and PR settings (default baseBranch: develop).',
    inputSchema: {
      type: 'object',
      required: ['repoReleases'],
      properties: {
        nodeId: { type: 'string', description: 'Target git node id (defaults to "git-push")' },
        repoReleases: {
          type: 'array',
          description: 'List of GitRepoRelease objects for each affected repository',
          items: { type: 'object' },
        },
      },
    },
  },
  {
    name: 'flow_poll_human_actions',
    description:
      'Read and drain pending human-in-the-loop actions sent from the AI-FLOW-STUDIO UI (plan adjustments, plan approval, code questions, or multi-repo commit & push confirmation).',
    inputSchema: {
      type: 'object',
      properties: {
        peekOnly: {
          type: 'boolean',
          description: 'If true, returns pending actions without clearing the inbox',
        },
      },
    },
  },
  {
    name: 'flow_get_state',
    description: 'Return the current FeatureFlowState JSON stored in AI-FLOW-STUDIO.',
    inputSchema: { type: 'object', properties: {} },
  },
];

function handleToolCall(name, args = {}) {
  switch (name) {
    case 'flow_init_plan': {
      const normalizedNodes = Array.isArray(args.nodes)
        ? args.nodes.map((n, i) => normalizeNode(n, i))
        : [];
      flowState = {
        featureId: args.featureId || 'FEAT-001',
        title: args.title || 'Nova Atividade',
        specPath: args.specPath || discoverSpecFiles()[0] || 'specs/feature.md',
        branch: args.branch || 'feat/new-activity',
        runtime: args.runtime || 'MCP Agent',
        stage: args.stage || 'codificacao',
        prompt: args.prompt || '',
        requirements: Array.isArray(args.requirements) ? args.requirements : undefined,
        pillars: Array.isArray(args.pillars) ? args.pillars : undefined,
        repos: Array.isArray(args.repos) ? args.repos : undefined,
        nodes: normalizedNodes,
      };
      planningStatus = 'ready';
      activePrompt = flowState.prompt || activePrompt;
      saveStateToDisk();
      broadcastEvent('planning_status', { planningStatus, activePrompt });
      broadcastEvent('state', flowState);
      appendLog({
        agent: 'Planner-AI',
        kind: 'agent',
        text: `Plano inicializado para ${flowState.featureId} · ${flowState.title} (${flowState.nodes.length} etapas).`,
      });
      return {
        ok: true,
        bridgeUrl: `http://${HOST}:${PORT}`,
        nodesCount: flowState.nodes.length,
      };
    }

    case 'flow_update_node': {
      if (!flowState || !Array.isArray(flowState.nodes)) {
        return { ok: false, error: 'Flow not initialized. Call flow_init_plan first.' };
      }
      const node = flowState.nodes.find((n) => n.id === args.nodeId);
      if (!node) {
        return { ok: false, error: `Node "${args.nodeId}" not found.` };
      }

      const patchKeys = [
        'status',
        'summary',
        'duration',
        'approach',
        'files',
        'fileChanges',
        'diff',
        'tests',
        'reviewChecks',
        'reviewScore',
      ];
      for (const k of patchKeys) {
        if (args[k] !== undefined) node[k] = args[k];
      }
      if (args.stage) flowState.stage = args.stage;

      saveStateToDisk();
      broadcastEvent('state', flowState);
      return { ok: true, nodeId: node.id, status: node.status };
    }

    case 'flow_append_log': {
      const entry = appendLog({
        agent: args.agent || 'Agent',
        kind: args.kind || 'log',
        text: args.text || '',
      });
      return { ok: true, id: entry.id };
    }

    case 'flow_set_git_release': {
      if (!flowState || !Array.isArray(flowState.nodes)) {
        return { ok: false, error: 'Flow not initialized. Call flow_init_plan first.' };
      }
      const targetId = args.nodeId || 'git-push';
      const gitNode =
        flowState.nodes.find((n) => n.id === targetId) ||
        flowState.nodes.find((n) => n.layer === 'git');

      if (!gitNode) {
        return { ok: false, error: `Git release node "${targetId}" not found.` };
      }

      gitNode.repoReleases = args.repoReleases;
      gitNode.status = 'in_progress';
      gitNode.duration = 'aguardando...';
      flowState.stage = 'commit_push';
      saveStateToDisk();
      broadcastEvent('state', flowState);
      appendLog({
        agent: 'Git-Bot',
        kind: 'agent',
        text: `Portão Commit & Push pronto com ${args.repoReleases.length} repositório(s) aguardando confirmação humana.`,
      });
      return { ok: true, reposCount: args.repoReleases.length };
    }

    case 'flow_poll_human_actions': {
      const actions = args.peekOnly
        ? [...humanActionInbox]
        : humanActionInbox.splice(0, humanActionInbox.length);
      return { ok: true, count: actions.length, actions };
    }

    case 'flow_get_state': {
      return { ok: true, state: flowState, pendingActions: humanActionInbox.length };
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

// ---------------------------------------------------------------------------
// 3. Stdio JSON-RPC 2.0 MCP Server Loop
// ---------------------------------------------------------------------------

function sendJsonRpc(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

async function handleRpcMessage(msg) {
  const { id, method, params } = msg;

  // Notifications have no id and expect no response
  if (id === undefined || id === null) {
    return;
  }

  try {
    if (method === 'initialize') {
      sendJsonRpc({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: params?.protocolVersion || '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: {
            name: 'ai-flow-studio',
            version: '1.0.0',
          },
        },
      });
      return;
    }

    if (method === 'ping') {
      sendJsonRpc({ jsonrpc: '2.0', id, result: {} });
      return;
    }

    if (method === 'tools/list') {
      sendJsonRpc({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
      return;
    }

    if (method === 'tools/call') {
      let result;
      if (isBridgeProxy) {
        const resp = await fetch(`http://${HOST}:${PORT}/api/mcp-tool`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: params?.name,
            arguments: params?.arguments || {},
          }),
        });
        result = await resp.json();
      } else {
        result = handleToolCall(params?.name, params?.arguments || {});
      }
      sendJsonRpc({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        },
      });
      return;
    }

    sendJsonRpc({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    });
  } catch (err) {
    sendJsonRpc({
      jsonrpc: '2.0',
      id,
      error: { code: -32000, message: err instanceof Error ? err.message : String(err) },
    });
  }
}

// Start HTTP/SSE Bridge immediately so the UI can connect
const bridgeServer = startHttpBridge();

// Read newline-delimited JSON-RPC messages over stdin
const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    void handleRpcMessage(JSON.parse(trimmed));
  } catch (err) {
    process.stderr.write(`[ai-flow-studio-mcp] Invalid JSON-RPC line: ${err}\n`);
  }
});

// Cleanly shut down HTTP bridge when MCP host closes stdin
rl.on('close', () => {
  bridgeServer.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 300).unref();
});
