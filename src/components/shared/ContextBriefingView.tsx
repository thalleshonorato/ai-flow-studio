import { useState } from 'react';
import {
  FileText,
  ArrowRight,
  CheckCircle2,
  Shield,
  Zap,
  Database,
  Server,
  Smartphone,
  Webhook,
  ChevronDown,
  ChevronUp,
  Layers,
  GitMerge,
} from 'lucide-react';
import type { FeatureFlowState } from '../../types/flow';

interface ContextBriefingViewProps {
  flow: FeatureFlowState;
  onJumpToStep: (nodeId: string) => void;
}

const sourceDocs = [
  {
    id: 'feature',
    name: 'specs/feature.md',
    role: 'Negócio & Aceite',
    updated: 'há 2h',
    raw: `# FEAT-142 · Checkout PIX Assíncrono

## Objetivo
Eliminar travamentos no checkout migrando a geração e confirmação de PIX para fluxo assíncrono com garantia de idempotência.

## Critérios de Aceite
- [x] Gerar QR Code em < 300ms (p95)
- [x] Garantir cobrança única mesmo com 5 cliques simultâneos (Idempotency-Key)
- [x] Confirmar pagamento via Webhook assíncrono validado por HMAC-SHA256
- [x] Persistir eventos via Outbox Pattern sem perda em caso de falha de fila`,
  },
  {
    id: 'tech',
    name: 'specs/especificacao-tecnica.md',
    role: 'Arquitetura & SLAs',
    updated: 'há 1h',
    raw: `# Especificação Técnica · FEAT-142

## Contratos & Limites
- Endpoint: POST /v1/pix/charge (Header obrigatório: Idempotency-Key)
- Lock distribuído: Redis SET NX EX 86400 (24h) + Lua release
- Gateway externo: Timeout 3000ms + Circuit Breaker (5 falhas -> OPEN 15s)
- Segurança: HMAC-SHA256 com timingSafeEqual no webhook`,
  },
  {
    id: 'tests',
    name: 'specs/plano-de-testes.md',
    role: '26 Cenários',
    updated: 'há 45m',
    raw: `# Plano de Testes · FEAT-142

## Cenários Críticos
1. Race condition: 5 requisições paralelas com mesma chave -> 1 única cobrança
2. Replay: nova chamada após geração -> retorna QR Code em cache sem chamar banco
3. Segurança: webhook com assinatura adulterada -> 401 imediato
4. Resiliência: 5 timeouts no gateway -> abre Circuit Breaker`,
  },
];

const criteria = [
  {
    id: 'c1',
    label: 'Cobrança única sob concorrência (5x paralelas)',
    targetNodeId: 'idempotency',
    stepLabel: '#04 · Idempotência',
  },
  {
    id: 'c2',
    label: 'Isolar gateway externo com timeout 3s + Circuit Breaker',
    targetNodeId: 'adapter',
    stepLabel: '#02 · Gateway Adapter',
  },
  {
    id: 'c3',
    label: 'Webhook validado por HMAC + processamento em fila',
    targetNodeId: 'webhook',
    stepLabel: '#03 · Webhook Handler',
  },
  {
    id: 'c4',
    label: 'Persistência transacional + Outbox sem perda de eventos',
    targetNodeId: 'schema',
    stepLabel: '#01 · Schema & Migration',
  },
];

const slas = [
  { label: 'Latência alvo', value: '< 300ms', icon: Zap },
  { label: 'Idempotência', value: 'TTL 24h', icon: Database },
  { label: 'Segurança', value: 'HMAC-SHA256', icon: Shield },
  { label: 'Timeout externo', value: '3.0s + CB', icon: Server },
];

