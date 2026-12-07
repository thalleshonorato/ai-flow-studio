import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  FileText,
  FolderGit2,
  LayoutGrid,
  Sparkles,
} from 'lucide-react';
import type { FeatureFlowState } from '../../types/flow';
import { VisualPlanningV2, type PlanFeedbackMessage } from './VisualPlanningV2';

interface PlanningStudioViewProps {
  flow: FeatureFlowState;
  isApproved: boolean;
  onApprovePlan: (adjustmentsCount: number) => void;
  onLogFeedback?: (text: string, stepTitle?: string) => void;
}

const featureRequirements = [
  'RF-01 · Gerar cobrança PIX assíncrona com QR Code copia-e-cola e expiração de 15 min',
  'RF-02 · Garantir idempotência distribuída por header Idempotency-Key sem condição de corrida',
  'RF-03 · Validar assinatura HMAC-SHA256 do webhook em tempo constante com fila assíncrona',
  'RF-04 · Isolar gateway externo atrás de PaymentPort com mTLS, timeout 3s e circuit breaker',
  'RF-05 · Atualizar checkout-web com modal QR Code + polling resiliente de confirmação',
  'RF-06 · Sincronizar contrato OpenAPI v1 e alertas de observabilidade em infra-contracts',
];

function nowShort() {
  return new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PlanningStudioView({
  flow,
  isApproved,
  onApprovePlan,
  onLogFeedback,
}: PlanningStudioViewProps) {
  const [activeTab, setActiveTab] = useState<'blueprint' | 'spec'>('blueprint');
  const [isRefining, setIsRefining] = useState(false);
  const [stepNotes, setStepNotes] = useState<Record<string, string[]>>({});
  const [messages, setMessages] = useState<PlanFeedbackMessage[]>([
    {
      id: 'init-1',
      author: 'planner',
      text: `Analisei ${flow.specPath} e os 3 repositórios afetados (payments-api, checkout-web, infra-contracts). Dividi a implementação em ${flow.nodes.length} etapas em 4 fases com revisão agêntica e entrega multi-repo ao final. Clique em qualquer bloco para solicitar ajustes antes de iniciarmos.`,
      timestamp: '20:10',
    },
  ]);

  const userFeedbackCount = messages.filter((m) => m.author === 'user').length;

  const submitFeedback = (text: string, stepId?: string | null) => {
    const clean = text.trim();
    if (!clean || isRefining) return;

    const linkedStep = flow.nodes.find((n) => n.id === stepId) || null;

    const userMsg: PlanFeedbackMessage = {
      id: `u-${Date.now()}`,
      author: 'user',
      stepId: linkedStep?.id,
      stepTitle: linkedStep?.title,
      text: clean,
      timestamp: nowShort(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsRefining(true);
    onLogFeedback?.(clean, linkedStep?.title);

    setTimeout(() => {
      if (linkedStep) {
        setStepNotes((prev) => ({
          ...prev,
          [linkedStep.id]: [...(prev[linkedStep.id] || []), clean],
        }));
      }

      const replyText = linkedStep
        ? `Anotado na etapa "${linkedStep.title}"! Ajustei o plano técnico desse bloco para incorporar: "${clean}". O agente ${linkedStep.agent} receberá essa diretriz no contexto.`
        : `Perfeito! Incorporei sua orientação no plano geral da feature ("${clean}") e atualizei os critérios da Revisão Agêntica.`;

      setMessages((prev) => [
        ...prev,
        {
          id: `p-${Date.now()}`,
          author: 'planner',
          stepId: linkedStep?.id,
          stepTitle: linkedStep?.title,
          text: replyText,
          timestamp: nowShort(),
        },
      ]);
      setIsRefining(false);
    }, 520);
  };

  return (
    <div className="max-w-[1480px] mx-auto px-4 pt-4 pb-20 space-y-4">
      {/* Top Activity Briefing Banner */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-indigo-500/20">
            <Compass className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-indigo-500 font-semibold">
                Planejamento da Atividade · Planner-AI
              </span>
              {isApproved ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500">
                  <CheckCircle2 className="w-3 h-3" />
                  Plano aprovado
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500">
                  <Sparkles className="w-3 h-3" />
                  Aguardando revisão & ajustes
                </span>
              )}
            </div>
            <h2 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 mt-0.5">
              {flow.featureId} · {flow.title}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Prompt inicial: &ldquo;Implementar checkout PIX assíncrono com idempotência
              distribuída, webhook HMAC-SHA256 e entrega sincronizada nos 3 repositórios.&rdquo;
            </p>
          </div>
        </div>

        {/* Artifact Switcher + Primary Approve CTA */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center p-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-950/70">
            <button
              onClick={() => setActiveTab('blueprint')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'blueprint'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 text-indigo-500" />
              <span>Blueprint Visual</span>
            </button>
            <button
              onClick={() => setActiveTab('spec')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'spec'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5 text-indigo-500" />
              <span>{flow.specPath}</span>
            </button>
          </div>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onApprovePlan(userFeedbackCount)}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 hover:from-indigo-400 hover:to-violet-400 text-white text-xs font-semibold flex items-center gap-2 shadow-lg shadow-indigo-500/25 cursor-pointer"
          >
            <span>{isApproved ? 'Ir para Teia Macro' : 'Aprovar Plano & Iniciar Execução'}</span>
            <ArrowRight className="w-4 h-4" />
          </motion.button>
        </div>
      </div>

      {/* Main Content: Visual Blueprint OR Extracted Spec */}
      {activeTab === 'blueprint' ? (
        <VisualPlanningV2
          flow={flow}
          isApproved={isApproved}
          messages={messages}
          stepNotes={stepNotes}
          isRefining={isRefining}
          onSubmitFeedback={submitFeedback}
          onApprovePlan={() => onApprovePlan(userFeedbackCount)}
        />
      ) : (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-500" />
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                Especificação Extraída · {flow.specPath}
              </h3>
            </div>
            <span className="text-[11px] font-mono text-emerald-500">
              6/6 requisitos mapeados
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {featureRequirements.map((req) => (
              <div
                key={req}
                className="flex items-start gap-2.5 p-3 rounded-xl border border-zinc-200/70 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-950/50 text-xs text-zinc-700 dark:text-zinc-200"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>{req}</span>
              </div>
            ))}
          </div>

          <div className="pt-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400 mb-2">
              Repositórios Identificados
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {['multica/payments-api', 'multica/checkout-web', 'multica/infra-contracts'].map(
                (repo) => (
                  <div
                    key={repo}
                    className="px-3 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 text-xs font-mono text-zinc-700 dark:text-zinc-200 flex items-center gap-2"
                  >
                    <FolderGit2 className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                    <span className="truncate">{repo}</span>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
