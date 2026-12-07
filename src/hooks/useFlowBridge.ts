import { useCallback, useEffect, useState } from 'react';
import type { FeatureFlowState, GitRepoRelease } from '../types/flow';
import type { ConsoleEntry } from '../components/shared/AgentConsole';

export type BridgeMode = 'demo' | 'live';

export type HumanBridgeAction =
  | { type: 'start_planning'; prompt: string; specFiles: string[] }
  | { type: 'plan_adjustment'; text: string; stepTitle?: string }
  | { type: 'plan_approved'; adjustmentsCount: number }
  | { type: 'code_question'; text: string; codeRef: string; action: 'explain' | 'fix' }
  | { type: 'chat_message'; text: string }
  | { type: 'git_release_confirmed'; repos: GitRepoRelease[] };

interface UseFlowBridgeOptions {
  bridgeUrl?: string;
  onRemoteState: (flow: FeatureFlowState) => void;
  onRemoteConsoleEntry: (entry: ConsoleEntry) => void;
  onRemoteConsoleSnapshot: (entries: ConsoleEntry[]) => void;
}

function resolveDefaultBridgeUrl(): string {
  const envUrl = import.meta.env.VITE_AI_FLOW_BRIDGE_URL || import.meta.env.VITE_MULTICA_BRIDGE_URL;
  if (typeof envUrl === 'string' && envUrl.length > 0) return envUrl;
  if (typeof window !== 'undefined') {
    const port = window.location.port;
    // During Vite dev server, connect to the standalone MCP bridge on 4319
    if (port === '5173' || port === '5174' || port === '4173') {
      return 'http://127.0.0.1:4319';
    }
    // When served directly by mcp/server.mjs, use same origin
    return window.location.origin;
  }
  return 'http://127.0.0.1:4319';
}

const DEFAULT_BRIDGE_URL = resolveDefaultBridgeUrl();

export function useFlowBridge({
  bridgeUrl = DEFAULT_BRIDGE_URL,
  onRemoteState,
  onRemoteConsoleEntry,
  onRemoteConsoleSnapshot,
}: UseFlowBridgeOptions) {
  const [mode, setMode] = useState<BridgeMode>('demo');
  const [projectDir, setProjectDir] = useState<string | null>(null);
  const [specFiles, setSpecFiles] = useState<string[]>([]);
  const [hasRemoteFlow, setHasRemoteFlow] = useState<boolean>(false);
  const [remotePlanningStatus, setRemotePlanningStatus] = useState<'idle' | 'planning' | 'ready'>('idle');
  const [remoteActivePrompt, setRemoteActivePrompt] = useState<string | null>(null);

  useEffect(() => {
    let source: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      try {
        source = new EventSource(`${bridgeUrl}/api/events`);

        source.addEventListener('snapshot', (evt) => {
          setMode('live');
          try {
            const data = JSON.parse((evt as MessageEvent).data);
            if (data.projectDir) setProjectDir(data.projectDir);
            if (Array.isArray(data.specFiles)) setSpecFiles(data.specFiles);
            if (data.planningStatus) setRemotePlanningStatus(data.planningStatus);
            if (typeof data.activePrompt === 'string') setRemoteActivePrompt(data.activePrompt);
            if (data.flow) {
              setHasRemoteFlow(true);
              onRemoteState(data.flow);
            } else {
              setHasRemoteFlow(false);
            }
            if (Array.isArray(data.consoleEntries) && data.consoleEntries.length > 0) {
              onRemoteConsoleSnapshot(data.consoleEntries);
            }
          } catch {
            // Ignore malformed snapshot
          }
        });

        source.addEventListener('planning_status', (evt) => {
          setMode('live');
          try {
            const data = JSON.parse((evt as MessageEvent).data);
            if (data.planningStatus) setRemotePlanningStatus(data.planningStatus);
            if (typeof data.activePrompt === 'string') setRemoteActivePrompt(data.activePrompt);
          } catch {
            // Ignore malformed planning_status
          }
        });

        source.addEventListener('state', (evt) => {
          setMode('live');
          try {
            const nextFlow = JSON.parse((evt as MessageEvent).data) as FeatureFlowState;
            setHasRemoteFlow(true);
            onRemoteState(nextFlow);
          } catch {
            // Ignore malformed state
          }
        });

        source.addEventListener('console', (evt) => {
          setMode('live');
          try {
            const entry = JSON.parse((evt as MessageEvent).data) as ConsoleEntry;
            onRemoteConsoleEntry(entry);
          } catch {
            // Ignore malformed console event
          }
        });

        source.onerror = () => {
          setMode('demo');
          source?.close();
          source = null;
          if (!disposed) {
            retryTimer = setTimeout(connect, 4500);
          }
        };
      } catch {
        setMode('demo');
      }
    };

    connect();

    return () => {
      disposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      source?.close();
    };
  }, [bridgeUrl, onRemoteState, onRemoteConsoleEntry, onRemoteConsoleSnapshot]);

  const sendHumanAction = useCallback(
    async (action: HumanBridgeAction): Promise<boolean> => {
      if (mode !== 'live') return false;
      try {
        const res = await fetch(`${bridgeUrl}/api/actions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(action),
        });
        return res.ok;
      } catch {
        return false;
      }
    },
    [bridgeUrl, mode]
  );

  return {
    mode,
    bridgeUrl,
    projectDir,
    specFiles,
    hasRemoteFlow,
    remotePlanningStatus,
    remoteActivePrompt,
    sendHumanAction,
  };
}
