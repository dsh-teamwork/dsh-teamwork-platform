import {
  ArrowLeft, BatteryFull, Check, ChevronDown, ChevronLeft, ChevronRight, Ellipsis, FolderOpen,
  House, Laptop, LibraryBig, LoaderCircle, LockKeyhole, PanelLeftClose, Pause, Play, Plus,
  Shapes, Signal, Sparkles, SquarePen, Users, Wifi,
} from 'lucide-react';
import { LoopsIcon } from '@/components/concept-icon';
import { TeamIcon } from '@/components/team-icon';
import type en from '@/messages/en.json';

type Copy = typeof en.home.demo;
type Messages = Pick<typeof en, 'home' | 'team' | 'common'>;

// Keep both views on the same report. Use a scalable drawing rather than shrinking
// a full console screenshot, so the axes, figures and device type stay sharp.
function Chart({ copy }: { copy: Copy }) {
  const series = (values: number[], color: string, className?: string) => (
    <g className={className} fill={color}>
      <polyline points={values.map((v, i) => `${44 + i * 136},${128 - v}`).join(' ')} stroke={color} strokeWidth="3" fill="none" />
      {values.map((value, i) => (
        <g key={value} transform={`translate(${44 + i * 136} ${128 - value})`}>
          <circle r="4.5" stroke={color} strokeWidth="2.5" fill="white" />
          <text x="9" y={i === 2 ? 4 : -8} fontSize="14" fontWeight="600">{value}</text>
        </g>
      ))}
    </g>
  );
  return (
    <svg viewBox="0 0 358 152" preserveAspectRatio="none" className="h-[9.7em] w-full" fill="#64748b">
      {[0, 40, 80, 120].map(value => <g key={value} transform={`translate(0 ${128 - value})`}>
        <text x="24" y="5" fontSize="13" textAnchor="end">{value}</text><path d="M32 0H357" stroke="#dce5ef" />
      </g>)}
      {series([82, 93, 111], '#2563cc')}
      {series([31, 38, 45], '#00877c', 'report-region')}
      {copy.months.map((month, i) => <text key={month} x={44 + i * 136} y="149" fontSize="13" textAnchor="middle">{month}</text>)}
    </svg>
  );
}

