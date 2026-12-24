import React, { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { translations } from './i18n/index.js';
import { pathFor, getPageFromPath } from './routes.js';
import Navbar from './components/Navbar.jsx';
import Footer from './components/Footer.jsx';
import HomePage from './pages/HomePage.jsx';

// Everything except the home page loads on demand, keeping first load small.
const PlatformPage = lazy(() => import('./pages/PlatformPage.jsx'));
const ProductPage = lazy(() => import('./pages/ProductPage.jsx'));
const SolutionsPage = lazy(() => import('./pages/SolutionsPage.jsx'));
const IndustriesPage = lazy(() => import('./pages/IndustriesPage.jsx'));
const PricingPage = lazy(() => import('./pages/PricingPage.jsx'));
const LegalPage = lazy(() => import('./pages/LegalPage.jsx'));
const Portal = lazy(() => import('./pages/Portal.jsx'));

const initialLang = () => {
  // ?lang=ko / ?lang=en wins, so Korean links can be shared directly.
  const fromUrl = new URLSearchParams(window.location.search).get('lang');
  if (fromUrl === 'en' || fromUrl === 'ko') return fromUrl;
  try {
    const saved = window.localStorage?.getItem('lang');
    if (saved === 'en' || saved === 'ko') return saved;
  } catch { /* storage blocked */ }
  return 'en';
};

const App = () => {
  const [lang, setLangState] = useState(initialLang);
  const [currentPage, setCurrentPage] = useState(() => getPageFromPath(window.location.pathname));
  const t = translations[lang];

  const setLang = useCallback((next) => {
    setLangState(next);
    const url = new URL(window.location.href);
    url.searchParams.set('lang', next);
    window.history.replaceState(window.history.state, '', url);
    try { window.localStorage?.setItem('lang', next); } catch { /* storage blocked */ }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    const titles = {
      home:t.hero.status, product:t.nav.analytics, receptionist:t.nav.receptionist,
      'sales-agent':t.nav.salesAgent, chatbot:t.nav.chatbot, solutions:t.nav.solutions,
      pricing:t.nav.pricing, privacy:t.legal.privacy.title, terms:t.legal.terms.title,
    };
    // The portal sets its own title after session verification.
    if (currentPage.startsWith('industries')) document.title = t.industries.title+' | JuniVo Ai';
    if (titles[currentPage]) document.title = titles[currentPage]+' | JuniVo Ai';
  }, [lang,t,currentPage]);

  const setPage = useCallback((page) => {
    setCurrentPage(page);
    const path = pathFor(page);
    window.history.pushState({ page }, '', path + (lang === 'ko' ? '?lang=ko' : '?lang=en'));
    window.scrollTo(0, 0);
  }, [lang]);

  useEffect(() => {
    const handlePopState = (e) => {
      const page = e.state?.page || getPageFromPath(window.location.pathname);
      setCurrentPage(page);
      setLangState(initialLang());
      if (window.location.hash) return;
      window.scrollTo(0, 0);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  if (currentPage === 'login' || currentPage === 'dashboard') {
    return <Suspense fallback={<div className="min-h-screen grid place-items-center bg-slate-50" role="status">{lang === "ko" ? "불러오는 중…" : "Loading…"}</div>}><Portal lang={lang} setLang={setLang} /></Suspense>;
  }

  const renderPage = () => {
    if (currentPage.startsWith('industries')) return <IndustriesPage t={t} lang={lang} setPage={setPage} slug={currentPage.split('/')[1]} />;
    switch (currentPage) {
      case 'product': return <ProductPage t={t} />;
      case 'receptionist': return <PlatformPage t={t} variant="receptionist" />;
      case 'sales-agent': return <PlatformPage t={t} variant="sales" />;
      case 'chatbot': return <PlatformPage t={t} variant="chatbot" />;
      case 'solutions': return <SolutionsPage t={t} setPage={setPage} />;
      case 'pricing': return <PricingPage t={t} />;
      case 'privacy': return <LegalPage t={t} doc="privacy" />;
      case 'terms': return <LegalPage t={t} doc="terms" />;
      default: return <HomePage lang={lang} t={t} setPage={setPage} />;
    }
  };

  return (
    <div className={`min-h-screen overflow-x-hidden bg-white font-sans text-slate-900 ${lang === 'ko' ? 'lang-ko' : ''}`}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:shadow">
        {lang === 'ko' ? '본문 바로가기' : 'Skip to content'}
      </a>
      <Navbar lang={lang} setLang={setLang} t={t} currentPage={currentPage} setCurrentPage={setPage} />
      <main id="main" className="bg-white">
        <Suspense fallback={<div className="min-h-[60vh] grid place-items-center" role="status">{lang === "ko" ? "불러오는 중…" : "Loading…"}</div>}>{renderPage()}</Suspense>
      </main>
      <Footer t={t} setPage={setPage} />
    </div>
  );
};

export default App;
