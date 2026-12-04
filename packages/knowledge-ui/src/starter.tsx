/**
 * An empty space's start, for its editors (docs/tech/knowledge.md, "The console"): one of a few shapes for the first
 * document, written with a guide to the space beside it, or a blank one. The words are the package's, in the reader's
 * language, and once saved they are ordinary documents anyone may change or delete. The host makes the documents and
 * opens the first.
 */

import { Plus } from 'lucide-react';

import { useWords } from './words';

export const STARTERS = ['faq', 'handbook', 'decision', 'checklist'] as const;
export type Starter = (typeof STARTERS)[number] | 'blank';

/** A document a start writes: its title and its text. */
export interface StarterDocument {
  title: string;
  text: string;
}

/** The documents a start writes, in order: the guide to the space, then the first document, which the host opens. */
export function useStarterDocuments() {
  const t = useWords('starter');
  return (starter: Starter, space: string): [StarterDocument, StarterDocument] => {
    const title = starter === 'blank' ? t('blankTitle') : t(`shapes.${starter}.title`);
    return [
      { title: t('guide.title'), text: t('guide.body', { space }) },
      { title, text: starter === 'blank' ? `# ${title}\n` : t(`shapes.${starter}.body`) },
    ];
  };
}

export function SpaceStarter({ space, busy, onStart }: {
  /** The space's name, which the guide names. */
  space: string;
  busy: boolean;
  onStart: (documents: [StarterDocument, StarterDocument]) => void;
}) {
  const t = useWords('starter');
  const documents = useStarterDocuments();
  return (
    <section className="flex flex-col gap-5">
      <div className="flex max-w-2xl flex-col gap-1">
        <h2 className="text-base font-semibold">{t('title')}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{t('note')}</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {STARTERS.map((starter) => (
          <li key={starter}>
            <button type="button" disabled={busy} onClick={() => onStart(documents(starter, space))} className="flex h-full w-full flex-col gap-1 rounded-lg border px-4 py-3.5 text-left hover:bg-accent/50 disabled:opacity-60">
              <span className="font-medium">{t(`shapes.${starter}.name`)}</span>
              <span className="text-sm text-muted-foreground">{t(`shapes.${starter}.about`)}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy} onClick={() => onStart(documents('blank', space))}
          className="inline-flex h-8 items-center gap-2 rounded-md border border-input bg-background px-3 text-sm font-medium hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-50">
          <Plus className="size-4" aria-hidden />
          {t('blank')}
        </button>
        <span className="text-xs text-muted-foreground">{t('guideNote')}</span>
      </div>
    </section>
  );
}
