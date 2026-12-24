// node templates/site.mjs   Writes src/data/industries.json from the industry packs.
// Only the public website copy is copied: never rules, prompts or business questions.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const GROUPS = [
  ['health', ['med-spa', 'cosmetic-surgery', 'dental', 'veterinary', 'senior-care', 'funeral-home']],
  ['legal', ['personal-injury-law', 'criminal-defense']],
  ['home', ['hvac-plumbing', 'water-restoration', 'roofing', 'property-management', 'real-estate']],
  ['luxury', ['luxury-car-rental', 'chauffeur', 'private-jet-charter', 'yacht-charter', 'event-venue']],
];

export async function siteData() {
  const dir = new URL('./industries/', import.meta.url);
  const ids = fs.readdirSync(dir).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4));
  const listed = GROUPS.flatMap(([, g]) => g);
  const missing = [...ids.filter((id) => !listed.includes(id)), ...listed.filter((id) => !ids.includes(id))];
  if (missing.length) throw new Error(`Fix the groups in templates/site.mjs: ${missing.join(', ')}`);
  return Promise.all(GROUPS.flatMap(([group, g]) => g.map(async (id) => {
    const p = (await import(new URL(`${id}.mjs`, dir))).default;
    return { id, group, name: p.name, headline: p.site.headline, body: p.site.body, bullets: p.site.bullets,
      sampleCall: p.site.sampleCall.map(({ who, text }) => ({ who, text })) };
  })));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = new URL('../src/data/industries.json', import.meta.url);
  fs.mkdirSync(new URL('./', out), { recursive: true });
  const data = await siteData();
  fs.writeFileSync(out, JSON.stringify(data, null, 1) + '\n');
  console.log(`${data.length} industries written to src/data/industries.json`);
}
