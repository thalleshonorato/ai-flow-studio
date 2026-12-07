import { useMemo } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  MarkerType,
  type NodeProps,
  type Node,
  type Edge,
} from '@xyflow/react';
import {
  CheckCircle2,
  Circle,
  Database,
  Globe,
  Cpu,
  FlaskConical,
  Plug,
  Sparkles,
  Loader2,
  GitCommitHorizontal,
} from 'lucide-react';
import type { FeatureFlowState, FlowNodeData, NodeLayer } from '../../types/flow';
import { CodeBlock } from '../shared/CodeBlock';
import { ReviewPanel } from '../shared/ReviewPanel';

interface SpatialDagViewProps {
  flow: FeatureFlowState;
  selectedId: string;
  onSelect: (id: string) => void;
  isDark: boolean;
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

type CustomFlowNode = Node<{
  flowNode: FlowNodeData;
  isSelected: boolean;
  onSelect: (id: string) => void;
}>;

function AgentNode({ data }: NodeProps<CustomFlowNode>) {
  const { flowNode, isSelected, onSelect } = data;
  const Icon = layerIcon[flowNode.layer];
  const isReview = flowNode.layer === 'review';
  const isDone = flowNode.status === 'done';
  const isActive = flowNode.status === 'in_progress';

  const borderClass = isSelected
    ? isReview
      ? 'border-violet-500 ring-2 ring-violet-500/25'
      : 'border-indigo-500 ring-2 ring-indigo-500/25'
    : isActive
      ? isReview
        ? 'border-violet-500/70'
        : 'border-indigo-500/70'
      : isDone
        ? 'border-emerald-500/40'
        : 'border-zinc-200 dark:border-zinc-800';

  const testPassed = isDone
    ? flowNode.tests.total
    : isActive
      ? flowNode.tests.passed
      : 0;

  return (
    <div
      onClick={() => onSelect(flowNode.id)}
      className={`w-[205px] rounded-xl border ${borderClass} ${
        isReview
          ? 'bg-gradient-to-br from-violet-500/10 via-white to-white dark:from-violet-500/15 dark:via-zinc-900 dark:to-zinc-900'
          : 'bg-white dark:bg-zinc-900/95'
      } px-3.5 py-3 shadow-sm hover:shadow-md transition-all cursor-pointer`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!w-2 !h-2 !bg-zinc-400 dark:!bg-zinc-600 !border-0"
      />

      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5">
          <Icon
            className={`w-3.5 h-3.5 ${
              isReview
                ? 'text-violet-500'
                : isDone
                  ? 'text-emerald-500'
                  : isActive
                    ? 'text-indigo-500'
                    : 'text-zinc-400'
            }`}
          />
          <span className="text-[11px] font-mono font-medium text-zinc-500 dark:text-zinc-400">
            {flowNode.stepNumber}
          </span>
        </div>

        {isDone ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
        ) : isActive ? (
          <Loader2 className={`w-4 h-4 animate-spin ${isReview ? 'text-violet-500' : 'text-indigo-500'}`} />
        ) : (
          <Circle className="w-3.5 h-3.5 text-zinc-300 dark:text-zinc-700" />
        )}
      </div>

      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
        {flowNode.title}
      </div>

      <div className="mt-2.5 flex items-center justify-between text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
        <span>{isReview ? `Score ${isDone ? flowNode.reviewScore : '—'}` : `${flowNode.files.length} arq`}</span>
        <span>
          {isReview
            ? isDone
              ? 'Aprovado'
              : isActive
                ? 'Auditando'
                : 'Portão'
            : `✓ ${testPassed}/${flowNode.tests.total}`}
        </span>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!w-2 !h-2 !bg-zinc-400 dark:!bg-zinc-600 !border-0"
      />
    </div>
  );
}

const nodeTypes = { agentNode: AgentNode };

export function SpatialDagView({ flow, selectedId, onSelect, isDark }: SpatialDagViewProps) {
  const selectedNode = flow.nodes.find((n) => n.id === selectedId) || flow.nodes[0];

  const rfNodes: CustomFlowNode[] = useMemo(
    () =>
      flow.nodes.map((n) => ({
        id: n.id,
        type: 'agentNode',
        position: n.position,
        data: {
          flowNode: n,
          isSelected: n.id === selectedId,
          onSelect,
        },
      })),
    [flow.nodes, selectedId, onSelect]
  );

  const rfEdges: Edge[] = useMemo(() => {
    const list: Edge[] = [];
    flow.nodes.forEach((target) => {
      target.dependsOn.forEach((srcId) => {
        const src = flow.nodes.find((n) => n.id === srcId);
        if (!src) return;
        const isDoneEdge = src.status === 'done' && target.status === 'done';
        const isActiveEdge = src.status === 'done' && target.status === 'in_progress';
        const isReviewEdge = target.layer === 'review';

        const color = isDoneEdge
          ? '#10b981'
          : isActiveEdge
            ? isReviewEdge
              ? '#8b5cf6'
              : '#6366f1'
            : isDark
              ? '#3f3f46'
              : '#d4d4d8';

        list.push({
          id: `${srcId}->${target.id}`,
          source: srcId,
          target: target.id,
          type: 'smoothstep',
          animated: isActiveEdge,
          style: { stroke: color, strokeWidth: isDoneEdge || isActiveEdge ? 2.2 : 1.5 },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color,
            width: 16,
            height: 16,
          },
        });
      });
    });
    return list;
  }, [flow.nodes, isDark]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
      {/* Left: Interactive React Flow Canvas */}
      <div className="lg:col-span-8 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 overflow-hidden flex flex-col min-h-[540px]">
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Grafo de Execução · React Flow
            </span>
            <span className="text-xs font-mono text-zinc-400">arraste ou dê zoom</span>
          </div>
          <div className="flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Feito
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-indigo-500" />
              Codando
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-violet-500" />
              Revisão AI
            </span>
          </div>
        </div>

        <div className="flex-1 w-full h-[490px]">
          <ReactFlow
            nodes={rfNodes}
            edges={rfEdges}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.28 }}
            proOptions={{ hideAttribution: true }}
            nodesDraggable={false}
            nodesConnectable={false}
          >
            <Background
              gap={20}
              size={1}
              color={isDark ? '#27272a' : '#e4e4e7'}
            />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
      </div>

      {/* Right: Clean Inspector */}
      <aside className="lg:col-span-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 p-4 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-zinc-400">#{selectedNode.stepNumber}</span>
              <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                {selectedNode.agent}
              </span>
            </div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mt-1">
              {selectedNode.title}
            </h3>
          </div>
          <span className="text-xs font-mono text-zinc-400">{selectedNode.duration}</span>
        </div>

        {/* Approach chips */}
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-400 mb-2">
            Abordagem
          </div>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {selectedNode.approach.map((tag) => (
              <span
                key={tag}
                className="text-xs px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800/90 text-zinc-700 dark:text-zinc-200 font-medium"
              >
                {tag}
              </span>
            ))}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            {selectedNode.summary}
          </p>
        </div>

        {/* If Review Node, show Review Scorecard */}
        {selectedNode.layer === 'review' ? (
          <ReviewPanel reviewNode={selectedNode} />
        ) : (
          <>
            {/* Files */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Arquivos
                </span>
                <span className="text-xs font-mono flex items-center gap-1 text-zinc-500">
                  <GitCommitHorizontal className="w-3.5 h-3.5" />
                  <span className="text-emerald-500">+{selectedNode.diff.add}</span>
                  <span className="text-rose-500">-{selectedNode.diff.del}</span>
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selectedNode.files.map((f) => (
                  <span
                    key={f}
                    className="text-xs font-mono px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300"
                  >
                    {f}
                  </span>
                ))}
              </div>
            </div>

            {/* Code snippet */}
            <CodeBlock
              code={selectedNode.snippet}
              filename={selectedNode.files[0]}
              language={selectedNode.language}
            />
          </>
        )}
      </aside>
    </div>
  );
}
