import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Copy, Plug, Radio, Terminal, X } from 'lucide-react';
import type { BridgeMode } from '../../hooks/useFlowBridge';

interface McpConnectModalProps {
  open: boolean;
  onClose: () => void;
  mode: BridgeMode;
  bridgeUrl: string;
  projectDir: string | null;
}

type BackendTab = 'claude' | 'antigravity' | 'generic';

const CLAUDE_CLI_CMD = `claude mcp add ai-flow-studio -- node /caminho/para/AI-FLOW-STUDIO/mcp/server.mjs`;

const CLAUDE_JSON = `{
  "mcpServers": {
    "ai-flow-studio": {
      "command": "node",
      "args": ["/caminho/para/AI-FLOW-STUDIO/mcp/server.mjs"],
      "env": {
        "AI_FLOW_PROJECT_DIR": "."
      }
    }
  }
}`;

const ANTIGRAVITY_JSON = `{
  "mcpServers": {
    "ai-flow-studio": {
      "command": "node",
      "args": ["/caminho/para/AI-FLOW-STUDIO/mcp/server.mjs"],
      "env": {
        "AI_FLOW_PORT": "4319"
      }
    }
  }
}`;

const MCP_TOOLS_SUMMARY = [
  { name: 'flow_init_plan', desc: 'Envia o plano inicial + etapas para o Blueprint Visual' },
  { name: 'flow_update_node', desc: 'Atualiza status, diffs e testes na Teia Macro em tempo real' },
  { name: 'flow_append_log', desc: 'Transmite logs e ações do agente no console e beacon' },
  { name: 'flow_set_git_release', desc: 'Preenche N repositórios, diffs e PRs no portão Commit & Push' },
  { name: 'flow_poll_human_actions', desc: 'Lê ajustes, aprovação do plano e confirmação de Commit/PR' },
];

export function McpConnectModal({
  open,
  onClose,
  mode,
  bridgeUrl,
  projectDir,
}: McpConnectModalProps) {
  const [tab, setTab] = useState<BackendTab>('claude');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[680px] rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center">
                  <Plug className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                    Conectar Qualquer Projeto via MCP
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Compatível com Claude Code, Antigravity, Cursor e Codex
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto">
              {/* Live Status Bar */}
              <div
                className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 text-xs ${
                  mode === 'live'
                    ? 'border-emerald-500/35 bg-emerald-500/8 text-emerald-600 dark:text-emerald-300'
                    : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Radio
                    className={`w-4 h-4 ${
                      mode === 'live' ? 'text-emerald-500 animate-pulse' : 'text-zinc-400'
                    }`}
                  />
                  <span className="font-semibold">
                    {mode === 'live'
                      ? 'MCP Bridge Conectado (Tempo Real)'
                      : 'Modo Demo · Aguardando servidor MCP local'}
                  </span>
                </div>
                <span className="font-mono text-[11px] opacity-80">
                  {projectDir ? `${bridgeUrl} · ${projectDir}` : bridgeUrl}
                </span>
              </div>

              {/* Backend Selector Tabs */}
              <div className="flex items-center gap-1.5 p-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900">
                {(
                  [
                    { id: 'claude', label: 'Claude Code' },
                    { id: 'antigravity', label: 'Antigravity' },
                    { id: 'generic', label: 'Ferramentas MCP (6)' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTab(t.id)}
                    className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      tab === t.id
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-xs'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {tab === 'claude' && (
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                        <Terminal className="w-3.5 h-3.5 text-indigo-500" />
                        1. Via CLI do Claude Code (em qualquer projeto)
                      </span>
                      <button
                        onClick={() => copyText('cli', CLAUDE_CLI_CMD)}
                        className="text-[11px] font-mono text-indigo-500 flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === 'cli' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {copiedId === 'cli' ? 'Copiado' : 'Copiar'}
                      </button>
                    </div>
                    <pre className="p-3 rounded-xl bg-zinc-950 text-zinc-100 text-[11px] font-mono overflow-x-auto border border-zinc-800">
                      {CLAUDE_CLI_CMD}
                    </pre>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        2. Ou adicione no <code className="font-mono">.mcp.json</code> do projeto
                      </span>
                      <button
                        onClick={() => copyText('claude-json', CLAUDE_JSON)}
                        className="text-[11px] font-mono text-indigo-500 flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === 'claude-json' ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        {copiedId === 'claude-json' ? 'Copiado' : 'Copiar'}
                      </button>
                    </div>
                    <pre className="p-3 rounded-xl bg-zinc-950 text-zinc-100 text-[11px] font-mono overflow-x-auto border border-zinc-800">
                      {CLAUDE_JSON}
                    </pre>
                  </div>
                </div>
              )}

              {tab === 'antigravity' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Adicione no <code className="font-mono">mcp_config.json</code> do Antigravity
                    </span>
                    <button
                      onClick={() => copyText('agy-json', ANTIGRAVITY_JSON)}
                      className="text-[11px] font-mono text-indigo-500 flex items-center gap-1 cursor-pointer"
                    >
                      {copiedId === 'agy-json' ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {copiedId === 'agy-json' ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                  <pre className="p-3 rounded-xl bg-zinc-950 text-zinc-100 text-[11px] font-mono overflow-x-auto border border-zinc-800">
                    {ANTIGRAVITY_JSON}
                  </pre>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Assim que o Antigravity ou Claude Code iniciar o servidor MCP, a UI detecta
                    automaticamente via SSE (<code className="font-mono">{bridgeUrl}</code>) e muda
                    para <strong>MCP Live</strong>.
                  </p>
                </div>
              )}

              {tab === 'generic' && (
                <div className="space-y-2">
                  {MCP_TOOLS_SUMMARY.map((t) => (
                    <div
                      key={t.name}
                      className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 flex items-center justify-between gap-3"
                    >
                      <code className="text-xs font-mono font-semibold text-indigo-500 shrink-0">
                        {t.name}
                      </code>
                      <span className="text-xs text-zinc-600 dark:text-zinc-400 text-right">
                        {t.desc}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
