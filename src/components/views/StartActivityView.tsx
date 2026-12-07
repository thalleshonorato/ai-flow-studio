import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Loader2, Moon, Sun } from 'lucide-react';

interface StartActivityViewProps {
  specFiles: string[];
  waitingForPlan: boolean;
  isDark: boolean;
  onToggleDark: () => void;
  onStartPlanning: (prompt: string) => void;
}

function buildDefaultPrompt(specFiles: string[]): string {
  const specsList =
    specFiles.length > 0
      ? specFiles.map((f) => f).join(' e ')
      : 'specs/feature.md e specs/especificacao-tecnica.md';

  return `Leia ${specsList}, analise o projeto e elabore o planejamento técnico completo de desenvolvimento (etapas, revisão agêntica e commit/push na branch develop). Publique o plano no AI-FLOW-STUDIO via MCP e aguarde minha aprovação antes de codificar.`;
}

export function StartActivityView({
  specFiles,
  waitingForPlan,
  isDark,
  onToggleDark,
  onStartPlanning,
}: StartActivityViewProps) {
  const defaultPrompt = useMemo(() => buildDefaultPrompt(specFiles), [specFiles]);
  const [customPrompt, setCustomPrompt] = useState<string | null>(null);
  const prompt = customPrompt ?? defaultPrompt;

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center px-4 relative bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      {/* Minimal Theme Toggle */}
      <button
        type="button"
        onClick={onToggleDark}
        className="absolute top-4 right-4 p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
        title="Alternar tema"
      >
        {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </button>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full max-w-[640px] space-y-4"
      >
        <div className="text-center space-y-1">
          <div className="text-xs font-mono tracking-widest uppercase text-zinc-400">
            AI-FLOW-STUDIO
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Iniciar Planejamento
          </h1>
        </div>

        <textarea
          rows={4}
          value={prompt}
          onChange={(e) => setCustomPrompt(e.target.value)}
          disabled={waitingForPlan}
          placeholder="Descreva o que deseja planejar..."
          className="w-full rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3.5 text-sm text-zinc-800 dark:text-zinc-100 leading-relaxed focus:outline-none focus:border-indigo-500 resize-none shadow-sm disabled:opacity-60"
        />

        <div className="flex justify-end">
          <button
            type="button"
            disabled={!prompt.trim() || waitingForPlan}
            onClick={() => onStartPlanning(prompt)}
            className="px-5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 disabled:opacity-60 text-white text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer shadow-sm"
          >
            {waitingForPlan ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Iniciando planejamento...</span>
              </>
            ) : (
              <>
                <span>Iniciar Planejamento</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
