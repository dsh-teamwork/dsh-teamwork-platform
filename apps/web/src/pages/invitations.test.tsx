// @vitest-environment jsdom
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import messages from '@/messages/en.json';

const calls: {path:string;method:string;body?:unknown}[]=[];
const answers=new Map<string,unknown>();
const reloadTeam=vi.fn(async()=>undefined);
const confirm=vi.hoisted(()=>vi.fn(async()=>true));
vi.mock('@/lib/api',async(original)=>({
 ...(await original<typeof import('@/lib/api')>()),
 api:vi.fn(async(path:string,init?:{method?:string;body?:unknown})=>{
  calls.push({path,method:init?.method??(init?.body?'POST':'GET'),body:init?.body});
  const value=answers.get(path);if(value instanceof Error)throw value;
  return typeof value==='function'?value(init):value;
 }),
}));
vi.mock('@/lib/session',()=>({useSession:()=>({session:{user:{id:'self'},doors:{password:true}}})}));
vi.mock('@/lib/edition',()=>({editionTeamsFilter:()=>undefined,editionTeamsNotice:()=>undefined}));
vi.mock('@/components/site-frame',()=>({SiteFrame:({children}:{children:ReactNode})=><div>{children}</div>}));
vi.mock('@/components/confirm',()=>({confirmAction:confirm}));
vi.mock('./team/layout',()=>({useTeam:()=>({team:{id:'t1',name:'Team',role:'admin',members:[]},me:'self',passwords:true,reload:reloadTeam,reloadAttention:async()=>undefined})}));

const {TeamsPage}=await import('./teams');
const {TeamMembersPage}=await import('./team/members');
const application={id:'R1',teamId:'t1',teamName:'Team',status:'pending',applicantEmail:'new@example.test',applicant:{id:'new',name:'New colleague',handle:'new-colleague',image:null},inviter:{id:'self',name:'Bo',handle:'bo',image:null},submittedAt:'2026-12-08T12:00:00Z',decidedAt:null};
(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;

describe('invitations apply before admitting, whoever made the link',()=>{
 let container:HTMLDivElement;let root:Root;
 beforeEach(()=>{
  calls.length=0;answers.clear();confirm.mockReset().mockResolvedValue(true);reloadTeam.mockClear();
  answers.set('teams',[]);answers.set('team-join-requests',[]);
  answers.set('teams/t1/invites',[]);answers.set('teams/t1/join-requests',[application]);
  container=document.body.appendChild(document.createElement('div'));root=createRoot(container);
 });
 afterEach(()=>{act(()=>root.unmount());container.remove()});
 const click=async(label:string)=>{const button=[...document.querySelectorAll('button')].find((b)=>b.textContent===label)!;expect(button).toBeTruthy();await act(async()=>button.dispatchEvent(new MouseEvent('click',{bubbles:true})))};
 const render=async(path:string,memberPage=false)=>{
  await act(async()=>root.render(<IntlProvider locale="en" messages={messages} timeZone="UTC"><MemoryRouter initialEntries={[path]}><Routes><Route path="/teams" element={<TeamsPage />} /><Route path="/teams/t1/members" element={memberPage?<TeamMembersPage/>:<p>Not a review page</p>} /><Route path="/teams/t1" element={<p>Entered team workspace</p>} /></Routes></MemoryRouter></IntlProvider>));
 };

 it('lets a password account apply but never enters the team before approval',async()=>{
  answers.set('invites/redeem',()=>{answers.set('team-join-requests',[application]);return {teamId:'t1',status:'pending',requestId:'R1'}});
  await render('/teams?invite=shared-link');
  expect(document.querySelector<HTMLInputElement>('#invite-token')?.value).toBe('shared-link');
  await click('Confirm invitation');
  expect(document.body.textContent).toContain('You are not a member yet');
  expect(document.body.textContent).not.toContain('Entered team workspace');
  expect(calls.find((c)=>c.path==='invites/redeem')?.body).toEqual({token:'shared-link'});
  await click('Got it');
  expect(container.textContent).toContain('Waiting for admin approval');
  expect(container.querySelector('a[href="/teams/t1"]')).toBeNull();
 });

 it('shows the approved team only after refreshing real membership',async()=>{
  answers.set('team-join-requests',[application]);
  await render('/teams');
  expect(container.textContent).toContain('Waiting for admin approval');
  answers.set('team-join-requests',[]);
  answers.set('teams',[{id:'t1',name:'Team',role:'member',memberCount:2,icon:null}]);
  await click('Refresh status');
  expect(container.textContent).not.toContain('Waiting for admin approval');
  expect(container.querySelector('a[href="/teams/t1"]')).not.toBeNull();
 });

 it('keeps a failed application editable and never announces admission',async()=>{
  answers.set('invites/redeem',new Error('unavailable'));
  await render('/teams?invite=shared-link');await click('Confirm invitation');
  expect(document.querySelector<HTMLInputElement>('#invite-token')?.disabled).toBe(false);
  expect(document.body.textContent).not.toContain('You are not a member yet');
  expect(document.body.textContent).not.toContain('Entered team workspace');
 });

 it('puts named identity review in member management and requires an explicit admin confirmation',async()=>{
  answers.set('teams/t1/join-requests/R1/approve',()=>{answers.set('teams/t1/join-requests',[])});
  await render('/teams/t1/members',true);
  expect(container.textContent).toContain('New colleague');expect(container.textContent).toContain('new@example.test');expect(container.textContent).toContain('Invited by Bo');
  confirm.mockResolvedValueOnce(false);await click('Approve and admit');
  expect(calls.some((c)=>c.path.endsWith('/approve'))).toBe(false);
  await click('Approve and admit');
  expect(confirm).toHaveBeenCalledWith('Allow New colleague to join the team as a member?',expect.anything());
  expect(calls.filter((c)=>c.path.endsWith('/approve'))).toEqual([{path:'teams/t1/join-requests/R1/approve',method:'POST',body:undefined}]);
  expect(container.textContent).not.toContain('Requests to join');expect(reloadTeam).toHaveBeenCalledOnce();
 });
});
