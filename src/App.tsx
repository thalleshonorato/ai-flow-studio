import { useEffect, useState, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Play,
  RotateCcw,
  Sun,
  Moon,
  Sparkles,
  Code2,
  CheckCircle2,
  Pause,
  Network,
  PanelLeft,
  GitCommitHorizontal,
  Compass,
  Plug,
} from 'lucide-react';
import { initialFlowState } from './data/mockFlow';
import type { FeatureFlowState, GitRepoRelease } from './types/flow';
import { CommandRailView } from './components/views/CommandRailView';
import { MacroWebView } from './components/views/MacroWebView';
import { PlanningStudioView } from './components/views/PlanningStudioView';
import { StartActivityView } from './components/views/StartActivityView';
import { AgentConsole, type ConsoleEntry } from './components/shared/AgentConsole';
import { McpConnectModal } from './components/shared/McpConnectModal';
import type { CodeAskPayload } from './components/shared/CodeExplorerIDE';
import { useFlowBridge } from './hooks/useFlowBridge';
import { normalizeFlowState } from './utils/normalizeFlow';

type ViewMode = 'start' | 'planning' | 'macro' | 'detail';

function nowTime() {
  return new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

const initialConsoleEntries: ConsoleEntry[] = [
  {
    id: 'e1',
    timestamp: '20:14:02',
    agent: 'Coder-DB',
    kind: 'log',
    text: 'Migration 20261206_pix.sql aplicada e validada (2/2 testes OK).',
  },
  {
    id: 'e2',
    timestamp: '20:14:38',
    agent: 'Coder-API',
    kind: 'log',
    text: 'Webhook HMAC-SHA256 concluído com enfileiramento assíncrono.',
  },
  {
    id: 'e3',
    timestamp: '20:15:11',
    agent: 'Coder-Core',
    kind: 'tool',
    text: 'Editando src/pix/idempotency.service.ts → aplicando Redis SET NX com TTL 24h...',
  },
];

export default function App() {
  const [flow, setFlow] = useState<FeatureFlowState>(() => structuredClone(initialFlowState));
  const [selectedId, setSelectedId] = useState<string>('idempotency');
  const [viewMode, setViewMode] = useState<ViewMode>('start');
  const [isPlanApproved, setIsPlanApproved] = useState<boolean>(false);
  const [waitingForPlan, setWaitingForPlan] = useState<boolean>(false);
  const [isDark, setIsDark] = useState<boolean>(true);
  const [autoPlay, setAutoPlay] = useState<boolean>(false);
  const [mcpModalOpen, setMcpModalOpen] = useState<boolean>(false);
  const [consoleEntries, setConsoleEntries] = useState<ConsoleEntry[]>(initialConsoleEntries);
  const [consoleOpenSignal, setConsoleOpenSignal] = useState<number>(0);

  const handleRemoteState = useCallback((remoteFlow: FeatureFlowState) => {
    const normalized = normalizeFlowState(remoteFlow);
    setFlow(normalized);
    setWaitingForPlan(false);
    setViewMode((prev) => (prev === 'start' ? 'planning' : prev));
    const active =
      normalized.nodes.find((n) => n.status === 'in_progress') || normalized.nodes[0];
    if (active) setSelectedId(active.id);
  }, []);

  const handleRemoteConsoleEntry = useCallback((entry: ConsoleEntry) => {
    setConsoleEntries((prev) =>
      prev.some((e) => e.id === entry.id) ? prev : [...prev.slice(-199), entry]
    );
  }, []);

  const handleRemoteConsoleSnapshot = useCallback((entries: ConsoleEntry[]) => {
    setConsoleEntries(entries);
  }, []);

  const {
    mode: bridgeMode,
    bridgeUrl,
    projectDir,
    specFiles,
    sendHumanAction,
  } = useFlowBridge({
    onRemoteState: handleRemoteState,
    onRemoteConsoleEntry: handleRemoteConsoleEntry,
    onRemoteConsoleSnapshot: handleRemoteConsoleSnapshot,
  });

  const handleEnterDetail = useCallback((id: string) => {
    setSelectedId(id);
    setViewMode('detail');
  }, []);

  const latestLogText =
    [...consoleEntries].reverse().find((e) => e.kind === 'tool' || e.kind === 'log')?.text;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const isAllDone = flow.nodes.length > 0 && flow.nodes.every((n) => n.status === 'done');
  const activeNode =
    flow.nodes.find((n) => n.status === 'in_progress') ||
    flow.nodes[flow.nodes.length - 1] ||
    null;

  const handleStartPlanning = useCallback(
    async (prompt: string) => {
      if (bridgeMode === 'live') {
        setWaitingForPlan(true);
        await sendHumanAction({ type: 'start_planning', prompt, specFiles });
      } else {
        setFlow((prev) => ({ ...prev, prompt }));
        setViewMode('planning');
      }
    },
    [bridgeMode, sendHumanAction, specFiles]
  );

  const appendConsole = useCallback(
    (entry: Omit<ConsoleEntry, 'id' | 'timestamp'>) => {
      setConsoleEntries((prev) => [
        ...prev,
        {
          ...entry,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: nowTime(),
        },
      ]);
    },
    []
  );

  const resetFlow = useCallback(() => {
    setAutoPlay(false);
    setFlow(structuredClone(initialFlowState));
    setSelectedId('idempotency');
    setConsoleEntries(initialConsoleEntries);
  }, []);

  const stepForward = useCallback(() => {
    setFlow((prev) => {
      const next = structuredClone(prev);
      const activeIdx = next.nodes.findIndex((n) => n.status === 'in_progress');
      if (activeIdx === -1) return prev;

      const current = next.nodes[activeIdx];

      if (current.layer === 'review' && current.reviewChecks) {
        const runningChkIdx = current.reviewChecks.findIndex((c) => c.status === 'running');
        if (runningChkIdx !== -1) {
          const finished = current.reviewChecks[runningChkIdx];
          finished.status = 'passed';
          appendConsole({
            agent: current.agent,
            kind: 'log',
            text: `Check aprovado: ${finished.label} (${finished.metric}).`,
          });
        }
        const nextPendingChk = current.reviewChecks.find((c) => c.status === 'pending');
        if (nextPendingChk) {
          nextPendingChk.status = 'running';
          appendConsole({
            agent: current.agent,
            kind: 'tool',
            text: `Auditando ${nextPendingChk.label}...`,
          });
          return next;
        }
        current.status = 'done';
        current.duration = '14s';
        appendConsole({
          agent: current.agent,
          kind: 'agent',
          text: `Revisão Agêntica finalizada com Score ${current.reviewScore}/100. Liberando para Commit & Push.`,
        });

        const nextNode = next.nodes[activeIdx + 1];
        if (nextNode) {
          nextNode.status = 'in_progress';
          nextNode.duration = 'aguardando...';
          nextNode.tests.passed = 0;
          next.stage = 'commit_push';
          setAutoPlay(false);
          appendConsole({
            agent: nextNode.agent,
            kind: 'agent',
            text: `Pronto para entrega em ${nextNode.repoReleases?.length ?? 3} repositórios. Valide os arquivos, revise os textos de commit e clique em "Confirmar, Commitar & Abrir PRs".`,
          });
          setSelectedId(nextNode.id);
        } else {
          next.stage = 'pronto_para_pr';
        }
        return next;
      }

      if (current.layer === 'git') {
        current.status = 'done';
        current.tests.passed = current.tests.total;
        current.duration = '6s';
        if (current.repoReleases) {
          current.repoReleases = current.repoReleases.map((r) =>
            r.included ? { ...r, status: 'pushed' } : r
          );
        }
        next.stage = 'pronto_para_pr';
        appendConsole({
          agent: current.agent,
          kind: 'agent',
          text: `Commits & Push concluídos em 3 repositórios (payments-api #482, checkout-web #119, infra-contracts #74).`,
        });
        return next;
      }

      current.status = 'done';
      current.tests.passed = current.tests.total;
      if (current.duration.endsWith('...')) current.duration = '46s';

      appendConsole({
        agent: current.agent,
        kind: 'log',
        text: `Bloco "${current.title}" concluído (${current.tests.total}/${current.tests.total} testes OK).`,
      });

      const nextNode = next.nodes[activeIdx + 1];
      if (nextNode) {
        nextNode.status = 'in_progress';
        nextNode.duration = 'rodando...';
        if (nextNode.layer === 'review') {
          next.stage = 'revisao_agentica';
          if (nextNode.reviewChecks && nextNode.reviewChecks.length > 0) {
            nextNode.reviewChecks[0].status = 'running';
            appendConsole({
              agent: nextNode.agent,
              kind: 'tool',
              text: `Iniciando Revisão Agêntica → ${nextNode.reviewChecks[0].label}...`,
            });
          }
        } else {
          nextNode.tests.passed = Math.max(1, Math.floor(nextNode.tests.total / 2));
          appendConsole({
            agent: nextNode.agent,
            kind: 'tool',
            text: `Iniciando "${nextNode.title}" em ${nextNode.files[0]}...`,
          });
        }
        setSelectedId(nextNode.id);
      }

      return next;
    });
  }, [appendConsole]);

  const handleApprovePlan = useCallback(
    (adjustmentsCount: number) => {
      setIsPlanApproved(true);
      setViewMode('macro');
      void sendHumanAction({ type: 'plan_approved', adjustmentsCount });
      appendConsole({
        agent: 'Planner-AI',
        kind: 'agent',
        text: `Plano aprovado${
          adjustmentsCount > 0 ? ` com ${adjustmentsCount} ajuste(s) incorporado(s)` : ''
        }! Iniciando execução na Teia Macro.`,
      });
    },
    [appendConsole, sendHumanAction]
  );

  const handleLogFeedback = useCallback(
    (text: string, stepTitle?: string) => {
      void sendHumanAction({ type: 'plan_adjustment', text, stepTitle });
      appendConsole({
        agent: 'Você',
        kind: 'user',
        text: stepTitle ? `[Ajuste · ${stepTitle}] ${text}` : `[Ajuste no Plano] ${text}`,
      });
    },
    [appendConsole, sendHumanAction]
  );

  const handleConfirmGitRelease = useCallback(
    (updatedRepos: GitRepoRelease[]) => {
      const pushed = updatedRepos.filter((r) => r.included);
      void sendHumanAction({ type: 'git_release_confirmed', repos: updatedRepos });
      setFlow((prev) => {
        const next = structuredClone(prev);
        const gitNode = next.nodes.find((n) => n.layer === 'git');
        if (gitNode) {
          gitNode.status = 'done';
          gitNode.duration = '6s';
          gitNode.tests.passed = pushed.length;
          gitNode.tests.total = updatedRepos.length;
          gitNode.repoReleases = updatedRepos;
        }
        next.stage = 'pronto_para_pr';
        return next;
      });

      const prList = pushed
        .filter((r) => r.openPr)
        .map((r) => `${r.repoName} #${r.prNumber}`)
        .join(', ');

      appendConsole({
        agent: 'Git-Bot',
        kind: 'agent',
        text: `Entrega confirmada em ${pushed.length} repositórios! Push concluído${
          prList ? ` · PRs abertos: ${prList}` : ''
        }.`,
      });
    },
    [appendConsole, sendHumanAction]
  );

  const handleSendMessage = useCallback(
    (message: string) => {
      const targetNode = activeNode;
      void sendHumanAction({ type: 'chat_message', text: message });
      appendConsole({
        agent: 'Você',
        kind: 'user',
        text: message,
      });

      if (bridgeMode === 'live') return;

      setTimeout(() => {
        const lower = message.toLowerCase();
        const nodeTitle = targetNode?.title || 'Planejamento';
        const firstFile = targetNode?.files[0] || flow.specPath;
        const approachText = targetNode?.approach.join(' + ') || 'padrão do projeto';
        let reply = `Recebido! Ajustando "${nodeTitle}" em ${firstFile} mantendo a abordagem ${approachText}.`;

        if (lower.includes('abordagem') || lower.includes('expli')) {
          reply = `Em "${nodeTitle}", escolhi ${approachText}: ${targetNode?.summary || ''}`;
        } else if (lower.includes('teste') || lower.includes('timeout')) {
          reply = `Perfeito — adicionei cenário extra de timeout/edge-case na suíte de "${nodeTitle}" antes de seguir para o próximo bloco.`;
        } else if (lower.includes('simplicidade') || lower.includes('diff')) {
          reply = `Combinado! Vou manter o diff enxuto em ${firstFile} sem abstrações extras.`;
        }

        appendConsole({
          agent: targetNode?.agent || 'Planner-AI',
          kind: 'agent',
          text: reply,
        });
      }, 450);
    },
    [activeNode, appendConsole, bridgeMode, sendHumanAction]
  );

  const handleAskFromCode = useCallback(
    (payload: CodeAskPayload) => {
      const lineLabel =
        payload.startLine === payload.endLine
          ? `L${payload.startLine}`
          : `L${payload.startLine}–L${payload.endLine}`;
      const shortFile = payload.filePath.split('/').pop() || payload.filePath;
      const codeRef = `${payload.filePath}:${lineLabel}`;
      const promptText =
        payload.action === 'explain'
          ? `Explique este trecho (${shortFile}:${lineLabel})`
          : `Corrigir/ajustar (${shortFile}:${lineLabel}): ${payload.customInstruction}`;

      setConsoleOpenSignal((s) => s + 1);
      void sendHumanAction({
        type: 'code_question',
        codeRef,
        action: payload.action,
        text: promptText,
      });
      appendConsole({
        agent: 'Você',
        kind: 'user',
        codeRef,
        text: promptText,
      });

      if (bridgeMode === 'live') return;

      setTimeout(() => {
        const snippetPreview = payload.selectedCode.split('\n')[0]?.trim() || '';
        const response =
          payload.action === 'explain'
            ? `Esse trecho em ${shortFile} (${lineLabel}) — "${snippetPreview}" — garante atomicidade sem condição de corrida usando lock distribuído com TTL fixo; se outro request chegar em paralelo, retorna 409 ou o payload em cache.`
            : `Entendido! Aplicando ajuste em ${shortFile} (${lineLabel}) conforme "${payload.customInstruction}". Vou reexecutar os testes unitários desse módulo logo após o patch.`;

        appendConsole({
          agent: activeNode?.agent || 'Coder-AI',
          kind: 'agent',
          text: response,
        });
      }, 450);
    },
    [activeNode?.agent, appendConsole, bridgeMode, sendHumanAction]
  );

  useEffect(() => {
    if (!autoPlay) return;
    if (isAllDone) {
      setAutoPlay(false);
      return;
    }
    const timer = setInterval(stepForward, 1300);
    return () => clearInterval(timer);
  }, [autoPlay, isAllDone, stepForward]);

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 transition-colors">
      {/* Sticky Minimal Topbar */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-md">
        <div className="w-full px-4 h-14 flex items-center justify-between gap-4">
          {/* Left: Brand & Feature */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setViewMode('start')}
              className="w-8 h-8 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 flex items-center justify-center font-bold text-xs shrink-0 cursor-pointer hover:opacity-85 transition-opacity"
              title="AI-FLOW-STUDIO — Tela Inicial"
            >
              AI
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-semibold tracking-tight truncate">
                  {flow.featureId} · {flow.title}
                </h1>
                <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-[11px] font-medium shrink-0">
                  <span
                    className={`flex items-center gap-1 ${
                      flow.stage === 'codificacao' ? 'text-indigo-500' : 'text-emerald-500'
                    }`}
                  >
                    <Code2 className="w-3 h-3" />
                    Codificação
                  </span>
                  <span className="text-zinc-400">→</span>
                  <span
                    className={`flex items-center gap-1 ${
                      flow.stage === 'pronto_para_pr' || flow.stage === 'commit_push'
                        ? 'text-emerald-500'
                        : flow.stage === 'revisao_agentica'
                          ? 'text-violet-500'
                          : 'text-zinc-400'
                    }`}
                  >
                    {flow.stage === 'pronto_para_pr' || flow.stage === 'commit_push' ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : (
                      <Sparkles className="w-3 h-3" />
                    )}
                    Revisão AI
                  </span>
                  <span className="text-zinc-400">→</span>
                  <span
                    className={`flex items-center gap-1 ${
                      flow.stage === 'pronto_para_pr'
                        ? 'text-emerald-500'
                        : flow.stage === 'commit_push'
                          ? 'text-cyan-500'
                          : 'text-zinc-400'
                    }`}
                  >
                    {flow.stage === 'pronto_para_pr' ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : (
                      <GitCommitHorizontal className="w-3 h-3" />
                    )}
                    Commit & Push
                  </span>
                </div>
              </div>
              <div className="text-xs font-mono text-zinc-500 dark:text-zinc-400 truncate">
                {flow.specPath} · {flow.runtime}
              </div>
            </div>
          </div>

          {/* Center: Planning <-> Macro Web <-> Detail View Switcher */}
          <div className="flex items-center p-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900/90 shrink-0">
            <button
              onClick={() => setViewMode('planning')}
              className={`relative px-3 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === 'planning'
                  ? 'text-zinc-950 dark:text-white'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              {viewMode === 'planning' && (
                <motion.span
                  layoutId="view-mode-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg bg-white dark:bg-zinc-800 shadow-xs border border-zinc-200/80 dark:border-zinc-700/80"
                />
              )}
              <Compass className="w-3.5 h-3.5 relative z-10 text-violet-500" />
              <span className="relative z-10 hidden sm:inline">Planejamento</span>
            </button>
            <button
              onClick={() => setViewMode('macro')}
              className={`relative px-3 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === 'macro'
                  ? 'text-zinc-950 dark:text-white'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              {viewMode === 'macro' && (
                <motion.span
                  layoutId="view-mode-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg bg-white dark:bg-zinc-800 shadow-xs border border-zinc-200/80 dark:border-zinc-700/80"
                />
              )}
              <Network className="w-3.5 h-3.5 relative z-10 text-indigo-500" />
              <span className="relative z-10 hidden sm:inline">Teia Macro</span>
            </button>
            <button
              onClick={() => setViewMode('detail')}
              className={`relative px-3 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === 'detail'
                  ? 'text-zinc-950 dark:text-white'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              {viewMode === 'detail' && (
                <motion.span
                  layoutId="view-mode-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-lg bg-white dark:bg-zinc-800 shadow-xs border border-zinc-200/80 dark:border-zinc-700/80"
                />
              )}
              <PanelLeft className="w-3.5 h-3.5 relative z-10 text-emerald-500" />
              <span className="relative z-10 hidden sm:inline">Detalhe & Código</span>
            </button>
          </div>

          {/* Right: MCP Status + Simulation Controls + Theme */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setMcpModalOpen(true)}
              className={`text-xs px-2.5 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                bridgeMode === 'live'
                  ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:border-indigo-500'
              }`}
              title="Configurar conexão MCP com Claude Code, Antigravity ou outro agente"
            >
              <Plug className="w-3.5 h-3.5" />
              <span className="hidden md:inline">
                {bridgeMode === 'live' ? 'MCP Live' : 'MCP'}
              </span>
            </button>
            {isAllDone ? (
              <button
                onClick={resetFlow}
                className="text-xs px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 font-medium flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reiniciar
              </button>
            ) : (
              <>
                <button
                  onClick={stepForward}
                  className="text-xs px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-indigo-500 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 text-indigo-500" />
                  <span className="hidden sm:inline">Avançar 1 passo</span>
                </button>
                <button
                  onClick={() => setAutoPlay((v) => !v)}
                  className={`text-xs px-3 py-1.5 rounded-lg font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                    autoPlay
                      ? 'bg-indigo-500 text-white'
                      : 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 hover:opacity-90'
                  }`}
                >
                  {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>{autoPlay ? 'Pausar' : 'Auto'}</span>
                </button>
              </>
            )}

            <button
              onClick={() => setIsDark((d) => !d)}
              className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
              title="Alternar tema"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

      </header>

      {/* Main Content: Start Launchpad OR Planning Studio OR Macro Living Web OR Detailed Command Rail */}
      <AnimatePresence mode="wait">
        {viewMode === 'start' ? (
          <motion.main
            key="start-view"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="w-full"
          >
            <StartActivityView
              bridgeMode={bridgeMode}
              projectDir={projectDir}
              specFiles={specFiles}
              waitingForPlan={waitingForPlan}
              onStartPlanning={handleStartPlanning}
              onEnterDemo={() => setViewMode('planning')}
            />
          </motion.main>
        ) : viewMode === 'planning' ? (
          <motion.main
            key="planning-view"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="w-full"
          >
            <PlanningStudioView
              flow={flow}
              isApproved={isPlanApproved}
              onApprovePlan={handleApprovePlan}
              onLogFeedback={handleLogFeedback}
            />
          </motion.main>
        ) : viewMode === 'macro' ? (
          <motion.main
            key="macro-view"
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.015 }}
            transition={{ duration: 0.24, ease: 'easeOut' }}
            className="w-full"
          >
            <MacroWebView
              flow={flow}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onEnterDetail={handleEnterDetail}
              latestLogText={latestLogText}
              isDark={isDark}
            />
          </motion.main>
        ) : (
          <motion.main
            key="detail-view"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="w-full px-4 pt-3 pb-16"
          >
            <CommandRailView
              flow={flow}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onAskAgent={handleAskFromCode}
              onBackToMacro={() => setViewMode('macro')}
              onConfirmGitRelease={handleConfirmGitRelease}
            />
          </motion.main>
        )}
      </AnimatePresence>

      {/* MCP Connection & Setup Modal */}
      <McpConnectModal
        open={mcpModalOpen}
        onClose={() => setMcpModalOpen(false)}
        mode={bridgeMode}
        bridgeUrl={bridgeUrl}
        projectDir={projectDir}
      />

      {/* Docked Live Agent Console */}
      <AgentConsole
        activeAgent={activeNode?.agent || 'Planner-AI'}
        activeNodeTitle={activeNode?.title || 'Aguardando plano'}
        isReviewStage={flow.stage === 'revisao_agentica'}
        isAllDone={isAllDone}
        entries={consoleEntries}
        openSignal={consoleOpenSignal}
        onSendMessage={handleSendMessage}
      />
    </div>
  );
}
