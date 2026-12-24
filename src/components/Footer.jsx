import React from 'react';
import { Logo } from './Navbar.jsx';
import { CONTACT_EMAIL } from '../config.js';

const Footer = ({ t, setPage }) => {
  const link = (page, label) => (
    <li>
      <button type="button" onClick={() => setPage(page)} className="hover:text-white">{label}</button>
    </li>
  );
  return (
    <footer className="bg-slate-950 px-5 py-14 sm:px-6">
      <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-4">
        <div className="md:col-span-2">
          <button type="button" onClick={() => setPage('home')} aria-label="JuniVo Ai home">
            <Logo dark />
          </button>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400 break-keep">{t.footer.desc}</p>
        </div>
        <div>
          <h4 className="mb-4 text-xs font-semibold uppercase tracking-wider text-white">{t.footer.product}</h4>
          <ul className="space-y-2.5 text-sm text-slate-400">
            {link('receptionist', t.footer.links.receptionist)}
            {link('sales-agent', t.footer.links.sales)}
            {link('chatbot', t.footer.links.chat)}
            {link('product', t.footer.links.analytics)}
            {link('industries', t.industries.title)}
            {link('pricing', t.footer.links.pricing)}
          </ul>
        </div>
        <div>
          <h4 className="mb-4 text-xs font-semibold uppercase tracking-wider text-white">{t.footer.legal}</h4>
          <ul className="space-y-2.5 text-sm text-slate-400">
            {link('privacy', t.footer.links.privacy)}
            {link('terms', t.footer.links.terms)}
            <li>
              <a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-white">{t.footer.contact}</a>
            </li>
          </ul>
        </div>
      </div>
      <div className="mx-auto mt-10 max-w-6xl border-t border-slate-800 pt-6 text-xs text-slate-500">
        <p>{t.footer.rights}</p>
      </div>
    </footer>
  );
};

export default Footer;
