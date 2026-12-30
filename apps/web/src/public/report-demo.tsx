import {
  ArrowLeft, ArrowUp, BatteryFull, Check, ChevronDown, ChevronLeft, ChevronRight, Delete, Ellipsis, FolderOpen, PlugZap,
  House, Laptop, LibraryBig, LoaderCircle, LockKeyhole, MessageSquare, MousePointer2, PanelLeftClose, Pause, Play, Plus,
  CornerDownLeft, Globe, Shapes, Signal, Sparkles, Square, SquarePen, Users, Wifi,
} from 'lucide-react';
import { LoopsIcon } from '@/components/concept-icon';
import { TeamIcon } from '@/components/team-icon';
import type en from '@/messages/en.json';

type Copy = typeof en.home.demo;
type Messages = Pick<typeof en, 'home' | 'team' | 'common'>;

// Keep both views on the same report. Use a scalable drawing rather than shrinking
// a full console screenshot, so the axes, figures and device type stay sharp.
function Chart({ copy, phone }: { copy: Copy; phone: boolean }) {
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
    <svg viewBox={phone ? '-14 -5 391 164' : '0 0 358 152'} preserveAspectRatio="none" className="h-[9.7em] w-full" fill="#64748b">
      {[0, 40, 80, 120].map(value => <g key={value} transform={`translate(0 ${128 - value})`}>
        <text x="24" y="5" fontSize="13" textAnchor="end">{value}</text><path d="M32 0H357" stroke="#dce5ef" />
      </g>)}
      {series([82, 93, 111], '#2563cc')}
      {series([31, 38, 45], '#00877c', 'report-region')}
      {copy.months.map((month, i) => <text key={month} x={44 + i * 136} y="149" fontSize="13" textAnchor="middle">{month}</text>)}
    </svg>
  );
}

export function DeviceBar({ phone = false }: { phone?: boolean }) {
  return phone ? (
    <div aria-hidden className="flex items-center gap-[.35em] px-[.65em] text-[.76em] font-semibold">
      9:41<span className="mx-auto h-[1.4em] w-[5.5em] translate-x-[.7em] rounded-full bg-black" /><Signal /><Wifi /><BatteryFull />
    </div>
  ) : (
    <div aria-hidden className="review-chrome">
      <i /><i /><i /><ChevronLeft className="ml-[1em]" /><ChevronRight />
      <span><LockKeyhole />dshteamwork.com</span>
    </div>
  );
}

