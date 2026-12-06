import 'server-only';
import type { AssetTreeNode } from '@flowera/contracts';
import { apiGet } from './server-api';

export type ParentOption = { id: string; label: string; depth: number };

/**
 * Mögliche übergeordnete Anlagen in Baumreihenfolge. Beim Bearbeiten werden die Anlage selbst
 * und ihr Teilbaum ausgelassen; die API prüft Zyklen und Tiefe ohnehin serverseitig.
 */
export async function parentOptions(slug: string, excludeId?: string): Promise<ParentOption[]> {
  const result = await apiGet<{ nodes: AssetTreeNode[]; truncated: boolean }>(`/t/${slug}/assets/tree`);
  if (!result.ok) return [];
  const options: ParentOption[] = [];
  let skipBelow: number | null = null;
  for (const node of result.data.nodes) {
    if (skipBelow !== null) {
      if (node.depth > skipBelow) continue;
      skipBelow = null;
    }
    if (node.id === excludeId) {
      skipBelow = node.depth;
      continue;
    }
    options.push({ id: node.id, label: `${node.number} · ${node.name}`, depth: node.depth });
  }
  return options;
}
