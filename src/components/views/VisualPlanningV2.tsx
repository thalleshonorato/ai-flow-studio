import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Cpu,
  Database,
  FileCode2,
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
  Wrench,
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

const PILLAR_STYLES = [
  { icon: Database, color: 'text-emerald-400 bg-emerald-500/12 border-emerald-500/25' },
  { icon: Lock, color: 'text-indigo-400 bg-indigo-500/12 border-indigo-500/25' },
  { icon: ShieldCheck, color: 'text-violet-400 bg-violet-500/12 border-violet-500/25' },
  { icon: Zap, color: 'text-cyan-400 bg-cyan-500/12 border-cyan-500/25' },
];

const REPO_DOTS = ['bg-indigo-400', 'bg-cyan-400', 'bg-emerald-400', 'bg-violet-400'];

const PHASE_TEMPLATES = [
  {
    id: 'p1',
    label: '01 · Fundação & Dados',
    subtitle: 'Base',
    accent: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/8',
  },
  {
    id: 'p2',
    label: '02 · Domínio & Regras',
    subtitle: 'Core',
    accent: 'text-indigo-400 border-indigo-500/30 bg-indigo-500/8',
  },
  {
    id: 'p3',
    label: '03 · API & Testes',
    subtitle: 'Validação',
    accent: 'text-sky-400 border-sky-500/30 bg-sky-500/8',
  },
  {
    id: 'p4',
    label: '04 · Portões Finais',
    subtitle: 'AI + Humano',
    accent: 'text-violet-400 border-violet-500/30 bg-violet-500/8',
  },
];

const QUICK_CHIPS = [
  {
    label: 'Reforçar cobertura de testes',
    text: 'Garantir cobertura completa de testes unitários para casos de erro e rollback.',
  },
  {
    label: 'Manter implementação enxuta',
    text: 'Priorizar simplicidade e manter o menor número de arquivos e abstrações necessárias.',
  },
  {
    label: 'Revisar validações & erros HTTP',
    text: 'Validar todos os códigos de erro HTTP e mensagens claras nos endpoints.',
  },
];

