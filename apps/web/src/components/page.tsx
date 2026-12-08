import { useEffect } from 'react';
import type { ReactNode } from 'react';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/**
 * The console's one width for a page of content: a centred column of 64rem with the same gutters, in the area beside
 * the sidebar or beside a page's own column (Knowledge's tree). Every Workspace and Team management page reads within
 * it, so moving between them does not shift the text; only a workspace that is the page itself (a session, an open
 * artifact) fills the area instead. Sections keep their intrinsic height even when the column is a bounded scroller;
 * overflow-hidden panels would otherwise shrink below their contents instead of making the page scroll.
 */
export const PAGE_COLUMN = 'page-column mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-6 px-4 py-6 md:px-8 md:py-8 [&>*]:shrink-0';

/** A sign-in screen: one card in the middle of the page. */
export function CardPage({ title, description, children, wide = false }: { title: string; description?: ReactNode; children?: ReactNode; wide?: boolean }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-6">
      <Card className={wide ? 'w-full max-w-md' : 'w-full max-w-sm'}>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
        {children && <CardContent>{children}</CardContent>}
      </Card>
    </main>
  );
}

/** Shown while the session is read. */
export function Loading() {
  return <main className="min-h-dvh" aria-busy="true" />;
}

/** An error code in the reader's language. */
export function Failure({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}

/** The tab's title, as the Next pages set it: "Page · DSH Teamwork". */
export function useTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} · DSH Teamwork` : 'DSH Teamwork';
  }, [title]);
}
