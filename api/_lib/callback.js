/** Accept one complete US number only. Never extract digits out of a sentence. */
export function cleanPhone(value) {
  if (typeof value !== 'string') return '';
  const raw = value.trim();
  if (!/^(?:\+?1[ .-]?)?(?:\([2-9]\d{2}\)|[2-9]\d{2})[ .-]?[2-9]\d{2}[ .-]?\d{4}$/.test(raw)) return '';
  return raw.replace(/[^\d+]/g, '');
}

// A staff review alone is not permission to call back. Unconfirmed older
// templates, a declined call and contradictory consent all hide the number.
export function confirmedNumber(fields = {}) {
  if (fields.callback_confirmed !== true || fields.needs_staff_followup !== true) return '';
  for (const name of ['callback_requested','callback_consent']) {
    if (fields[name] != null && fields[name] !== true) return '';
  }
  for (const name of ['do_not_call','consent_withdrawn']) {
    if (fields[name] != null && fields[name] !== false) return '';
  }
  return cleanPhone(fields.callback_number);
}
