import React, { useState } from 'react';
import { CheckCircle2, Stethoscope, Scale, Wrench, Building } from 'lucide-react';

const SolutionsPage = ({ t, setPage }) => {
    const [activeTab, setActiveTab] = useState('Medical');
    const tabs = {
        Medical: { icon: Stethoscope, key: 'Medical' },
        Legal: { icon: Scale, key: 'Legal' },
        'Home Services': { icon: Wrench, key: 'HomeServices' },
        'Real Estate': { icon: Building, key: 'RealEstate' }
    };

    const colorMap = {
        blue: { bg: 'bg-blue-50', border: 'border-blue-100', text: 'text-blue-700', accent: 'bg-blue-600', light: 'bg-blue-100', dot: 'bg-blue-500', statBg: 'bg-blue-600' },
        purple: { bg: 'bg-purple-50', border: 'border-purple-100', text: 'text-purple-700', accent: 'bg-purple-600', light: 'bg-purple-100', dot: 'bg-purple-500', statBg: 'bg-purple-600' },
        amber: { bg: 'bg-amber-50', border: 'border-amber-100', text: 'text-amber-700', accent: 'bg-amber-600', light: 'bg-amber-100', dot: 'bg-amber-500', statBg: 'bg-amber-600' },
        emerald: { bg: 'bg-emerald-50', border: 'border-emerald-100', text: 'text-emerald-700', accent: 'bg-emerald-600', light: 'bg-emerald-100', dot: 'bg-emerald-500', statBg: 'bg-emerald-600' },
    };

    const content = t.solutions.content[activeTab];
    const colors = colorMap[content.color] || colorMap.blue;
    const ActiveIcon = Object.values(tabs).find(t => t.key === activeTab) ? Object.entries(tabs).find(([,v]) => v.key === activeTab)?.[1]?.icon : Stethoscope;

    return (
        <div className="pt-28 sm:pt-36 pb-20 px-5 sm:px-6">
            <div className="max-w-7xl mx-auto">
                <div className="text-center mb-16">
                    <h1 className="text-3xl sm:text-5xl md:text-6xl font-extrabold mb-6 text-slate-900 tracking-tight">{t.solutions.title}</h1>
                    <p className="text-xl text-slate-600 max-w-3xl mx-auto leading-relaxed">{t.solutions.subtitle}</p>
                    <button type="button" onClick={() => setPage('industries')} className="mt-6 font-semibold text-blue-700 hover:underline">{t.industries.browse}</button>
                </div>

                {/* Industry Tabs */}
                <div className="flex flex-wrap justify-center gap-3 mb-12">
                    {Object.entries(tabs).map(([label, config]) => {
                         const Icon = config.icon;
                         const tabColor = colorMap[t.solutions.content[config.key]?.color] || colorMap.blue;
                         return (
                            <button
                                key={label}
                                aria-pressed={activeTab === config.key} onClick={() => setActiveTab(config.key)}
                                className={`flex items-center gap-2.5 px-6 py-4 rounded-2xl text-sm font-semibold transition-all border ${
                                    activeTab === config.key 
                                    ? `${tabColor.accent} text-white border-transparent shadow-lg` 
                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900 hover:shadow-md'
                                }`}
                            >
                                <Icon size={20} />
                                {t.solutions.tabs[Object.keys(tabs).indexOf(label)]}
                            </button>
                        );
                    })}
                </div>

                {/* Stat + Pain Point Hero */}
                <div className={`${colors.bg} ${colors.border} border rounded-3xl p-5 sm:p-8 lg:p-12 mb-8`}>
                    <div className="grid md:grid-cols-2 gap-10 items-center">
                        <div>
                            <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full ${colors.bg} ${colors.border} border text-xs font-bold ${colors.text} mb-4 uppercase tracking-wider`}>
                                <span className={`w-2 h-2 rounded-full ${colors.dot}`}></span>
                                {t.solutions.insight}
                            </div>
                            <p className="text-slate-800 text-lg md:text-xl leading-relaxed font-medium">
                                {content.painPoint}
                            </p>
                        </div>
                        <div className="flex justify-center">
                            <div className="text-center">
                                <div className={`text-5xl sm:text-7xl lg:text-8xl font-black ${colors.text} tracking-tight`}>{content.stat}*</div>
                                <p className="text-slate-600 font-medium mt-2 text-sm max-w-xs mx-auto">{content.statLabel}</p>
                                {content.source && (
                                    <p className="text-slate-400 text-xs mt-3 italic">* {content.source}</p>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Title + Description + Capabilities */}
                <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 lg:p-12 shadow-sm mb-8">
                    <div className="flex flex-col sm:flex-row items-start gap-5 mb-10">
                        <div className={`w-16 h-16 rounded-2xl ${colors.light} ${colors.text} flex items-center justify-center shrink-0`}>
                            <ActiveIcon size={32} />
                        </div>
                        <div>
                            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-2">{content.title}</h2>
                            <p className="text-lg text-slate-600 leading-relaxed">{content.desc}</p>
                        </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4">
                        {content.points.map((point, i) => (
                            <div key={i} className="flex items-start gap-4 p-5 rounded-2xl bg-slate-50 border border-slate-100 hover:shadow-sm transition-shadow">
                                <div className={`w-8 h-8 rounded-full ${colors.light} ${colors.text} flex items-center justify-center shrink-0 mt-0.5`}>
                                    <CheckCircle2 size={16} />
                                </div>
                                <span className="text-slate-700 font-medium">{point}</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Sample Conversation */}
                {content.conversation && (
                    <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 lg:p-12 shadow-sm">
                        <div className="mb-8">
                            <div className="flex items-center gap-2 mb-2">
                                <span className={`w-2 h-2 rounded-full ${colors.dot} animate-pulse`}></span>
                                <span className={`text-xs font-bold ${colors.text} uppercase tracking-widest`}>{t.solutions.sample}</span>
                            </div>
                            <h3 className="text-2xl font-bold text-slate-900">{t.solutions.call}</h3>
                        </div>
                        <div className="max-w-2xl space-y-5">
                            <div className="flex gap-4">
                                <div className={`w-9 h-9 rounded-full ${colors.accent} flex items-center justify-center text-white text-xs font-bold shrink-0`}>AI</div>
                                <div className="bg-slate-50 border border-slate-100 p-4 rounded-2xl rounded-tl-sm text-[15px] text-slate-700 leading-relaxed">{content.conversation.ai1}</div>
                            </div>
                            <div className="flex gap-4 flex-row-reverse">
                                <div className="w-9 h-9 rounded-full bg-slate-200 flex items-center justify-center text-slate-600 text-xs font-bold shrink-0">C</div>
                                <div className={`${colors.accent} text-white p-4 rounded-2xl rounded-tr-sm text-[15px] leading-relaxed`}>{content.conversation.user}</div>
                            </div>
                            <div className="flex gap-4">
                                <div className={`w-9 h-9 rounded-full ${colors.accent} flex items-center justify-center text-white text-xs font-bold shrink-0`}>AI</div>
                                <div className="bg-slate-50 border border-slate-100 p-4 rounded-2xl rounded-tl-sm text-[15px] text-slate-700 leading-relaxed">{content.conversation.ai2}</div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default SolutionsPage;