function Workspace({ messages }: { messages: Messages }) {
  const { home: { demo: copy }, team: { nav }, common } = messages;
  return (
    <div className="review-browser">
      <div className="review-chrome">
        <i /><i /><i /><ChevronLeft className="ml-[1em]" /><ChevronRight />
        <span><LockKeyhole />dshteamwork.com</span>
      </div>
      <div className="relative flex grow">
        <div className="review-nav">
          <strong><TeamIcon team={{ id: 'studio', name: copy.team, icon: null }} className="size-[1.85em]" />{copy.team}<PanelLeftClose /></strong>
          <span><House />{nav.home}</span>
          <span><LoopsIcon />{nav.loops}</span>
          <span className="review-selected"><Shapes />{nav.artifacts}</span>
          <span><LibraryBig />{nav.knowledge}<ChevronRight className="ml-auto" /></span>
          <small>{common.computers}</small>
          <span><Laptop />{copy.computer}<i /></span>
          <span className="mt-auto"><b>{copy.name[0]}</b>{copy.name}</span>
        </div>
        <div className="relative min-w-0 grow bg-[#f5f8fc]">
          <div className="flex items-center gap-[.6em] whitespace-nowrap border-b border-slate-100 bg-white px-[1.2em] py-[.62em] text-slate-600">
            <ArrowLeft />{nav.artifacts}<strong className="border-l border-slate-200 pl-[.8em] text-slate-900">{copy.title}</strong>
            <Sparkles className="ml-auto" />{copy.ask}
            <span className="flex items-center gap-[.4em] rounded-[.4em] border border-slate-200 px-[.6em] py-[.2em]"><Users />{copy.share}<ChevronDown /></span><Ellipsis />
          </div>
          <div className="review-paper">
            <strong className="text-[1.93em] tracking-tight">{copy.title}</strong>
            <span className="mt-[.6em] flex items-center gap-[.45em] text-[.96em] text-slate-500">{copy.source}</span>
            <div className="review-metrics my-[1em] grid grid-cols-3 gap-[.55em]">
              {[copy.revenue, '1,280', '113%'].map((value, i) => (
                <div key={value} className="rounded-[.65em] border border-slate-200 bg-white p-[.6em] first:border-[#174e9e] first:bg-[#174e9e] first:text-white">
                  <div className="text-[.9em] opacity-85">{copy.metrics[i]}</div>
                  <strong className="text-[1.65em] font-semibold tracking-tight tabular-nums">{value}</strong>
                </div>
              ))}
            </div>
            <div className="rounded-[.8em] border border-slate-200 bg-white p-[.8em]">
              <div className="mb-[.65em] flex items-center gap-[.7em]">
                <strong className="mr-auto text-[1.12em]">{copy.trend}</strong>
                <span className="report-region text-teal-700">● {copy.region}</span>
                <span className="report-total text-blue-700">● {copy.total}</span>
              </div>
              <Chart copy={copy} />
            </div>
          </div>
          <div className="tour-doc absolute inset-0 bg-white">
            <div className="flex items-center gap-[.6em] whitespace-nowrap border-b border-slate-100 bg-white px-[1.2em] py-[.62em] text-slate-600"><LibraryBig />{nav.knowledge}<ChevronRight />{copy.goals}</div>
            <div className="review-paper">
              <strong className="text-[1.93em]">{copy.goals}</strong>
              <div className="mt-[1.4em] text-[1.12em] leading-relaxed">
                <strong>{copy.income}</strong><p className="mt-[.4em] mb-[1.1em] bg-amber-50">{copy.rule}</p>
                <strong>{copy.area}</strong><p className="mt-[.4em]">{copy.criteria}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Session({ messages }: { messages: Messages }) {
  const copy = messages.home.demo;
  const step = (name: string, command: string) => (
    <div className={`review-step ${name}`}>
      <span className="step-running"><LoaderCircle />{copy.working}</span>
      <span className="step-done"><Check />{copy.done}</span>
      <span className="truncate text-slate-500">· {command}</span><ChevronRight />
    </div>
  );
  return (
    <div className="review-phone">
      <div className="flex items-center gap-[.35em] px-[.65em] text-[.76em] font-semibold">
        9:41<span className="mx-auto h-[1.4em] w-[5.5em] translate-x-[.7em] rounded-full bg-black" /><Signal /><Wifi /><BatteryFull />
      </div>
      <div className="my-[.95em] flex items-center justify-between">
        <ArrowLeft />
        <div className="text-center"><strong>{copy.title}</strong>
          <div className="text-[.77em] text-slate-500">● <span className="session-state"><span>{copy.running}</span><span>{messages.team.dsh.completed}</span></span> · {copy.computer}</div>
        </div>
        <FolderOpen /><SquarePen />
      </div>
      <div className="review-thread min-h-0 grow overflow-hidden">
        <div className="review-log">
          <p>{copy.prompt}</p>
          <div>{copy.plan}</div>
          {step('step-read', copy.read)}
          <div className="review-rule">{copy.applyRule}</div>
          {step('step-check', 'python q3.py')}
          <div className="review-check">{copy.checked}</div>
          {step('step-publish', 'node page.js')}
          <div className="review-answer">{copy.answer}</div>
          <strong className="review-answer flex items-center gap-[.4em] text-blue-800"><Shapes />{copy.title}<ChevronRight /></strong>
        </div>
      </div>
      <div className="mt-[.55em] flex items-center gap-[.5em] rounded-[.9em] border border-slate-200 p-[.67em] text-slate-500"><Plus />{copy.input}</div>
    </div>
  );
}

export function ReportDemo({ messages, pause, play }: { messages: Messages; pause: string; play: string }) {
  const copy = messages.home.demo;
  return (
    <figure className="report-demo">
      <figcaption className="sr-only">{copy.alt}</figcaption>
      <div aria-hidden="true"><Workspace messages={messages} /><Session messages={messages} /></div>
      <label className="absolute bottom-0 left-0 flex h-10 cursor-pointer items-center gap-2 rounded-full px-2 text-xs text-muted-foreground hover:bg-background/70 has-focus-visible:outline motion-reduce:hidden">
        <input type="checkbox" className="peer sr-only" />
        <Pause aria-hidden className="size-4 peer-checked:hidden" /><Play aria-hidden className="hidden size-4 peer-checked:block" />
        <span className="sr-only peer-checked:hidden">{pause}</span><span className="sr-only hidden peer-checked:block">{play}</span>
        {copy.caption}
      </label>
    </figure>
  );
}
