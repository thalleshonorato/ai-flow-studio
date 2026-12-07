import { CheckCircle2, Clock, Loader2, ShieldCheck, Sparkles, Layers, FlaskConical, FileCheck2 } from 'lucide-react';
import type { FlowNodeData, ReviewCheck } from '../../types/flow';

interface ReviewPanelProps {
  reviewNode: FlowNodeData;
  compact?: boolean;
}

const categoryIcons = {
  spec: FileCheck2,
  security: ShieldCheck,
  architecture: Layers,
  tests: FlaskConical,
};

function CheckStatusBadge({ status }: { status: ReviewCheck['status'] }) {
  if (status === 'passed') {
    return <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />;
  }
  if (status === 'running') {
    return <Loader2 className="w-4 h-4 text-violet-500 animate-spin shrink-0" />;
  }
  return <Clock className="w-4 h-4 text-zinc-400 dark:text-zinc-600 shrink-0" />;
}

export function ReviewPanel({ reviewNode, compact = false }: ReviewPanelProps) {
  const checks = reviewNode.reviewChecks || [];
  const isDone = reviewNode.status === 'done';
  const isRunning = reviewNode.status === 'in_progress';

  return (
    <div className="space-y-3">
      {/* Header status banner */}
      <div
        className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 transition-colors ${
          isDone
            ? 'border-emerald-500/30 bg-emerald-500/5'
            : isRunning
              ? 'border-violet-500/40 bg-violet-500/5'
              : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              isDone
                ? 'bg-emerald-500/15 text-emerald-500'
                : isRunning
                  ? 'bg-violet-500/15 text-violet-400'
                  : 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-500'
            }`}
          >
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              {isDone
                ? 'Aprovado pela Revisão Agêntica'
                : isRunning
                  ? 'Auditando diff & feature.md...'
                  : 'Aguardando fim da codificação'}
            </div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
              {isDone ? 'Pronto para PR · 0 bloqueios críticos' : 'Portão autônomo final'}
            </div>
          </div>
        </div>

        <div className="text-right shrink-0">
          <div
            className={`text-lg font-bold font-mono tabular-nums ${
              isDone ? 'text-emerald-500' : isRunning ? 'text-violet-400' : 'text-zinc-400 dark:text-zinc-600'
            }`}
          >
            {isDone ? `${reviewNode.reviewScore}/100` : isRunning ? '...' : '—'}
          </div>
        </div>
      </div>

      {/* 4 Pillars */}
      <div className={`grid gap-2 ${compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
        {checks.map((chk) => {
          const Icon = categoryIcons[chk.category];
          return (
            <div
              key={chk.id}
              className="rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-zinc-900/60 px-3 py-2.5 flex items-start justify-between gap-2.5"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <Icon className="w-4 h-4 text-zinc-400 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200">{chk.label}</div>
                  {!compact && (
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                      {chk.detail}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                  {chk.status === 'passed' ? chk.metric : chk.status === 'running' ? '...' : '—'}
                </span>
                <CheckStatusBadge status={chk.status} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
