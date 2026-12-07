import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Cpu,
  Database,
  FileText,
  FlaskConical,
  FolderGit2,
  GitCommitHorizontal,
  Globe,
  Lock,
  MessageSquare,
  MessageSquarePlus,
  Plug,
  Send,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import type { FeatureFlowState, FlowNodeData, NodeLayer } from '../../types/flow';

export interface PlanFeedbackMessage {
  id: string;
  author: 'planner' | 'user';
  stepId?: string;
  stepTitle?: string;
  text: string;
  timestamp: string;
}

interface VisualPlanningV2Props {
  flow: FeatureFlowState;
  isApproved: boolean;
  messages: PlanFeedbackMessage[];
  stepNotes: Record<string, string[]>;
  isRefining: boolean;
  onSubmitFeedback: (text: string, stepId?: string | null) => void;
  onApprovePlan: () => void;
}

const layerIcon: Record<NodeLayer, typeof Database> = {
  db: Database,
  adapter: Plug,
  domain: Cpu,
  api: Globe,
  test: FlaskConical,
  review: Sparkles,
  git: GitCommitHorizontal,
};

const stepRepoMeta: Record<string, { label: string; dot: string }> = {
  schema: { label: 'payments-api', dot: 'bg-indigo-400' },
  adapter: { label: 'payments-api', dot: 'bg-indigo-400' },
  webhook: { label: 'payments-api', dot: 'bg-indigo-400' },
  idempotency: { label: 'payments-api', dot: 'bg-indigo-400' },
  endpoint: { label: 'api + web', dot: 'bg-cyan-400' },
  e2e: { label: 'api + web', dot: 'bg-cyan-400' },
  'agentic-review': { label: '3 repos', dot: 'bg-violet-400' },
  'git-push': { label: '3 repos', dot: 'bg-emerald-400' },
};

const PHASES = [
  {
    id: 'p1',
    label: '01 · Fundação',
    subtitle: 'Paralelo',
    accent: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/8',
    nodeIds: ['schema', 'adapter'],
  },
  {
    id: 'p2',
    label: '02 · Núcleo & Borda',
    subtitle: 'Paralelo',
    accent: 'text-indigo-400 border-indigo-500/30 bg-indigo-500/8',
    nodeIds: ['webhook', 'idempotency'],
  },
  {
    id: 'p3',
    label: '03 · API & Qualidade',
    subtitle: 'Sequencial',
    accent: 'text-sky-400 border-sky-500/30 bg-sky-500/8',
    nodeIds: ['endpoint', 'e2e'],
  },
  {
    id: 'p4',
    label: '04 · Portões Finais',
    subtitle: 'AI + Humano',
    accent: 'text-violet-400 border-violet-500/30 bg-violet-500/8',
    nodeIds: ['agentic-review', 'git-push'],
  },
];

const CONCLUSION_PILLARS = [
  {
    icon: Database,
    title: 'Outbox SQL',
    desc: 'Consistência transacional',
    color: 'text-emerald-400 bg-emerald-500/12 border-emerald-500/25',
  },
  {
    icon: Lock,
    title: 'Redis SET NX',
    desc: 'Idempotência 24h',
    color: 'text-indigo-400 bg-indigo-500/12 border-indigo-500/25',
  },
  {
    icon: ShieldCheck,
    title: 'HMAC-SHA256',
    desc: 'Webhook tempo constante',
    color: 'text-violet-400 bg-violet-500/12 border-violet-500/25',
  },
  {
    icon: Zap,
    title: 'Circuit Breaker',
    desc: 'Timeout 3s no gateway',
    color: 'text-cyan-400 bg-cyan-500/12 border-cyan-500/25',
  },
];

const QUICK_CHIPS = [
  {
    label: 'TTL Redis 12h',
    stepId: 'idempotency',
    text: 'Trocar o TTL do cache de idempotência no Redis de 24h para 12h.',
  },
  {
    label: 'Alerta latência p95',
    stepId: 'adapter',
    text: 'Adicionar métrica e alerta de latência p95 no gateway PIX.',
  },
  {
    label: 'Webhook duplicado E2E',
    stepId: 'e2e',
    text: 'Testar recebimento simultâneo de dois webhooks pix.paid idênticos.',
  },
];

