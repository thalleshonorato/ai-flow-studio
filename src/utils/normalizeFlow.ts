import type { FeatureFlowState, FlowNodeData } from '../types/flow';

export function normalizeFlowState(raw: Partial<FeatureFlowState>): FeatureFlowState {
  const nodes: FlowNodeData[] = Array.isArray(raw.nodes)
    ? raw.nodes.map((n, idx) => {
        const fileChanges = Array.isArray(n.fileChanges) ? n.fileChanges : [];
        const files = Array.isArray(n.files)
          ? n.files
          : fileChanges.map((f) => f.path).filter(Boolean);
        return {
          id: n.id || `step-${idx + 1}`,
          stepNumber: n.stepNumber || String(idx + 1).padStart(2, '0'),
          title: n.title || `Etapa ${idx + 1}`,
          layer: n.layer || 'domain',
          status: n.status || 'pending',
          dependsOn: Array.isArray(n.dependsOn) ? n.dependsOn : [],
          position: n.position || { x: 100 + idx * 240, y: 200 },
          approach: Array.isArray(n.approach) ? n.approach : [],
          summary: n.summary || '',
          files,
          fileChanges,
          diff: n.diff || { add: 0, del: 0 },
          tests: n.tests || { passed: 0, total: 0 },
          language: n.language || 'ts',
          snippet: n.snippet || '',
          duration: n.duration || '—',
          agent: n.agent || 'Coder-AI',
          ...(n.reviewChecks ? { reviewChecks: n.reviewChecks } : {}),
          ...(n.reviewScore !== undefined ? { reviewScore: n.reviewScore } : {}),
          ...(n.repoReleases ? { repoReleases: n.repoReleases } : {}),
        };
      })
    : [];

  return {
    featureId: raw.featureId || 'FEAT-001',
    title: raw.title || 'Nova Atividade',
    specPath: raw.specPath || 'specs/feature.md',
    branch: raw.branch || 'feat/new-activity',
    runtime: raw.runtime || 'MCP Agent',
    stage: raw.stage || 'codificacao',
    ...(raw.prompt ? { prompt: raw.prompt } : {}),
    ...(Array.isArray(raw.requirements) ? { requirements: raw.requirements } : {}),
    ...(Array.isArray(raw.pillars) ? { pillars: raw.pillars } : {}),
    ...(Array.isArray(raw.repos) ? { repos: raw.repos } : {}),
    nodes,
  };
}
