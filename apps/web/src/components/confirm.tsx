/**
 * The console's own confirmation, in place of the browser's `confirm()`: `confirmAction` asks one question in a
 * dialog drawn as the console's others are and resolves to the answer, and `ConfirmHost`, mounted once beside the
 * toaster (app.tsx), draws it. A question asked while one is open waits for it. Escape, the close button and a click
 * outside answer no, and the keyboard starts on Cancel, so a stray Enter takes nothing away.
 */

import { useEffect, useState } from 'react';
import { useTranslations } from 'use-intl';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type Question = {
  text: string;
  /** The button that says yes; "Confirm" when unset. */
  action?: string;
  /** For what cannot be taken back, such as a deletion: the button is red. */
  destructive?: boolean;
};

type Asked = Question & { answer: (yes: boolean) => void };

let queue: Asked[] = [];
let shown: (asked: Asked | null) => void = () => {};

/** Asks `text` and resolves true on its action, false on anything else. */
export function confirmAction(text: string, options: Omit<Question, 'text'> = {}): Promise<boolean> {
  return new Promise((resolve) => {
    queue = [...queue, { text, ...options, answer: resolve }];
    if (queue.length === 1) shown(queue[0]);
  });
}

export function ConfirmHost() {
  const t = useTranslations('common');
  // A question asked before the host mounted is already waiting at the head of the queue.
  const [asked, setAsked] = useState<Asked | null>(() => queue[0] ?? null);
  useEffect(() => {
    shown = setAsked;
    return () => {
      shown = () => {};
    };
  }, []);

  const answer = (yes: boolean) => {
    if (!asked) return;
    asked.answer(yes);
    queue = queue.slice(1);
    setAsked(queue[0] ?? null);
  };

  return (
    <Dialog open={!!asked} onOpenChange={(open) => !open && answer(false)}>
      {asked && (
        <DialogContent className="max-w-md" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle className="text-base leading-relaxed font-medium [overflow-wrap:anywhere]">{asked.text}</DialogTitle>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => answer(false)}>{t('cancel')}</Button>
            <Button variant={asked.destructive ? 'destructive' : 'default'} onClick={() => answer(true)}>
              {asked.action ?? t('confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