export function VisualPlanningV2({
  flow,
  isApproved,
  messages,
  stepNotes,
  isRefining,
  onSubmitFeedback,
  onApprovePlan,
}: VisualPlanningV2Props) {
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [showThread, setShowThread] = useState(false);

  const selectedNode: FlowNodeData | null =
    flow.nodes.find((n) => n.id === selectedStepId) || null;
  const userFeedbackCount = messages.filter((m) => m.author === 'user').length;
  const latestPlannerMsg = [...messages].reverse().find((m) => m.author === 'planner');

  // Build phases dynamically so ANY project's nodes render cleanly (while preserving curated order for FEAT-142)
  const resolvedPhases = (() => {
    const knownIds = new Set(PHASES.flatMap((p) => p.nodeIds));
    const isDemoFlow = flow.nodes.length > 0 && flow.nodes.every((n) => knownIds.has(n.id));
    if (isDemoFlow) return PHASES;

    const p1 = flow.nodes.filter((n) => n.layer === 'db' || n.layer === 'adapter').map((n) => n.id);
    const p2 = flow.nodes.filter((n) => n.layer === 'domain').map((n) => n.id);
    const p3 = flow.nodes.filter((n) => n.layer === 'api' || n.layer === 'test').map((n) => n.id);
    const p4 = flow.nodes.filter((n) => n.layer === 'review' || n.layer === 'git').map((n) => n.id);

    return [
      { ...PHASES[0], nodeIds: p1 },
      { ...PHASES[1], nodeIds: p2 },
      { ...PHASES[2], nodeIds: p3 },
      { ...PHASES[3], nodeIds: p4 },
    ].filter((p) => p.nodeIds.length > 0);
  })();

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isRefining) return;
    onSubmitFeedback(input, selectedStepId);
    setInput('');
  };

  return (
    <div className="space-y-4">
      {/* 1. VISUAL ARCHITECTURE CONCLUSION DIAGRAM (Input -> Solution Core -> Multi-Repo Output) */}
      <div className="relative overflow-hidden rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/8 via-white to-cyan-500/6 dark:from-[#0f1224] dark:via-[#0b0d17] dark:to-[#0c1821] p-4">
        {/* Subtle ambient glow */}
        <div className="pointer-events-none absolute -top-20 left-1/3 w-72 h-72 rounded-full bg-indigo-500/15 blur-3xl" />

        <div className="relative z-10 flex flex-col xl:flex-row items-stretch xl:items-center gap-3">
          {/* Left: Source Spec */}
          <div className="xl:w-[215px] shrink-0 rounded-xl border border-zinc-200/90 dark:border-zinc-800 bg-white/85 dark:bg-zinc-950/75 backdrop-blur-md p-3 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-indigo-500 font-semibold">
                <FileText className="w-3.5 h-3.5" />
                Entrada
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500">
                6/6 RF
              </span>
            </div>
            <div className="mt-2">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-50">
                {flow.specPath}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Checkout PIX assíncrono tolerante a duplicidade
              </div>
            </div>
          </div>

          {/* Animated Flow Arrow */}
          <div className="hidden xl:flex items-center justify-center text-indigo-400/70 shrink-0">
            <div className="w-6 h-[2px] bg-gradient-to-r from-indigo-500/40 to-indigo-400" />
            <ArrowRight className="w-4 h-4 -ml-1" />
          </div>

          {/* Center: 4 Visual Solution Pillars (Conclusão do Agente) */}
          <div className="flex-1 rounded-xl border border-indigo-500/25 bg-white/75 dark:bg-zinc-950/65 backdrop-blur-md p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-indigo-500 font-semibold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Conclusão do Planner-AI · Arquitetura Proposta
              </span>
              <span className="text-[10px] font-mono text-zinc-400">
                4 pilares técnicos
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CONCLUSION_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div
                    key={pillar.title}
                    className={`rounded-lg border p-2.5 flex items-start gap-2 ${pillar.color}`}
                  >
                    <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-50 truncate">
                        {pillar.title}
                      </div>
                      <div className="text-[10px] text-zinc-600 dark:text-zinc-300 truncate">
                        {pillar.desc}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Animated Flow Arrow */}
          <div className="hidden xl:flex items-center justify-center text-cyan-400/70 shrink-0">
            <div className="w-6 h-[2px] bg-gradient-to-r from-indigo-400 to-cyan-400" />
            <ArrowRight className="w-4 h-4 -ml-1" />
          </div>

          {/* Right: Multi-Repo Deliverables */}
          <div className="xl:w-[225px] shrink-0 rounded-xl border border-cyan-500/30 bg-white/85 dark:bg-zinc-950/75 backdrop-blur-md p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-cyan-500 font-semibold">
                <FolderGit2 className="w-3.5 h-3.5" />
                Entrega (3 Repos)
              </span>
              <span className="text-[10px] font-mono text-zinc-400">→ develop</span>
            </div>
            <div className="space-y-1.5">
              {[
                { name: 'payments-api', meta: '9 arq · PR #482', dot: 'bg-indigo-400' },
                { name: 'checkout-web', meta: '5 arq · PR #119', dot: 'bg-cyan-400' },
                { name: 'infra-contracts', meta: '3 arq · PR #74', dot: 'bg-emerald-400' },
              ].map((r) => (
                <div
                  key={r.name}
                  className="flex items-center justify-between text-[11px] font-mono px-2 py-1 rounded-md bg-zinc-100/80 dark:bg-zinc-900/90"
                >
                  <span className="flex items-center gap-1.5 text-zinc-800 dark:text-zinc-200 truncate">
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${r.dot}`} />
                    {r.name}
                  </span>
                  <span className="text-[10px] text-zinc-400 shrink-0 ml-1">{r.meta}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 2. VISUAL PHASE PIPELINE (4 Connected Swimlane Columns) */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-[#090b12] p-4 relative overflow-hidden">
        {/* Subtle dot grid */}
        <div
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              'radial-gradient(rgba(148,163,184,0.18) 1px, transparent 1px)',
            backgroundSize: '22px 22px',
          }}
        />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 mb-3.5">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
              Mapa Visual dos Passos Planejados
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Clique em qualquer bloco para inspecionar ou registrar um ajuste antes de iniciar os agentes.
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-indigo-400" />
              payments-api
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-cyan-400" />
              api + web
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-violet-400" />
              3 repos
            </span>
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {resolvedPhases.map((phase, phaseIdx) => (
            <div key={phase.id} className="relative flex flex-col gap-2.5">
              {/* Phase Column Header */}
              <div
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center justify-between ${phase.accent}`}
              >
                <span>{phase.label}</span>
                <span className="text-[10px] font-mono opacity-80">{phase.subtitle}</span>
              </div>

              {/* Step Visual Tiles in this Phase */}
              <div className="space-y-2.5 flex-1">
                {phase.nodeIds.map((nodeId) => {
                  const node = flow.nodes.find((n) => n.id === nodeId);
                  if (!node) return null;

                  const Icon = layerIcon[node.layer];
                  const repo = stepRepoMeta[node.id] || {
                    label: 'payments-api',
                    dot: 'bg-indigo-400',
                  };
                  const notes = stepNotes[node.id] || [];
                  const isSelected = selectedStepId === node.id;
                  const isReview = node.layer === 'review';
                  const isGit = node.layer === 'git';

                  return (
                    <motion.button
                      key={node.id}
                      type="button"
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.99 }}
                      onClick={() => setSelectedStepId(isSelected ? null : node.id)}
                      className={`w-full text-left rounded-xl border p-3 transition-all cursor-pointer backdrop-blur-md relative group ${
                        isSelected
                          ? 'border-indigo-500 ring-2 ring-indigo-500/25 bg-indigo-500/10 shadow-lg shadow-indigo-500/10'
                          : isReview
                            ? 'border-violet-500/30 bg-violet-500/6 hover:border-violet-400/70'
                            : isGit
                              ? 'border-cyan-500/30 bg-cyan-500/6 hover:border-cyan-400/70'
                              : 'border-zinc-200 dark:border-zinc-800/90 bg-white/90 dark:bg-zinc-900/85 hover:border-indigo-500/50'
                      }`}
                    >
                      {/* Top Row */}
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <div
                            className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                              isReview
                                ? 'bg-violet-500/20 text-violet-400'
                                : isGit
                                  ? 'bg-cyan-500/20 text-cyan-400'
                                  : 'bg-indigo-500/15 text-indigo-400'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <span className="text-[10px] font-mono text-zinc-400">
                            {node.stepNumber} · {node.agent}
                          </span>
                        </div>

                        {notes.length > 0 ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            <CheckCircle2 className="w-3 h-3" />
                            {notes.length}
                          </span>
                        ) : (
                          <span className="opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1 text-[10px] font-mono text-indigo-400">
                            <MessageSquarePlus className="w-3 h-3" />
                            Ajustar
                          </span>
                        )}
                      </div>

                      {/* Title */}
                      <div className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-50 leading-snug">
                        {node.title}
                      </div>

                      {/* Repo Footer */}
                      <div className="mt-2.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/80 flex items-center justify-between text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                        <span className="flex items-center gap-1.5">
                          <span className={`w-1.5 h-1.5 rounded-full ${repo.dot}`} />
                          {repo.label}
                        </span>
                        <span>
                          {isGit ? '3 PRs' : isReview ? 'Score AI' : `${node.fileChanges.length} arq`}
                        </span>
                      </div>

                      {/* Latest Applied Adjustment Preview */}
                      {notes.length > 0 && (
                        <div className="mt-2 text-[10px] px-2 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-300 truncate">
                          ✓ {notes[notes.length - 1]}
                        </div>
                      )}
                    </motion.button>
                  );
                })}
              </div>

              {/* Subtle connector arrow to next phase column on xl */}
              {phaseIdx < resolvedPhases.length - 1 && (
                <div className="hidden xl:flex pointer-events-none absolute -right-3 top-1/2 -translate-y-1/2 z-20 w-5 h-5 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 items-center justify-center text-zinc-400">
                  <ArrowRight className="w-3 h-3" />
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Selected Step Detail Strip (appears smoothly when user clicks a tile) */}
        <AnimatePresence>
          {selectedNode && (
            <motion.div
              key={selectedNode.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="relative z-10 mt-3.5 rounded-xl border border-indigo-500/35 bg-indigo-500/8 dark:bg-indigo-950/35 p-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-mono uppercase tracking-wider text-indigo-400 font-semibold">
                  Etapa selecionada para refinamento · {selectedNode.stepNumber} ({selectedNode.agent})
                </div>
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-50 mt-0.5">
                  {selectedNode.title}
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-0.5">
                  {selectedNode.summary}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStepId(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 cursor-pointer"
                title="Limpar seleção"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 3. BOTTOM INTERACTIVE REFINEMENT & APPROVAL BAR */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/80 backdrop-blur-xl p-3.5 space-y-3">
        {/* Latest Planner-AI Reply + Expandable Thread Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="w-6 h-6 rounded-full bg-indigo-500/15 text-indigo-500 flex items-center justify-center shrink-0">
              <Bot className="w-3.5 h-3.5" />
            </span>
            <span className="text-zinc-600 dark:text-zinc-300 truncate">
              {isRefining
                ? 'Planner-AI incorporando seu ajuste no blueprint...'
                : latestPlannerMsg?.text}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowThread((v) => !v)}
            className="text-[11px] font-mono px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-indigo-500 flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <MessageSquare className="w-3 h-3 text-indigo-400" />
            <span>
              {showThread
                ? 'Ocultar histórico'
                : `Histórico (${userFeedbackCount} ${userFeedbackCount === 1 ? 'ajuste' : 'ajustes'})`}
            </span>
          </button>
        </div>

        {/* Optional Expandable Thread */}
        <AnimatePresence>
          {showThread && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <div className="max-h-[180px] overflow-y-auto space-y-2 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200/80 dark:border-zinc-800/80">
                {messages.map((m) => (
                  <div key={m.id} className="text-xs flex items-start gap-2">
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                        m.author === 'user'
                          ? 'bg-indigo-500 text-white'
                          : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {m.author === 'user' ? 'Você' : 'Planner'}
                    </span>
                    <span className="text-zinc-700 dark:text-zinc-300 leading-relaxed">
                      {m.stepTitle && (
                        <strong className="text-indigo-400 font-mono mr-1">
                          [{m.stepTitle}]
                        </strong>
                      )}
                      {m.text}
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Refinement Input + Quick Chips + Approve CTA */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
          <form onSubmit={handleSend} className="flex-1 flex items-center gap-2">
            <div className="flex-1 relative flex items-center">
              {selectedNode && (
                <span className="absolute left-2.5 text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-400">
                  @{selectedNode.stepNumber}
                </span>
              )}
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  selectedNode
                    ? `Sugerir ajuste em "${selectedNode.title}"...`
                    : 'Solicite um ajuste no plano ou clique em um bloco acima...'
                }
                className={`w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 py-2 pr-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-indigo-500 ${
                  selectedNode ? 'pl-14' : 'pl-3'
                }`}
              />
            </div>
            <button
              type="submit"
              disabled={!input.trim() || isRefining}
              className="px-3 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 disabled:opacity-40 text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Enviar ajuste</span>
            </button>
          </form>

          {/* Quick 1-click chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={isRefining}
                onClick={() => onSubmitFeedback(chip.text, chip.stepId)}
                className="text-[11px] px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-300 hover:border-indigo-500 hover:text-indigo-400 transition-colors cursor-pointer disabled:opacity-50"
              >
                + {chip.label}
              </button>
            ))}
          </div>

          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onApprovePlan}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 hover:from-indigo-400 hover:to-violet-400 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-lg shadow-indigo-500/25 cursor-pointer shrink-0"
          >
            <span>{isApproved ? 'Abrir Teia Macro' : 'Aprovar & Iniciar Teia'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </motion.button>
        </div>
      </div>
    </div>
  );
}