function Device({ messages, phone = false }: { messages: Messages; phone?: boolean }) {
  const { home: { demo: copy }, team: { nav }, common } = messages;
  return (
    <div className={phone ? 'review-phone' : 'review-browser'} data-delay={phone ? 1.25 : 0}>
      <DeviceBar phone={phone} />
      <div className="relative flex min-h-0 grow">
        {!phone && (
          <div className="review-nav">
            <strong><TeamIcon team={{ id: 'studio', name: copy.team, icon: null }} className="size-[1.85em]" />{copy.team}<PanelLeftClose /></strong>
            <span><House />{nav.home}</span>
            <span><LoopsIcon />{nav.loops}</span>
            <span className="review-selected"><Shapes />{nav.artifacts}</span>
            <span><LibraryBig />{nav.knowledge}<ChevronRight className="ml-auto" /></span>
            <small>{common.computers}</small>
            <span className="review-computer"><Laptop />{copy.computer}<i /></span>
            <span className="mt-auto"><b>{copy.name[0]}</b>{copy.name}</span>
          </div>
        )}
        <div className="review-screen relative min-w-0 grow">
          <Session messages={messages} phone={phone} />
          <div className="review-page absolute inset-0 bg-[#f5f8fc]" data-at="13.5">
            <div className="flex items-center gap-[.6em] whitespace-nowrap border-b border-slate-100 bg-white px-[1.2em] py-[.62em] text-slate-600">
              <ArrowLeft />{nav.artifacts}
              {!phone && <><strong className="border-l border-slate-200 pl-[.8em] text-slate-900">{copy.title}</strong><Sparkles className="ml-auto" />{copy.ask}</>}
              <span className="flex items-center gap-[.4em] rounded-[.4em] border border-slate-200 px-[.6em] py-[.2em]"><Users />{copy.share}<ChevronDown /></span>{!phone && <Ellipsis />}
            </div>
            <div className="review-paper review-loading" data-until="14.4" hidden>
              <strong className="text-[1.93em] tracking-tight">{copy.title}</strong>
              <div className="mt-[.7em] h-[1em] w-2/3 rounded" />
              <div className="review-metrics my-[1em] grid grid-cols-3 gap-[.55em]">
                {copy.metrics.map(label => <div key={label} className="h-[4.8em] rounded-[.65em]" />)}
              </div>
              <div className="grid h-[11em] place-items-center rounded-[.8em]">
                <LoaderCircle className="animate-spin text-[1.65em] text-blue-800" />
              </div>
            </div>
            <div className="review-paper" data-at="14.4">
              <strong className="text-[1.93em] tracking-tight">{copy.title}</strong>
              <span className="mt-[.6em] block text-[.96em] text-slate-500">{phone ? copy.period : copy.source}</span>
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
                <div className="relative">
                  <Chart copy={copy} phone={phone} />
                  <span className="review-action review-point" data-click="15.3" />
                  <div className="review-tooltip" data-at="15.32" data-until="17.1">
                    <strong>{copy.months[2]}</strong>
                    <div className="text-blue-700">{copy.total} · 111</div><div className="text-teal-700">{copy.region} · 45</div>
                  </div>
                </div>
              </div>
              {phone && <div className="mt-[.9em] leading-relaxed"><strong>{copy.summary}</strong><div>{copy.insight}</div></div>}
            </div>
          </div>
          {!phone && <MousePointer2 className="review-cursor" fill="#172032" />}
        </div>
      </div>
    </div>
  );
}

