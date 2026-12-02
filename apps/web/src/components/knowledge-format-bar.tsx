/**
 * The bar over selected words while editing a knowledge document, as Notion's and Feishu's: what the selected block is
 * (and what to turn it into), bold, italic, strikethrough, code, a link, and a comment on the words. It writes only what
 * Markdown holds, so every format survives the save and reaches agents. `formatPlugin` reports the selection and the
 * formats on it; Ctrl+K opens the link field.
 */

import type { Ctx } from '@milkdown/kit/ctx';
import { commandsCtx, editorViewCtx } from '@milkdown/kit/core';
import { toggleEmphasisCommand, toggleInlineCodeCommand, toggleLinkCommand, toggleStrongCommand, updateLinkCommand } from '@milkdown/kit/preset/commonmark';
import { toggleStrikethroughCommand } from '@milkdown/kit/preset/gfm';
import { Plugin, TextSelection } from '@milkdown/kit/prose/state';
import type { EditorView } from '@milkdown/kit/prose/view';
import { $prose } from '@milkdown/kit/utils';
import { Bold, ChevronDown, Code, Italic, Link2, MessageSquarePlus, Strikethrough, Unlink } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useState } from 'react';
import { useTranslations } from 'use-intl';

import { cn } from '@/lib/utils';

import { turnInto, type Turn } from './knowledge-slash';

/** The kinds a selected block may be turned into, in the order the bar lists them. */
const TURNS: Turn[] = ['paragraph', 'heading1', 'heading2', 'heading3', 'bulletList', 'orderedList', 'taskList', 'quote', 'codeBlock'];

/** The inline formats the bar toggles: the schema's mark names. */
type Mark = 'strong' | 'emphasis' | 'strike_through' | 'inlineCode' | 'link';

export interface FormatOpen {
  /** Where the selection starts and its line's top and bottom, in the window's coordinates. */
  left: number;
  top: number;
  bottom: number;
  marks: Mark[];
  /** The selected block's kind, or null for one the bar does not turn (a table cell, a callout's title). */
  block: Turn | null;
  /** The link the selection is in, if it is in one. */
  href: string;
}

/** What the selected block is, as the bar names it. */
function blockOf(view: EditorView): Turn | null {
  const { $from } = view.state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    const name = node.type.name;
    if (name === 'list_item') {
      if (typeof node.attrs.checked === 'boolean') return 'taskList';
      return $from.node(depth - 1).type.name === 'ordered_list' ? 'orderedList' : 'bulletList';
    }
    if (name === 'blockquote') return 'quote';
  }
  const parent = $from.parent;
  if (parent.type.name === 'heading' && parent.attrs.level <= 3) return `heading${parent.attrs.level}` as Turn;
  if (parent.type.name === 'paragraph') return 'paragraph';
  return null;
}

/** The bar for the selection, or null: nothing selected, a whole node selected, or words inside code. */
export function findFormat(view: EditorView): FormatOpen | null {
  const { selection, doc, schema } = view.state;
  if (!view.editable || selection.empty || !(selection instanceof TextSelection) || selection.$from.parent.type.spec.code) return null;
  const { from, to } = selection;
  const start = view.coordsAtPos(from);
  const marks = (['strong', 'emphasis', 'strike_through', 'inlineCode', 'link'] as const).filter((name) => schema.marks[name] && doc.rangeHasMark(from, to, schema.marks[name]));
  let href = '';
  doc.nodesBetween(from, to, (node) => {
    href ||= node.marks.find((m) => m.type.name === 'link')?.attrs.href ?? '';
  });
  return { left: start.left, top: start.top, bottom: start.bottom, marks, block: blockOf(view), href };
}

/** Reports the bar for every selection, and asks for the link field on Ctrl+K over selected words. */
export function formatPlugin(report: (open: FormatOpen | null) => void, askLink: () => void) {
  return $prose(() => new Plugin({
    props: {
      handleKeyDown: (view, event) => {
        if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return false;
        if (!findFormat(view)) return false;
        askLink();
        return true;
      },
    },
    view: (view) => {
      report(findFormat(view));
      return { update: (next) => report(findFormat(next)), destroy: () => report(null) };
    },
  }));
}

const MARK_COMMAND = {
  strong: toggleStrongCommand,
  emphasis: toggleEmphasisCommand,
  strike_through: toggleStrikethroughCommand,
  inlineCode: toggleInlineCodeCommand,
} as const;

