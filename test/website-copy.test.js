import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { translations } from '../src/i18n/index.js';
import { examplesFor } from '../src/data/sampleCalls.js';
import { koreanScenarios } from '../src/data/sampleCalls.ko.js';
import { buildAgent } from '../templates/core/engine.mjs';
import property from '../templates/industries/property-management.mjs';

const load = name => JSON.parse(readFileSync(new URL('../src/data/' + name, import.meta.url), 'utf8'));
const en = load('industries.json');
const ko = load('industries.ko.json');

test('all 18 Korean pages cover every bullet, speaker, scenario and staff action', () => {
  const ids = en.map(i => i.id);
  assert.equal(ids.length, 18);
  assert.deepEqual(ko.map(i => i.id), ids);
  assert.deepEqual(Object.keys(koreanScenarios).sort(), [...ids].sort());
  for (const [index, industry] of ko.entries()) {
    const original = en[index];
    assert.equal(industry.group, original.group);
    assert.equal(industry.bullets.length, original.bullets.length);
    const calls = examplesFor(industry, 'ko');
    const english = examplesFor(original);
    assert.equal(calls.length, 3);
    assert.equal(new Set(calls.map(c => c.label)).size, 3);
    assert.equal(new Set(calls.map(c => c.lines[0].text)).size, 3);
    const text = [industry.name, industry.headline, industry.body, ...industry.bullets];
    for (const [i, call] of calls.entries()) {
      assert.deepEqual(call.lines.map(l => l.who), english[i].lines.map(l => l.who));
      text.push(call.label, call.next, ...call.lines.map(l => l.text));
    }
    for (const value of text) assert.match(value, /[가-힣]/, industry.id + ' ' + value);
  }
});

test('emergency copy describes the caller action and the actual end of the property call', () => {
  const body = en.find(i => i.id === property.id).body;
  assert.match(body, /tells the caller to call 911 themselves and ends the call/i);
  assert.match(body, /does not contact emergency services/i);
  assert.match(ko.find(i => i.id === property.id).body, /직접 911.*통화를 종료.*대신 신고하지/);
  assert.doesNotMatch(JSON.stringify(en), /(?:sends?|sent|connects?|forwards?|routes?|transfers?)\b[^.]{0,60}\bto 911/i);
  for (const demo of [true, false]) {
    const flow = buildAgent(property, {...property.demoBusiness, demo}).conversationFlow;
    const exit = flow.nodes.find(n => n.id === 'node-emergency');
    assert.equal(exit.type, 'end');
    assert.match(exit.instruction.text, /call 911/i);
    assert.deepEqual(exit.edges, []);
  }
});

// Exercise the real JSX without opening a port, fetching data or talking to Retell.
test('both directories and every detail page render the selected language and preserve it in links', async () => {
  const server = await createServer({
    configFile: false, appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    const { default: Page } = await server.ssrLoadModule('/src/pages/IndustriesPage.jsx');
    const { default: Home } = await server.ssrLoadModule('/src/pages/HomePage.jsx');
    const { default: Navbar } = await server.ssrLoadModule('/src/components/Navbar.jsx');
    for (const [lang, industries] of Object.entries({ en, ko })) {
      const t = translations[lang];
      const home = renderToStaticMarkup(createElement(Home, { lang, t }));
      const nav = renderToStaticMarkup(createElement(Navbar, { lang, t, currentPage: 'home' }));
      assert.ok(nav.includes('/login?lang=' + lang));
      for (const id of ['demo','sample','how-it-works','faq','roi']) {
        assert.equal(home.split('id="' + id + '"').length, 2);
      }
      assert.match(home, /href="#sample"/);
      assert.ok(home.includes('/industries?lang=' + lang));
      assert.ok(home.includes(t.hero.headlineHighlight));
      assert.ok(home.includes(examplesFor(industries[0], lang)[0].label));
      for (const item of industries) assert.ok(home.includes('value="' + item.id + '"'));
      assert.doesNotMatch(home, /Try voice demo|음성 데모 시작|Hear the greeting without a mic/);
      const render = slug => renderToStaticMarkup(createElement(Page, { t: translations[lang], lang, slug }));
      const directory = render();
      for (const item of industries) {
        const html = render(item.id);
        const calls = examplesFor(item, lang);
        const escaped = text => renderToStaticMarkup(createElement('span', null, text)).slice(6,-7);
        assert.ok(directory.includes('/industries/' + item.id + '?lang=' + lang));
        assert.ok(directory.includes(escaped(item.headline)));
        assert.ok(html.includes('/industries?lang=' + lang));
        for (const value of [item.name, item.headline, item.body, ...item.bullets, ...calls.map(c => c.label),
          ...item.sampleCall.map(l => l.text), calls[0].next]) {
          assert.ok(html.includes(escaped(value)), lang + ' ' + item.id + ' ' + value);
        }
        if (lang === 'ko') {
          assert.doesNotMatch(html + directory, /lang="en"|Caller: |Staff follow-up|Search industries|현재 영어로만 제공/);
          assert.ok(html.includes(translations.ko.industries.sampleLanguage));
        }
      }
    }
  } finally {
    await server.close();
  }
});
