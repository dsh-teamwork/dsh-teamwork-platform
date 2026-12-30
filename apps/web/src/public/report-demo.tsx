import {
  ArrowLeft, BatteryFull, BookOpen, ChartNoAxesCombined, Check, ChevronDown, ChevronLeft, ChevronRight,
  House, LockKeyhole, MessagesSquare, Monitor, PanelsTopLeft, Pause, Play, Plus, Signal, SquarePen, Users, Wifi,
} from 'lucide-react';
import type en from '@/messages/en.json';

type Copy = typeof en.home.demo;

// Keep both views on the same report. Use a scalable drawing rather than shrinking
// a full console screenshot, so the axes, figures and device type stay sharp.
function Chart({ copy }: { copy: Copy }) {
  const total = 'M4 79 C18 77 23 67 34 69 S53 75 66 63 S84 50 97 53 S112 63 130 49 S152 38 167 42 S183 50 201 37 S222 28 240 32 S262 42 277 29 S298 14 312 19 S330 20 348 6';
  return (
    <svg viewBox="0 0 358 120" width="358" height="120" fill="none" className="h-auto w-full">
      <defs>
        <linearGradient id="quarter-fill" x2="0" y2="1">
          <stop stopColor="#3266df" stopOpacity=".26" />
          <stop offset="1" stopColor="#6699ed" stopOpacity=".015" />
        </linearGradient>
      </defs>
      <path d="M4 10H348 M4 38H348 M4 66H348 M4 94H348" stroke="#dae2ee" strokeDasharray="3 3" />
      <path d={`${total} V94 H4Z`} fill="url(#quarter-fill)" />
      <path d={total} stroke="#3364d1" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="348" cy="6" r="6" fill="#3364d1" fillOpacity=".16" />
      <circle cx="348" cy="6" r="3.5" fill="#3364d1" stroke="white" />
      <path className="report-region" d="M4 90 C32 85 40 91 66 84 S96 83 116 80 S148 71 168 76 S200 70 224 71 S252 63 280 67 S320 56 348 59" stroke="#059689" strokeWidth="2.5" strokeLinecap="round" />
      {copy.months.map((month, i) => <text key={month} x={4 + i * 172} y="113" textAnchor={(['start', 'middle', 'end'] as const)[i]} fontSize="11" fill="#64748b">{month}</text>)}
    </svg>
  );
}

function Workspace({ copy }: { copy: Copy }) {
  return (
    <div className="review-browser">
      <div className="review-chrome">
        <i /><i /><i /><ChevronLeft className="ml-[1em]" /><ChevronRight />
        <span><LockKeyhole />dshteamwork.com</span>
      </div>
      <div className="flex grow">
        <div className="review-nav">
          <strong><img src="/logo.svg" alt="" />{copy.team}<ChevronDown /></strong>
          {[House, MessagesSquare, PanelsTopLeft, BookOpen].map((Icon, i) => (
            <span key={i} className={i === 2 ? 'bg-[#e2eaf8] font-semibold text-[#244681]' : ''}><Icon />{copy.nav[i]}</span>
          ))}
          <small>{copy.devices}</small>
          <span><Monitor />{copy.computer}<i /></span>
          <span className="mt-auto"><b>{copy.name[0]}</b>{copy.name}</span>
        </div>
        <div className="min-w-0 grow">
          <div className="flex items-center gap-[.6em] border-b border-slate-100 px-[1.6em] py-[.85em] text-slate-600">
            <PanelsTopLeft />{copy.nav[2]}<ChevronRight /><span className="text-slate-900">{copy.title}</span>
            <Users className="ml-auto" />{copy.share}
          </div>
          <div className="review-paper">
            <strong className="text-[1.93em] tracking-tight">{copy.title}</strong>
            <span className="mt-[.6em] flex items-center gap-[.45em] text-[.96em] text-slate-500"><BookOpen />{copy.source}</span>
            <div className="review-metrics my-[1.6em] grid grid-cols-3 divide-x divide-slate-200">
              {[copy.revenue, '1,280', '113%'].map((value, i) => (
                <div key={value} className="pl-[1.3em] first:pl-0">
                  <div className="text-slate-500">{copy.metrics[i]}</div>
                  <strong className="text-[1.82em] font-semibold tracking-tight tabular-nums">{value}</strong>
                </div>
              ))}
            </div>
            <div className="mb-[.9em] flex items-center gap-[1em]">
              <strong className="mr-auto text-[1.12em]">{copy.trend}</strong>
              <span className="report-region text-teal-700">● {copy.region}</span>
              <span className="report-total text-blue-700">● {copy.total}</span>
            </div>
            <Chart copy={copy} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Session({ copy }: { copy: Copy }) {
  return (
    <div className="review-phone">
      <div className="flex items-center gap-[.35em] px-[.65em] text-[.76em] font-semibold">
        9:41<span className="mx-auto h-[1.4em] w-[5.5em] translate-x-[.7em] rounded-full bg-black" /><Signal /><Wifi /><BatteryFull />
      </div>
      <div className="my-[1.1em] flex items-center gap-[.6em]">
        <ArrowLeft /><div className="mr-auto"><strong>{copy.title}</strong><div className="text-[.84em] text-slate-500">{copy.computer}</div></div><SquarePen />
      </div>
      <p>{copy.prompt}</p>
      <div className="my-[.9em]">
        {copy.ready}
        <div className="mt-[.55em] flex items-center gap-[.5em] rounded-[.75em] border border-slate-200 p-[.6em] font-medium">
          <ChartNoAxesCombined className="rounded-[.35em] bg-blue-50 p-[.28em] text-blue-700" />{copy.title}<ChevronRight className="ml-auto text-slate-400" />
        </div>
      </div>
      <p className="report-ask">{copy.ask}</p>
      <div className="report-answer mt-[.85em]"><Check className="mr-[.35em] inline text-teal-600" />{copy.answer}</div>
      <div className="mt-auto flex items-center gap-[.5em] rounded-[.9em] border border-slate-200 p-[.67em] text-slate-500"><Plus />{copy.input}</div>
    </div>
  );
}

export function ReportDemo({ copy, pause, play }: { copy: Copy; pause: string; play: string }) {
  return (
    <figure className="report-demo">
      <figcaption className="sr-only">{copy.alt}</figcaption>
      <div aria-hidden="true"><Workspace copy={copy} /><Session copy={copy} /></div>
      <label className="absolute bottom-0 left-0 flex h-10 cursor-pointer items-center gap-2 rounded-full px-2 text-xs text-muted-foreground hover:bg-background/70 has-focus-visible:outline motion-reduce:hidden">
        <input type="checkbox" className="peer sr-only" />
        <Pause aria-hidden className="size-4 peer-checked:hidden" /><Play aria-hidden className="hidden size-4 peer-checked:block" />
        <span className="sr-only peer-checked:hidden">{pause}</span><span className="sr-only hidden peer-checked:block">{play}</span>
        {copy.caption}
      </label>
    </figure>
  );
}