export function FormatBar({ open, run, linking, onLinking, onComment }: {
  open: FormatOpen;
  /** Runs an edit on the editor. */
  run: (edit: (ctx: Ctx) => void) => void;
  /** Whether the link field is showing, rather than the buttons. */
  linking: boolean;
  onLinking: (linking: boolean) => void;
  /** Comments on the selected words; unset where the page takes no comments. */
  onComment?: () => void;
}) {
  const t = useTranslations('team.knowledge.editor');
  const [href, setHref] = useState(open.href);
  const [linkedFor, setLinkedFor] = useState(linking);
  if (linking !== linkedFor) {
    setLinkedFor(linking);
    if (linking) setHref(open.href);
  }
  const mark = (name: keyof typeof MARK_COMMAND) => run((ctx) => ctx.get(commandsCtx).call(MARK_COMMAND[name].key));
  const link = (next: string) => {
    const address = next.trim();
    run((ctx) => {
      const commands = ctx.get(commandsCtx);
      if (!address) {
        if (open.marks.includes('link')) commands.call(toggleLinkCommand.key);
      } else if (open.marks.includes('link')) {
        commands.call(updateLinkCommand.key, { href: address });
      } else {
        commands.call(toggleLinkCommand.key, { href: address });
      }
      ctx.get(editorViewCtx).focus();
    });
    onLinking(false);
  };
  const button = (active: boolean) => cn('grid size-7 place-items-center rounded-md hover:bg-accent', active ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground');
  const icon = (name: keyof typeof MARK_COMMAND, Icon: typeof Bold, label: string, keys: string) => (
    <button type="button" aria-pressed={open.marks.includes(name)} aria-label={label} title={`${label} (${keys})`} onClick={() => mark(name)} className={button(open.marks.includes(name))}>
      <Icon className="size-4" aria-hidden />
    </button>
  );
  return (
    <div
      role="toolbar"
      aria-label={t('format.label')}
      data-format-bar
      // Pressing a button keeps the words selected; the link field takes the keys itself.
      onMouseDown={(e) => {
        if (!(e.target as Element).closest('input')) e.preventDefault();
      }}
      className="fixed z-40 flex -translate-y-full items-center gap-0.5 rounded-lg border bg-card p-1 text-sm text-card-foreground shadow-lg"
      style={{ left: Math.max(8, open.left - 8), top: open.top - 8 }}
    >
      {linking ? (
        <form
          className="flex items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            link(href);
          }}
        >
          <input
            autoFocus
            value={href}
            onChange={(e) => setHref(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onLinking(false);
                run((ctx) => ctx.get(editorViewCtx).focus());
              }
            }}
            placeholder={t('format.linkPlaceholder')}
            aria-label={t('format.link')}
            className="h-7 w-64 rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {open.marks.includes('link') && (
            <button type="button" aria-label={t('format.unlink')} title={t('format.unlink')} onClick={() => link('')} className={button(false)}>
              <Unlink className="size-4" aria-hidden />
            </button>
          )}
        </form>
      ) : (
        <>
          {open.block && (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger className="flex h-7 items-center gap-1 rounded-md px-2 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label={t('format.turnInto')} title={t('format.turnInto')}>
                {t(`turn.${open.block}`)}
                <ChevronDown className="size-3.5" aria-hidden />
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  data-format-bar
                  align="start"
                  sideOffset={6}
                  onCloseAutoFocus={(e) => {
                    e.preventDefault();
                    run((ctx) => ctx.get(editorViewCtx).focus());
                  }}
                  className="z-50 min-w-40 rounded-lg border bg-card p-1 text-sm text-card-foreground shadow-lg">
                  {TURNS.map((kind) => (
                    <DropdownMenu.Item
                      key={kind}
                      onSelect={() => run((ctx) => {
                        turnInto(ctx, kind);
                        ctx.get(editorViewCtx).focus();
                      })}
                      className={cn('rounded-md px-2 py-1.5 outline-none data-[highlighted]:bg-accent', kind === open.block && 'font-medium')}
                    >
                      {t(`turn.${kind}`)}
                    </DropdownMenu.Item>
                  ))}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          )}
          {open.block && <span className="mx-0.5 h-5 w-px bg-border" aria-hidden />}
          {icon('strong', Bold, t('format.bold'), 'Ctrl+B')}
          {icon('emphasis', Italic, t('format.italic'), 'Ctrl+I')}
          {icon('strike_through', Strikethrough, t('format.strike'), 'Ctrl+Alt+X')}
          {icon('inlineCode', Code, t('format.code'), 'Ctrl+E')}
          <button type="button" aria-pressed={open.marks.includes('link')} aria-label={t('format.link')} title={`${t('format.link')} (Ctrl+K)`} onClick={() => onLinking(true)} className={button(open.marks.includes('link'))}>
            <Link2 className="size-4" aria-hidden />
          </button>
          {onComment && (
            <>
              <span className="mx-0.5 h-5 w-px bg-border" aria-hidden />
              <button type="button" onClick={onComment} className="flex h-7 items-center gap-1.5 rounded-md px-2 text-muted-foreground hover:bg-accent hover:text-foreground">
                <MessageSquarePlus className="size-4" aria-hidden />
                {t('format.comment')}
              </button>
            </>
          )}
        </>
      )}
    </div>
  );
}
