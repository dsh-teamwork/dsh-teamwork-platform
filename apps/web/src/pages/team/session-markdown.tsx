import { ReferenceTeam, referenceLinks, resolveReference, SessionReference } from './session-reference';
import { Check, Copy } from 'lucide-react';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import Markdown, { defaultUrlTransform, type Components } from 'react-markdown';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';
import remarkGfm from 'remark-gfm';

import { streamingMarkdown } from '@dsh-teamwork/relay-client/markdown';
import { fileReference } from '@dsh-teamwork/relay-client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { FileTarget } from './session-files';

const OpenFile = createContext<((file: FileTarget) => void) | undefined>(undefined);
const InsideLink = createContext(false);

const components: Components = {
  pre: function MarkdownPre({ node: _node, ...props }) {
    const t = useTranslations('team.dsh');
    const pre = useRef<HTMLPreElement>(null);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    const [copied, setCopied] = useState(false);
    useEffect(() => () => clearTimeout(timer.current), []);
    return (
      <div className="session-markdown-code">
        <pre ref={pre} {...props} />
        <Button type="button" variant="ghost" size="icon" className="absolute right-1.5 top-1.5 size-8 rounded-md text-muted-foreground hover:text-foreground [&_svg]:size-4" aria-label={copied ? t('copied') : t('copyCode')} title={copied ? t('copied') : t('copyCode')}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(pre.current?.textContent ?? '');
              setCopied(true);
              clearTimeout(timer.current);
              timer.current = setTimeout(() => setCopied(false), 1500);
            } catch {
              toast.error(t('copyFailed'));
            }
          }}>
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        </Button>
      </div>
    );
  },
  img: function MarkdownImage({ node: _node, src, alt = '', ...props }) {
    const t = useTranslations('team.dsh.attachments');
    const [open, setOpen] = useState(false);
    const insideLink = useContext(InsideLink);
    if (insideLink || !src) return <img src={src} alt={alt} {...props} />;
    return (
      <>
        <button type="button" className="block max-w-full overflow-hidden rounded-lg text-left" onClick={() => setOpen(true)} aria-label={alt || t('image')}>
          <img src={src} alt={alt} {...props} />
        </button>
        {open && (
          <Dialog open onOpenChange={(next) => { if (!next) setOpen(false); }}>
            <DialogContent className="h-[85dvh] max-w-4xl">
              <DialogHeader><DialogTitle>{alt || t('image')}</DialogTitle><DialogDescription>{src}</DialogDescription></DialogHeader>
              <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto"><img src={src} alt={alt} className="max-h-full max-w-full object-contain" /></div>
            </DialogContent>
          </Dialog>
        )}
      </>
    );
  },
  table({ node: _node, ...props }) {
    return <div className="session-markdown-table" tabIndex={0}><table {...props} /></div>;
  },
  code: function MarkdownCode({ node: _node, className, children, ...props }) {
    const openFile = useContext(OpenFile);
    const insideLink = useContext(InsideLink);
    const team = useContext(ReferenceTeam);
    const target = !insideLink && typeof children === 'string' && !children.includes('\n') && resolveReference(children, team);
    if (target) return <SessionReference target={target} card={!!_node?.properties['data-standalone']}>{children}</SessionReference>;
    const file = openFile && !insideLink && !className && typeof children === 'string' && !children.includes('\n')
      ? fileReference(children)
      : null;
    return file
        ? <code><button type="button" className="session-markdown-file font-mono" onClick={() => openFile?.(file)}>{children}</button></code>
      : <code className={className} {...props}>{children}</code>;
  },
  a: function MarkdownLink({ node: _node, href = '', children, ...props }) {
    const openFile = useContext(OpenFile);
    const target = resolveReference(href, useContext(ReferenceTeam));
    if (target) return <SessionReference target={target} card={!!_node?.properties['data-standalone']}>{children}</SessionReference>;
    const file = fileReference(href);
    const label = <InsideLink.Provider value>{children}</InsideLink.Provider>;
    if (file) {
      return openFile
        ? <button type="button" className="session-markdown-file" onClick={() => openFile(file)}>{label}</button>
        : label;
    }
    if (!href) return label;
    return <a {...props} href={href} target={href.startsWith('#') ? undefined : '_blank'} rel="noreferrer noopener">{label}</a>;
  },
};

export function SessionMarkdown({ text, openFile, passive, teamId, streaming }: { streaming?: boolean; teamId?: string; text: string; openFile?: (file: FileTarget) => void; passive?: boolean }) {
  const team = passive ? undefined : teamId;
  return (
    <div className="session-markdown min-w-0">
      <ReferenceTeam.Provider value={team}>
        <OpenFile.Provider value={openFile}>
          <Markdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={team ? [referenceLinks] : []}
            skipHtml
            disallowedElements={passive ? ['a', 'img'] : undefined}
            unwrapDisallowed={passive}
            components={components}
            urlTransform={(url, key) => key === 'href' && (resolveReference(url, team) || fileReference(url)) ? url : defaultUrlTransform(url)}
          >
            {streaming ? streamingMarkdown(text) : text}
          </Markdown>
        </OpenFile.Provider>
      </ReferenceTeam.Provider>
    </div>
  );
}
