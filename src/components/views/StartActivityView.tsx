import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Compass,
  Copy,
  FileText,
  FolderGit2,
  Loader2,
  Play,
  Radio,
  Sparkles,
} from 'lucide-react';
import type { BridgeMode } from '../../hooks/useFlowBridge';

interface StartActivityViewProps {
  bridgeMode: BridgeMode;
  projectDir: string | null;
  specFiles: string[];
  waitingForPlan: boolean;
  onStartPlanning: (prompt: string) => void;
  onEnterDemo: () => void;
}

function buildDefaultPrompt(specFiles: string[]): string {
  const specsList =
    specFiles.length > 0
      ? specFiles.map((f) => `\`${f}\``).join(' e ')
      : '`specs/feature.md` e `specs/especificacao-tecnica.md`';

  return `Leia ${specsList}, analise a estrutura do projeto e elabore o planejamento técnico completo de desenvolvimento (separando em etapas claras, revisão agêntica e commit/push na branch develop). Publique o plano no AI-FLOW-STUDIO via MCP (flow_init_plan) e aguarde minha aprovação antes de codificar.`;
}

export function StartActivityView({
  bridgeMode,
  projectDir,
  specFiles,
  waitingForPlan,
  onStartPlanning,
  onEnterDemo,
}: StartActivityViewProps) {
  const defaultPrompt = useMemo(() => buildDefaultPrompt(specFiles), [specFiles]);
  const [customPrompt, setCustomPrompt] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const prompt = customPrompt ?? defaultPrompt;

  const projectName = projectDir
    ? projectDir.split(/[/\\]/).filter(Boolean).pop() || projectDir
    : 'Workspace Atual';

  const handleCopyPrompt = () => {
    navigator.clipboard.writeText(prompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="min-h-[calc(100vh-6.25rem)] flex items-center justify-center px-4 py-10 relative overflow-hidden">
      {/* Subtle Ambient Nebula */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute top-1/4 left-1/3 w-[520px] h-[520px] rounded-full bg-indigo-500/12 blur-[130px]" />
        <div className="absolute bottom-1/4 right-1/4 w-[420px] h-[420px] rounded-full bg-cyan-500/10 blur-[130px]" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="relative z-10 w-full max-w-[780px] rounded-3xl border border-zinc-200/90 dark:border-zinc-800/90 bg-white/90 dark:bg-zinc-950/85 backdrop-blur-2xl shadow-2xl p-6 sm:p-8 space-y-6"
      >
        {/* Top Badge & Project Context */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shadow-lg shadow-indigo-500/25">
              <Compass className="w-6 h-6" />
            </div>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-indigo-500 font-semibold">
                AI-FLOW-STUDIO · Nova Atividade
              </div>
              <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                Iniciar Planejamento de Desenvolvimento
              </h2>
            </div>
          </div>

          <div
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-mono border ${
              bridgeMode === 'live'
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <Radio
              className={`w-3.5 h-3.5 ${
                bridgeMode === 'live' ? 'text-emerald-500 animate-pulse' : 'text-zinc-400'
              }`}
            />
            <span>{bridgeMode === 'live' ? 'MCP Live' : 'Modo Local'}</span>
          </div>
        </div>

        {/* Connected Project & Auto-Detected Specs */}
        <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/80 dark:bg-zinc-900/60 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-mono text-zinc-700 dark:text-zinc-200">
              <FolderGit2 className="w-4 h-4 text-cyan-500" />
              <span className="font-semibold">{projectName}</span>
              {projectDir && (
                <span className="text-zinc-400 hidden sm:inline truncate max-w-[360px]">
                  · {projectDir}
                </span>
              )}
            </div>
            <span className="text-[11px] font-mono text-zinc-400">
              {specFiles.length > 0
                ? `${specFiles.length} spec(s) detectada(s)`
                : 'Spec-Driven Ready'}
            </span>
          </div>

          {specFiles.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {specFiles.map((file) => (
                <span
                  key={file}
                  className="inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-lg border border-indigo-500/25 bg-indigo-500/8 text-indigo-600 dark:text-indigo-300"
                >
                  <FileText className="w-3 h-3" />
                  {file}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Editable Default Prompt */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
              <span>Prompt inicial para o Agente (editável)</span>
            </label>
            <button
              type="button"
              onClick={handleCopyPrompt}
              className="text-[11px] font-mono text-indigo-500 hover:text-indigo-400 flex items-center gap-1 cursor-pointer"
            >
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copiado!' : 'Copiar prompt'}</span>
            </button>
          </div>

          <textarea
            rows={4}
            value={prompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            disabled={waitingForPlan}
            className="w-full rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 px-4 py-3 text-xs font-mono text-zinc-800 dark:text-zinc-100 leading-relaxed focus:outline-none focus:border-indigo-500 resize-none disabled:opacity-70"
          />
        </div>

        {/* Waiting State Banner (when user clicked Start in Live Mode) */}
        {waitingForPlan && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl border border-indigo-500/35 bg-indigo-500/10 p-4 space-y-2"
          >
            <div className="flex items-center gap-2.5 text-xs font-semibold text-indigo-600 dark:text-indigo-300">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>Solicitação enviada para a fila MCP · Aguardando o agente chamar flow_init_plan...</span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              No seu agente (Claude Code ou Antigravity), se ele estiver parado aguardando comando,
              basta colar o prompt acima ou dizer:{' '}
              <code className="px-1.5 py-0.5 rounded bg-zinc-200/80 dark:bg-zinc-800 text-indigo-500">
                Leia flow_poll_human_actions e inicie o planejamento
              </code>
              . Assim que o agente responder, o <strong>Blueprint Visual</strong> abrirá
              automaticamente aqui.
            </p>
          </motion.div>
        )}

        {/* Primary & Secondary Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={onEnterDemo}
            className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Explorar exemplo demonstrativo (Demo)</span>
          </button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            disabled={!prompt.trim() || waitingForPlan}
            onClick={() => onStartPlanning(prompt)}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 hover:from-indigo-400 hover:to-violet-400 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-2 shadow-lg shadow-indigo-500/25 cursor-pointer"
          >
            {waitingForPlan ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Aguardando Planner-AI...</span>
              </>
            ) : (
              <>
                <span>Iniciar Planejamento de Desenvolvimento</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </motion.button>
        </div>
      </motion.div>
    </div>
  );
}
