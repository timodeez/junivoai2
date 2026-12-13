export const PAGE_ROUTES = {
  home: '/',
  product: '/product',
  receptionist: '/receptionist',
  'sales-agent': '/sales-agent',
  chatbot: '/chatbot',
  solutions: '/solutions',
  pricing: '/pricing',
  privacy: '/privacy',
  terms: '/terms',
};

export const getPageFromPath = (path) => {
  const entry = Object.entries(PAGE_ROUTES).find(([, route]) => route === path);
  return entry ? entry[0] : 'home';
};
