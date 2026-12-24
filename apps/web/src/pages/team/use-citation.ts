import { useState } from 'react';
import type { Question } from './page-handoff';

// The draft belongs to the navigation entry, even while its source is detached.
export function useCitation(original: Question | undefined, key: string) {
  const [removed, setRemoved] = useState<string>();
  const question = removed === key ? undefined : original;
  const toggleCitation = original && original.kind !== 'general'
    ? () => setRemoved(question ? key : undefined) : undefined;
  return { question, toggleCitation };
}
