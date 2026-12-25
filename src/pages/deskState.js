export const stages = ['New','Contacted','Link sent','Booked','Showed','Paid','Closed'];
export const channels = ['Call','SMS','Instagram','Facebook'];
const sections = ['overview','inbox','pipeline','ads','offers','messages','connections'];

// History may retain navigation only. Never persist records, form values or
// session credentials here, or place dashboard details in the shared URL.
export function deskState(input = {}) {
  const view = sections.includes(input?.view) ? input.view : 'overview';
  const lists = view === 'pipeline' || view === 'inbox';
  return {
    view,
    days: [7,14,30].includes(input?.days) ? input.days : 7,
    channel: lists && channels.includes(input.channel) ? input.channel : '',
    language: lists && ['EN','KO','-'].includes(input.language) ? input.language : '',
    review: lists && input.review === true,
    stage: lists && stages.includes(input.stage) ? input.stage : '',
  };
}

// Each client sees the sections, channels and languages it actually uses.
export function deskSetup(config = {}) {
  const hidden = [
    ...(config.offers?.length ? [] : ['ads', 'offers']),
    ...(config.social && config.offers?.length ? [] : ['messages']),
  ];
  return {
    sections: sections.filter(name => !hidden.includes(name)),
    channels: config.channels ?? channels,
    languages: [...(config.languages ?? ['EN','KO']), '-'],
    zone: config.timeZone ?? 'America/Los_Angeles',
  };
}

// What the editor saves. The server needs every field, but a client without
// offers has no campaign menu, so its form never sends one.
export function editChange(row, fields, stage) {
  return {
    ...(row.id ? { type: 'update', id: row.id } : { type: 'manual', channel: fields.channel, lang: fields.lang }),
    stage, campaign: fields.campaign ?? '', resolved: fields.resolved === 'on',
    revenue: stage === 'Paid' ? Number(fields.revenue) : 0,
  };
}

export const needs = row => row.review && !row.resolved;
export function filterDesk(rows, {channel, language, review, stage}) {
  const subset = rows.filter(r => (!channel || r.channel === channel)
    && (!language || r.lang === language) && (!review || needs(r)));
  const counts = Object.fromEntries(stages.map(name => [name,0]));
  for (const row of subset) counts[row.stage]++;
  return {counts, filtered: stage ? subset.filter(r => r.stage === stage) : subset};
}
