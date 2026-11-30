// AirGuard Airlines is the default vertical (spec docs/specs/2026-11-28-airline-default-fleet.md in the
// meta repo, acceptance criteria 1, 3, 5 and the unhappy paths). Mock only; nothing here touches Real.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_CAST, DEFAULT_VERTICAL, VERTICALS, loadCast, unfilled, verticalFrom } from '../src/cast.js';
import { buildStory, rawStory, renderTalkTrackMarkdown } from '../src/story.js';
import { buildDiagram } from '../src/diagramData.js';
import { seedIntents } from '../src/intents.js';
import { buildPack } from '../../scripts/build-content-pack.mjs';
import { post, withServer } from './helpers.js';

const RETIRED = ['Fabrikam', 'Northwind', 'Contoso', 'Harbor', 'Vellum', 'Skyline', 'Meridian', 'Tessera', 'SkyHigh', 'AeroGuard Air', 'Larkspur', 'Aurelia', 'Mock Air'];
// The old default's story was a banking one: its words must not survive in the rendered airline run.
const FINANCE = ['transfer-funds', 'pay-beneficiary', 'check-balance', 'checking', 'savings', 'beneficiary', 'landlord', 'payments app', 'account balance', 'money must not move'];
const hits = (text, words) => words.filter((w) => text.toLowerCase().includes(w.toLowerCase()));

test('the default vertical is airlines: AirGuard Airlines, passenger-chat-agent, host airguard', () => {
  assert.equal(DEFAULT_VERTICAL, 'airlines');
  assert.equal(DEFAULT_CAST, VERTICALS.airlines);
  assert.deepEqual(DEFAULT_CAST, { castBrand: 'AirGuard Airlines', castAgentId: 'passenger-chat-agent', castClientId: 'passenger-chat-agent', castHost: 'airguard' });
  assert.deepEqual(Object.keys(VERTICALS).sort(), ['airlines', 'finance', 'health', 'retail']);
});

test('unhappy path: an unknown or hostile vertical id falls back to the airline default without crashing', () => {
  for (const id of ['nope', '', undefined, null, '__proto__', 'constructor', 'AIRLINES']) assert.equal(verticalFrom(id), 'airlines', String(id));
  assert.equal(loadCast(null, 'nope').castBrand, 'AirGuard Airlines');
  assert.equal(loadCast('/nonexistent/customer.config.json').castBrand, 'AirGuard Airlines');
});

test('the three older packs still work: each selected by id renders its own brand', () => {
  for (const [id, brand] of [['retail', 'Northwind Retail'], ['health', 'Contoso Health'], ['finance', 'Fabrikam Bank'], ['airlines', 'AirGuard Airlines']]) {
    assert.equal(verticalFrom(id), id);
    assert.equal(loadCast(null, id).castBrand, brand);
    assert.ok(JSON.stringify(buildStory(loadCast(null, id))).includes(brand), `${id} story names ${brand}`);
  }
});

test('a saved config that says finance or retail keeps working, and an airline config is read too', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'intc-cast-'));
  const file = path.join(dir, 'customer.config.json');
  try {
    for (const [brand, agent] of [['Fabrikam Bank', 'payments-agent'], ['Northwind Retail', 'orders-agent'], ['AirGuard Airlines', 'passenger-chat-agent']]) {
      fs.writeFileSync(file, JSON.stringify({ cast: { brand, agentId: agent, clientId: agent, host: brand.split(' ')[0].toLowerCase() } }));
      const cast = loadCast(file);
      assert.equal(cast.castBrand, brand);
      assert.equal(cast.castAgentId, agent);
      assert.ok(JSON.stringify(buildStory(cast)).includes(brand));
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the shipped customer.config.example.json names the airline default', () => {
  const cfg = JSON.parse(fs.readFileSync(new URL('../../customer.config.example.json', import.meta.url), 'utf8'));
  assert.deepEqual(cfg.cast, { brand: 'AirGuard Airlines', agentId: 'passenger-chat-agent', clientId: 'passenger-chat-agent', host: 'airguard' });
});

