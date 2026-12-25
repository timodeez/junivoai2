import React, { useState, useEffect, useRef } from 'react';
import { ArrowUpRight, MessageSquare, Zap, BarChart3, Globe, X, Menu, ChevronDown } from 'lucide-react';
import { CALENDAR_URL } from '../config.js';

export const Logo = ({ dark = false }) => (
  <span className="flex shrink-0 items-center gap-2 whitespace-nowrap">
    <svg className={dark ? 'text-violet-300' : 'text-blue-600'} viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="4.6" strokeLinecap="round" transform="skewX(-9) translate(3)">
        <path d="M4 17v6M11 9v18M18 4v28M25 9v14M32 14v4"/>
      </g>
    </svg>
    <span className={`text-[23px] font-bold tracking-[-.055em] ${dark ? 'text-white' : 'text-slate-900'}`}>
      JuniVo<span className={dark ? 'text-violet-300' : 'text-blue-600'}> AI</span>
    </span>
  </span>
);

const Navbar = ({ lang, setLang, t, currentPage, setCurrentPage }) => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef(null);
  const menuButton = useRef(null);
  const headerRef = useRef(null);
  useEffect(() => { setMobileOpen(false); setMoreOpen(false); }, [currentPage]);
  useEffect(() => {
    if (!mobileOpen) return;
    const close = e => {
      if (e.key === 'Escape') { setMobileOpen(false); menuButton.current?.focus(); }
    };
    const outside = e => { if (!headerRef.current?.contains(e.target)) setMobileOpen(false); };
    document.addEventListener('keydown', close);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('keydown', close);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [mobileOpen]);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!moreOpen) return undefined;
    const close = (e) => { if (moreRef.current && !moreRef.current.contains(e.target)) setMoreOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') { setMoreOpen(false); moreRef.current?.querySelector('button')?.focus(); } };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [moreOpen]);

  const go = (page) => {
    setCurrentPage(page);
    setMobileOpen(false);
    setMoreOpen(false);
  };
  const toggleLang = () => setLang(lang === 'en' ? 'ko' : 'en');

  const primary = [
    { page: 'receptionist', label: t.nav.receptionist },
    { page: 'solutions', label: t.nav.solutions },
    { page: 'pricing', label: t.nav.pricing },
  ];
  const more = [
    { page: 'sales-agent', label: t.nav.salesAgent, icon: Zap },
    { page: 'chatbot', label: t.nav.chatbot, icon: MessageSquare },
    { page: 'product', label: t.nav.analytics, icon: BarChart3 },
  ];
  const linkClass = (page) =>
    `text-sm font-medium transition-colors ${currentPage === page ? 'text-slate-900' : 'text-slate-600 hover:text-blue-700'}`;
  const moreActive = more.some((m) => m.page === currentPage);

  return (
    <header ref={headerRef}
      className={`fixed inset-x-0 top-0 z-50 transition-colors ${
        isScrolled || mobileOpen ? 'border-b border-slate-200 bg-white/95 backdrop-blur' : 'bg-white/70 backdrop-blur-md'
      }`}
    >
      <nav className="j-frame flex h-16 items-center justify-between lg:h-20" aria-label={lang==='ko'?'메인 메뉴':'Main'}>
        <button type="button" onClick={() => go('home')} aria-label="JuniVo Ai home">
          <Logo />
        </button>

        <div className="hidden items-center gap-6 lg:flex">
          {primary.map((p) => (
            <button key={p.page} type="button" onClick={() => go(p.page)} className={linkClass(p.page)} aria-current={currentPage === p.page ? 'page' : undefined}>
              {p.label}
            </button>
          ))}
          <div className="relative" ref={moreRef}>
            <button
              type="button"
              onClick={() => setMoreOpen((o) => !o)}
              aria-expanded={moreOpen}
              className={`flex items-center gap-1 text-sm font-medium transition-colors ${moreActive ? 'text-slate-900' : 'text-slate-600 hover:text-blue-700'}`}
            >
              {t.nav.more} <ChevronDown size={14} className={`transition-transform ${moreOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {moreOpen && (
              <div className="absolute left-1/2 top-full w-60 -translate-x-1/2 pt-3">
                <div className="rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                  {more.map(({ page, label, icon: Icon }) => (
                    <button
                      key={page}
                      type="button"
                      onClick={() => go(page)}
                      className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    >
                      <Icon size={16} aria-hidden="true" /> {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="hidden items-center gap-4 lg:flex">
          <a href={`/login?lang=${lang}`} className="text-sm font-semibold text-slate-700 hover:text-blue-600">{lang === 'ko' ? '로그인' : 'Log in'}</a>
          <button
            type="button"
            onClick={toggleLang}
            className="flex items-center gap-1 rounded-full px-2 py-2 text-xs font-semibold text-slate-600 hover:text-blue-700"
            aria-label={lang === 'en' ? '한국어로 보기' : 'View in English'}
          >
            <Globe className="h-4 w-4" aria-hidden="true" /> {lang === 'en' ? '한국어' : 'EN'}
          </button>

          <a href={CALENDAR_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700">
            {t.nav.bookDemo} <ArrowUpRight aria-hidden="true" size={16}/>
          </a>
        </div>

        <div className="flex items-center gap-1 sm:gap-3 lg:hidden">
          <a href={`/login?lang=${lang}`} className="text-sm font-semibold text-slate-700 hover:text-blue-600">{lang === 'ko' ? '로그인' : 'Log in'}</a>
          <button
            type="button"
            onClick={toggleLang}
            className="min-h-10 rounded-full px-2 py-2 text-xs font-semibold text-slate-500"
            aria-label={lang === 'en' ? '한국어로 보기' : 'View in English'}
          >
            {lang === 'en' ? '한국어' : 'EN'}
          </button>
          <button ref={menuButton} type="button" onClick={() => setMobileOpen((o) => !o)} className="p-2 text-slate-900" aria-expanded={mobileOpen} aria-label={t.nav.menu}>
            {mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
      </nav>

      {mobileOpen && (
        <div className="max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-t border-slate-100 bg-white px-5 pb-6 pt-2 lg:hidden">
          <div className="flex flex-col">
            {[...primary, ...more].map(({ page, label }) => (
              <button
                key={page}
                type="button"
                onClick={() => go(page)}
                className={`border-b border-slate-100 py-3.5 text-left font-medium ${currentPage === page ? 'text-slate-900' : 'text-slate-600'}`}
              >
                {label}
              </button>
            ))}

          </div>
          <a href={CALENDAR_URL} target="_blank" rel="noopener noreferrer" className="mt-3 block rounded-full bg-slate-900 py-3 text-center font-semibold text-white">
            {t.nav.bookDemo}
          </a>
        </div>
      )}
    </header>
  );
};

export default Navbar;
