import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Cpu,
  Database,
  Eye,
  EyeOff,
  FileCode2,
  FlaskConical,
  GitCommitHorizontal,
  Globe,
  Loader2,
  Maximize2,
  Minus,
  Plug,
  Plus,
  Radio,
  Sparkles,
  X,
} from 'lucide-react';
import type { FeatureFlowState, FlowNodeData, NodeLayer } from '../../types/flow';

interface MacroWebViewProps {
  flow: FeatureFlowState;
  selectedId: string;
  onSelect: (id: string) => void;
  onEnterDetail: (id: string) => void;
  latestLogText?: string;
  isDark: boolean;
}

const CANVAS_W = 1660;
const CANVAS_H = 760;

interface Point {
  x: number;
  y: number;
}

const NODE_POSITIONS: Record<string, Point> = {
  context: { x: 140, y: 380 },
  schema: { x: 405, y: 218 },
  adapter: { x: 405, y: 542 },
  webhook: { x: 705, y: 196 },
  idempotency: { x: 700, y: 518 },
  endpoint: { x: 995, y: 266 },
  e2e: { x: 1005, y: 534 },
  'agentic-review': { x: 1265, y: 380 },
  'git-push': { x: 1525, y: 380 },
};

// Angles (in degrees) where each node's topic satellites radiate so they never overlap cards or threads
const SATELLITE_ANGLES: Record<string, number[]> = {
  schema: [-126, -90, -54],
  adapter: [126, 90, 54],
  webhook: [-126, -90, -54],
  idempotency: [126, 90, 54],
  endpoint: [-126, -90, -54],
  e2e: [126, 90, 54],
  'agentic-review': [-120, -60, 60, 120],
  'git-push': [-126, -90, -54],
};

const BOTTOM_SATELLITE_NODES = new Set(['adapter', 'idempotency', 'e2e']);

const layerIcon: Record<NodeLayer, typeof Database> = {
  db: Database,
  adapter: Plug,
  domain: Cpu,
  api: Globe,
  test: FlaskConical,
  review: Sparkles,
  git: GitCommitHorizontal,
};

const layerLabel: Record<NodeLayer, string> = {
  db: 'Persistência',
  adapter: 'Integração',
  domain: 'Domínio',
  api: 'API & Borda',
  test: 'Qualidade',
  review: 'Auditoria AI',
  git: 'Entrega Git',
};

function computeNodePositions(nodes: FlowNodeData[]): Record<string, Point> {
  const allCurated = nodes.length > 0 && nodes.every((n) => Boolean(NODE_POSITIONS[n.id]));
  if (allCurated) return NODE_POSITIONS;

  const positions: Record<string, Point> = { context: { x: 140, y: 380 } };
  const depthMap = new Map<string, number>();

  const getDepth = (id: string, visiting = new Set<string>()): number => {
    if (depthMap.has(id)) return depthMap.get(id)!;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const node = nodes.find((n) => n.id === id);
    if (!node || !node.dependsOn || node.dependsOn.length === 0) {
      depthMap.set(id, 0);
      return 0;
    }
    const maxParent = Math.max(...node.dependsOn.map((dep) => getDepth(dep, visiting)));
    const d = maxParent + 1;
    depthMap.set(id, d);
    return d;
  };

  nodes.forEach((n) => getDepth(n.id));

  const cols = new Map<number, FlowNodeData[]>();
  nodes.forEach((n) => {
    const col = depthMap.get(n.id) ?? 0;
    cols.set(col, [...(cols.get(col) || []), n]);
  });

  const sortedCols = [...cols.keys()].sort((a, b) => a - b);
  sortedCols.forEach((col, colIdx) => {
    const colNodes = cols.get(col) || [];
    const x = 405 + colIdx * 285;
    const spacing = colNodes.length > 1 ? 260 : 0;
    const startY = 380 - ((colNodes.length - 1) * spacing) / 2;
    colNodes.forEach((n, rowIdx) => {
      positions[n.id] = { x, y: startY + rowIdx * spacing };
    });
  });

  return positions;
}

function getBezierPath(from: Point, to: Point): string {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const curvature = Math.max(70, Math.abs(dx) * 0.45);
  const c1x = from.x + curvature;
  const c1y = from.y + dy * 0.08;
  const c2x = to.x - curvature;
  const c2y = to.y - dy * 0.08;
  return `M ${from.x} ${from.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${to.x} ${to.y}`;
}

