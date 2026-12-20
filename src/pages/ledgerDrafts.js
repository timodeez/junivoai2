const amounts = ['spend','inquiries','booked','showed','paid','revenue'];

export const formValues = row => Object.fromEntries(
  amounts.map(k => [k,String(row?.[k] ?? 0)])
);

// Keep the original row alongside local unsaved edits. A refresh can load a
// newer version from another staff member while this form is still visible.
export function changeDraft(drafts, id, existing, key, value) {
  const original = drafts[id]?.original ?? JSON.stringify(existing || null);
  const next = {...drafts};
  const values = {...(drafts[id]?.values ?? formValues(existing)),[key]:value};
  const baseline = formValues(JSON.parse(original));
  if (amounts.every(k => values[k] === baseline[k])) delete next[id];
  else next[id] = {values, original};
  return next;
}

export const isStale = (draft, existing) =>
  !!draft && draft.original !== JSON.stringify(existing || null);
