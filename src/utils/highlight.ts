import Prism from 'prismjs';
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-sql';
import 'prismjs/components/prism-json';
import 'prismjs/components/prism-yaml';

const langMap: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  js: 'typescript',
  sql: 'sql',
  json: 'json',
  yaml: 'yaml',
  yml: 'yaml',
  prisma: 'typescript',
};

export function highlightCode(code: string, language?: string): string {
  const key = langMap[(language || 'ts').toLowerCase()] || 'typescript';
  const grammar = Prism.languages[key] || Prism.languages.typescript;
  return Prism.highlight(code || ' ', grammar, key);
}
