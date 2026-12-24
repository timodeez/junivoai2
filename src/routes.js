export const PAGE_ROUTES = {
  home: '/',
  login: '/login',
  dashboard: '/dashboard',
  product: '/product',
  receptionist: '/receptionist',
  'sales-agent': '/sales-agent',
  chatbot: '/chatbot',
  solutions: '/solutions',
  industries: '/industries',
  pricing: '/pricing',
  privacy: '/privacy',
  terms: '/terms',
};

// Industry pages are addressed as 'industries/<id>'.
export const pathFor = (page) => PAGE_ROUTES[page] || (/^industries\/[a-z0-9-]+$/.test(page) ? '/' + page : '/');

export const getPageFromPath = (path) => {
  const industry = /^\/(industries\/[a-z0-9-]+)\/*$/.exec(path);
  if (industry) return industry[1];
  const entry = Object.entries(PAGE_ROUTES).find(([, route]) => route === (path.replace(/\/+$/, '') || '/'));
  return entry ? entry[0] : 'home';
};