function basename(filePath: string): string {
  return filePath.split('/').pop() || filePath;
}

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

  // Dynamic pillars from flow.pillars OR automatically derived from the coding nodes
  const pillars = useMemo(() => {
    if (flow.pillars && flow.pillars.length > 0) {
      return flow.pillars.slice(0, 4).map((p, i) => ({
        ...p,
        ...PILLAR_STYLES[i % PILLAR_STYLES.length],
      }));
    }
    const codingNodes = flow.nodes.filter((n) => n.layer !== 'review' && n.layer !== 'git');
    return codingNodes.slice(0, 4).map((n, i) => ({
      title: n.approach[0] || n.title,
      desc: n.approach.slice(1, 3).join(' · ') || n.title,
      ...PILLAR_STYLES[i % PILLAR_STYLES.length],
    }));
  }, [flow.pillars, flow.nodes]);

  // Dynamic repositories summary from flow.repos OR git-push repoReleases OR flow.branch
  const reposSummary = useMemo(() => {
    if (flow.repos && flow.repos.length > 0) {
      return flow.repos.map((r, i) => ({
        name: r.name,
        meta: r.meta || flow.branch,
        dot: REPO_DOTS[i % REPO_DOTS.length],
      }));
    }
    const gitNode = flow.nodes.find((n) => n.layer === 'git');
    if (gitNode?.repoReleases && gitNode.repoReleases.length > 0) {
      return gitNode.repoReleases.map((r, i) => ({
        name: r.repoName,
        meta: `${r.files.length} arq · PR #${r.prNumber}`,
        dot: REPO_DOTS[i % REPO_DOTS.length],
      }));
    }
    const totalFiles = new Set(flow.nodes.flatMap((n) => n.files || [])).size;
    return [
      {
        name: flow.branch || 'develop',
        meta: `${totalFiles} arq previstos`,
        dot: 'bg-cyan-400',
      },
    ];
  }, [flow.repos, flow.nodes, flow.branch]);

  // Build phases dynamically for ANY project's nodes
  const resolvedPhases = useMemo(() => {
    const p1 = flow.nodes.filter((n) => n.layer === 'db' || n.layer === 'adapter').map((n) => n.id);
    const p2 = flow.nodes.filter((n) => n.layer === 'domain').map((n) => n.id);
    const p3 = flow.nodes.filter((n) => n.layer === 'api' || n.layer === 'test').map((n) => n.id);
    const p4 = flow.nodes.filter((n) => n.layer === 'review' || n.layer === 'git').map((n) => n.id);

    return [
      { ...PHASE_TEMPLATES[0], nodeIds: p1 },
      { ...PHASE_TEMPLATES[1], nodeIds: p2 },
      { ...PHASE_TEMPLATES[2], nodeIds: p3 },
      { ...PHASE_TEMPLATES[3], nodeIds: p4 },
    ].filter((p) => p.nodeIds.length > 0);
  }, [flow.nodes]);

  const requirementsCount = flow.requirements?.length || flow.nodes.filter((n) => n.layer !== 'review' && n.layer !== 'git').length;

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isRefining) return;
    onSubmitFeedback(input, selectedStepId);
    setInput('');
  };

  return (
    <div className="space-y-4">
      {/* 1. VISUAL ARCHITECTURE CONCLUSION DIAGRAM (Input -> Solution Core -> Repo Output) */}
      <div className="relative overflow-hidden rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/8 via-white to-cyan-500/6 dark:from-[#0f1224] dark:via-[#0b0d17] dark:to-[#0c1821] p-4">
        <div className="pointer-events-none absolute -top-20 left-1/3 w-72 h-72 rounded-full bg-indigo-500/15 blur-3xl" />

        <div className="relative z-10 flex flex-col xl:flex-row items-stretch xl:items-center gap-3">
          {/* Left: Source Spec */}
          <div className="xl:w-[225px] shrink-0 rounded-xl border border-zinc-200/90 dark:border-zinc-800 bg-white/85 dark:bg-zinc-950/75 backdrop-blur-md p-3 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-indigo-500 font-semibold">
                <FileText className="w-3.5 h-3.5" />
                Entrada
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500">
                {requirementsCount} RF
              </span>
            </div>
            <div className="mt-2">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-50 truncate">
                {flow.specPath}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-2">
                {flow.title}
              </div>
            </div>
          </div>

          <div className="hidden xl:flex items-center justify-center text-indigo-400/70 shrink-0">
            <div className="w-6 h-[2px] bg-gradient-to-r from-indigo-500/40 to-indigo-400" />
            <ArrowRight className="w-4 h-4 -ml-1" />
          </div>

          {/* Center: Dynamic Solution Pillars */}
          <div className="flex-1 rounded-xl border border-indigo-500/25 bg-white/75 dark:bg-zinc-950/65 backdrop-blur-md p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-indigo-500 font-semibold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Conclusão do Planejamento · Pilares Técnicos
              </span>
              <span className="text-[10px] font-mono text-zinc-400">
                {pillars.length} pilares
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {pillars.map((pillar) => {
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

          <div className="hidden xl:flex items-center justify-center text-cyan-400/70 shrink-0">
            <div className="w-6 h-[2px] bg-gradient-to-r from-indigo-400 to-cyan-400" />
            <ArrowRight className="w-4 h-4 -ml-1" />
          </div>

          {/* Right: Dynamic Deliverables */}
          <div className="xl:w-[235px] shrink-0 rounded-xl border border-cyan-500/30 bg-white/85 dark:bg-zinc-950/75 backdrop-blur-md p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-cyan-500 font-semibold">
                <FolderGit2 className="w-3.5 h-3.5" />
                Entrega ({reposSummary.length} {reposSummary.length === 1 ? 'Repo' : 'Repos'})
              </span>
              <span className="text-[10px] font-mono text-zinc-400">→ develop</span>
            </div>
            <div className="space-y-1.5">
              {reposSummary.map((r) => (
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

      {/* 2. VISUAL PHASE PIPELINE (Rich Technical Step Cards: Summary + Techniques + Files) */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-[#090b12] p-4 relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            backgroundImage: 'radial-gradient(rgba(148,163,184,0.18) 1px, transparent 1px)',
            backgroundSize: '22px 22px',
          }}
        />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 mb-3.5">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
              Mapa Visual dos Passos Planejados ({flow.nodes.length} etapas)
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Revise o resumo técnico, técnicas e arquivos previstos em cada bloco — clique para ver caminhos completos ou solicitar ajustes.
            </p>
          </div>
          <span className="text-[11px] font-mono text-zinc-400">
            branch: {flow.branch}
          </span>
        </div>

        <div
          className={`relative z-10 grid grid-cols-1 md:grid-cols-2 ${
            resolvedPhases.length >= 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3'
          } gap-3.5`}
        >
          {resolvedPhases.map((phase, phaseIdx) => (
            <div key={phase.id} className="relative flex flex-col gap-2.5">
              <div
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center justify-between ${phase.accent}`}
              >
                <span>{phase.label}</span>
                <span className="text-[10px] font-mono opacity-80">{phase.subtitle}</span>
              </div>

              <div className="space-y-2.5 flex-1">
                {phase.nodeIds.map((nodeId) => {
                  const node = flow.nodes.find((n) => n.id === nodeId);
                  if (!node) return null;

                  const Icon = layerIcon[node.layer];
                  const notes = stepNotes[node.id] || [];
                  const isSelected = selectedStepId === node.id;
                  const isReview = node.layer === 'review';
                  const isGit = node.layer === 'git';
                  const previewFiles = node.files.slice(0, 3);
                  const extraFiles = Math.max(0, node.files.length - previewFiles.length);

                  return (
                    <motion.button
                      key={node.id}
                      type="button"
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.99 }}
                      onClick={() => setSelectedStepId(isSelected ? null : node.id)}
                      className={`w-full text-left rounded-xl border p-3.5 transition-all cursor-pointer backdrop-blur-md relative group space-y-2.5 ${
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
                      <div className="flex items-center justify-between gap-2">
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

                      {/* Title & Technical Summary */}
                      <div className="space-y-1">
                        <div className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-50 leading-snug">
                          {node.title}
                        </div>
                        {node.summary && (
                          <p className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
                            {node.summary}
                          </p>
                        )}
                      </div>

                      {/* Techniques / Approach (compact clean text line) */}
                      {node.approach.length > 0 && (
                        <div className="flex items-start gap-1.5 text-[10px] font-mono text-indigo-500 dark:text-indigo-300/90">
                          <Wrench className="w-3 h-3 shrink-0 mt-0.5 opacity-80" />
                          <span className="leading-snug">{node.approach.join(' · ')}</span>
                        </div>
                      )}

                      {/* Planned Files List */}
                      {previewFiles.length > 0 && (
                        <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800/80 space-y-1">
                          {previewFiles.map((f) => (
                            <div
                              key={f}
                              className="flex items-center gap-1.5 text-[10px] font-mono text-zinc-500 dark:text-zinc-400 truncate"
                              title={f}
                            >
                              <FileCode2 className="w-3 h-3 text-cyan-500/80 shrink-0" />
                              <span className="truncate">{basename(f)}</span>
                            </div>
                          ))}
                          {extraFiles > 0 && (
                            <div className="text-[10px] font-mono text-zinc-400 pl-4">
                              +{extraFiles} arquivo(s)
                            </div>
                          )}
                        </div>
                      )}

                      {/* Latest Applied Adjustment Preview */}
                      {notes.length > 0 && (
                        <div className="text-[10px] px-2 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-300 truncate">
                          ✓ {notes[notes.length - 1]}
                        </div>
                      )}
                    </motion.button>
                  );
                })}
              </div>

              {phaseIdx < resolvedPhases.length - 1 && (
                <div className="hidden xl:flex pointer-events-none absolute -right-3 top-1/2 -translate-y-1/2 z-20 w-5 h-5 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 items-center justify-center text-zinc-400">
                  <ArrowRight className="w-3 h-3" />
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Selected Step Expanded Detail Strip (Full file paths + summary + techniques) */}
        <AnimatePresence>
          {selectedNode && (
            <motion.div
              key={selectedNode.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="relative z-10 mt-3.5 rounded-xl border border-indigo-500/35 bg-indigo-500/8 dark:bg-indigo-950/35 p-3.5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-indigo-400 font-semibold">
                    Etapa selecionada para revisão · {selectedNode.stepNumber} ({selectedNode.agent})
                  </div>
                  <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 mt-0.5">
                    {selectedNode.title}
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1 leading-relaxed">
                    {selectedNode.summary}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedStepId(null)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  title="Fechar detalhes"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {selectedNode.files.length > 0 && (
                <div className="space-y-1 pt-2 border-t border-indigo-500/20">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                    Arquivos previstos ({selectedNode.files.length})
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                    {selectedNode.files.map((f) => (
                      <div
                        key={f}
                        className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-700 dark:text-zinc-200 bg-white/70 dark:bg-zinc-950/60 px-2.5 py-1 rounded-lg border border-zinc-200/70 dark:border-zinc-800"
                      >
                        <FileCode2 className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                        <span className="truncate">{f}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 3. BOTTOM INTERACTIVE REFINEMENT & APPROVAL BAR */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/80 backdrop-blur-xl p-3.5 space-y-3">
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

          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={isRefining}
                onClick={() => onSubmitFeedback(chip.text, selectedStepId)}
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
