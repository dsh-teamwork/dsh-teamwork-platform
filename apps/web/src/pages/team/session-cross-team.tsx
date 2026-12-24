import { useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import type { SkillContext, SlashPort } from '@dsh-teamwork/relay-client';
import { TeamIcon } from '@/components/team-icon';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

type Task = NonNullable<SlashPort['crossTeamTask']>;
type Request = Parameters<Task>[2];
const operations = ['knowledge_search', 'knowledge_read', 'knowledge_tree', 'team_members', 'knowledge_create', 'artifact_create'] as const;

/** A portal with its own form and no access to the chat draft, history, upload queue or model. */
export function CrossTeamDialog({ team, revision, execute, blocked, close }: {
  team: SkillContext['teams'][number];
  revision: string;
  execute(request: Request): ReturnType<Task>;
  blocked: boolean;
  close(): void;
}) {
  const t = useTranslations('team.dsh.slash.cross');
  const [operation, setOperation] = useState<Request['operation']>('knowledge_search');
  const [prompt, setPrompt] = useState('');
  const [title, setTitle] = useState('');
  const [spaceId, setSpaceId] = useState('');
  const [review, setReview] = useState<Request>();
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);
  const submitting = useRef(false);
  const create = operation === 'knowledge_create';
  const write = create || operation === 'artifact_create';
  const valid = (operation === 'knowledge_tree' || operation === 'team_members' || !!prompt.trim()) &&
    (!write || !!title.trim()) && (!create || !!spaceId.trim());

  async function run() {
    if (!valid || blocked || submitting.current || finished) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    setResult('');
    try {
      const request: Request = review ?? {
        teamId: team.id, bindingRevision: revision, requestId: crypto.randomUUID(), operation, prompt,
        ...(write ? { title: title.trim() } : {}), ...(create ? { spaceId: spaceId.trim() } : {}),
      };
      const response = await execute(request);
      if (write && !review) {
        if (!response.confirmation) return setError(t('noPreview'));
        setReview({ ...request, confirmation: response.confirmation });
      } else if (review) {
        if (response.confirmation) throw new Error('Unexpected repeat preview');
        setFinished(true);
      }
      setResult(response.text);
    } catch {
      // An uncertain write must not turn a retry into a fresh operation.
      if (review) setFinished(true);
      setError(t(review ? 'uncertain' : 'failed'));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !busy) close(); }}>
    <DialogContent className="max-w-xl" onInteractOutside={event => event.preventDefault()}>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 break-all">
          <TeamIcon team={{ ...team, icon: team.icon ?? null }} className="size-6 rounded-md" />
          {team.name}
        </DialogTitle>
        <DialogDescription>{t('scope')}</DialogDescription>
      </DialogHeader>
      <form className="flex flex-col gap-3 text-sm" autoComplete="off" onSubmit={event => {
        event.preventDefault();
        // React portals bubble to the parent Composer form, even though the DOM forms are separate.
        event.stopPropagation();
        if (!review) void run();
      }}>
        {review ? <div className="space-y-2">
          <p className="font-medium">{t(`actions.${operation}`)} · {review.title}</p>
          {review.spaceId && <p>{t('space')} · {review.spaceId}</p>}
          <div className="max-h-52 overflow-auto rounded-lg border bg-muted p-3 whitespace-pre-wrap [overflow-wrap:anywhere]" tabIndex={0}>
            {review.prompt}
          </div>
        </div> : <>
          <Select label={t('operation')} value={operation} disabled={busy} options={operations.map(value => ({ value, label: t(`actions.${value}`) }))}
            change={value => {
              const next = operations.find(item => item === value);
              if (!next || next === operation) return;
              setOperation(next); setPrompt(''); setTitle(''); setSpaceId(''); setResult(''); setError('');
            }} />
          {create && <label className="space-y-1"><span>{t('space')}</span>
            <Input value={spaceId} disabled={busy} onChange={event => setSpaceId(event.target.value)} />
          </label>}
          {write && <label className="space-y-1"><span>{t('title')}</span>
            <Input value={title} disabled={busy} onChange={event => setTitle(event.target.value)} />
          </label>}
          {operation !== 'knowledge_tree' && <label className="space-y-1"><span>{t(`fields.${operation}`)}</span>
            {write ? <Textarea rows={6} disabled={busy} value={prompt} onChange={event => setPrompt(event.target.value)} /> :
              <Input disabled={busy} value={prompt} onChange={event => { setPrompt(event.target.value); setResult(''); }} />}
          </label>}
        </>}
        {result && <div role="status" tabIndex={0} className="max-h-60 overflow-auto rounded-lg bg-muted p-3 whitespace-pre-wrap [overflow-wrap:anywhere]">{result}</div>}
        {blocked && <p role="status" className="text-muted-foreground">{t('busy')}</p>}
        {error && <p role="alert" className="text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={close}>{t('close')}</Button>
          {review && !finished && <Button type="button" variant="outline" disabled={busy} onClick={() => {
            setReview(undefined); setResult(''); setError('');
          }}>{t('edit')}</Button>}
          {!finished && <Button key={review ? 'confirm' : 'request'} type={review ? 'button' : 'submit'}
            onClick={review ? () => void run() : undefined} disabled={blocked || busy || !valid} className="max-w-full">
            <span className="truncate">{busy ? t('working') : review ? t('confirm', { team: team.name }) : write ? t('preview') : t('run')}</span>
          </Button>}
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
