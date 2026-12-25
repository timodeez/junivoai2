import React from 'react';
import { ArrowRight, ArrowUpRight, BellRing, CalendarCheck2, CheckCircle2, CircleAlert, Clock3, Mail, MessageCircle, Phone, Settings2 } from 'lucide-react';

const attention = 'bg-[#ffebdc] text-[#903c16]';
const neutral = 'bg-slate-100 text-slate-700';
// The original workspace builds provider links from optional organization IDs.
const assigned = url => Boolean(url) && !/[\/=]undefined(?:\/|$)/.test(url);
const states = {
  connected: ['Connected', 'bg-[#dcf8ed] text-[#086244]', CheckCircle2],
  configured: ['Configured', 'bg-[#efecff] text-[#5037be]', Settings2],
  partial: ['Partial', attention, CircleAlert],
  unavailable: ['Unavailable', attention, CircleAlert],
  missing: ['Setup needed', attention, CircleAlert],
  manual: ['Manual', neutral, CalendarCheck2],
  unverified: ['Unverified', neutral, Clock3],
};

function Connection({ icon: Icon, title, state, notes, href, link }) {
  const [label, tone, Mark] = states[state] || states.unverified;
  return <div className="flex items-start gap-3 py-5 sm:gap-4">
    <div className="rounded-xl p-2.5 bg-[#f1efff] text-[#6046ed] shrink-0"><Icon size={19} aria-hidden="true"/></div>
    <div className="min-w-0 flex-1">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h3 className="font-semibold">{title}</h3>
        <span className={'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold '+tone}>
          <Mark size={14} aria-hidden="true"/>{label}
        </span>
      </div>
      <p className="mt-1.5 max-w-xl text-sm leading-6 text-slate-600">
        {notes[state] || 'Refresh checks to get the latest status for this workspace.'}
      </p>
      {assigned(href) && <a href={href} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-[#5136d5] hover:underline">
        {link}<ArrowUpRight size={15} aria-hidden="true"/>
      </a>}
    </div>
  </div>;
}

function Feed({ sms, state, href }) {
  return <Connection icon={sms ? MessageCircle : Phone} title={sms ? 'SMS feed' : 'Call feed'} state={state}
    href={href} link={sms ? 'Open SMS history' : 'Open call history'} notes={{
      connected: sms ? 'Retell returned the inbound text history for this inbox.' : 'Retell returned the inbound call history for this inbox.',
      partial: 'Some records may be missing. Refresh and ask JuniVo to check the agent setup if gaps persist.',
      unavailable: 'The last Retell read failed. Refresh and ask JuniVo to check access if it fails again.',
      missing: 'Ask JuniVo to check the '+(sms ? 'SMS' : 'phone')+' agent and Retell access for this workspace.',
    }}/>;
}

function Notices({ sms, state }) {
  return <Connection icon={sms ? Mail : BellRing} title={sms ? 'Text follow-ups' : 'Call alerts'} state={state}
    notes={{
      configured: sms ? 'An email route is set for text follow-ups. Check the staff inbox after a test request.' :
        'Staff alerts are set up for calls that need review. Confirm receipt after a test call.',
      missing: sms ? 'Ask JuniVo to check the text handoff and assign a staff email to the primary phone agent.' :
        'Ask JuniVo to check the Retell webhook and add a working staff destination for each phone agent.',
      partial: 'Some destinations need attention. Ask JuniVo to review the notification settings and monitor this inbox meanwhile.',
    }}/>;
}

export default function DeskConnections({ config, checks, checkedAt, loading, stale, openInbox }) {
  const sms = config.channels?.includes('SMS');
  const status = name => stale ? 'unverified' : checks?.[name] || 'unverified';
  const tools = [
    [config.social, 'Manychat', 'Review Instagram automations and log inquiries in the inbox.'],
    [config.meta, 'Meta Ads Manager', config.offers?.length ? 'Enter totals or import a CSV in Ad performance.' : 'Review campaign results in Meta.'],
    [config.packages, 'Package menu', 'Compare published packages with the booking page.'],
  ].filter(([url]) => assigned(url));
  const panel = 'min-w-0 rounded-2xl border border-[#e3e4f1] bg-white px-5 sm:px-6';
  return <div className="space-y-5">
    <section className="flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-gradient-to-br from-[#191837] via-[#292258] to-[#4c34bf] p-6 text-white sm:p-7">
      <div className="max-w-xl">
        <h2 className="text-xl font-semibold tracking-tight">Receptionist checks</h2>
        <p className="mt-2 text-sm leading-6 text-indigo-50">Connected means Retell answered a history request. Phone routing, notification delivery and bookings still need a separate test.</p>
        <p className="mt-3 text-sm font-medium text-[#bff7e5]" role="status">
          {loading ? 'Refreshing checks…' : (stale ? 'Refresh failed. Last checked ' : 'Last checked ')+checkedAt}
        </p>
      </div>
      <button type="button" className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#342581] hover:bg-indigo-50" onClick={openInbox}>
        Open inbox <ArrowRight size={16} aria-hidden="true"/>
      </button>
    </section>
    <div className="grid gap-5 xl:grid-cols-2">
      <section className={panel}>
        <h2 className="border-b border-slate-100 py-5 text-lg font-semibold tracking-tight">Retell activity</h2>
        <div className="divide-y divide-slate-100">
          <Feed state={status('calls')} href={config.calls}/>
          {sms && <Feed sms state={status('texts')} href={config.chats}/>}
        </div>
      </section>
      <section className={panel}>
        <h2 className="border-b border-slate-100 py-5 text-lg font-semibold tracking-tight">Staff notifications</h2>
        <div className="divide-y divide-slate-100">
          <Notices state={status('callAlerts')}/>
          {sms && <Notices sms state={status('textAlerts')}/>}
        </div>
      </section>
    </div>
    <section className={panel}>
      <Connection title="Booking requests" icon={CalendarCheck2} state={status('booking')}
        link="Open booking page" href={config.book} notes={{
          configured: 'A booking link is saved. Confirm each appointment in '+config.bookingSystem+' before marking it booked in the pipeline.',
          manual: 'No booking link is saved. Follow up with the caller and record confirmed visits in the pipeline.',
        }}/>
    </section>
    {tools.length > 0 && <section className={panel}>
      <h2 className="py-5 text-lg font-semibold tracking-tight">Manual tools</h2>
      {tools.map(([url, name, note]) => <a key={name} href={url} target="_blank" rel="noreferrer" className="flex gap-3 items-center justify-between border-t border-slate-100 py-4 text-sm hover:text-[#5136d5]">
        <span><strong className="font-semibold">{name}</strong><span className="block mt-1 leading-6 text-slate-600">{note}</span></span>
        <ArrowUpRight size={18} className="shrink-0" aria-hidden="true"/>
      </a>)}
    </section>}
  </div>;
}
