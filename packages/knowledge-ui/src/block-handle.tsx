/**
 * The handle beside the block under the pointer while editing, as Notion's: `⋮⋮` drags the block (Milkdown's block
 * plugin moves it) or, clicked, opens what to do with it: add a block below with `/`, turn it into another kind,
 * duplicate it, delete it, or copy a link to a heading.
 */

import type { Ctx } from '@milkdown/kit/ctx';
import { editorViewCtx } from '@milkdown/kit/core';
import type { BlockProvider } from '@milkdown/kit/plugin/block';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { TextSelection } from '@milkdown/kit/prose/state';
import { Copy, GripVertical, Link2, Plus, Repeat2, Trash2 } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useState } from 'react';

import { MenuPortal } from './menu-portal';
import { cn } from './utils';
import { turnInto, type Turn } from './slash';
import { useWords } from './words';

const TURNS: Turn[] = ['paragraph', 'heading1', 'heading2', 'heading3', 'bulletList', 'orderedList', 'taskList', 'quote', 'codeBlock'];

/** A block as the handle held it when pressed: where it starts and what it is. */
type Held = { pos: number; node: ProseNode };

/** Whether a block may be turned into another kind: text, a heading, a list item's text, a quote's. */
const turnable = (node: ProseNode) => ['paragraph', 'heading', 'list_item', 'blockquote', 'code_block'].includes(node.type.name);

export function BlockHandle({ provider, run, onCopyLink }: {
  provider: { current: BlockProvider | null };
  run: (edit: (ctx: Ctx) => void) => void;
  /** Copies a link to the heading of this id. */
  onCopyLink: (id: string) => void;
}) {
  const t = useWords('editor');
  const [held, setHeld] = useState<Held | null>(null);
  const hold = () => {
    const active = provider.current?.active;
    setHeld(active ? { pos: active.$pos.pos, node: active.node } : null);
  };
  // Every edit acts on the block as it was when the handle was pressed, if it is still there.
  const onHeld = (edit: (ctx: Ctx, at: Held) => void) => run((ctx) => {
    const at = held;
    const view = ctx.get(editorViewCtx);
    if (!at || at.pos + at.node.nodeSize > view.state.doc.content.size || !view.state.doc.nodeAt(at.pos)?.eq(at.node)) return;
    edit(ctx, at);
    view.focus();
  });
  const into = (kind: Turn) => onHeld((ctx, at) => {
    const view = ctx.get(editorViewCtx);
    view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(at.pos + 1))));
    turnInto(ctx, kind);
  });
  const add = () => onHeld((ctx, at) => {
    const view = ctx.get(editorViewCtx);
    const after = at.pos + at.node.nodeSize;
    const tr = view.state.tr.insert(after, view.state.schema.nodes.paragraph.create());
    view.dispatch(tr.setSelection(TextSelection.create(tr.doc, after + 1)).insertText('/'));
  });
  const node = held?.node;
  const button = 'grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground';
  return (
    <div className="flex items-center" onPointerDown={hold}>
      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger className={cn(button, 'cursor-grab active:cursor-grabbing')} aria-label={t('handle.menu')} title={t('handle.menu')}>
          <GripVertical className="size-4" aria-hidden />
        </DropdownMenu.Trigger>
        <MenuPortal>
          <DropdownMenu.Content align="start" side="bottom" sideOffset={4} onCloseAutoFocus={(e) => e.preventDefault()} className="z-50 min-w-44 rounded-lg border bg-card p-1 text-sm text-card-foreground shadow-lg">
            <DropdownMenu.Item onSelect={add} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 outline-none data-[highlighted]:bg-accent">
              <Plus className="size-4 text-muted-foreground" aria-hidden />
              {t('handle.add')}
            </DropdownMenu.Item>
            {node && turnable(node) && (
              <DropdownMenu.Sub>
                <DropdownMenu.SubTrigger className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 outline-none data-[highlighted]:bg-accent data-[state=open]:bg-accent">
                  <Repeat2 className="size-4 text-muted-foreground" aria-hidden />{t('format.turnInto')}
                </DropdownMenu.SubTrigger>
                <MenuPortal>
                  <DropdownMenu.SubContent sideOffset={4} className="z-50 min-w-40 rounded-lg border bg-card p-1 text-sm text-card-foreground shadow-lg">
                    {TURNS.map((kind) => (
                      <DropdownMenu.Item key={kind} onSelect={() => into(kind)} className="cursor-pointer rounded-md px-2 py-1.5 outline-none data-[highlighted]:bg-accent">
                        {t(`turn.${kind}`)}
                      </DropdownMenu.Item>
                    ))}
                  </DropdownMenu.SubContent>
                </MenuPortal>
              </DropdownMenu.Sub>
            )}
            {node?.type.name === 'heading' && (
              <DropdownMenu.Item
                onSelect={() => {
                  const id = held?.node.attrs.id;
                  if (typeof id === 'string' && id) onCopyLink(id);
                }}
                className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 outline-none data-[highlighted]:bg-accent"
              >
                <Link2 className="size-4 text-muted-foreground" aria-hidden />
                {t('handle.copyLink')}
              </DropdownMenu.Item>
            )}
            <DropdownMenu.Item
              onSelect={() => onHeld((ctx, at) => {
                const view = ctx.get(editorViewCtx);
                view.dispatch(view.state.tr.insert(at.pos + at.node.nodeSize, at.node.copy(at.node.content)));
              })}
              className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 outline-none data-[highlighted]:bg-accent"
            >
              <Copy className="size-4 text-muted-foreground" aria-hidden />
              {t('handle.duplicate')}
            </DropdownMenu.Item>
            <DropdownMenu.Item
              onSelect={() => onHeld((ctx, at) => {
                const view = ctx.get(editorViewCtx);
                view.dispatch(view.state.tr.delete(at.pos, at.pos + at.node.nodeSize));
              })}
              className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-destructive outline-none data-[highlighted]:bg-accent"
            >
              <Trash2 className="size-4" aria-hidden />
              {t('handle.delete')}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </MenuPortal>
      </DropdownMenu.Root>
    </div>
  );
}