test('unhappy path: a scenario that names a token the airline pack lacks is caught by the undefined-token check', () => {
  assert.deepEqual(unfilled('call {{castBrand}} then {{castReadTool}}', VERTICALS.airlines), ['castReadTool']);
  const text = JSON.stringify(rawStory());
  assert.deepEqual(unfilled(text, VERTICALS.airlines), []);
});

test('the story names the brand through the cast token, so a fresh run shows AirGuard Airlines', () => {
  assert.match(JSON.stringify(rawStory()), /\{\{castBrand\}\}/);
  const s = JSON.stringify(buildStory(DEFAULT_CAST));
  assert.ok(s.includes('AirGuard Airlines'));
  assert.ok(s.includes('passenger-chat-agent'));
  assert.ok(!s.includes('{{'));
});

test('seed intents are airline intents: a refund and a rebooking twin pair plus a read-only itinerary check', () => {
  const seed = seedIntents();
  assert.deepEqual(seed.map((i) => i.name), ['issue-refund', 'rebook-flight', 'check-itinerary']);
  assert.deepEqual(seed[0].Spec.Twins, ['rebook-flight']);
  assert.deepEqual(seed[1].Spec.Twins, ['issue-refund']);
  assert.equal(seed[2].Spec.Acts, false);
});

test('retired-names sweep over the rendered airline run: story, talk track, diagram, seed intents, content pack, every scenario trace', async () => {
  const story = buildStory(DEFAULT_CAST);
  const rendered = [
    JSON.stringify(story), renderTalkTrackMarkdown(DEFAULT_CAST), JSON.stringify(buildDiagram(DEFAULT_CAST)),
    JSON.stringify(seedIntents()), JSON.stringify(buildPack()),
  ];
  await withServer(async (url) => {
    rendered.push(JSON.stringify(await (await fetch(`${url}/api/scenarios`)).json()));
    rendered.push(JSON.stringify(await (await fetch(`${url}/api/diagram?name=intent-resolution`)).json()));
    rendered.push(JSON.stringify(await (await fetch(`${url}/api/intents`)).json()));
    for (const sc of story.scenarios) {
      const r = await (await post(url, '/api/resolve', { action: sc.run.action, intents: sc.run.intents, ...(sc.run.failClosed === false ? { failClosed: false } : {}) })).json();
      assert.equal(r.decision, sc.expect.decision, sc.id);
      assert.equal(r.matched, sc.expect.matched, sc.id);
      rendered.push(JSON.stringify(r));
    }
  });
  const text = rendered.join('\n');
  assert.deepEqual(hits(text, RETIRED), [], 'retired brand names');
  assert.deepEqual(hits(text, FINANCE), [], 'the old banking wording');
});

test('a diagram or story for another pack carries that pack\'s brand and not the airline one', () => {
  const s = JSON.stringify(buildStory(VERTICALS.finance));
  assert.ok(s.includes('Fabrikam Bank') && !s.includes('AirGuard Airlines'));
  assert.ok(!JSON.stringify(buildDiagram(VERTICALS.retail)).includes('AirGuard Airlines'));
});

test('GET /api/scenarios: no vertical shows AirGuard Airlines, ?vertical=finance Fabrikam Bank, an unknown id the airline default', async () => {
  await withServer(async (url) => {
    const get = async (q) => JSON.stringify(await (await fetch(`${url}/api/scenarios${q}`)).json());
    assert.ok((await get('')).includes('AirGuard Airlines'));
    assert.ok((await get('?vertical=finance')).includes('Fabrikam Bank'));
    assert.ok((await get('?vertical=retail')).includes('Northwind Retail'));
    assert.ok((await get('?vertical=health')).includes('Contoso Health'));
    assert.ok((await get('?vertical=nope')).includes('AirGuard Airlines'));
    assert.equal((await fetch(`${url}/api/diagram?vertical=nope`)).status, 200);
  });
});
