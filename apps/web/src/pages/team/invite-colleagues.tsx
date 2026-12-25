/** Every member can invite from the workspace without entering management.
 * Every link submits an application; only a separate admin review admits its
 * actual holder. The UI never grants membership or impersonates another role.
 */
import { MailPlus } from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useNow, useTranslations } from 'use-intl';

import { CopyButton } from '@/components/copy-button';
import { Failure } from '@/components/page';
import { useMutation, useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api, type Invite } from '@/lib/api';
import { useApi } from '@/lib/use-api';

import { useTeam } from './layout';

export function InviteColleagues({ variant = 'default', className }: { variant?: 'default' | 'ghost' | 'outline'; className?: string }) {
 const t=useTranslations('team.invitation');
 const [open,setOpen]=useState(false);
 return <>
  <Button type="button" variant={variant} className={className} onClick={()=>setOpen(true)}><MailPlus className="size-4" aria-hidden />{t('action')}</Button>
  {open&&<InvitationDialog close={()=>setOpen(false)} />}
 </>;
}

function InvitationDialog({ close }: { close:()=>void }) {
 const {team,me,passwords}=useTeam();
 const t=useTranslations('team.invitation');
 const ti=useTranslations('team.invites');
 const word=useTeamError();
 const format=useFormatter();
 const path=`teams/${encodeURIComponent(team.id)}/invites`;
 const invites=useApi<Invite[]>(path);
 const [created,setCreated]=useState<(Invite&{token:string})|null>(null);
 const {pending,run}=useMutation(invites.reload);
 const link=created?`${location.origin}/teams?${new URLSearchParams({invite:created.token})}`:'';
 const now=useNow({updateInterval:60_000});
 const own=(invites.data??[]).filter((i)=>i.inviterId===me&&!i.usedAt&&Date.parse(i.expiresAt)>now.getTime());
 return <Dialog open onOpenChange={(open)=>!open&&close()}><DialogContent>
  <DialogHeader><DialogTitle>{t('title',{team:team.name})}</DialogTitle><DialogDescription>{t('approval')}</DialogDescription></DialogHeader>
  {passwords&&<p className="text-xs leading-relaxed text-muted-foreground">{t('passwords')}</p>}
  {created?<section className="flex flex-col gap-3 rounded-xl border p-4" aria-label={ti('link')}>
   <p className="text-sm">{t('approval')}</p>
   <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">{ti('link')}<Input readOnly value={link} onFocus={(e)=>e.currentTarget.select()} /></label>
   <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-muted-foreground">{t('oneUse')}</span><CopyButton text={link} /></div>
  </section>:<Button disabled={pending} onClick={()=>void run(async()=>{setCreated(await api<Invite&{token:string}>(path,{method:'POST'}));},ti('created'))}>{t('create')}</Button>}
  {!!invites.error&&<Failure message={word(invites.error)} />}
  {own.length>0&&<details><summary className="text-sm text-muted-foreground">{t('mine',{count:own.length})}</summary><ul className="mt-2 flex max-h-52 flex-col gap-2 overflow-y-auto">{own.map((i)=><li key={i.id} className="flex items-center justify-between gap-2 border-t py-2 text-xs">
   <span className="text-muted-foreground">{ti('expires',{at:format.dateTime(new Date(i.expiresAt),{dateStyle:'medium',timeStyle:'short'})})}</span>
   <Button type="button" size="sm" variant="danger" disabled={pending} onClick={()=>void run(async()=>{await api(`${path}/${encodeURIComponent(i.id)}`,{method:'DELETE'});if(created?.id===i.id)setCreated(null);},ti('revoked'))}>{ti('revoke')}</Button>
  </li>)}</ul></details>}
  <p className="text-xs text-muted-foreground">{t('private')}</p>
 </DialogContent></Dialog>;
}