function Session({ messages, phone }: { messages: Messages; phone: boolean }) {
  const { home: { demo: copy }, team: { dsh } } = messages;
  const prompt = phone ? copy.phonePrompt : copy.prompt;
  const step = (start: number, end: number, command: string) => (
    <div className="review-step" data-at={start}>
      <span data-until={end}><LoaderCircle className="animate-spin" />{copy.working}</span>
      <span data-at={end}><Check />{copy.done}</span>
      <span className="truncate text-slate-500">· {command}</span><ChevronRight />
    </div>
  );
  return (
    <div className="review-session">
      <div data-until="1.4">
        <div className="flex items-center gap-[.55em] border-b border-slate-100 pb-[.9em]">
          <Laptop /><strong>{copy.computer}</strong><span className="ml-auto text-[.85em] text-teal-700">● {dsh.online}</span>
        </div>
        <div className="my-[1.35em] flex items-center justify-between whitespace-nowrap">
          <strong>DSH · {dsh.sessionsTitle}</strong>
          <span className="review-action flex items-center gap-[.4em] rounded-[.6em] bg-[#202d5e] px-[.8em] py-[.56em] text-white" data-click="1.1"><SquarePen />{copy.newSessionButton}</span>
        </div>
        <div className="mb-[.5em] flex items-center gap-[.4em] text-[.91em] text-slate-500"><ChevronDown /><FolderOpen />{copy.workspace}</div>
        {copy.recent.map((title, i) => <div key={title} className="flex items-center gap-[.55em] border-b border-slate-100 py-[1em]"><MessageSquare />{title}<span className="ml-auto text-[.8em] text-slate-500">{['09:32', '09:16', '08:40'][i]}</span></div>)}
      </div>
      <div className="flex min-h-0 grow flex-col" data-at="1.4" data-until="13.5">
        <div className="mb-[.6em] flex items-center justify-between gap-[.45em] border-b border-slate-100 pb-[.7em]">
          <ArrowLeft />
          <div className="grow"><strong data-until="5.4">{dsh.newSession}</strong><strong data-at="5.4">{copy.title}</strong>
            <div className="text-[.8em] text-slate-500">● <span data-until="5.4">{dsh.online}</span><span data-at="5.4" data-until="11.6">{copy.running}</span><span data-at="11.6">{dsh.completed}</span> · {copy.computer}</div>
          </div>
          <FolderOpen /><SquarePen />
        </div>
        <div className="review-thread min-h-0 grow overflow-hidden">
          <div className="review-ready flex h-full flex-col items-center justify-center gap-[.8em]" data-until="5.4">
            <Sparkles className="text-[1.75em] text-blue-800" /><strong className="text-[1.18em]">{copy.ready}</strong>
            <span className="flex items-center gap-[.4em] rounded-[.55em] border border-slate-200 p-[.55em]"><PlugZap className="text-teal-700" />{copy.crm}</span>
          </div>
          <div className="review-log" data-at="5.4">
            <p>{prompt}</p>
            <div data-until="6.1" className="flex items-center gap-[.5em] text-slate-500"><LoaderCircle className="animate-spin" />{dsh.activity.analyzing}</div>
            <div data-at="6.1" data-type=".65">{phone ? copy.phonePlan : copy.plan}</div>
            {step(6.8, 7.8, copy.queryOrders)}
            <div data-at="7.8" data-type=".75">{copy.applyRule}</div>
            {step(8.6, 9.6, 'python q3.py')}
            <div data-at="9.6" data-type="1">{phone ? copy.phoneChecked : copy.checked}</div>
            {step(10.65, 11.6, 'artifact_create')}
            <div data-at="11.6" data-type=".55">{copy.answer}</div>
            <div className="review-action flex items-center gap-[.65em] rounded-[.7em] border border-slate-200 p-[.7em]" data-at="12.15" data-click="13.2">
              <Shapes className="text-[1.3em] text-blue-800" /><div><strong>{copy.title}</strong><div className="text-[.83em] text-slate-500">{copy.version}</div></div><ChevronRight className="ml-auto" />
            </div>
          </div>
        </div>
        <div className="review-composer">
          <span data-until="1.95" data-click="1.78" className="review-action block text-slate-500">{copy.input}</span>
          <span data-until="5.4" data-at="1.95" data-type="2.85" className="review-draft">{prompt}</span>
          <span data-at="5.4" className="text-slate-500">{copy.input}</span>
          <div className="mt-[.55em] flex items-center gap-[.5em] text-slate-500"><Plus /><FolderOpen />{copy.workspace}
            <span className="review-action ml-auto rounded-full bg-[#202d5e] p-[.45em] text-white" data-click="5.1">
              <ArrowUp data-until="5.4" /><Square data-at="5.4" data-until="11.6" fill="currentColor" /><ArrowUp data-at="11.6" />
            </span>
          </div>
        </div>
        {phone && <div className="review-keys" data-at="1.95" data-until="5.4">
          {['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].map(row => <div key={row}>
            {row.length === 7 && <span><ArrowUp /></span>}
            {[...row].map(key => <span key={key}>{key}</span>)}
            {row.length === 7 && <span><Delete /></span>}
          </div>)}
          <div><span>123</span><span><Globe /></span><span className="grow">{copy.space}</span><span><CornerDownLeft /></span></div>
        </div>}
      </div>
    </div>
  );
}

export function ReportDemo({ messages, pause, play }: { messages: Messages; pause: string; play: string }) {
  const copy = messages.home.demo;
  return (
    <figure className="report-demo">
      <figcaption className="sr-only">{copy.alt}</figcaption>
      <div aria-hidden="true"><Device messages={messages} /><Device messages={messages} phone /></div>
      <label className="absolute bottom-0 left-0 flex h-10 cursor-pointer items-center gap-2 rounded-full px-2 text-xs text-muted-foreground hover:bg-background/70 has-focus-visible:outline motion-reduce:hidden">
        <input type="checkbox" className="peer sr-only" />
        <Pause aria-hidden className="size-4 peer-checked:hidden" /><Play aria-hidden className="hidden size-4 peer-checked:block" />
        <span className="sr-only peer-checked:hidden">{pause}</span><span className="sr-only hidden peer-checked:block">{play}</span>
        <span>{copy.caption}</span>
      </label>
    </figure>
  );
}
