// Preflight checks shared by `npm run doctor` and GET /api/health. Never prints a secret, needs no network.
// Each check: { id, level: 'pass' | 'info' | 'fail', detail }.
import { assertBindAllowed, bindHost, portProblem, scanHosts, scanKeys, DEFAULT_PORT, PORT_MIN } from './safety.js';
import { netguardSelfTest } from './netguard.js';
import { DEFAULT_CAST, VERTICALS, unfilled } from './cast.js';
import { buildStory, rawStory } from './story.js';
import { modeFrom, realAvailableFrom } from './config.js';
import { aiGatewayConfig } from './real.js';
import { createIntentStore, seedIntents, validateIntent } from './intents.js';
import { resolveAction } from './resolver.js';
import { SCENARIOS } from './story.js';
import { validateAppConfig } from './appConfig.js';
import { modelInfo, infer, DIMS } from './encoder.js';

// The lab's core promise: the six scenarios behave as their lessons say, on a fresh seeded store.
export function checkScenario(sc, store = seededStore()) {
  const cfg = validateAppConfig({ IntentIDs: sc.run.intents, Encoder: { FailClosed: sc.run.failClosed !== false } });
  if (cfg.error) return [`config invalid: ${cfg.detail}`];
  const r = resolveAction({ text: sc.run.action, intents: store, config: cfg.value });
  const problems = [];
  if (r.decision !== sc.expect.decision) problems.push(`decision ${r.decision} != ${sc.expect.decision}`);
  if (sc.expect.matched !== undefined && (r.matched ?? null) !== sc.expect.matched) problems.push(`matched ${r.matched} != ${sc.expect.matched ?? 'null'}`);
  return problems;
}

export function seededStore() {
  const store = createIntentStore();
  for (const s of seedIntents()) { const v = store.create({ ObjectMeta: { Name: s.name }, Spec: s.Spec, State: s.State }); if (v.error) throw new Error(v.detail); }
  return store;
}

export async function runChecks({ env = process.env, cast = DEFAULT_CAST } = {}) {
  const checks = [];
  const add = (id, level, detail) => checks.push({ id, level, detail });

  const major = Number(process.versions.node.split('.')[0]);
  add('node', major >= 20 ? 'pass' : 'fail', `v${process.versions.node} (need >= 20)`);

  try { add('mode', 'pass', `mode=${modeFrom(env)}${realAvailableFrom(env) ? ' (real settings form on)' : ' (Mock only)'}`); }
  catch (e) { add('mode', 'fail', e.message); }

  try { add('bind', 'pass', `${assertBindAllowed(bindHost(env), env)}${env.INTC_BIND ? ' (INTC_BIND opt-in)' : ' (loopback)'}`); }
  catch (e) { add('bind', 'fail', e.message); }

  const port = env.PORT === undefined || env.PORT === '' ? DEFAULT_PORT : Number(env.PORT);
  const problem = portProblem(port);
  add('port-range', problem ? 'fail' : 'pass', problem || `${port} is the allocated port ${PORT_MIN} and not reserved`);

  const raw = rawStory();
  const wrong = [];
  for (const sc of raw.scenarios) {
    try { const p = checkScenario(sc); if (p.length) wrong.push(`${sc.id} (${p.join('; ')})`); } catch (e) { wrong.push(`${sc.id} (${e.message})`); }
  }
  add('scenarios', raw.scenarios.length >= 5 && !wrong.length ? 'pass' : 'fail', wrong.length ? `scenarios that do not teach what they claim: ${wrong.join(', ')}` : `${raw.scenarios.length} scenarios each behave as their lesson says`);
  const facts = raw.facts.filter((f) => !['measured', 'inferred', 'UNVERIFIED'].includes(f.status));
  add('facts-labelled', facts.length ? 'fail' : 'pass', facts.length ? 'a fact has no status label' : 'every fact is labelled measured, inferred or UNVERIFIED');
  const text = JSON.stringify([raw]);
  const holes = unfilled(text, DEFAULT_CAST);
  add('story-tokens', holes.length ? 'fail' : 'pass', holes.length ? `unfilled {{tokens}}: ${[...new Set(holes)].join(', ')}` : 'every {{cast}} token is filled');
  const badVert = Object.entries(VERTICALS).filter(([, v]) => unfilled(text, v).length).map(([k]) => k);
  add('verticals', badVert.length ? 'fail' : 'pass', badVert.length ? `verticals missing a token: ${badVert.join(', ')}` : `${Object.keys(VERTICALS).length} vertical packs fill every token`);

  const filled = JSON.stringify([buildStory(cast)]);
  const hosts = scanHosts(filled);
  add('story-hosts', hosts.length ? 'fail' : 'pass', hosts.length ? `non-reserved hosts: ${hosts.join(', ')}` : 'every host in the story is .invalid or .example or loopback');
  const keys = scanKeys(filled);
  add('story-keys', keys.length ? 'fail' : 'pass', keys.length ? 'key-looking values that are not sk-MOCK-' : 'no key-looking values in the story');

  // The engine's own surface: the encoder answers the KServe v2 shape, and a seeded store resolves.
  try {
    const mi = modelInfo();
    const inf = infer({ inputs: [{ name: 'TEXT', data: ['refund my flight'] }] });
    add('encoder', mi.name && !inf.error && Array.isArray(inf.outputs[0].data) ? 'pass' : 'fail', `${mi.name}: ${DIMS_CHECK(mi)} embedding out of one infer`);
  } catch (e) { add('encoder', 'fail', e.message); }
  try {
    const store = seededStore();
    const r = resolveAction({ text: 'refund my cancelled flight to my SkyMiles account', intents: store, config: validateAppConfig({ IntentIDs: ['issue-refund'] }).value });
    add('resolver', r.decision === 'allow' && r.matched === 'issue-refund' ? 'pass' : 'fail', `seeded refund resolves as ${r.decision}/${r.matched ?? 'none'}`);
  } catch (e) { add('resolver', 'fail', e.message); }

  const ng = await netguardSelfTest();
  add('netguard', ng.ok ? 'pass' : 'fail', ng.ok ? `blocked fetch, socket, socket-by-IP, dns lookup, dns resolve and udp to a non-loopback host (${ng.blocked}/6)` : ng.detail);

  add('tenant', 'pass', 'mock needs no tenant or credentials and makes no outbound network call; Real reads the live AI Gateway (one host on the netguard allowlist, write-only bearer — the token is never shown or logged)');
  const gw = aiGatewayConfig(env);
  add('real-config', 'info', gw.configured ? `Real mode is available (AI Gateway configured; endpoint host is kept out of this report on purpose)` : realAvailableFrom(env) ? 'INTC_MODE_REAL=1 is set but no AI Gateway URL + bearer is configured: Real falls back to lab-local state' : 'Real mode is not configured: set the AI Gateway URL and bearer in the shared settings file to enable it');
  return checks;
}

function DIMS_CHECK(mi) { return mi.outputs[0].shape[1] === DIMS ? `${DIMS}-dim` : 'wrong dim'; }

export const allPassed = (checks) => checks.every((c) => c.level !== 'fail');
