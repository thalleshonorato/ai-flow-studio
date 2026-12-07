import { ArrowRight, CheckCircle2, Circle, Loader2, Sparkles } from 'lucide-react';
import type { FeatureFlowState } from '../../types/flow';
import { CodeBlock } from '../shared/CodeBlock';
import { ReviewPanel } from '../shared/ReviewPanel';

interface BentoStudioViewProps {
  flow: FeatureFlowState;
  selectedId: string;
  onSelect: (id: string) => void;
}

export function BentoStudioView({ flow, selectedId, onSelect }: BentoStudioViewProps) {
  const codingNodes = flow.nodes.filter((n) => n.layer !== 'review');
  const reviewNode = flow.nodes.find((n) => n.layer === 'review')!;
  const selectedNode = flow.nodes.find((n) => n.id === selectedId) || flow.nodes[0];

  const doneCount = codingNodes.filter((n) => n.status === 'done').length;
  const activeCount = codingNodes.filter((n) => n.status === 'in_progress').length;
  const pct = Math.round(((doneCount + activeCount * 0.5) / codingNodes.length) * 100);
  const circumference = 2 * Math.PI * 34;

  const totalTests = codingNodes.reduce((a, n) => a + n.tests.total, 0);
  const passedTests = codingNodes.reduce(
    (a, n) => a + (n.status === 'done' ? n.tests.total : n.status === 'in_progress' ? n.tests.passed : 0),
    0
  );

  return (
    <div className="space-y-4">
      {/* Top Bento Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Card 1: Radial Progress */}
        <div className="lg:col-span-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Codificação</div>
            <div className="text-3xl font-bold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
              {pct}%
            </div>
            <div className="text-xs font-mono text-zinc-500">
              {doneCount}/{codingNodes.length} blocos prontos
            </div>
          </div>
          <svg className="w-20 h-20 -rotate-90 shrink-0" viewBox="0 0 80 80">
            <circle
              cx="40"
              cy="40"
              r="34"
              fill="none"
              className="stroke-zinc-200 dark:stroke-zinc-800"
              strokeWidth="6"
            />
            <circle
              cx="40"
              cy="40"
              r="34"
              fill="none"
              className="stroke-emerald-500 transition-all duration-500"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - pct / 100)}
            />
          </svg>
        </div>

        {/* Card 2: Mini Bar Chart de Testes por Bloco */}
        <div className="lg:col-span-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Testes por Módulo
            </span>
            <span className="text-xs font-mono font-semibold text-zinc-900 dark:text-zinc-100">
              {passedTests}/{totalTests} OK
            </span>
          </div>
          <div className="grid grid-cols-6 gap-2 items-end h-20 pt-2">
            {codingNodes.map((n) => {
              const passed =
                n.status === 'done' ? n.tests.total : n.status === 'in_progress' ? n.tests.passed : 0;
              const ratio = n.tests.total > 0 ? Math.round((passed / n.tests.total) * 100) : 0;
              return (
                <button
                  key={n.id}
                  onClick={() => onSelect(n.id)}
                  className="flex flex-col items-center gap-1.5 group cursor-pointer"
                  title={`${n.title}: ${passed}/${n.tests.total}`}
                >
                  <div className="w-full h-14 rounded-md bg-zinc-100 dark:bg-zinc-800/90 flex items-end overflow-hidden p-0.5">
                    <div
                      className={`w-full rounded-sm transition-all duration-500 ${
                        n.status === 'done'
                          ? 'bg-emerald-500'
                          : n.status === 'in_progress'
                            ? 'bg-indigo-500'
                            : 'bg-zinc-300 dark:bg-zinc-700'
                      }`}
                      style={{ height: `${Math.max(ratio, 10)}%` }}
                    />
                  </div>
                  <span
                    className={`text-[11px] font-mono ${
                      selectedId === n.id
                        ? 'text-indigo-500 font-semibold'
                        : 'text-zinc-400 group-hover:text-zinc-600 dark:group-hover:text-zinc-200'
                    }`}
                  >
                    {n.stepNumber}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Card 3: Revisão Agêntica Compacta */}
        <div
          onClick={() => onSelect(reviewNode.id)}
          className={`lg:col-span-5 rounded-2xl border p-4 cursor-pointer transition-all ${
            selectedId === reviewNode.id
              ? 'border-violet-500 ring-2 ring-violet-500/20 bg-white dark:bg-zinc-900/70'
              : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 hover:border-violet-500/50'
          }`}
        >
          <ReviewPanel reviewNode={reviewNode} compact />
        </div>
      </div>

      {/* Horizontal Flow Chain (Setas limpas) */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 px-4 py-3 overflow-x-auto">
        <div className="flex items-center gap-2 min-w-max">
          {flow.nodes.map((n, idx) => {
            const isSelected = n.id === selectedId;
            const isReview = n.layer === 'review';
            return (
              <div key={n.id} className="flex items-center gap-2">
                <button
                  onClick={() => onSelect(n.id)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-2 transition-all cursor-pointer ${
                    isSelected
                      ? isReview
                        ? 'border-violet-500 bg-violet-500/10 text-violet-600 dark:text-violet-300'
                        : 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300'
                      : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {n.status === 'done' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  ) : n.status === 'in_progress' ? (
                    <Loader2 className={`w-3.5 h-3.5 animate-spin ${isReview ? 'text-violet-500' : 'text-indigo-500'}`} />
                  ) : isReview ? (
                    <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                  ) : (
                    <Circle className="w-3.5 h-3.5 text-zinc-300 dark:text-zinc-600" />
                  )}
                  <span>{n.title}</span>
                </button>
                {idx < flow.nodes.length - 1 && (
                  <ArrowRight
                    className={`w-3.5 h-3.5 shrink-0 ${
                      n.status === 'done' ? 'text-emerald-500' : 'text-zinc-300 dark:text-zinc-700'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Bento Split: Compact Cards + Spotlight */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Grid of minimal cards */}
        <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {codingNodes.map((n) => {
            const isSelected = n.id === selectedId;
            return (
              <button
                key={n.id}
                onClick={() => onSelect(n.id)}
                className={`text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                  isSelected
                    ? 'border-indigo-500 bg-indigo-500/[0.04] ring-2 ring-indigo-500/15'
                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-mono text-zinc-400">#{n.stepNumber}</span>
                  <span
                    className={`w-2 h-2 rounded-full ${
                      n.status === 'done'
                        ? 'bg-emerald-500'
                        : n.status === 'in_progress'
                          ? 'bg-indigo-500 animate-pulse'
                          : 'bg-zinc-300 dark:bg-zinc-700'
                    }`}
                  />
                </div>
                <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {n.title}
                </div>
                <div className="flex flex-wrap gap-1 mt-2.5">
                  {n.approach.slice(0, 2).map((tag) => (
                    <span
                      key={tag}
                      className="text-[11px] px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Code & Approach Spotlight */}
        <div className="lg:col-span-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-mono text-zinc-400">
                #{selectedNode.stepNumber} · {selectedNode.agent}
              </span>
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {selectedNode.title}
              </h3>
            </div>
            <span className="text-xs font-mono text-zinc-500">
              <span className="text-emerald-500">+{selectedNode.diff.add}</span>{' '}
              <span className="text-rose-500">-{selectedNode.diff.del}</span>
            </span>
          </div>

          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            {selectedNode.summary}
          </p>

          <CodeBlock
            code={selectedNode.snippet}
            filename={selectedNode.files[0]}
            language={selectedNode.language}
          />
        </div>
      </div>
    </div>
  );
}