function getSatellitePos(origin: Point, angleDeg: number, rx = 136, ry = 112): Point {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: origin.x + Math.cos(rad) * rx,
    y: origin.y + Math.sin(rad) * ry,
  };
}

export function MacroWebView({
  flow,
  selectedId,
  onSelect,
  onEnterDetail,
  latestLogText,
  isDark,
}: MacroWebViewProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 0.92 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0, originX: 0, originY: 0 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [showPending, setShowPending] = useState<boolean>(true);
  const [peekOpen, setPeekOpen] = useState<boolean>(true);

  const activeNode = useMemo(
    () => flow.nodes.find((n) => n.status === 'in_progress') || null,
    [flow.nodes]
  );

  const isAllDone = useMemo(
    () => flow.nodes.every((n) => n.status === 'done'),
    [flow.nodes]
  );

  const completedCount = useMemo(
    () => flow.nodes.filter((n) => n.status === 'done').length,
    [flow.nodes]
  );

  const progressPct = Math.round((completedCount / flow.nodes.length) * 100);

  const selectedNode: FlowNodeData | null = useMemo(
    () => flow.nodes.find((n) => n.id === selectedId) || null,
    [flow.nodes, selectedId]
  );

  const fitToViewport = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const padX = 48;
    const padY = 88;
    const scaleX = (width - padX) / CANVAS_W;
    const scaleY = (height - padY) / CANVAS_H;
    const nextScale = Math.max(0.45, Math.min(1.12, Math.min(scaleX, scaleY)));
    const nextX = (width - CANVAS_W * nextScale) / 2;
    const nextY = (height - CANVAS_H * nextScale) / 2 + 8;
    setTransform({ x: nextX, y: nextY, scale: nextScale });
  }, []);

  useEffect(() => {
    fitToViewport();
    const handleResize = () => fitToViewport();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [fitToViewport]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-web-interactive="true"]')) return;
    setIsPanning(true);
    panStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      originX: transform.x,
      originY: transform.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPanning) return;
    const dx = e.clientX - panStartRef.current.x;
    const dy = e.clientY - panStartRef.current.y;
    setTransform((prev) => ({
      ...prev,
      x: panStartRef.current.originX + dx,
      y: panStartRef.current.originY + dy,
    }));
  };

  const handlePointerUp = () => {
    setIsPanning(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-web-scrollable="true"]')) return;
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cursorX = e.clientX - rect.left;
    const cursorY = e.clientY - rect.top;

    const factor = e.deltaY < 0 ? 1.09 : 0.92;
    setTransform((prev) => {
      const nextScale = Math.max(0.42, Math.min(1.65, prev.scale * factor));
      const ratio = nextScale / prev.scale;
      return {
        scale: nextScale,
        x: cursorX - (cursorX - prev.x) * ratio,
        y: cursorY - (cursorY - prev.y) * ratio,
      };
    });
  };

  const zoomBy = (delta: number) => {
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    setTransform((prev) => {
      const nextScale = Math.max(0.42, Math.min(1.65, prev.scale + delta));
      const ratio = nextScale / prev.scale;
      return {
        scale: nextScale,
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
      };
    });
  };

  const nodePositions = useMemo(() => computeNodePositions(flow.nodes), [flow.nodes]);

  // Build all web edges: context -> root nodes, and dependsOn -> target
  const webEdges = useMemo(() => {
    const edges: {
      id: string;
      fromId: string;
      toId: string;
      from: Point;
      to: Point;
      path: string;
      state: 'done' | 'active' | 'pending';
      isReview: boolean;
    }[] = [];

    flow.nodes.forEach((node) => {
      const targetPos = nodePositions[node.id] || node.position;
      const sources = node.dependsOn.length === 0 ? ['context'] : node.dependsOn;

      sources.forEach((srcId) => {
        const srcPos = nodePositions[srcId];
        if (!srcPos) return;
        const srcNode = flow.nodes.find((n) => n.id === srcId);
        const srcDone = srcId === 'context' || srcNode?.status === 'done';

        const state: 'done' | 'active' | 'pending' =
          srcDone && node.status === 'done'
            ? 'done'
            : srcDone && node.status === 'in_progress'
              ? 'active'
              : 'pending';

        edges.push({
          id: `${srcId}->${node.id}`,
          fromId: srcId,
          toId: node.id,
          from: srcPos,
          to: targetPos,
          path: getBezierPath(srcPos, targetPos),
          state,
          isReview: node.layer === 'review',
        });
      });
    });

    return edges;
  }, [flow.nodes, nodePositions]);

  const handleNodeClick = (id: string) => {
    onSelect(id);
    setPeekOpen(true);
  };

  return (
    <div
      ref={viewportRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      className={`relative w-full h-[calc(100vh-3.5rem-2.75rem)] overflow-hidden select-none ${
        isPanning ? 'cursor-grabbing' : 'cursor-grab'
      } ${
        isDark
          ? 'bg-[#07080d]'
          : 'bg-[#f6f7fb]'
      }`}
    >
      {/* Ambient Radial Nebula / Atmospheric Backdrop */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className={`absolute -top-32 left-1/4 w-[620px] h-[620px] rounded-full blur-[130px] transition-opacity duration-700 ${
            isDark ? 'bg-indigo-600/15' : 'bg-indigo-400/15'
          }`}
        />
        <div
          className={`absolute -bottom-32 right-1/4 w-[540px] h-[540px] rounded-full blur-[130px] transition-opacity duration-700 ${
            isDark ? 'bg-violet-600/12' : 'bg-violet-400/12'
          }`}
        />
        <div
          className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[780px] h-[420px] rounded-full blur-[150px] ${
            isDark ? 'bg-emerald-500/7' : 'bg-emerald-400/10'
          }`}
        />
        {/* Subtle Dot Matrix */}
        <div
          className="absolute inset-0 opacity-45"
          style={{
            backgroundImage: isDark
              ? 'radial-gradient(rgba(148,163,184,0.16) 1px, transparent 1px)'
              : 'radial-gradient(rgba(100,116,139,0.22) 1px, transparent 1px)',
            backgroundSize: '26px 26px',
          }}
        />
      </div>

      {/* Transformed Living Web Stage */}
      <div
        style={{
          width: CANVAS_W,
          height: CANVAS_H,
          transform: `translate3d(${transform.x}px, ${transform.y}px, 0) scale(${transform.scale})`,
          transformOrigin: '0 0',
        }}
        className="relative will-change-transform"
      >
        {/* SVG Layer: Web Rings, Dependency Silk Threads, Signal Particles, Satellite Filaments */}
        <svg
          width={CANVAS_W}
          height={CANVAS_H}
          viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
          className="absolute inset-0 pointer-events-none overflow-visible"
        >
          <defs>
            <filter id="glow-indigo" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="glow-emerald" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <linearGradient id="grad-done" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.95" />
            </linearGradient>
            <linearGradient id="grad-active" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.8" />
              <stop offset="50%" stopColor="#6366f1" stopOpacity="1" />
              <stop offset="100%" stopColor="#818cf8" stopOpacity="1" />
            </linearGradient>
            <linearGradient id="grad-review" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#6366f1" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#a855f7" stopOpacity="1" />
            </linearGradient>
          </defs>

          {/* Subtle Concentric Web Rings radiating from the center of the constellation */}
          {[220, 410, 610, 810].map((r) => (
            <circle
              key={r}
              cx={830}
              cy={380}
              r={r}
              fill="none"
              stroke={isDark ? 'rgba(148, 163, 184, 0.055)' : 'rgba(100, 116, 139, 0.08)'}
              strokeWidth={1}
              strokeDasharray="4 8"
            />
          ))}

          {/* Gossamer Satellite Threads for Materialized Nodes */}
          {flow.nodes.map((node) => {
            if (node.status === 'pending') return null;
            const origin = nodePositions[node.id] || node.position;
            const angles = SATELLITE_ANGLES[node.id] || [-110, -70, -30];
            const isActive = node.status === 'in_progress';
            const isReview = node.layer === 'review';
            const strokeColor = isActive
              ? isReview
                ? 'rgba(168, 85, 247, 0.45)'
                : 'rgba(99, 102, 241, 0.45)'
              : isDark
                ? 'rgba(16, 185, 129, 0.28)'
                : 'rgba(16, 185, 129, 0.35)';

            return node.approach.slice(0, angles.length).map((tag, idx) => {
              const sat = getSatellitePos(origin, angles[idx]);
              const mx = (origin.x + sat.x) / 2;
              const my = (origin.y + sat.y) / 2 - (angles[idx] < 0 ? 12 : -12);
              const d = `M ${origin.x} ${origin.y} Q ${mx} ${my}, ${sat.x} ${sat.y}`;
              return (
                <motion.path
                  key={`${node.id}-sat-line-${tag}`}
                  d={d}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={1.2}
                  strokeDasharray="3 4"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.7, delay: 0.12 * idx, ease: 'easeOut' }}
                />
              );
            });
          })}

          {/* Primary Dependency Web Threads */}
          {webEdges.map((edge) => {
            if (edge.state === 'pending' && !showPending) return null;

            const isHighlighted =
              hoveredId !== null && (edge.fromId === hoveredId || edge.toId === hoveredId);
            const isDimmed = hoveredId !== null && !isHighlighted;

            if (edge.state === 'pending') {
              return (
                <path
                  key={edge.id}
                  d={edge.path}
                  fill="none"
                  stroke={isDark ? 'rgba(113, 113, 122, 0.24)' : 'rgba(161, 161, 170, 0.42)'}
                  strokeWidth={1.4}
                  strokeDasharray="5 6"
                  style={{ opacity: isDimmed ? 0.25 : 1, transition: 'opacity 200ms' }}
                />
              );
            }

            const strokeUrl =
              edge.state === 'done'
                ? 'url(#grad-done)'
                : edge.isReview
                  ? 'url(#grad-review)'
                  : 'url(#grad-active)';

            const particleColor =
              edge.state === 'done'
                ? '#34d399'
                : edge.isReview
                  ? '#c084fc'
                  : '#818cf8';

            return (
              <g
                key={edge.id}
                style={{ opacity: isDimmed ? 0.25 : 1, transition: 'opacity 200ms' }}
              >
                {/* Soft Glow Underlay */}
                <motion.path
                  d={edge.path}
                  fill="none"
                  stroke={particleColor}
                  strokeOpacity={edge.state === 'active' ? 0.28 : 0.14}
                  strokeWidth={edge.state === 'active' ? 7 : 5}
                  filter={edge.state === 'done' ? 'url(#glow-emerald)' : 'url(#glow-indigo)'}
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.85, ease: 'easeInOut' }}
                />

                {/* Core Silk Thread */}
                <motion.path
                  d={edge.path}
                  fill="none"
                  stroke={strokeUrl}
                  strokeWidth={isHighlighted ? 3 : edge.state === 'active' ? 2.5 : 2}
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.85, ease: 'easeInOut' }}
                />

                {/* Traveling Energy Pulses */}
                {edge.state === 'active' && (
                  <>
                    <circle r="4" fill={particleColor} filter="url(#glow-indigo)">
                      <animateMotion dur="1.7s" repeatCount="indefinite" path={edge.path} />
                    </circle>
                    <circle r="2.6" fill="#ffffff" opacity="0.9">
                      <animateMotion
                        dur="1.7s"
                        begin="-0.85s"
                        repeatCount="indefinite"
                        path={edge.path}
                      />
                    </circle>
                  </>
                )}

                {edge.state === 'done' && (
                  <circle r="2.4" fill="#34d399" opacity="0.75">
                    <animateMotion dur="4.2s" repeatCount="indefinite" path={edge.path} />
                  </circle>
                )}
              </g>
            );
          })}
        </svg>

        {/* Origin Hub: Contexto & Specs */}
        <motion.button
          data-web-interactive="true"
          onClick={() => handleNodeClick('context')}
          onDoubleClick={() => onEnterDetail('context')}
          onMouseEnter={() => setHoveredId('context')}
          onMouseLeave={() => setHoveredId(null)}
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          whileHover={{ scale: 1.05 }}
          style={{
            left: NODE_POSITIONS.context.x,
            top: NODE_POSITIONS.context.y,
          }}
          className={`absolute -translate-x-1/2 -translate-y-1/2 w-[174px] rounded-2xl p-3.5 text-left border backdrop-blur-xl transition-shadow cursor-pointer ${
            selectedId === 'context'
              ? 'border-indigo-500 ring-2 ring-indigo-500/30 shadow-lg shadow-indigo-500/20'
              : isDark
                ? 'border-indigo-500/35 bg-zinc-900/85 hover:border-indigo-400/70'
                : 'border-indigo-300 bg-white/90 hover:border-indigo-500 shadow-sm'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-indigo-500 font-semibold">
              <BookOpen className="w-3.5 h-3.5" />
              Origem
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-indigo-500/15 text-indigo-400">
              3 docs
            </span>
          </div>
          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-50">
            Contexto & Specs
          </div>
          <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 mt-1 truncate">
            {flow.specPath}
          </div>
        </motion.button>

        {/* Flow Nodes + Organic Topic Satellites */}
        <AnimatePresence>
          {flow.nodes.map((node) => {
            const pos = nodePositions[node.id] || node.position;
            const isDone = node.status === 'done';
            const isActive = node.status === 'in_progress';
            const isPending = node.status === 'pending';
            const isReview = node.layer === 'review';
            const isSelected = selectedId === node.id;
            const Icon = layerIcon[node.layer];

            if (isPending && !showPending) return null;

            const angles = SATELLITE_ANGLES[node.id] || [-110, -70, -30];
            const testPassed = isDone ? node.tests.total : isActive ? node.tests.passed : 0;
            const testPct =
              node.tests.total > 0 ? Math.round((testPassed / node.tests.total) * 100) : 0;

            return (
              <div key={node.id}>
                {/* Topic Satellites (bloom when node materializes!) */}
                {!isPending &&
                  node.approach.slice(0, angles.length).map((tag, idx) => {
                    const sat = getSatellitePos(pos, angles[idx]);
                    return (
                      <motion.div
                        key={`${node.id}-sat-${tag}`}
                        initial={{ scale: 0, opacity: 0, y: 0 }}
                        animate={{
                          scale: 1,
                          opacity: 1,
                          y: [0, idx % 2 === 0 ? -3 : 3, 0],
                        }}
                        exit={{ scale: 0, opacity: 0 }}
                        transition={{
                          scale: {
                            type: 'spring',
                            stiffness: 260,
                            damping: 20,
                            delay: 0.1 + idx * 0.08,
                          },
                          opacity: { duration: 0.35, delay: 0.1 + idx * 0.08 },
                          y: {
                            duration: 3.4 + idx * 0.6,
                            repeat: Infinity,
                            ease: 'easeInOut',
                            delay: idx * 0.3,
                          },
                        }}
                        style={{ left: sat.x, top: sat.y }}
                        className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1 rounded-full text-[10px] font-mono font-medium whitespace-nowrap border backdrop-blur-md ${
                          isActive
                            ? isReview
                              ? 'border-violet-500/40 bg-violet-500/15 text-violet-300 dark:text-violet-200'
                              : 'border-indigo-500/40 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200'
                            : isDark
                              ? 'border-emerald-500/25 bg-zinc-900/80 text-zinc-300'
                              : 'border-emerald-500/30 bg-white/90 text-zinc-700 shadow-xs'
                        }`}
                      >
                        {tag}
                      </motion.div>
                    );
                  })}

                {/* Main Topic Node */}
                <motion.div
                  layout
                  initial={{ scale: 0.65, opacity: 0 }}
                  animate={{
                    scale: isActive ? 1.04 : 1,
                    opacity: isPending ? 0.48 : 1,
                  }}
                  exit={{ scale: 0.65, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 240, damping: 22 }}
                  style={{ left: pos.x, top: pos.y }}
                  className="absolute -translate-x-1/2 -translate-y-1/2"
                >
                  {/* Active Breathing Halo & Ripple */}
                  {isActive && (
                    <>
                      <motion.div
                        aria-hidden
                        className={`pointer-events-none absolute -inset-5 rounded-[28px] blur-2xl ${
                          isReview ? 'bg-violet-500/35' : 'bg-indigo-500/35'
                        }`}
                        animate={{ opacity: [0.45, 0.85, 0.45], scale: [0.96, 1.04, 0.96] }}
                        transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                      />
                      <motion.div
                        aria-hidden
                        className={`pointer-events-none absolute -inset-2 rounded-[22px] border-2 ${
                          isReview ? 'border-violet-400/50' : 'border-indigo-400/50'
                        }`}
                        initial={{ scale: 0.95, opacity: 0.8 }}
                        animate={{ scale: 1.14, opacity: 0 }}
                        transition={{ duration: 2.1, repeat: Infinity, ease: 'easeOut' }}
                      />
                    </>
                  )}

                  <motion.button
                    data-web-interactive="true"
                    onClick={() => handleNodeClick(node.id)}
                    onDoubleClick={() => onEnterDetail(node.id)}
                    onMouseEnter={() => setHoveredId(node.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    whileHover={{ scale: 1.03, y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    className={`relative w-[214px] rounded-2xl p-3.5 text-left border backdrop-blur-xl transition-all cursor-pointer ${
                      isSelected
                        ? isReview
                          ? 'border-violet-500 ring-2 ring-violet-500/30 shadow-xl shadow-violet-500/20'
                          : 'border-indigo-500 ring-2 ring-indigo-500/30 shadow-xl shadow-indigo-500/20'
                        : isActive
                          ? isReview
                            ? 'border-violet-500/80 shadow-xl shadow-violet-500/25'
                            : 'border-indigo-500/80 shadow-xl shadow-indigo-500/25'
                          : isDone
                            ? isDark
                              ? 'border-emerald-500/35 hover:border-emerald-400/70'
                              : 'border-emerald-500/45 hover:border-emerald-500'
                            : isDark
                              ? 'border-dashed border-zinc-700/80 hover:border-zinc-500'
                              : 'border-dashed border-zinc-300 hover:border-zinc-400'
                    } ${
                      isReview
                        ? isDark
                          ? 'bg-gradient-to-br from-violet-950/85 via-zinc-900/90 to-zinc-900/95'
                          : 'bg-gradient-to-br from-violet-50 via-white to-white'
                        : isDark
                          ? 'bg-zinc-900/88'
                          : 'bg-white/92 shadow-sm'
                    }`}
                  >
                    {/* Header Row */}
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-1.5">
                        <div
                          className={`w-6 h-6 rounded-lg flex items-center justify-center ${
                            isActive
                              ? isReview
                                ? 'bg-violet-500/20 text-violet-400'
                                : 'bg-indigo-500/20 text-indigo-400'
                              : isDone
                                ? 'bg-emerald-500/15 text-emerald-500'
                                : 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          {node.stepNumber} · {layerLabel[node.layer]}
                        </span>
                      </div>

                      {isDone ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : isActive ? (
                        <Loader2
                          className={`w-4 h-4 animate-spin shrink-0 ${
                            isReview ? 'text-violet-400' : 'text-indigo-400'
                          }`}
                        />
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                      )}
                    </div>

                    {/* Title */}
                    <div className="text-[13px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 truncate">
                      {node.title}
                    </div>

                    {/* Agent & Metrics */}
                    <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                      <span>{node.agent}</span>
                      <span className="flex items-center gap-1">
                        {isReview ? (
                          <span>
                            {isDone ? `Score ${node.reviewScore}` : isActive ? 'Auditando' : 'Portão'}
                          </span>
                        ) : node.layer === 'git' ? (
                          <span>
                            {node.repoReleases?.length ?? 3} repos ·{' '}
                            {isDone ? 'PRs abertos' : isActive ? 'Validar' : 'Fila'}
                          </span>
                        ) : (
                          <>
                            <span>{node.fileChanges.length} arq</span>
                            <span>·</span>
                            <span className={isDone ? 'text-emerald-500' : ''}>
                              {testPassed}/{node.tests.total}
                            </span>
                          </>
                        )}
                      </span>
                    </div>

                    {/* Micro Progress Bar for Active / Done */}
                    {!isPending && (
                      <div className="mt-2.5 h-1 w-full rounded-full bg-zinc-200/80 dark:bg-zinc-800 overflow-hidden">
                        <motion.div
                          className={`h-full rounded-full ${
                            isDone
                              ? 'bg-emerald-500'
                              : isReview
                                ? 'bg-violet-500'
                                : 'bg-indigo-500'
                          }`}
                          initial={{ width: 0 }}
                          animate={{
                            width: isDone
                              ? '100%'
                              : isReview && node.reviewChecks
                                ? `${Math.round(
                                    (node.reviewChecks.filter((c) => c.status === 'passed').length /
                                      node.reviewChecks.length) *
                                      100
                                  )}%`
                                : `${Math.max(18, testPct)}%`,
                          }}
                          transition={{ duration: 0.6, ease: 'easeOut' }}
                        />
                      </div>
                    )}
                  </motion.button>

                  {/* Live Execution Floating Pill (placed opposite the node's satellites) */}
                  {isActive && (
                    <motion.div
                      initial={{ opacity: 0, y: BOTTOM_SATELLITE_NODES.has(node.id) ? 4 : -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`pointer-events-none absolute left-1/2 -translate-x-1/2 ${
                        BOTTOM_SATELLITE_NODES.has(node.id)
                          ? 'bottom-[calc(100%+10px)]'
                          : 'top-[calc(100%+10px)]'
                      } flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-medium whitespace-nowrap shadow-lg border ${
                        isReview
                          ? 'bg-violet-500 text-white border-violet-400/50'
                          : node.layer === 'git'
                            ? 'bg-cyan-600 text-white border-cyan-400/50'
                            : 'bg-indigo-500 text-white border-indigo-400/50'
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                      <span>
                        {node.layer === 'git'
                          ? `Aguardando sua validação · ${node.repoReleases?.length ?? 3} repos`
                          : `Executando agora · ${node.duration}`}
                      </span>
                    </motion.div>
                  )}
                </motion.div>
              </div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* UNIFIED TOP HUD BAR: Progress (Left) · Live Beacon (Center) · Visibility Toggle (Right) */}
      <div className="pointer-events-none absolute top-3.5 inset-x-4 z-20 flex items-center justify-between gap-3">
        {/* Left: Macro Progress */}
        <div
          data-web-interactive="true"
          className="pointer-events-auto flex items-center gap-3 px-3.5 py-2 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/90 bg-white/80 dark:bg-zinc-950/75 backdrop-blur-xl shadow-sm shrink-0"
        >
          <div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
              Progresso da Teia
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {completedCount}/{flow.nodes.length} etapas
              </span>
              <span className="text-[11px] font-mono text-emerald-500">{progressPct}%</span>
            </div>
          </div>
          <div className="w-16 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-indigo-500 to-violet-500"
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
            />
          </div>
        </div>

        {/* Center: Live Execution Beacon */}
        <div
          data-web-interactive="true"
          className="hidden md:flex flex-1 justify-center min-w-0"
        >
          <AnimatePresence mode="wait">
            {isAllDone ? (
              <motion.button
                key="done-beacon"
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                onClick={() => onEnterDetail('git-push')}
                className="pointer-events-auto flex items-center gap-2.5 px-4 py-2 rounded-full border border-emerald-500/40 bg-emerald-500/10 dark:bg-emerald-950/60 backdrop-blur-xl text-xs font-medium text-emerald-700 dark:text-emerald-300 shadow-lg shadow-emerald-500/10 cursor-pointer hover:bg-emerald-500/20 transition-colors max-w-full"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="truncate">Commit & Push concluído · Entrega finalizada</span>
                <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
              </motion.button>
            ) : activeNode ? (
              <motion.button
                key={activeNode.id}
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                onClick={() => {
                  onSelect(activeNode.id);
                  setPeekOpen(true);
                }}
                className="pointer-events-auto flex items-center gap-2.5 px-4 py-2 rounded-full border border-indigo-500/40 bg-white/85 dark:bg-zinc-950/80 backdrop-blur-xl shadow-lg shadow-indigo-500/10 cursor-pointer hover:border-indigo-500 transition-colors max-w-[460px] min-w-0"
              >
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-indigo-500" />
                </span>
                <Radio className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 shrink-0">
                  {activeNode.agent}
                </span>
                <span className="text-xs text-zinc-400 shrink-0">·</span>
                <span className="text-xs text-zinc-600 dark:text-zinc-300 truncate">
                  {latestLogText || activeNode.title}
                </span>
              </motion.button>
            ) : null}
          </AnimatePresence>
        </div>

        {/* Right: Web Visibility Toggle */}
        <button
          data-web-interactive="true"
          onClick={() => setShowPending((v) => !v)}
          className="pointer-events-auto flex items-center gap-1.5 px-3 py-2 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/90 bg-white/80 dark:bg-zinc-950/75 backdrop-blur-xl text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-indigo-500 transition-colors cursor-pointer shadow-sm shrink-0"
          title="Alternar exibição de etapas futuras"
        >
          {showPending ? (
            <>
              <Eye className="w-3.5 h-3.5 text-indigo-500" />
              <span>Mapa completo</span>
            </>
          ) : (
            <>
              <EyeOff className="w-3.5 h-3.5 text-emerald-500" />
              <span>Crescimento ao vivo</span>
            </>
          )}
        </button>
      </div>

      {/* BOTTOM-LEFT CAMERA CONTROLS */}
      <div
        data-web-interactive="true"
        className="absolute bottom-4 left-4 z-20 flex items-center gap-2"
      >
        <div className="flex items-center rounded-xl border border-zinc-200/80 dark:border-zinc-800/90 bg-white/80 dark:bg-zinc-950/75 backdrop-blur-xl overflow-hidden shadow-sm">
          <button
            onClick={() => zoomBy(-0.14)}
            className="p-2 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Diminuir zoom"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="px-2 text-[11px] font-mono text-zinc-500 dark:text-zinc-400 min-w-[44px] text-center">
            {Math.round(transform.scale * 100)}%
          </span>
          <button
            onClick={() => zoomBy(0.14)}
            className="p-2 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Aumentar zoom"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-800" />
          <button
            onClick={fitToViewport}
            className="p-2 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Ajustar teia à tela"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <span className="hidden xl:inline-block text-[11px] font-mono text-zinc-500 dark:text-zinc-400 px-2.5 py-1.5 rounded-xl bg-white/60 dark:bg-zinc-950/55 backdrop-blur-md border border-zinc-200/60 dark:border-zinc-800/60">
          Arraste para explorar · Duplo clique para abrir código
        </span>
      </div>

      {/* BOTTOM-RIGHT FLOATING NODE PEEK CARD (Drill-down to Detail View) */}
      <AnimatePresence>
        {peekOpen && (
          <motion.aside
            data-web-interactive="true"
            data-web-scrollable="true"
            key={selectedId}
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="absolute bottom-4 right-4 z-20 w-[340px] max-w-[calc(100vw-2rem)] rounded-2xl border border-zinc-200/90 dark:border-zinc-800/90 bg-white/90 dark:bg-zinc-950/88 backdrop-blur-2xl p-4 shadow-2xl"
          >
            {selectedId === 'context' || !selectedNode ? (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-indigo-500 font-semibold">
                      Origem da Teia
                    </div>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 mt-0.5">
                      Contexto & Specs
                    </h3>
                  </div>
                  <button
                    onClick={() => setPeekOpen(false)}
                    className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Especificação completa em <span className="font-mono">{flow.specPath}</span>,
                  requisitos funcionais e diagramas de arquitetura que guiam todos os agentes.
                </p>
                <button
                  onClick={() => onEnterDetail('context')}
                  className="w-full py-2 px-3 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>Abrir Briefing & Specs</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[10px] font-mono text-zinc-400">
                      <span>ETAPA {selectedNode.stepNumber}</span>
                      <span>·</span>
                      <span>{selectedNode.agent}</span>
                      <span>·</span>
                      <span
                        className={
                          selectedNode.status === 'done'
                            ? 'text-emerald-500'
                            : selectedNode.status === 'in_progress'
                              ? 'text-indigo-400'
                              : 'text-zinc-500'
                        }
                      >
                        {selectedNode.status === 'done'
                          ? 'Concluído'
                          : selectedNode.status === 'in_progress'
                            ? 'Executando'
                            : 'Na fila'}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 mt-0.5 truncate">
                      {selectedNode.title}
                    </h3>
                  </div>
                  <button
                    onClick={() => setPeekOpen(false)}
                    className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {selectedNode.summary}
                </p>

                <div className="flex flex-wrap gap-1.5">
                  {selectedNode.approach.map((tag) => (
                    <span
                      key={tag}
                      className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800/90 text-zinc-700 dark:text-zinc-300 border border-zinc-200/70 dark:border-zinc-700/60"
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500 dark:text-zinc-400 pt-1 border-t border-zinc-200/80 dark:border-zinc-800/80">
                  <span className="flex items-center gap-1.5">
                    <FileCode2 className="w-3.5 h-3.5 text-indigo-400" />
                    {selectedNode.layer === 'git' && selectedNode.repoReleases
                      ? `${selectedNode.repoReleases.length} repositórios`
                      : `${selectedNode.fileChanges.length} arquivos`}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="text-emerald-500">+{selectedNode.diff.add}</span>
                    <span className="text-rose-500">-{selectedNode.diff.del}</span>
                  </span>
                  <span>
                    ✓{' '}
                    {selectedNode.status === 'done'
                      ? selectedNode.tests.total
                      : selectedNode.status === 'in_progress'
                        ? selectedNode.tests.passed
                        : 0}
                    /{selectedNode.tests.total}
                  </span>
                </div>

                <button
                  onClick={() => onEnterDetail(selectedNode.id)}
                  className={`w-full py-2.5 px-3 rounded-xl text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-md ${
                    selectedNode.layer === 'review'
                      ? 'bg-violet-500 hover:bg-violet-600 shadow-violet-500/20'
                      : selectedNode.layer === 'git'
                        ? 'bg-cyan-600 hover:bg-cyan-500 shadow-cyan-500/20'
                        : 'bg-indigo-500 hover:bg-indigo-600 shadow-indigo-500/20'
                  }`}
                >
                  <span>
                    {selectedNode.layer === 'review'
                      ? 'Abrir Auditoria Agêntica'
                      : selectedNode.layer === 'git'
                        ? selectedNode.status === 'done'
                          ? 'Ver Commits & PRs Abertos'
                          : `Validar ${selectedNode.repoReleases?.length ?? 3} Repos & Commitar`
                        : 'Entrar no Detalhe & Arquivos'}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}
