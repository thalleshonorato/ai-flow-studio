import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  CheckCircle2,
  Eye,
  ExternalLink,
  FileCode2,
  FolderGit2,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Loader2,
  Send,
  ShieldCheck,
  Tag,
  Users,
  X,
} from 'lucide-react';
import type { GitRepoRelease } from '../../types/flow';
import { highlightCode } from '../../utils/highlight';

interface GitReleasePanelProps {
  repos: GitRepoRelease[];
  isCompleted: boolean;
  onConfirmRelease: (updatedRepos: GitRepoRelease[]) => void;
}

export function GitReleasePanel({
  repos,
  isCompleted,
  onConfirmRelease,
}: GitReleasePanelProps) {
  const [draftRepos, setDraftRepos] = useState<GitRepoRelease[]>(() =>
    structuredClone(repos)
  );
  const [activeRepoId, setActiveRepoId] = useState<string>(repos[0]?.id ?? '');
  const [inspectedPath, setInspectedPath] = useState<string | null>(
    repos[0]?.files[0]?.path ?? null
  );
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const activeRepo =
    draftRepos.find((r) => r.id === activeRepoId) || draftRepos[0];

  const inspectedFile =
    activeRepo?.files.find((f) => f.path === inspectedPath) || null;

  const summary = useMemo(() => {
    const included = draftRepos.filter((r) => r.included);
    const selectedFiles = included.reduce(
      (acc, r) => acc + r.files.filter((f) => f.selected).length,
      0
    );
    const totalAdd = included.reduce(
      (acc, r) =>
        acc + r.files.filter((f) => f.selected).reduce((s, f) => s + f.add, 0),
      0
    );
    const totalDel = included.reduce(
      (acc, r) =>
        acc + r.files.filter((f) => f.selected).reduce((s, f) => s + f.del, 0),
      0
    );
    const prsToOpen = included.filter((r) => r.openPr).length;
    return {
      repoCount: included.length,
      selectedFiles,
      totalAdd,
      totalDel,
      prsToOpen,
    };
  }, [draftRepos]);

  const allPushed = isCompleted || draftRepos.every((r) => !r.included || r.status === 'pushed');

  const updateRepo = (
    repoId: string,
    updater: (repo: GitRepoRelease) => GitRepoRelease
  ) => {
    setDraftRepos((prev) => prev.map((r) => (r.id === repoId ? updater(r) : r)));
  };

  const toggleFile = (repoId: string, filePath: string) => {
    if (allPushed || isSubmitting) return;
    updateRepo(repoId, (r) => ({
      ...r,
      files: r.files.map((f) =>
        f.path === filePath ? { ...f, selected: !f.selected } : f
      ),
    }));
  };

  const toggleAllFiles = (repoId: string) => {
    if (allPushed || isSubmitting) return;
    updateRepo(repoId, (r) => {
      const allChecked = r.files.every((f) => f.selected);
      return {
        ...r,
        files: r.files.map((f) => ({ ...f, selected: !allChecked })),
      };
    });
  };

  const handleConfirmAll = () => {
    if (isSubmitting || allPushed || summary.repoCount === 0 || summary.selectedFiles === 0) {
      return;
    }
    setIsSubmitting(true);

    const includedIds = draftRepos.filter((r) => r.included).map((r) => r.id);
    const finalRepos: GitRepoRelease[] = draftRepos.map((r) =>
      r.included ? { ...r, status: 'pushed' } : r
    );

    includedIds.forEach((id, idx) => {
      setTimeout(() => {
        setDraftRepos((prev) =>
          prev.map((r) => (r.id === id ? { ...r, status: 'committing' } : r))
        );
      }, idx * 450);

      setTimeout(() => {
        setDraftRepos((prev) =>
          prev.map((r) => (r.id === id ? { ...r, status: 'pushed' as const } : r))
        );
        if (idx === includedIds.length - 1) {
          setIsSubmitting(false);
          onConfirmRelease(finalRepos);
        }
      }, idx * 450 + 420);
    });
  };

  if (!activeRepo) return null;

  const activeSelectedCount = activeRepo.files.filter((f) => f.selected).length;
  const activeAllChecked = activeSelectedCount === activeRepo.files.length;

  return (
    <div className="space-y-4">
      {/* Multi-Repo Selector Grid */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <FolderGit2 className="w-4 h-4 text-cyan-500" />
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Repositórios afetados ({draftRepos.length})
            </span>
          </div>
          <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
            Selecione cada repo para validar arquivos, commit e PR
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {draftRepos.map((repo) => {
            const isSelectedTab = repo.id === activeRepo.id;
            const checkedFiles = repo.files.filter((f) => f.selected).length;
            const repoAdd = repo.files
              .filter((f) => f.selected)
              .reduce((s, f) => s + f.add, 0);
            const repoDel = repo.files
              .filter((f) => f.selected)
              .reduce((s, f) => s + f.del, 0);
            const isPushed = isCompleted || repo.status === 'pushed';
            const isCommitting = repo.status === 'committing';

            return (
              <div
                key={repo.id}
                onClick={() => {
                  setActiveRepoId(repo.id);
                  setInspectedPath(repo.files[0]?.path ?? null);
                }}
                className={`rounded-xl border p-3 transition-all cursor-pointer ${
                  isSelectedTab
                    ? 'border-cyan-500 bg-cyan-500/8 ring-1 ring-cyan-500/30'
                    : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 hover:border-zinc-300 dark:hover:border-zinc-700'
                } ${!repo.included ? 'opacity-50' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      disabled={allPushed || isSubmitting}
                      onClick={(e) => {
                        e.stopPropagation();
                        updateRepo(repo.id, (r) => ({ ...r, included: !r.included }));
                      }}
                      className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors cursor-pointer ${
                        repo.included
                          ? 'bg-cyan-500 border-cyan-500 text-white'
                          : 'border-zinc-400 dark:border-zinc-600 bg-transparent'
                      }`}
                      title="Incluir este repositório no commit em lote"
                    >
                      {repo.included && <Check className="w-3 h-3 stroke-[3]" />}
                    </button>
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono text-zinc-400 truncate">
                        {repo.org}/
                      </div>
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {repo.repoName}
                      </div>
                    </div>
                  </div>

                  {isPushed && repo.included ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 shrink-0">
                      <CheckCircle2 className="w-3 h-3" />
                      PR #{repo.prNumber}
                    </span>
                  ) : isCommitting ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400 shrink-0">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Push...
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 shrink-0">
                      {checkedFiles}/{repo.files.length} arq
                    </span>
                  )}
                </div>

                <div className="mt-2.5 flex items-center justify-between text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                  <span className="flex items-center gap-1 truncate">
                    <GitBranch className="w-3 h-3 text-cyan-500 shrink-0" />
                    <span className="truncate">{repo.branch}</span>
                  </span>
                  <span className="flex items-center gap-1 shrink-0 ml-2">
                    <span className="text-emerald-500">+{repoAdd}</span>
                    <span className="text-rose-500">-{repoDel}</span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Active Repo Workspace: Files (Left) + Commit & PR Config (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
        {/* Left: Files Checklist */}
        <div className="xl:col-span-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/50 flex flex-col overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileCode2 className="w-3.5 h-3.5 text-cyan-500" />
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Arquivos alterados · {activeRepo.repoName}
              </span>
            </div>
            <button
              type="button"
              disabled={allPushed || isSubmitting}
              onClick={() => toggleAllFiles(activeRepo.id)}
              className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer disabled:opacity-50"
            >
              {activeAllChecked ? 'Desmarcar todos' : 'Validar todos'} ({activeSelectedCount}/
              {activeRepo.files.length})
            </button>
          </div>

          <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70 max-h-[340px] overflow-y-auto">
            {activeRepo.files.map((file) => {
              const isInspecting = inspectedPath === file.path;
              return (
                <div
                  key={file.path}
                  onClick={() => setInspectedPath(isInspecting ? null : file.path)}
                  className={`px-3.5 py-2 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isInspecting
                      ? 'bg-cyan-500/12 border-l-2 border-l-cyan-500'
                      : 'hover:bg-zinc-100/70 dark:hover:bg-zinc-900/70'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={file.selected}
                      disabled={allPushed || isSubmitting}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => toggleFile(activeRepo.id, file.path)}
                      className="rounded border-zinc-400 text-cyan-500 focus:ring-cyan-500 accent-cyan-500 cursor-pointer shrink-0"
                    />
                    <span
                      className={`text-[10px] font-mono font-bold w-4 text-center rounded shrink-0 ${
                        file.status === 'added'
                          ? 'text-emerald-500 bg-emerald-500/10'
                          : 'text-amber-500 bg-amber-500/10'
                      }`}
                    >
                      {file.status === 'added' ? 'A' : 'M'}
                    </span>
                    <span
                      className={`text-xs font-mono truncate ${
                        file.selected
                          ? 'text-zinc-800 dark:text-zinc-200'
                          : 'text-zinc-400 line-through'
                      }`}
                    >
                      {file.path}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] font-mono shrink-0">
                    <span className="text-emerald-500">+{file.add}</span>
                    {file.del > 0 && <span className="text-rose-500">-{file.del}</span>}
                    <Eye
                      className={`w-3.5 h-3.5 transition-colors ${
                        isInspecting ? 'text-cyan-400' : 'text-zinc-400/70'
                      }`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Editable Commit Message + Pull Request Settings */}
        <div className="xl:col-span-6 space-y-3">
          {/* Commit Message Box */}
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/50 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                <GitCommitHorizontal className="w-3.5 h-3.5 text-cyan-500" />
                <span>Texto do Commit ({activeRepo.repoName})</span>
              </label>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-zinc-200/70 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                Conventional · Assinado (-S)
              </span>
            </div>

            <textarea
              rows={5}
              value={activeRepo.commitMessage}
              disabled={allPushed || isSubmitting}
              onChange={(e) =>
                updateRepo(activeRepo.id, (r) => ({
                  ...r,
                  commitMessage: e.target.value,
                }))
              }
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-mono text-zinc-800 dark:text-zinc-100 leading-relaxed focus:outline-none focus:border-cyan-500 resize-none disabled:opacity-70"
            />
          </div>

          {/* Pull Request Box */}
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/50 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                <GitPullRequest className="w-3.5 h-3.5 text-violet-500" />
                <span>Abertura de Pull Request</span>
              </div>

              <div className="flex items-center gap-3 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer text-zinc-600 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={activeRepo.openPr}
                    disabled={allPushed || isSubmitting}
                    onChange={(e) =>
                      updateRepo(activeRepo.id, (r) => ({ ...r, openPr: e.target.checked }))
                    }
                    className="accent-cyan-500 cursor-pointer"
                  />
                  <span>Abrir PR</span>
                </label>

                {activeRepo.openPr && (
                  <label className="flex items-center gap-1.5 cursor-pointer text-zinc-500 dark:text-zinc-400">
                    <input
                      type="checkbox"
                      checked={activeRepo.draftPr}
                      disabled={allPushed || isSubmitting}
                      onChange={(e) =>
                        updateRepo(activeRepo.id, (r) => ({ ...r, draftPr: e.target.checked }))
                      }
                      className="accent-violet-500 cursor-pointer"
                    />
                    <span>Draft</span>
                  </label>
                )}
              </div>
            </div>

            {activeRepo.openPr && (
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={activeRepo.prTitle}
                  disabled={allPushed || isSubmitting}
                  onChange={(e) =>
                    updateRepo(activeRepo.id, (r) => ({ ...r, prTitle: e.target.value }))
                  }
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-cyan-500 disabled:opacity-70"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <GitBranch className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                    <input
                      type="text"
                      value={activeRepo.branch}
                      disabled={allPushed || isSubmitting}
                      onChange={(e) =>
                        updateRepo(activeRepo.id, (r) => ({ ...r, branch: e.target.value }))
                      }
                      aria-label="Branch de origem"
                      title="Editar nome da branch"
                      className="w-[155px] rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2 py-0.5 text-[11px] font-mono text-zinc-800 dark:text-zinc-100 focus:outline-none focus:border-cyan-500 disabled:opacity-70"
                    />
                    <span>→</span>
                    <input
                      type="text"
                      value={activeRepo.baseBranch}
                      disabled={allPushed || isSubmitting}
                      onChange={(e) =>
                        updateRepo(activeRepo.id, (r) => ({ ...r, baseBranch: e.target.value }))
                      }
                      aria-label="Branch de destino"
                      title="Editar branch de destino (padrão: develop)"
                      className="w-[96px] rounded-md border border-cyan-500/40 bg-cyan-500/8 px-2 py-0.5 text-[11px] font-mono font-medium text-cyan-700 dark:text-cyan-300 focus:outline-none focus:border-cyan-500 disabled:opacity-70"
                    />
                  </div>

                  <span className="flex items-center gap-1">
                    <Users className="w-3 h-3" />
                    {activeRepo.reviewers.join(', ')}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Tag className="w-3 h-3 text-zinc-400" />
                  {activeRepo.labels.map((label) => (
                    <span
                      key={label}
                      className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300"
                    >
                      {label}
                    </span>
                  ))}
                  {activeRepo.draftPr && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500">
                      draft
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Full-Width Interactive Diff Inspector for the Clicked File */}
      <AnimatePresence mode="wait">
        {inspectedFile && (
          <motion.div
            key={`${activeRepo.id}-${inspectedFile.path}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="rounded-xl border border-cyan-500/35 bg-white dark:bg-[#14151c] overflow-hidden shadow-sm"
          >
            <div className="px-3.5 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/90 dark:bg-zinc-900/80 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-500 shrink-0">
                  {activeRepo.repoName}
                </span>
                <span
                  className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0 ${
                    inspectedFile.status === 'added'
                      ? 'text-emerald-500 bg-emerald-500/10'
                      : 'text-amber-500 bg-amber-500/10'
                  }`}
                >
                  {inspectedFile.status === 'added' ? 'NOVO' : 'MODIFICADO'}
                </span>
                <span className="text-xs font-mono font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {inspectedFile.path}
                </span>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="text-[11px] font-mono flex items-center gap-1.5">
                  <span className="text-emerald-500">+{inspectedFile.add}</span>
                  {inspectedFile.del > 0 && (
                    <span className="text-rose-500">-{inspectedFile.del}</span>
                  )}
                </span>

                {!allPushed && !isSubmitting && (
                  <button
                    type="button"
                    onClick={() => toggleFile(activeRepo.id, inspectedFile.path)}
                    className={`text-[11px] font-medium px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                      inspectedFile.selected
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'border-zinc-300 dark:border-zinc-700 text-zinc-500 hover:border-cyan-500'
                    }`}
                  >
                    {inspectedFile.selected ? '✓ Incluído no commit' : 'Incluir no commit'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setInspectedPath(null)}
                  className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                  title="Fechar diff"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="max-h-[300px] overflow-auto font-mono text-xs leading-5 dracula-code">
              {(inspectedFile.lines ?? []).length === 0 ? (
                <div className="px-4 py-6 text-center text-zinc-400">
                  Recarregue a página para visualizar o diff deste arquivo.
                </div>
              ) : (
                (inspectedFile.lines ?? []).map((line, i) => {
                  const isAdd = line.type === 'add';
                  const isDel = line.type === 'del';
                  return (
                    <div
                      key={`${inspectedFile.path}-L${i}`}
                      className={`flex px-3 ${
                        isAdd
                          ? 'bg-emerald-500/10 dark:bg-emerald-500/12'
                          : isDel
                            ? 'bg-rose-500/10 dark:bg-rose-500/12'
                            : ''
                      }`}
                    >
                      <span className="w-9 shrink-0 select-none text-right pr-3 text-[11px] text-zinc-400 dark:text-zinc-600">
                        {line.num}
                      </span>
                      <span
                        className={`w-4 shrink-0 select-none font-bold ${
                          isAdd
                            ? 'text-emerald-500'
                            : isDel
                              ? 'text-rose-500'
                              : 'text-zinc-400/50'
                        }`}
                      >
                        {isAdd ? '+' : isDel ? '-' : ' '}
                      </span>
                      <span
                        className="whitespace-pre flex-1"
                        dangerouslySetInnerHTML={{
                          __html: highlightCode(line.content, inspectedFile.language),
                        }}
                      />
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Confirmation & Batch Commit/Push Bar */}
      <div
        className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
          allPushed
            ? 'border-emerald-500/40 bg-emerald-500/8'
            : 'border-cyan-500/35 bg-cyan-500/6'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              allPushed
                ? 'bg-emerald-500/20 text-emerald-500'
                : 'bg-cyan-500/15 text-cyan-500'
            }`}
          >
            {allPushed ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : (
              <ShieldCheck className="w-5 h-5" />
            )}
          </div>

          <div>
            <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              {allPushed
                ? `Entrega Multi-Repo concluída · ${summary.repoCount} commits & ${summary.prsToOpen} PRs abertos`
                : `Pronto para commitar em lote (${summary.repoCount} repositórios)`}
            </div>
            <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 mt-0.5 flex flex-wrap items-center gap-2">
              <span>{summary.selectedFiles} arquivos validados</span>
              <span>·</span>
              <span className="text-emerald-500">+{summary.totalAdd}</span>
              <span className="text-rose-500">-{summary.totalDel}</span>
              <span>·</span>
              <span>{summary.prsToOpen} PRs configurados</span>
            </div>
          </div>
        </div>

        {allPushed ? (
          <div className="flex flex-wrap items-center gap-2">
            {draftRepos
              .filter((r) => r.included && r.openPr)
              .map((r) => (
                <span
                  key={r.id}
                  className="inline-flex items-center gap-1.5 text-xs font-mono px-2.5 py-1.5 rounded-lg border border-emerald-500/35 bg-white dark:bg-zinc-900 text-emerald-600 dark:text-emerald-400"
                >
                  <GitPullRequest className="w-3.5 h-3.5" />
                  <span>
                    {r.repoName} #{r.prNumber}
                  </span>
                  <ExternalLink className="w-3 h-3 opacity-70" />
                </span>
              ))}
          </div>
        ) : (
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            disabled={isSubmitting || summary.repoCount === 0 || summary.selectedFiles === 0}
            onClick={handleConfirmAll}
            className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 shadow-lg shadow-cyan-500/20 transition-colors cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Commitando & abrindo PRs...</span>
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>
                  Confirmar, Commitar & Abrir PRs ({summary.repoCount}{' '}
                  {summary.repoCount === 1 ? 'repo' : 'repos'})
                </span>
              </>
            )}
          </motion.button>
        )}
      </div>
    </div>
  );
}
