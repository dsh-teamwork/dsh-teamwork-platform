/**
 * A user message's durable attachments: images draw inline, and every attachment opens in a read-only viewer.
 * The computer reads and verifies the immutable object through the encrypted bridge; no storage path leaves it.
 */
import { Download, FileText, Loader } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useRelayError, canRetryRelayError } from '../../lib/relay-error';
import { useTranslations } from 'use-intl';

import { base64, RelayError, type ConversationAttachment, type RelayClient } from '@dsh-teamwork/relay-client';
import { FileTypeIcon } from '@/components/file-type-icon';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { fileSize } from '@dsh-teamwork/relay-client';

const SessionDocumentPreview = lazy(() => import('./session-document-preview'));

type Client = Pick<RelayClient, 'readAttachment'>;
type Source = { client: Client; computerId: string; sessionId: string; attachment: ConversationAttachment };

function useAttachment(source: Source) {
  const { client, computerId, sessionId, attachment } = source;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ bytes?: Uint8Array; error?: unknown }>({});
  useEffect(() => {
    let live = true;
    const controller = new AbortController();
    client.readAttachment(computerId, sessionId, attachment, controller.signal).then(
      (bytes) => { if (live) setState({ bytes }); },
      (error) => { if (live && !controller.signal.aborted) setState({ error }); },
    );
    return () => { live = false; controller.abort(); };
  }, [client, computerId, sessionId, attachment, attempt]);
  return { ...state, retry: () => { setState({}); setAttempt((n) => n + 1); } };
}

function Failure({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations('team.dsh.attachments');
  const word = useRelayError();
  const message = error instanceof RelayError && error.code === 'configuration_unsupported' ? t('needsPlugin')
    : error instanceof RelayError && error.code === 'document_too_large' ? t('tooLarge') : error instanceof RelayError ? word(error, 'read') : t('failed');
  return (
    <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground">
      <p>{message}</p>
      {canRetryRelayError(error, 'read') && !(error instanceof RelayError && error.code === 'configuration_unsupported') && <Button type="button" variant="ghost" size="sm" onClick={retry}>{t('retry')}</Button>}
    </div>
  );
}

function ImageThumbnail(source: Source) {
  const { attachment } = source;
  const { bytes } = useAttachment(source);
  const t = useTranslations('team.dsh.attachments');
  const url = bytes && attachment.kind === 'image' ? `data:${attachment.mediaType};base64,${base64(bytes)}` : undefined;
  return url
    ? <img src={url} alt={attachment.name || t('image')} className="max-h-64 max-w-64 rounded-lg object-contain" />
    : <span className="flex h-28 w-44 items-center justify-center rounded-lg bg-muted"><Loader className="size-4 animate-spin text-muted-foreground" aria-label={t('loading')} /></span>;
}

export function SessionAttachments({ client, computerId, sessionId, files, passive }: {
  client: Client; computerId: string; sessionId: string; files: readonly ConversationAttachment[]; passive?: boolean;
}) {
  const t = useTranslations('team.dsh.attachments');
  const [opened, setOpened] = useState<ConversationAttachment | null>(null);
  return (
    <>
      <ul className="flex flex-wrap justify-end gap-2">
        {files.map((file, index) => (
          <li key={`${file.attachmentId}/${index}`}>
            <button type="button" disabled={passive} onClick={() => setOpened(file)} aria-label={t('open', { name: file.name || t('image') })}
              className="overflow-hidden rounded-lg text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              {file.kind === 'image' ? (
                passive ? <span className="block h-28 w-44 rounded-lg bg-muted" />
                  : <ImageThumbnail client={client} computerId={computerId} sessionId={sessionId} attachment={file} />
              ) : (
                <span className="flex max-w-60 items-center gap-2 rounded-md border bg-card px-2 py-2 text-xs hover:bg-accent">
                  <FileTypeIcon path={file.name} size={18} />
                  <span className="truncate" title={file.name}>{file.name}</span>
                  <span className="shrink-0 text-muted-foreground">{fileSize(file.bytes)}</span>
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {opened && <AttachmentDialog client={client} computerId={computerId} sessionId={sessionId} attachment={opened} onClose={() => setOpened(null)} />}
    </>
  );
}

function AttachmentDialog(source: Source & { onClose: () => void }) {
  const { attachment, onClose } = source;
  const t = useTranslations('team.dsh.attachments');
  const { bytes, error, retry } = useAttachment(source);
  const preview = attachment.kind === 'file' && /\.pdf$/i.test(attachment.name) ? 'pdf'
    : attachment.kind === 'file' && /\.xlsx?$/i.test(attachment.name) ? 'workbook' : null;
  const text = attachment.kind === 'file' && !preview && bytes && !bytes.includes(0) ? new TextDecoder().decode(bytes) : null;

  function download() {
    if (!bytes) return;
    const type = attachment.kind === 'image' ? attachment.mediaType : 'application/octet-stream';
    const url = URL.createObjectURL(new Blob([bytes.slice()], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = attachment.name || t('image');
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="h-[85dvh] max-w-4xl overflow-hidden">
        <DialogHeader>
          <DialogTitle className="truncate">{attachment.name || t('image')}</DialogTitle>
          <DialogDescription>{fileSize(attachment.bytes)}</DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 items-start justify-center overflow-auto">
          {error ? <Failure error={error} retry={retry} /> : !bytes ? (
            <Loader className="m-auto size-5 animate-spin text-muted-foreground" aria-label={t('loading')} />
          ) : attachment.kind === 'image' ? (
            <AttachmentImage bytes={bytes} attachment={attachment} />
          ) : preview ? (
            <Suspense fallback={<Loader className="m-auto size-5 animate-spin" />}><SessionDocumentPreview data={bytes} workbook={preview === 'workbook'} /></Suspense>
          ) : text !== null ? (
            <pre className="min-w-full flex-1 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</pre>
          ) : (
            <p className="m-auto flex items-center gap-2 text-sm text-muted-foreground"><FileText className="size-4" />{t('unsupported')}</p>
          )}
        </div>
        <Button type="button" variant="ghost" size="sm" className="self-end" disabled={!bytes} onClick={download}>
          <Download className="size-4" />{t('download')}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function AttachmentImage({ bytes, attachment }: { bytes: Uint8Array; attachment: Extract<ConversationAttachment, { kind: 'image' }> }) {
  const [url] = useState(() => URL.createObjectURL(new Blob([bytes.slice()], { type: attachment.mediaType })));
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return <img src={url} alt={attachment.name} className="max-w-full rounded-lg object-contain" />;
}
