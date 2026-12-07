import { useEffect, useRef, useState } from 'react';
import {
  Terminal,
  Send,
  ChevronDown,
  ChevronUp,
  Radio,
  Sparkles,
  Wrench,
  User,
  Bot,
  Maximize2,
  Minimize2,
} from 'lucide-react';

export interface ConsoleEntry {
  id: string;
  timestamp: string;
  agent: string;
  kind: 'log' | 'tool' | 'user' | 'agent';
  text: string;
  codeRef?: string;
}

interface AgentConsoleProps {
  activeAgent: string;
  activeNodeTitle: string;
  isReviewStage: boolean;
  isAllDone: boolean;
  entries: ConsoleEntry[];
  openSignal?: number;
  onSendMessage: (message: string) => void;
}

const quickPrompts = [
  'Explique a abordagem escolhida',
  'Adicione teste para timeout',
  'Priorize simplicidade no diff',
];

const DEFAULT_HEIGHT = 280;
const MIN_OPEN_HEIGHT = 160;
const COLLAPSE_THRESHOLD = 110;

export function AgentConsole({
  activeAgent,
  activeNodeTitle,
  isReviewStage,
  isAllDone,
  entries,
  openSignal = 0,
  onSendMessage,
}: AgentConsoleProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [panelHeight, setPanelHeight] = useState(DEFAULT_HEIGHT);
  const [isDragging, setIsDragging] = useState(false);
  const [filter, setFilter] = useState<'all' | 'chat' | 'logs'>('all');
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (openSignal > 0) setIsOpen(true);
  }, [openSignal]);

  const filteredEntries = entries.filter((e) => {
    if (filter === 'chat') return e.kind === 'user' || e.kind === 'agent';
    if (filter === 'logs') return e.kind === 'log' || e.kind === 'tool';
    return true;
  });

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [filteredEntries.length, isOpen, isFullScreen]);

  // Smooth vertical drag-to-resize (VS Code terminal style)
  const handleResizeStart = (e: React.PointerEvent) => {
    e.preventDefault();
    setIsDragging(true);
    setIsFullScreen(false);

    const onPointerMove = (moveEvt: PointerEvent) => {
      const nextHeight = window.innerHeight - moveEvt.clientY;
      if (nextHeight < COLLAPSE_THRESHOLD) {
        setIsOpen(false);
        return;
      }
      setIsOpen(true);
      const maxHeight = window.innerHeight - 40;
      setPanelHeight(Math.max(MIN_OPEN_HEIGHT, Math.min(nextHeight, maxHeight)));
    };

    const onPointerUp = () => {
      setIsDragging(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  const toggleFullScreen = () => {
    if (!isOpen) {
      setIsOpen(true);
      setIsFullScreen(true);
    } else {
      setIsFullScreen((v) => !v);
    }
  };

  const toggleOpen = () => {
    if (isOpen) {
      setIsOpen(false);
      setIsFullScreen(false);
    } else {
      setIsOpen(true);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setInput('');
    if (!isOpen) setIsOpen(true);
  };

  const lastEntry = entries[entries.length - 1];

  const containerStyle = isOpen
    ? isFullScreen
      ? { height: '100vh' }
      : { height: `${panelHeight}px` }
    : undefined;

  return (
    <div
      style={containerStyle}
      className={`fixed bottom-0 inset-x-0 z-40 border-t border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md shadow-2xl flex flex-col ${
        isDragging ? 'select-none' : 'transition-[height] duration-150 ease-out'
      }`}
    >
      {/* Top Draggable Resize Handle */}
      <div
        onPointerDown={handleResizeStart}
        onDoubleClick={toggleFullScreen}
        title="Arraste para redimensionar (ou clique duplo para tela cheia)"
        className={`h-2 w-full cursor-ns-resize flex items-center justify-center group shrink-0 ${
          isDragging ? 'bg-indigo-500/20' : 'hover:bg-indigo-500/15'
        }`}
      >
        <div
          className={`w-12 h-1 rounded-full transition-colors ${
            isDragging
              ? 'bg-indigo-500'
              : 'bg-zinc-300 dark:bg-zinc-700 group-hover:bg-indigo-500'
          }`}
        />
      </div>

      {/* Console Header Bar */}
      <div className="h-10 px-4 flex items-center justify-between gap-3 shrink-0">
        <button
          onClick={toggleOpen}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer group"
        >
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <span
              className={`w-2 h-2 rounded-full ${
                isAllDone
                  ? 'bg-emerald-500'
                  : isReviewStage
                    ? 'bg-violet-500 animate-pulse'
                    : 'bg-indigo-500 animate-pulse'
              }`}
            />
            <Terminal className="w-3.5 h-3.5 text-zinc-500" />
            <span className="text-xs font-mono font-semibold text-zinc-900 dark:text-zinc-100">
              {activeAgent}
            </span>
          </div>

          <span className="hidden sm:inline text-xs text-zinc-500 dark:text-zinc-400 truncate">
            {isAllDone ? 'Sessão finalizada · PR pronto' : `Ativo em: ${activeNodeTitle}`}
          </span>

          {!isOpen && lastEntry && (
            <span className="hidden lg:inline text-xs font-mono text-zinc-400 truncate max-w-xl border-l border-zinc-200 dark:border-zinc-800 pl-3">
              {lastEntry.text}
            </span>
          )}
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden md:flex items-center gap-1 text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
            <Radio className="w-3 h-3" />
            WS conectado
          </span>

          {isOpen && (
            <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-900 p-0.5 text-[11px]">
              {([
                ['all', 'Tudo'],
                ['chat', 'Chat'],
                ['logs', 'Logs'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setFilter(key)}
                  className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                    filter === key
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <button
            onClick={toggleFullScreen}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            title={isFullScreen ? 'Restaurar altura do console' : 'Console em tela cheia'}
          >
            {isFullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            onClick={toggleOpen}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            title={isOpen ? 'Minimizar console' : 'Abrir console do agente'}
          >
            {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Expanded Console Body (flex-1 so it scales smoothly with dragged height or fullscreen) */}
      {isOpen && (
        <div className="flex-1 min-h-0 flex flex-col border-t border-zinc-200/80 dark:border-zinc-800/80 px-4 pb-3 pt-2.5 gap-2.5">
          {/* Stream Area */}
          <div
            ref={scrollRef}
            className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1 font-mono text-xs"
          >
            {filteredEntries.map((entry) => {
              if (entry.kind === 'user') {
                return (
                  <div key={entry.id} className="flex items-start gap-2 pt-1">
                    <span className="text-[11px] text-zinc-400 shrink-0 mt-0.5">
                      {entry.timestamp}
                    </span>
                    <div className="flex flex-col gap-1 rounded-lg bg-indigo-500/10 border border-indigo-500/25 px-2.5 py-1.5 text-zinc-900 dark:text-zinc-100 font-sans text-xs">
                      {entry.codeRef && (
                        <span className="inline-flex items-center self-start text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-600 dark:text-indigo-300">
                          {entry.codeRef}
                        </span>
                      )}
                      <div className="flex items-start gap-1.5">
                        <User className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                        <span>{entry.text}</span>
                      </div>
                    </div>
                  </div>
                );
              }

              if (entry.kind === 'agent') {
                return (
                  <div key={entry.id} className="flex items-start gap-2">
                    <span className="text-[11px] text-zinc-400 shrink-0 mt-0.5">
                      {entry.timestamp}
                    </span>
                    <div className="flex items-start gap-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-2.5 py-1.5 text-zinc-800 dark:text-zinc-200 font-sans text-xs">
                      <Bot className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400 mr-1.5">
                          {entry.agent}:
                        </span>
                        <span>{entry.text}</span>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={entry.id}
                  className="flex items-start gap-2 text-zinc-500 dark:text-zinc-400 leading-relaxed"
                >
                  <span className="text-[11px] text-zinc-400 dark:text-zinc-600 shrink-0">
                    {entry.timestamp}
                  </span>
                  <span className="shrink-0 inline-flex items-center gap-1 text-[11px] text-zinc-400">
                    {entry.kind === 'tool' ? (
                      <Wrench className="w-3 h-3 text-amber-500" />
                    ) : (
                      <Sparkles className="w-3 h-3 text-violet-400" />
                    )}
                    [{entry.agent}]
                  </span>
                  <span className="text-zinc-700 dark:text-zinc-300">{entry.text}</span>
                </div>
              );
            })}
          </div>

          {/* Quick Steering Chips + Input */}
          <div className="shrink-0 flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70">
            <div className="flex items-center gap-1.5 overflow-x-auto shrink-0">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSendMessage(prompt)}
                  className="text-[11px] whitespace-nowrap px-2.5 py-1 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:border-indigo-500 hover:text-indigo-500 transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="flex-1 flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={`Falar diretamente com ${activeAgent} (${activeNodeTitle})...`}
                className="flex-1 text-xs px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-indigo-500 transition-colors"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-medium flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Enviar</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
