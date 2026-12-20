import React from 'react';
import { ArrowRight, CheckCircle2, Building } from 'lucide-react';
import { CALENDAR_URL } from '../config.js';

const PricingPage = ({ t }) => (
    <div className="pt-28 sm:pt-36 pb-20 px-5 sm:px-6">
        <div className="max-w-7xl mx-auto">
             <div className="text-center mb-20">
                <h1 className="text-3xl sm:text-5xl font-bold mb-6 text-slate-900 tracking-tight">{t.pricing.title}</h1>
                <p className="text-xl text-slate-600 max-w-2xl mx-auto">{t.pricing.subtitle}</p>
            </div>

            <div className="grid lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
                {t.pricing.tiers.map((tier, i) => (
                    <div 
                        key={i} 
                        className={`relative p-6 sm:p-8 xl:p-10 rounded-3xl border flex flex-col bg-white ${
                            i === 1 
                            ? 'border-blue-600 ring-4 ring-blue-600/10 shadow-xl lg:scale-[1.02] z-10'
                            : 'border-slate-200 shadow-sm'
                        }`}
                    >
                        {i === 1 && (
                            <div className="absolute -top-4 whitespace-nowrap left-1/2 -translate-x-1/2 bg-blue-600 text-white text-xs font-bold px-4 py-1.5 rounded-full uppercase tracking-wider shadow-sm">
                                {t.pricing.mostPopular}
                            </div>
                        )}
                        <h3 className="text-2xl font-bold mb-3 text-slate-900">{tier.name}</h3>
                        <p className="text-slate-500 mb-8 text-sm min-h-10">{tier.desc}</p>
                        <div className="mb-8">
                            <span className="text-4xl sm:text-5xl font-extrabold text-slate-900">{tier.price}</span>
                            <span className="text-slate-500 font-medium">{tier.period}</span>
                        </div>
                        
                        <div className="flex-grow space-y-5 mb-10">
                            {tier.features.map((feat, k) => (
                                <div key={k} className="flex items-center gap-3 text-sm text-slate-700 font-medium">
                                    <CheckCircle2 size={18} className="text-blue-600 shrink-0" />
                                    <span>{feat}</span>
                                </div>
                            ))}
                        </div>
                        
                        <a href={CALENDAR_URL} target="_blank" rel="noopener noreferrer" className={`block text-center w-full py-4 rounded-xl font-bold transition-all shadow-sm ${
                            i === 1 
                            ? 'bg-blue-600 hover:bg-blue-700 text-white' 
                            : 'bg-white border border-slate-300 hover:bg-slate-50 text-slate-900'
                        }`}>
                            {t.pricing.chooseCta.replace('{plan}', tier.name)}
                        </a>
                    </div>
                ))}
            </div>
            
            <div className="mt-20 text-center bg-slate-50 rounded-3xl p-6 sm:p-8 xl:p-10 border border-slate-200 max-w-4xl mx-auto">
                <div className="w-16 h-16 bg-white border border-slate-200 rounded-full flex items-center justify-center mx-auto mb-6 text-slate-600 shadow-sm">
                    <Building size={24} />
                </div>
                <h4 className="text-2xl font-bold mb-4 text-slate-900">{t.pricing.enterpriseTitle}</h4>
                <p className="text-slate-600 mb-8 text-lg">{t.pricing.enterpriseDesc}</p>
                <a href={CALENDAR_URL} target="_blank" rel="noopener noreferrer" className="text-blue-600 font-bold hover:text-blue-800 inline-flex items-center gap-2 bg-blue-50 px-6 py-3 rounded-full transition-colors">
                    {t.pricing.enterpriseCta} <ArrowRight size={18} />
                </a>
            </div>
        </div>
    </div>
);

export default PricingPage;
