import React from 'react';

// Renders t.legal.privacy or t.legal.terms. Sections are numbered here, so a
// new section (like Text Messages) can be inserted without renumbering copy.
const LegalPage = ({ t, doc }) => {
  const d = t.legal[doc];
  return (
    <div className="px-5 pb-20 pt-28 sm:px-6 sm:pt-36">
      <article className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{d.title}</h1>
        <p className="mb-10 mt-3 text-sm text-slate-500">{t.legal.lastUpdated}</p>
        <div className="space-y-9 leading-relaxed text-slate-700">
          {d.sections.map((s, i) => (
            <section key={i}>
              <h2 className="mb-3 text-xl font-bold text-slate-900">
                {i + 1}. {s.title}
              </h2>
              {s.body && (
                <p>
                  {s.body}
                  {s.email && (
                    <>
                      {' '}
                      <a href={`mailto:${s.email}`} className="text-blue-700 hover:underline">{s.email}</a>.
                    </>
                  )}
                </p>
              )}
              {s.items && (
                <ul className="mt-3 list-disc space-y-2 pl-5">
                  {s.items.map((item, k) => <li key={k}>{item}</li>)}
                </ul>
              )}
            </section>
          ))}
        </div>
      </article>
    </div>
  );
};

export default LegalPage;
