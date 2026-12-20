import React from 'react';
import { Headphones, CheckCircle2, BarChart3, Activity, Lock } from 'lucide-react';

const ProductPage = ({ t }) => (
    <div className="pt-28 sm:pt-36 pb-20 px-5 sm:px-6">
        <div className="max-w-7xl mx-auto">
             <div className="text-center mb-20">
                <h1 className="text-3xl sm:text-5xl font-bold mb-6 text-slate-900 tracking-tight">{t.product.title}</h1>
                <p className="text-xl text-slate-600 max-w-3xl mx-auto leading-relaxed">{t.product.subtitle}</p>
            </div>
            
            <div className="grid lg:grid-cols-3 gap-8 mb-20">
                {t.product.features.map((feature, i) => (
                    <div key={i} className="bg-white border border-slate-200 p-6 xl:p-10 rounded-3xl shadow-sm hover:shadow-md transition-shadow">
                        <div className="w-14 h-14 bg-blue-50 rounded-2xl flex items-center justify-center mb-6 text-blue-600">
                           {i === 0 ? <Headphones size={28}/> : i === 1 ? <Activity size={28}/> : <BarChart3 size={28}/>}
                        </div>
                        <h3 className="text-xl font-bold mb-3 text-slate-900">{feature.title}</h3>
                        <p className="text-slate-600 leading-relaxed">{feature.desc}</p>
                    </div>
                ))}
            </div>

            {/* Deep Dive - Conversation Intelligence */}
            <div className="relative bg-white border border-slate-200 rounded-3xl overflow-hidden p-4 sm:p-8 xl:p-12 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
                <div className="absolute top-0 right-0 w-full h-full bg-gradient-to-b from-blue-50/50 to-transparent pointer-events-none"></div>
                <div className="grid md:grid-cols-2 gap-12 items-center relative z-10">
                    <div>
                        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-blue-50 border border-blue-100 text-xs font-bold text-blue-700 mb-6 uppercase tracking-wider">
                            <Lock size={12} /> {t.nav.analytics}
                        </div>
                        <h2 className="text-3xl font-bold mb-6 text-slate-900">{t.product.analytics.title}</h2>
                        <p className="text-slate-600 mb-8 leading-relaxed text-lg">
                            {t.product.analytics.body}
                        </p>
                        <ul className="space-y-5">
                            <li className="flex items-center gap-4">
                                <div className="w-8 h-8 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600"><CheckCircle2 size={18} /></div>
                                <span className="text-slate-700 font-medium">{t.product.analytics.points[0]}</span>
                            </li>
                            <li className="flex items-center gap-4">
                                <div className="w-8 h-8 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600"><CheckCircle2 size={18} /></div>
                                <span className="text-slate-700 font-medium">{t.product.analytics.points[1]}</span>
                            </li>
                            <li className="flex items-center gap-4">
                                <div className="w-8 h-8 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600"><CheckCircle2 size={18} /></div>
                                <span className="text-slate-700 font-medium">{t.product.analytics.points[2]}</span>
                            </li>
                        </ul>
                    </div>
                    
                    {/* Analytics Dashboard Mockup */}
                    <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 sm:p-6 xl:p-8 shadow-sm relative">
                        <div className="absolute top-4 right-4 hidden xl:flex gap-2">
                             <span className="w-3 h-3 rounded-full bg-slate-200"></span>
                             <span className="w-3 h-3 rounded-full bg-slate-200"></span>
                             <span className="w-3 h-3 rounded-full bg-slate-200"></span>
                        </div>
                        <div className="text-slate-500 mb-6 font-semibold uppercase tracking-wider text-xs">{t.product.analytics.sample}</div>
                        <div className="space-y-4 text-sm">
                            <div className="flex justify-between items-center"><span className="text-slate-600 font-medium">{t.product.analytics.calls}</span> <span className="px-2 py-1 bg-white border border-slate-200 rounded text-slate-900 font-bold">147</span></div>
                            <div className="flex justify-between items-center"><span className="text-slate-600 font-medium">{t.product.analytics.latency}</span> <span className="px-2 py-1 bg-emerald-50 border border-emerald-200 rounded text-emerald-700 font-bold">780ms</span></div>
                            <div className="flex justify-between items-center"><span className="text-slate-600 font-medium">{t.product.analytics.sentiment}</span> <span className="px-2 py-1 bg-blue-50 border border-blue-200 rounded text-blue-700 font-bold">94.2%</span></div>
                            <div className="flex justify-between items-center"><span className="text-slate-600 font-medium">{t.product.analytics.review}</span> <span className="px-2 py-1 bg-amber-50 border border-amber-200 rounded text-amber-700 font-bold">3</span></div>
                            <div className="flex justify-between items-center border-t border-slate-200 pt-4 mt-2">
                                <span className="text-slate-900 font-bold uppercase tracking-wide text-xs">{t.product.analytics.conversion}</span>
                                <span className="text-emerald-600 font-bold bg-emerald-50 px-3 py-1 rounded-full border border-emerald-100">68.4%</span>
                            </div>
                        </div>
                        <div className="mt-6 pt-4 border-t border-slate-200">
                            <div className="text-slate-500 font-semibold uppercase tracking-wider text-[10px] mb-3">{t.product.analytics.summary}</div>
                            <div className="bg-white rounded-lg p-3 border border-slate-100 text-xs text-slate-600 leading-relaxed">
                                {t.product.analytics.text}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
);

export default ProductPage;
