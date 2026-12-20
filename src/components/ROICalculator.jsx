import React, { useState } from 'react';

const Slider = ({ id, label, value, display, ...props }) => (
  <div>
    <div className="mb-2 flex items-baseline justify-between gap-4 text-sm">
      <label htmlFor={id} className="font-medium text-slate-700 break-keep">{label}</label>
      <span className="text-lg font-bold text-slate-900 tabular-nums">{display}</span>
    </div>
    <input id={id} type="range" value={value} className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-blue-600" {...props} />
  </div>
);

/** Estimate only: every number comes from the visitor's own inputs. */
const ROICalculator = ({ t }) => {
  const r = t.home.roi;
  const [missedCalls, setMissedCalls] = useState(5);
  const [bookRate, setBookRate] = useState(30);
  const [dealValue, setDealValue] = useState(500);
  const yearly = Math.round(missedCalls * (bookRate / 100) * dealValue * 52);

  return (
    <div className="grid grid-cols-1 gap-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 md:grid-cols-2 md:gap-12">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl break-keep">{r.title}</h2>
        <p className="mt-2 text-slate-600 break-keep">{r.subtitle}</p>
        <div className="mt-8 space-y-7">
          <Slider id="roi-missed" label={r.missedCalls} value={missedCalls} display={missedCalls} min="1" max="50" onChange={(e) => setMissedCalls(Number(e.target.value))} />
          <Slider id="roi-rate" label={r.bookRate} value={bookRate} display={`${bookRate}%`} min="5" max="100" step="5" onChange={(e) => setBookRate(Number(e.target.value))} />
          <Slider id="roi-value" label={r.dealValue} value={dealValue} display={`$${dealValue.toLocaleString()}`} min="100" max="5000" step="100" onChange={(e) => setDealValue(Number(e.target.value))} />
        </div>
      </div>
      <div className="flex flex-col items-center justify-center rounded-2xl bg-slate-50 p-3 sm:p-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 break-keep">{r.yearlyLossLabel}</p>
        <p className="mt-3 text-[clamp(1rem,6.5vw,2rem)] lg:text-4xl font-bold tracking-tight text-slate-900 tabular-nums" aria-live="polite">${yearly.toLocaleString()}</p>
        <p className="mt-4 text-sm text-slate-500 break-keep">{r.disclaimer}</p>
      </div>
    </div>
  );
};

export default ROICalculator;
