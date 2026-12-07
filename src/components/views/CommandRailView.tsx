import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Circle, GitBranch, GitCommitHorizontal, Loader2, Network, Sparkles } from 'lucide-react';
import type { FeatureFlowState, GitRepoRelease } from '../../types/flow';
import { CodeBlock } from '../shared/CodeBlock';
import { ReviewPanel } from '../shared/ReviewPanel';
import { GitReleasePanel } from '../shared/GitReleasePanel';
import { CodeExplorerIDE, type CodeAskPayload } from '../shared/CodeExplorerIDE';
import { ContextBriefingView } from '../shared/ContextBriefingView';

interface CommandRailViewProps {
  flow: FeatureFlowState;
  selectedId: string;
  onSelect: (id: string) => void;
  onAskAgent: (payload: CodeAskPayload) => void;
  onBackToMacro?: () => void;
  onConfirmGitRelease?: (updatedRepos: GitRepoRelease[]) => void;
}

export function CommandRailView({
  flow,
  selectedId,
  onSelect,
  onAskAgent,
  onBackToMacro,
  onConfirmGitRelease,
}: CommandRailViewProps) {
  const isContextSelected = selectedId === 'context';
  const selectedNode = flow.nodes.find((n) => n.id === selectedId) || flow.nodes[0];

  const dependsOnNodes = flow.nodes.filter((n) => selectedNode.dependsOn.includes(n.id));
  const unlocksNodes = flow.nodes.filter((n) => n.dependsOn.includes(selectedNode.id));
  const totalFilesCount = flow.nodes.reduce((acc, n) => acc + n.fileChanges.length, 0);

  return (
    <div className="flex flex-col md:flex-row gap-3 items-stretch w-full">
      {/* Left: Compact Vertical Execution Rail */}
      <div className="md:w-[238px] lg:w-[250px] shrink-0 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-3">
        {onBackToMacro && (
          <button
            onClick={onBackToMacro}
            className="w-full mb-3 px-2.5 py-2 rounded-xl border border-indigo-500/30 bg-indigo-500/8 hover:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-xs font-medium flex items-center justify-between transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Teia Macro</span>
            </span>
            <Network className="w-3.5 h-3.5 opacity-80" />
          </button>
        )}

        <div className="flex items-center justify-between mb-3 px-1">
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Trilha
          </span>
          <span className="text-[11px] font-mono text-zinc-500">
            {totalFilesCount} arquivos
          </span>
        </div>

        <div className="relative space-y-1">
          {/* Step 00: Contexto & Specs Briefing */}
          <button
            onClick={() => onSelect('context')}
            className={`w-full text-left rounded-xl px-2.5 py-2.5 flex items-center gap-2.5 transition-all cursor-pointer border ${
              isContextSelected
                ? 'border-indigo-500 bg-indigo-500/10'
                : 'border-transparent hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50'
            }`}
          >
            <div className="relative z-10 flex items-center justify-center w-5 h-5 shrink-0">
              <BookOpen className="w-4 h-4 text-indigo-500" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  Contexto & Specs
                </span>
                <span className="text-[10px] font-mono text-indigo-500 shrink-0">3 docs</span>
              </div>
              <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                feature.md · diagramas
              </div>
            </div>
          </button>

          <div className="my-2.5 flex items-center gap-2 px-1">
            <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
            <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-400">
              Codificação
            </span>
            <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
          </div>

          {flow.nodes.map((node, idx) => {
            const isSelected = node.id === selectedId;
            const isReview = node.layer === 'review';
            const isGit = node.layer === 'git';
            const isLast = idx === flow.nodes.length - 1;

            return (
              <div key={node.id} className="relative">
                {!isLast && (
                  <div
                    className={`absolute left-[19px] top-9 bottom-[-6px] w-[2px] ${
                      node.status === 'done'
                        ? 'bg-emerald-500/60'
                        : 'bg-zinc-200 dark:bg-zinc-800'
                    }`}
                  />
                )}

                {isReview && (
                  <div className="my-3 flex items-center gap-2 px-1">
                    <div className="h-px flex-1 bg-violet-500/30" />
                    <span className="text-[10px] font-mono uppercase tracking-widest text-violet-500">
                      Portão Final
                    </span>
                    <div className="h-px flex-1 bg-violet-500/30" />
                  </div>
                )}

                <button
                  onClick={() => onSelect(node.id)}
                  className={`w-full text-left rounded-xl px-2.5 py-2.5 flex items-center gap-2.5 transition-all cursor-pointer border ${
                    isSelected
                      ? isReview
                        ? 'border-violet-500 bg-violet-500/10'
                        : isGit
                          ? 'border-cyan-500 bg-cyan-500/10'
                          : 'border-indigo-500 bg-indigo-500/10'
                      : 'border-transparent hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50'
                  }`}
                >
                  <div className="relative z-10 flex items-center justify-center w-5 h-5 shrink-0">
                    {node.status === 'done' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : node.status === 'in_progress' ? (
                      <Loader2
                        className={`w-4 h-4 animate-spin ${
                          isReview
                            ? 'text-violet-500'
                            : isGit
                              ? 'text-cyan-500'
                              : 'text-indigo-500'
                        }`}
                      />
                    ) : isReview ? (
                      <Sparkles className="w-4 h-4 text-violet-400" />
                    ) : isGit ? (
                      <GitCommitHorizontal className="w-4 h-4 text-cyan-400" />
                    ) : (
                      <Circle className="w-3.5 h-3.5 text-zinc-300 dark:text-zinc-700" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {node.title}
                      </span>
                      <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                        {isGit
                          ? `${node.repoReleases?.length ?? 3} repos`
                          : `${node.fileChanges.length} arq`}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 mt-0.5 flex items-center justify-between">
                      <span>{isReview ? 'Auditoria AI' : node.agent}</span>
                      <span>{node.duration}</span>
                    </div>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Full-Width Focus Stage (Context Briefing OR Mini-IDE OR Agentic Review) */}
      <div className="flex-1 min-w-0 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-4 space-y-3">
        {isContextSelected ? (
          <ContextBriefingView flow={flow} onJumpToStep={onSelect} />
        ) : (
          <>
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
              <span>ETAPA {selectedNode.stepNumber}</span>
              <span>·</span>
              <span>{selectedNode.agent}</span>
              <span>·</span>
              <span className="text-emerald-500">+{selectedNode.diff.add}</span>
              <span className="text-rose-500">-{selectedNode.diff.del}</span>
            </div>
            <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 mt-0.5">
              {selectedNode.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {selectedNode.approach.map((tag) => (
              <span
                key={tag}
                className="text-xs px-2.5 py-1 rounded-full border border-zinc-200 dark:border-zinc-700/80 bg-zinc-50 dark:bg-zinc-800/70 text-zinc-700 dark:text-zinc-200 font-medium"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        {/* Dependency lineage + 1-liner */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <GitBranch className="w-3.5 h-3.5 text-zinc-400" />
            {dependsOnNodes.length === 0 ? (
              <span className="font-mono text-zinc-500">Início da spec</span>
            ) : (
              dependsOnNodes.map((d) => (
                <button
                  key={d.id}
                  onClick={() => onSelect(d.id)}
                  className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-indigo-500 transition-colors cursor-pointer"
                >
                  {d.title}
                </button>
              ))
            )}
            <ArrowRight className="w-3.5 h-3.5 text-zinc-400" />
            <span className="px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 font-medium">
              {selectedNode.title}
            </span>
            {unlocksNodes.length > 0 && (
              <>
                <ArrowRight className="w-3.5 h-3.5 text-zinc-400" />
                {unlocksNodes.map((u) => (
                  <button
                    key={u.id}
                    onClick={() => onSelect(u.id)}
                    className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-indigo-500 transition-colors cursor-pointer"
                  >
                    {u.title}
                  </button>
                ))}
              </>
            )}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            {selectedNode.summary}
          </p>
        </div>

        {/* Agentic Review Scorecard OR Multi-Repo Git Release Panel OR Mini-IDE */}
        {selectedNode.layer === 'review' ? (
          <div className="space-y-4">
            <ReviewPanel reviewNode={selectedNode} />
            <CodeBlock
              code={selectedNode.snippet}
              filename=".multica/review-report.json"
              language="json"
            />
          </div>
        ) : selectedNode.layer === 'git' && selectedNode.repoReleases ? (
          <GitReleasePanel
            repos={selectedNode.repoReleases}
            isCompleted={selectedNode.status === 'done'}
            onConfirmRelease={(updatedRepos) => onConfirmGitRelease?.(updatedRepos)}
          />
        ) : (
          <CodeExplorerIDE
            files={selectedNode.fileChanges}
            agentName={selectedNode.agent}
            onAskAgent={onAskAgent}
          />
        )}
          </>
        )}
      </div>
    </div>
  );
}
