import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  FolderOpen,
  FolderClosed,
  FileCode2,
  Sparkles,
  Wrench,
  X,
  Check,
  Copy,
  Send,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import type { FileChange } from '../../types/flow';
import { highlightCode } from '../../utils/highlight';

export interface CodeAskPayload {
  action: 'explain' | 'fix';
  filePath: string;
  startLine: number;
  endLine: number;
  selectedCode: string;
  customInstruction?: string;
}

interface CodeExplorerIDEProps {
  files: FileChange[];
  agentName: string;
  onAskAgent: (payload: CodeAskPayload) => void;
}

type CodeViewMode = 'full_diff' | 'changes_only' | 'clean';

export function CodeExplorerIDE({ files, agentName, onAskAgent }: CodeExplorerIDEProps) {
  const [selectedPath, setSelectedPath] = useState<string>(files[0]?.path ?? '');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'added' | 'modified'>('all');
  const [collapsedDirs, setCollapsedDirs] = useState<Record<string, boolean>>({});
  const [viewMode, setViewMode] = useState<CodeViewMode>('full_diff');
  const [isExpanded, setIsExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  // Interactive line selection (0-based array indices)
  const [selStart, setSelStart] = useState<number | null>(null);
  const [selEnd, setSelEnd] = useState<number | null>(null);
  const [showFixInput, setShowFixInput] = useState(false);
  const [fixInstruction, setFixInstruction] = useState('');

  useEffect(() => {
    setSelectedPath(files[0]?.path ?? '');
    setSearch('');
    setStatusFilter('all');
    setSelStart(null);
    setSelEnd(null);
    setShowFixInput(false);
    setFixInstruction('');
  }, [files]);

  const filteredFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return files.filter((f) => {
      if (statusFilter !== 'all' && f.status !== statusFilter) return false;
      if (q && !f.path.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [files, search, statusFilter]);

  const groupedTree = useMemo(() => {
    const map = new Map<string, FileChange[]>();
    filteredFiles.forEach((f) => {
      const parts = f.path.split('/');
      const dir = parts.length > 1 ? parts.slice(0, -1).join('/') : '.';
      if (!map.has(dir)) map.set(dir, []);
      map.get(dir)!.push(f);
    });
    return Array.from(map.entries());
  }, [filteredFiles]);

  const activeFile = files.find((f) => f.path === selectedPath) || files[0];

  const displayedLines = useMemo(() => {
    if (!activeFile) return [];
    if (viewMode === 'clean') {
      return activeFile.lines.filter((l) => l.type !== 'del');
    }
    if (viewMode === 'changes_only') {
      return activeFile.lines.filter((l) => l.type !== 'context');
    }
    return activeFile.lines;
  }, [activeFile, viewMode]);

  const selectionRange = useMemo(() => {
    if (selStart === null) return null;
    const end = selEnd ?? selStart;
    return {
      min: Math.min(selStart, end),
      max: Math.max(selStart, end),
    };
  }, [selStart, selEnd]);

  const handleLineClick = (idx: number, shiftKey: boolean) => {
    if (shiftKey && selStart !== null) {
      setSelEnd(idx);
    } else if (selStart === idx && (selEnd === null || selEnd === idx)) {
      setSelStart(null);
      setSelEnd(null);
      setShowFixInput(false);
    } else {
      setSelStart(idx);
      setSelEnd(idx);
    }
  };

  const clearSelection = () => {
    setSelStart(null);
    setSelEnd(null);
    setShowFixInput(false);
    setFixInstruction('');
  };

  const triggerAgentAction = (action: 'explain' | 'fix', instruction?: string) => {
    if (!activeFile || !selectionRange) return;
    const slice = displayedLines.slice(selectionRange.min, selectionRange.max + 1);
    const startLine = slice[0]?.num ?? selectionRange.min + 1;
    const endLine = slice[slice.length - 1]?.num ?? selectionRange.max + 1;
    const selectedCode = slice.map((l) => l.content).join('\n');

    onAskAgent({
      action,
      filePath: activeFile.path,
      startLine,
      endLine,
      selectedCode,
      customInstruction: instruction,
    });
    clearSelection();
    if (isExpanded) setIsExpanded(false);
  };

  const handleCopyFile = () => {
    if (!activeFile) return;
    const text = activeFile.lines
      .filter((l) => l.type !== 'del')
      .map((l) => l.content)
      .join('\n');
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  if (!activeFile) return null;

  const containerClasses = isExpanded
    ? 'fixed inset-0 z-50 bg-zinc-50 dark:bg-zinc-950 flex flex-col md:flex-row'
    : 'rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/90 overflow-hidden flex flex-col md:flex-row h-[calc(100vh-250px)] min-h-[500px]';

  return (
    <div className={containerClasses}>
      {/* LEFT: Full-Height Filterable File Tree */}
      <div className="md:w-[280px] shrink-0 border-b md:border-b-0 md:border-r border-zinc-200 dark:border-zinc-800 flex flex-col bg-white/80 dark:bg-zinc-900/50">
        <div className="p-2.5 border-b border-zinc-200 dark:border-zinc-800 space-y-2 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Filtrar ${files.length} arquivos...`}
              className="w-full text-xs pl-8 pr-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 placeholder:text-zinc-400 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex items-center justify-between gap-1 text-[11px]">
            <div className="flex items-center gap-1">
              {([
                ['all', `Todos (${files.length})`],
                ['added', 'A'],
                ['modified', 'M'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setStatusFilter(key)}
                  className={`px-2 py-0.5 rounded-md font-mono font-medium transition-colors cursor-pointer ${
                    statusFilter === key
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950'
                      : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="text-[11px] font-mono text-zinc-400">
              {filteredFiles.length} visíveis
            </span>
          </div>
        </div>

        {/* Scrollable Directory Tree */}
        <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
          {groupedTree.map(([dir, dirFiles]) => {
            const isCollapsed = !!collapsedDirs[dir];
            return (
              <div key={dir}>
                <button
                  onClick={() =>
                    setCollapsedDirs((prev) => ({ ...prev, [dir]: !prev[dir] }))
                  }
                  className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-mono text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 cursor-pointer"
                >
                  {isCollapsed ? (
                    <FolderClosed className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  ) : (
                    <FolderOpen className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  )}
                  <span className="truncate">{dir}</span>
                </button>

                {!isCollapsed && (
                  <div className="pl-3 mt-0.5 space-y-0.5">
                    {dirFiles.map((f) => {
                      const fileName = f.path.split('/').pop() || f.path;
                      const isActive = f.path === activeFile.path;
                      return (
                        <button
                          key={f.path}
                          onClick={() => {
                            setSelectedPath(f.path);
                            clearSelection();
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-300 font-medium'
                              : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/60'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`text-[10px] font-mono font-bold w-4 text-center rounded shrink-0 ${
                                f.status === 'added'
                                  ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                                  : 'text-amber-600 dark:text-amber-400 bg-amber-500/10'
                              }`}
                            >
                              {f.status === 'added' ? 'A' : 'M'}
                            </span>
                            <span className="text-xs font-mono truncate">{fileName}</span>
                          </div>
                          <span className="text-[10px] font-mono shrink-0 text-zinc-400">
                            <span className="text-emerald-500">+{f.add}</span>
                            {f.del > 0 && <span className="text-rose-500 ml-1">-{f.del}</span>}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* RIGHT: Full-Screen Interactive Code & Diff Editor */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Editor Top Bar */}
        <div className="px-3.5 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-900/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <FileCode2 className="w-4 h-4 text-indigo-400 shrink-0" />
            <span className="text-xs font-mono font-medium text-zinc-800 dark:text-zinc-100 truncate">
              {activeFile.path}
            </span>
            <span className="text-[11px] font-mono text-zinc-400 shrink-0">
              ({activeFile.lines.length} linhas)
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-0.5 text-[11px]">
              {([
                ['full_diff', 'Arquivo Inteiro'],
                ['changes_only', 'Só Diff'],
                ['clean', 'Código Final'],
              ] as const).map(([mode, label]) => (
                <button
                  key={mode}
                  onClick={() => {
                    setViewMode(mode);
                    clearSelection();
                  }}
                  className={`px-2.5 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                    viewMode === mode
                      ? 'bg-zinc-900 dark:bg-zinc-800 text-white'
                      : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              onClick={handleCopyFile}
              className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 cursor-pointer"
              title="Copiar arquivo inteiro"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            </button>

            <button
              onClick={() => setIsExpanded((v) => !v)}
              className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-600 dark:text-zinc-300 hover:border-indigo-500 flex items-center gap-1 cursor-pointer"
              title={isExpanded ? 'Sair da tela cheia' : 'Expandir editor em tela cheia'}
            >
              {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isExpanded ? 'Reduzir' : 'Tela cheia'}</span>
            </button>
          </div>
        </div>

        {/* Top Context Strip: either subtle hint OR Cursor-Style AI Action Bar when lines are selected */}
        {selectionRange ? (
          <div className="border-b border-indigo-500/30 bg-indigo-500/10 dark:bg-indigo-950/70 px-3.5 py-2 space-y-2 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-mono px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-700 dark:text-indigo-200 font-semibold">
                  L{displayedLines[selectionRange.min]?.num ?? selectionRange.min + 1}
                  {selectionRange.max > selectionRange.min
                    ? `–L${displayedLines[selectionRange.max]?.num ?? selectionRange.max + 1}`
                    : ''}
                </span>
                <span className="text-zinc-600 dark:text-zinc-300">
                  selecionado em <span className="font-mono">{activeFile.path.split('/').pop()}</span>
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => triggerAgentAction('explain')}
                  className="text-xs px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Explicar trecho
                </button>
                <button
                  onClick={() => setShowFixInput((v) => !v)}
                  className="text-xs px-2.5 py-1 rounded-lg border border-indigo-500/40 bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/10 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  Pedir correção
                </button>
                <button
                  onClick={clearSelection}
                  className="p-1 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                  title="Limpar seleção"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {showFixInput && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  triggerAgentAction(
                    'fix',
                    fixInstruction.trim() || 'Refatorar e corrigir possíveis edge-cases neste trecho'
                  );
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  autoFocus
                  value={fixInstruction}
                  onChange={(e) => setFixInstruction(e.target.value)}
                  placeholder={`Diga ao ${agentName} o que ajustar nessas linhas...`}
                  className="flex-1 text-xs px-2.5 py-1.5 rounded-lg border border-indigo-500/40 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  className="text-xs px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Send className="w-3 h-3" />
                  Aplicar
                </button>
              </form>
            )}
          </div>
        ) : (
          <div className="px-3.5 py-1.5 border-b border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50 dark:bg-zinc-950 flex items-center justify-between text-[11px] text-zinc-400 shrink-0">
            <span>
              Clique em uma linha (ou <kbd className="px-1 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 font-mono text-[10px]">Shift+Clique</kbd> para intervalo) e acione <strong>{agentName}</strong>
            </span>
            <span className="font-mono">
              <span className="text-emerald-500">+{activeFile.add}</span>{' '}
              <span className="text-rose-500">-{activeFile.del}</span>
            </span>
          </div>
        )}

        {/* Full-Height Code Lines (Dracula Theme) */}
        <div className="flex-1 overflow-auto py-2 font-mono text-[13px] leading-6 select-none dark:bg-[#282a36] dracula-code">
          {displayedLines.map((line, idx) => {
            const isSelected =
              selectionRange !== null &&
              idx >= selectionRange.min &&
              idx <= selectionRange.max;

            const showDiffColors = viewMode !== 'clean';
            const rowBg = isSelected
              ? 'bg-indigo-500/25 dark:bg-[#44475a]'
              : showDiffColors && line.type === 'add'
                ? 'bg-emerald-500/[0.09] dark:bg-[#50fa7b]/[0.09] hover:bg-emerald-500/[0.15]'
                : showDiffColors && line.type === 'del'
                  ? 'bg-rose-500/[0.10] dark:bg-[#ff5555]/[0.12] hover:bg-rose-500/[0.16]'
                  : 'hover:bg-zinc-200/40 dark:hover:bg-[#44475a]/45';

            const gutterSymbol = showDiffColors
              ? line.type === 'add'
                ? '+'
                : line.type === 'del'
                  ? '-'
                  : ' '
              : ' ';

            const symbolColor =
              line.type === 'add'
                ? 'text-emerald-500 dark:text-[#50fa7b]'
                : line.type === 'del'
                  ? 'text-rose-500 dark:text-[#ff5555]'
                  : 'text-zinc-400';

            const highlightedHtml = highlightCode(line.content || ' ', activeFile.language);

            return (
              <div
                key={`${activeFile.path}-${idx}`}
                onClick={(e) => handleLineClick(idx, e.shiftKey)}
                className={`flex items-start px-3.5 cursor-pointer transition-colors ${rowBg}`}
              >
                <span className="w-9 shrink-0 text-right pr-3 text-zinc-400 dark:text-[#6272a4] tabular-nums text-xs leading-6">
                  {line.type === 'del' ? '·' : line.num}
                </span>
                <span className={`w-4 shrink-0 font-bold ${symbolColor}`}>{gutterSymbol}</span>
                <span
                  className={`whitespace-pre ${
                    line.type === 'del' ? 'opacity-70 line-through' : ''
                  }`}
                  dangerouslySetInnerHTML={{ __html: highlightedHtml }}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
