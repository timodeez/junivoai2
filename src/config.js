export const CALENDAR_URL = 'https://cal.com/junivoai/30min';

export const LOGIN_URL = 'https://dashboard.junivoai.com/login';

// Owner: swap in a general contact inbox if there is one.
export const CONTACT_EMAIL = 'privacy@junivoai.com';

// Website voice demo. These must be demo-only agents and must match
// ALLOWED_AGENTS in api/create-web-call.js and server.js. Never put a phone
// agent here (e.g. the SkinPress KR phone clone).
export const AGENTS = [
  { id: 'agent_b102f121a6b37b2e6a4b4a1f79', name: 'EN', label: '🇺🇸 English' },
  { id: 'agent_05f11e21300b9eed83d7b4a89e', name: 'KR', label: '🇰🇷 한국어' },
];
