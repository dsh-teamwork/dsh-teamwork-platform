import { useCallback } from 'react';
import { api, type Schemas } from '@/lib/api';
import { useApi } from '@/lib/use-api';

type Doc = Schemas['KnowledgeDocument'];

export function note<T>(base: string, body: Schemas['WorkNotesInput']) {
  return api<T>(base + '/my-notes', { method: 'POST', body });
}

// Keep version and document in the read key so late responses never replace a newer selection.
export function useDocumentVersion(path: string, version: number, privateBase?: string, documentId = '') {
  const read = useCallback((url: string) => privateBase
    ? note<Doc>(privateBase, { action: 'read', documentId, version })
    : api<Doc>(url), [privateBase, documentId, version]);
  return useApi<Doc>(version < 0 ? null : version ? `${path}?version=${version}` : path, read);
}