export function ContextBriefingView({ flow, onJumpToStep }: ContextBriefingViewProps) {
  const [diagramMode, setDiagramMode] = useState<'architecture' | 'sequence'>('architecture');
  const [openDocId, setOpenDocId] = useState<string | null>(null);

  const openDoc = sourceDocs.find((d) => d.id === openDocId);
  const doneMap = Object.fromEntries(flow.nodes.map((n) => [n.id, n.status]));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <div className="text-xs font-mono text-indigo-500">
            ETAPA 00 · INTERPRETAÇÃO VISUAL DOS INSUMOS
          </div>
          <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 mt-0.5">
            O que esta atividade faz
          </h2>
        </div>

        {/* Source Docs Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {sourceDocs.map((doc) => {
            const isOpen = openDocId === doc.id;
            return (
              <button
                key={doc.id}
                onClick={() => setOpenDocId(isOpen ? null : doc.id)}
                className={`text-xs px-2.5 py-1 rounded-lg border flex items-center gap-1.5 transition-all cursor-pointer ${
                  isOpen
                    ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300'
                    : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-indigo-400" />
                <span className="font-mono">{doc.name.split('/').pop()}</span>
                {isOpen ? (
                  <ChevronUp className="w-3 h-3 opacity-70" />
                ) : (
                  <ChevronDown className="w-3 h-3 opacity-70" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Optional Collapsible Raw Markdown Preview */}
      {openDoc && (
        <div className="rounded-xl border border-indigo-500/30 bg-zinc-50 dark:bg-zinc-950 p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-300">
              {openDoc.name} · <span className="text-zinc-400 font-normal">{openDoc.role}</span>
            </span>
            <span className="text-[11px] font-mono text-zinc-400">Lido {openDoc.updated}</span>
          </div>
          <pre className="text-xs font-mono text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed m-0">
            {openDoc.raw}
          </pre>
        </div>
      )}

      {/* Before -> After + SLA Strip */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 p-3.5 flex items-center justify-between gap-3">
          <div className="space-y-1">
            <span className="text-[10px] font-mono uppercase tracking-wider text-rose-500">
              Antes
            </span>
            <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Checkout síncrono travava até 8s com risco de PIX duplicado
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-zinc-400 shrink-0" />
          <div className="space-y-1 text-right">
            <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-500">
              Depois
            </span>
            <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
              QR Code em &lt; 300ms + baixa assíncrona idempotente
            </div>
          </div>
        </div>

        <div className="md:col-span-6 grid grid-cols-2 sm:grid-cols-4 gap-2">
          {slas.map((sla) => {
            const Icon = sla.icon;
            return (
              <div
                key={sla.label}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 p-2.5 flex flex-col justify-between"
              >
                <Icon className="w-3.5 h-3.5 text-indigo-400 mb-1.5" />
                <div className="text-xs font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                  {sla.value}
                </div>
                <div className="text-[10px] text-zinc-500 dark:text-zinc-400">{sla.label}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive Visual Diagram */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/90 overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 bg-white/70 dark:bg-zinc-900/60">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Diagrama da Solução
            </span>
            <span className="text-[11px] text-zinc-400">
              clique em qualquer bloco para ir ao código
            </span>
          </div>

          <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100/70 dark:bg-zinc-950 p-0.5 text-[11px]">
            <button
              onClick={() => setDiagramMode('architecture')}
              className={`px-2.5 py-1 rounded-md font-medium flex items-center gap-1 cursor-pointer ${
                diagramMode === 'architecture'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-500'
              }`}
            >
              <Layers className="w-3 h-3" />
              Arquitetura
            </button>
            <button
              onClick={() => setDiagramMode('sequence')}
              className={`px-2.5 py-1 rounded-md font-medium flex items-center gap-1 cursor-pointer ${
                diagramMode === 'sequence'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                  : 'text-zinc-500'
              }`}
            >
              <GitMerge className="w-3 h-3" />
              Fluxo Passo a Passo
            </button>
          </div>
        </div>

        {diagramMode === 'architecture' ? (
          /* Clean Interactive Architecture Flow */
          <div className="p-5 overflow-x-auto">
            <div className="min-w-[640px] space-y-4">
              {/* Row 1: Synchronous Charge Flow */}
              <div className="flex items-center justify-between gap-2">
                <div className="w-28 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2.5 text-center">
                  <Smartphone className="w-4 h-4 text-zinc-400 mx-auto mb-1" />
                  <div className="text-xs font-semibold">Cliente</div>
                  <div className="text-[10px] font-mono text-zinc-400">Checkout</div>
                </div>

                <div className="flex-1 flex flex-col items-center">
                  <span className="text-[10px] font-mono text-indigo-500 mb-1">
                    POST /v1/pix + Key
                  </span>
                  <div className="w-full h-0.5 bg-indigo-500/50 relative">
                    <ArrowRight className="w-3.5 h-3.5 text-indigo-500 absolute -right-1.5 -top-[6px]" />
                  </div>
                </div>

                <button
                  onClick={() => onJumpToStep('endpoint')}
                  className="w-36 rounded-xl border border-indigo-500/40 hover:border-indigo-500 bg-white dark:bg-zinc-900 p-2.5 text-left transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between text-[10px] font-mono text-indigo-500">
                    <span>#05 · API</span>
                    <span>Zod</span>
                  </div>
                  <div className="text-xs font-semibold mt-0.5">PIX Controller</div>
                </button>

                <div className="flex-1 flex flex-col items-center">
                  <span className="text-[10px] font-mono text-emerald-500 mb-1">SET NX 24h</span>
                  <div className="w-full h-0.5 bg-emerald-500/50 relative">
                    <ArrowRight className="w-3.5 h-3.5 text-emerald-500 absolute -right-1.5 -top-[6px]" />
                  </div>
                </div>

                <button
                  onClick={() => onJumpToStep('idempotency')}
                  className="w-36 rounded-xl border border-indigo-500 bg-indigo-500/10 hover:bg-indigo-500/15 p-2.5 text-left transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between text-[10px] font-mono text-indigo-500">
                    <span>#04 · REDIS</span>
                    <span>Lock</span>
                  </div>
                  <div className="text-xs font-semibold mt-0.5">Idempotência</div>
                </button>

                <div className="flex-1 flex flex-col items-center">
                  <span className="text-[10px] font-mono text-amber-500 mb-1">Timeout 3s</span>
                  <div className="w-full h-0.5 bg-amber-500/50 relative">
                    <ArrowRight className="w-3.5 h-3.5 text-amber-500 absolute -right-1.5 -top-[6px]" />
                  </div>
                </div>

                <button
                  onClick={() => onJumpToStep('adapter')}
                  className="w-36 rounded-xl border border-emerald-500/40 hover:border-emerald-500 bg-white dark:bg-zinc-900 p-2.5 text-left transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between text-[10px] font-mono text-emerald-500">
                    <span>#02 · PORT</span>
                    <span>mTLS</span>
                  </div>
                  <div className="text-xs font-semibold mt-0.5">Gateway PIX</div>
                </button>
              </div>

              {/* Row 2: Async Webhook Settlement */}
              <div className="pt-3 border-t border-dashed border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                <div className="w-36 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2.5 flex items-center gap-2">
                  <Webhook className="w-4 h-4 text-violet-400 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold">Callback PIX</div>
                    <div className="text-[10px] font-mono text-zinc-400">Assíncrono</div>
                  </div>
                </div>

                <div className="flex-1 flex flex-col items-center">
                  <span className="text-[10px] font-mono text-violet-400 mb-1">HMAC-SHA256</span>
                  <div className="w-full h-0.5 bg-violet-500/50 relative">
                    <ArrowRight className="w-3.5 h-3.5 text-violet-500 absolute -right-1.5 -top-[6px]" />
                  </div>
                </div>

                <button
                  onClick={() => onJumpToStep('webhook')}
                  className="w-44 rounded-xl border border-emerald-500/40 hover:border-emerald-500 bg-white dark:bg-zinc-900 p-2.5 text-left transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between text-[10px] font-mono text-emerald-500">
                    <span>#03 · EDGE</span>
                    <span>Fast Ack</span>
                  </div>
                  <div className="text-xs font-semibold mt-0.5">Webhook → Fila pix.paid</div>
                </button>

                <div className="flex-1 flex flex-col items-center">
                  <span className="text-[10px] font-mono text-emerald-500 mb-1">Outbox Event</span>
                  <div className="w-full h-0.5 bg-emerald-500/50 relative">
                    <ArrowRight className="w-3.5 h-3.5 text-emerald-500 absolute -right-1.5 -top-[6px]" />
                  </div>
                </div>

                <button
                  onClick={() => onJumpToStep('schema')}
                  className="w-44 rounded-xl border border-emerald-500/40 hover:border-emerald-500 bg-white dark:bg-zinc-900 p-2.5 text-left transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between text-[10px] font-mono text-emerald-500">
                    <span>#01 · DB</span>
                    <span>Postgres</span>
                  </div>
                  <div className="text-xs font-semibold mt-0.5">pix_charges → PAID</div>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Clean 4-Step Sequence Flow */
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                num: '1',
                title: 'Requisição com Chave',
                desc: 'Cliente envia POST /v1/pix/charge com header Idempotency-Key.',
                step: 'endpoint',
              },
              {
                num: '2',
                title: 'Lock Atômico (Redis)',
                desc: 'SET NX reserva a chave por 24h; retentativas devolvem o QR em cache.',
                step: 'idempotency',
              },
              {
                num: '3',
                title: 'Emissão + Outbox',
                desc: 'Gateway gera QR Code (timeout 3s) e grava cobrança + evento no Postgres.',
                step: 'adapter',
              },
              {
                num: '4',
                title: 'Baixa via Webhook',
                desc: 'Assinatura HMAC validada na borda enfileira pix.paid e conclui o pedido.',
                step: 'webhook',
              },
            ].map((item) => (
              <button
                key={item.num}
                onClick={() => onJumpToStep(item.step)}
                className="text-left rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 hover:border-indigo-500 transition-all cursor-pointer space-y-1.5"
              >
                <span className="inline-flex w-5 h-5 rounded-full bg-indigo-500/15 text-indigo-500 text-[11px] font-mono font-bold items-center justify-center">
                  {item.num}
                </span>
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {item.title}
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  {item.desc}
                </p>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Acceptance Criteria -> Linked to Implementation Steps */}
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
          Critérios de Aceite → Onde está implementado
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {criteria.map((c) => {
            const status = doneMap[c.targetNodeId];
            return (
              <button
                key={c.id}
                onClick={() => onJumpToStep(c.targetNodeId)}
                className="text-left rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 hover:border-indigo-500/60 px-3 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 ${
                      status === 'done'
                        ? 'text-emerald-500'
                        : status === 'in_progress'
                          ? 'text-indigo-500'
                          : 'text-zinc-300 dark:text-zinc-700'
                    }`}
                  />
                  <span className="text-xs text-zinc-700 dark:text-zinc-200 truncate">
                    {c.label}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-indigo-500 shrink-0">
                  {c.stepLabel} →
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
