// Narrow full-message choices only. Never infer consent from an agent's output,
// a quoted message, a generic affirmative, or a mention of a contact method.
const choices = new Map();
function register(method, phrases) {
  for (const phrase of phrases) choices.set(phrase, method);
}
register('text', [
  'text', 'sms', 'text me', 'text me here', 'text me back', 'text this number',
  'a text', 'by text', 'a text message', 'i prefer text', 'i prefer a text',
  '문자', '문자요', '문자로', '문자로요', '문자 주세요', '문자 부탁해요', '문자 부탁드려요',
  '문자로 부탁해요', '문자로 부탁드려요', '문자 보내 주세요', '문자로 답변 주세요',
  '문자로 답변 부탁드려요', '문자로 연락 주세요', '문자로 연락 부탁드려요',
]);
register('call', [
  'call', 'phone', 'callback', 'call back', 'call me', 'call me back', 'call this number',
  'a call', 'a callback', 'by phone', 'i prefer a call', 'i prefer a callback',
  '전화', '전화요', '전화로', '전화로요', '전화 주세요', '전화해 주세요', '전화 부탁해요',
  '전화 부탁드려요', '전화로 부탁해요', '전화로 부탁드려요', '전화로 연락 주세요',
  '전화로 연락 부탁드려요', '다시 전화 주세요', '다시 전화해 주세요', '전화 부탁드립니다',
]);
for (const method of ['text', 'call']) {
  for (const subject of ['you', 'your staff', 'your team', 'someone', 'the team', 'the staff']) {
    for (const ask of ['can', 'could', 'would']) {
      const prefix = ask + ' ' + subject + ' ';
      register(method, [prefix + method + ' me', prefix + method + (method === 'text' ? ' me here' : ' me back')]);
    }
  }
}
register('clarify', [
  'yes', 'yeah', 'yep', 'ok', 'okay', 'sure', 'either', 'both', 'text or call', 'call or text',
  'text and call', 'call and text', '네', '예', '좋아요', '둘 다', '아무거나', '전화나 문자', '문자나 전화',
]);
const ko = new Map([...choices].filter(([k]) => /[가-힣]/.test(k)).map(([k, v]) => [k.replaceAll(' ', ''), v]));

function normalize(value) {
  if (typeof value !== 'string' || value.length > 120 || /[\r\n]/.test(value)) return '';
  return value.normalize('NFC').trim().toLowerCase().replace(/[.!?]+$/, '').replace(/\s+/g, ' ').trim();
}

function selection(value) {
  const text = normalize(value);
  if (/^[가-힣 ]+$/.test(text)) return ko.get(text.replaceAll(' ', ''));
  return choices.get(text.replace(/^please,? /, '').replace(/,? please$/, ''));
}

// Retell reserves "method" in its function tester. Use reply_method for new
// invocations and accept the original field alone for existing versions.
export function handoffMethod(args) {
  if (!args || typeof args !== 'object' || Array.isArray(args) || Object.keys(args).length !== 2
      || !Object.hasOwn(args, 'consent') || args.consent !== true) return null;
  const current = Object.hasOwn(args, 'reply_method');
  if (current === Object.hasOwn(args, 'method')) return null;
  const method = current ? args.reply_method : args.method;
  return ['text', 'call'].includes(method) ? method : null;
}

// Both live handling and historical display must use the user's own turn.
// At most one matching in-progress invocation may follow that message.
export function handoffTurn(messages, at) {
  if (!Array.isArray(messages) || !Number.isSafeInteger(at) || at <= 0) return null;
  let index = messages.length - 1;
  const pending = messages[index]?.role === 'tool_call_invocation' ? messages[index--] : null;
  if (pending && pending.name !== 'request_staff_followup') return null;
  while (messages[index]?.role === 'node_transition') index--;
  const user = messages[index];
  const time = user?.created_timestamp;
  if (user?.role !== 'user' || !Number.isSafeInteger(time) || time < at - 120000 || time > at + 5000) return null;
  if (pending?.created_timestamp != null && (!Number.isSafeInteger(pending.created_timestamp)
      || pending.created_timestamp < time || pending.created_timestamp > at + 5000)) return null;
  const method = selection(user.content);
  if (!method) return null;
  if (pending?.arguments != null) {
    try {
      const requested = handoffMethod(JSON.parse(pending.arguments));
      if (!requested || (method !== 'clarify' && requested !== method)) return null;
    } catch { return null; }
  }
  // Never override a prior stop instruction in the same thread.
  for (let i = 0; i < index; i++) {
    const m = messages[i];
    if (m?.role !== 'user') continue;
    if (m.created_timestamp > time || typeof m.content !== 'string'
        || /\b(stop|unsubscribe|opt[ -]?out|do not contact|don['’]?t contact|no more texts)\b|수신\s*거부|연락\s*하지\s*마|문자\s*보내지\s*마/i.test(m.content)) return null;
  }
  return { method, time, id: user.message_id };
}
