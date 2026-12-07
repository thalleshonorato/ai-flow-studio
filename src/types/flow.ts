export type NodeStatus = 'done' | 'in_progress' | 'pending' | 'blocked';
export type NodeLayer = 'db' | 'adapter' | 'domain' | 'api' | 'test' | 'review' | 'git';
export type FileChangeStatus = 'added' | 'modified' | 'deleted';

export interface DiffLine {
  num: number;
  type: 'context' | 'add' | 'del';
  content: string;
}

export interface FileChange {
  path: string;
  status: FileChangeStatus;
  add: number;
  del: number;
  language: string;
  lines: DiffLine[];
}

export interface ReviewCheck {
  id: string;
  label: string;
  category: 'spec' | 'security' | 'architecture' | 'tests';
  status: 'passed' | 'running' | 'pending' | 'warning';
  detail: string;
  metric: string;
}

export interface RepoFileEntry {
  path: string;
  status: FileChangeStatus;
  add: number;
  del: number;
  selected: boolean;
  language: string;
  lines: DiffLine[];
}

export interface GitRepoRelease {
  id: string;
  repoName: string;
  org: string;
  branch: string;
  baseBranch: string;
  included: boolean;
  commitMessage: string;
  openPr: boolean;
  draftPr: boolean;
  prTitle: string;
  prNumber: number;
  reviewers: string[];
  labels: string[];
  files: RepoFileEntry[];
  status: 'pending' | 'committing' | 'pushed';
  commitHash?: string;
}

export interface FlowNodeData {
  id: string;
  stepNumber: string;
  title: string;
  layer: NodeLayer;
  status: NodeStatus;
  dependsOn: string[];
  position: { x: number; y: number };
  approach: string[];
  summary: string;
  files: string[];
  fileChanges: FileChange[];
  diff: { add: number; del: number };
  tests: { passed: number; total: number };
  language: string;
  snippet: string;
  duration: string;
  agent: string;
  reviewChecks?: ReviewCheck[];
  reviewScore?: number;
  repoReleases?: GitRepoRelease[];
}

export interface PlanPillar {
  title: string;
  desc: string;
}

export interface PlanRepoSummary {
  name: string;
  meta?: string;
}

export interface FeatureFlowState {
  featureId: string;
  title: string;
  specPath: string;
  branch: string;
  runtime: string;
  stage: 'codificacao' | 'revisao_agentica' | 'commit_push' | 'pronto_para_pr';
  prompt?: string;
  requirements?: string[];
  pillars?: PlanPillar[];
  repos?: PlanRepoSummary[];
  nodes: FlowNodeData[];
}
