const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { extract } = require('../docs/lib/extract.js');
const C = require('../docs/lib/catalogue.js');
const { extractLLM, valider } = require('../llm.js');
const { creerApp } = require('../server.js');
const NOW = new Date('2026-12-25T10:00:00');

test('extraction : demande complète', () => {
  const f = extract('Chalet pour 8 personnes avec spa, deuxième semaine de février, transfert depuis Genève, un enfant est allergique aux noix. Budget 3000 € par nuit.', { now: NOW });
  assert.equal(f.personnes.total, 8); assert.equal(f.personnes.enfants, 1);
  assert.deepEqual(f.dates, { debut: '2027-02-08', fin: '2027-02-14', precision: 'semaine approximative' });
  assert.deepEqual(f.budget, { montant: 3000, unite: 'nuit' });
  assert.ok(f.services.includes('spa') && f.services.includes('transfert'));
  assert.deepEqual(f.allergies, ['noix']); assert.equal(f.depuis, 'Genève');
  assert.equal(f.manquants.some(m => m.champ === 'budget'), false);
});
test('extraction : dates exactes, adultes + enfants, budget séjour', () => {
  const f = extract('2 adultes et 3 enfants, du 10 au 17 février à Megève, chef privé, budget 20 000 euros pour le séjour', { now: NOW });
  assert.equal(f.dates.precision, 'exacte'); assert.equal(f.dates.fin, '2027-02-17');
  assert.equal(f.personnes.total, 5); assert.equal(f.budget.montant, 20000); assert.equal(f.budget.unite, 'séjour'); assert.equal(f.zone, 'Megève');
});
test('extraction : message vague => questions à poser, rien d\'inventé', () => {
  const f = extract('On voudrait partir en montagne cet hiver avec cheminée', { now: NOW });
  assert.equal(f.dates, null); assert.equal(f.personnes.total, null); assert.equal(f.budget, null);
  assert.deepEqual(f.manquants.map(m => m.champ), ['dates', 'personnes', 'budget']);
});
test('extraction : année suivante si la date est passée, urgence', () => {
  const f = extract('Nous arrivons le 2 janvier, ce week-end ne marche pas', { now: NOW });
  assert.equal(f.dates.debut, '2027-01-02');
  assert.equal(extract('urgent, 4 personnes demain', { now: NOW }).urgence, 'élevée');
});
test('classement : capacité insuffisante écartée, budget signalé', () => {
  const f = extract('12 personnes, du 10 au 17 février, budget 1000 € par nuit', { now: NOW });
  const o = C.classer(f);
  assert.deepEqual(o.map(x => x.id), ['bergerie']);        // seul bien de capacité >= 12
  assert.ok(o[0].alertes.some(a => a.includes('au-dessus du budget')));
});
test('brouillon : contient les questions manquantes et les allergies', () => {
  const f = extract('6 personnes, allergique aux arachides', { now: NOW });
  const b = C.brouillon(f, C.classer(f));
  assert.match(b, /arachides/); assert.match(b, /dates/i);
});
test('LLM : sortie invalide rejetée, valide acceptée', () => {
  assert.throws(() => valider({ dates: { debut: 'demain', fin: null }, personnes: {} }));
  assert.throws(() => valider({ dates: null, personnes: { total: 9999 } }));
  const ok = valider({ dates: { debut: '2027-02-08', fin: '2027-02-14', precision: 'exacte' }, personnes: { total: 4, adultes: 4, enfants: 0 }, budget: null, services: ['spa'], allergies: [] });
  assert.equal(ok.source, 'llm'); assert.equal(ok.personnes.total, 4);
});
test('LLM : appel simulé (aucun vrai appel réseau)', async () => {
  let vu;
  const fetchImpl = async (url, o) => { vu = { url, o }; return { ok: true, json: async () => ({ content: [{ text: '{"dates":null,"personnes":{"total":3,"adultes":3,"enfants":0},"budget":null,"services":[],"allergies":[]}' }] }) }; };
  const r = await extractLLM('bonjour trois personnes', { apiKey: 'k', fetchImpl });
  assert.equal(r.personnes.total, 3); assert.equal(vu.o.headers['x-api-key'], 'k');
});
test('serveur : repli sur les règles si le LLM échoue', async () => {
  const { handler } = creerApp({ apiKey: 'k', fetchImpl: async () => ({ ok: false, status: 500 }), now: () => NOW });
  const s = http.createServer(handler); await new Promise(r => s.listen(0, r)); const base = 'http://127.0.0.1:' + s.address().port;
  const r = await fetch(base + '/api/demandes', { method: 'POST', body: JSON.stringify({ texte: 'Chalet pour 6 personnes en février avec spa' }) });
  const d = await r.json(); s.close();
  assert.equal(r.status, 201); assert.match(d.fiche.source, /repli/); assert.equal(d.fiche.personnes.total, 6);
});
test('serveur : parcours complet, accès protégé, validation unique, statique sûr', async () => {
  const { handler } = creerApp({ now: () => NOW });
  const s = http.createServer(handler); await new Promise(r => s.listen(0, r)); const base = 'http://127.0.0.1:' + s.address().port;
  const post = (u, b, h = {}) => fetch(base + u, { method: 'POST', headers: h, body: b && JSON.stringify(b) });
  try {
    assert.equal((await post('/api/demandes', { texte: 'court' })).status, 400);
    assert.equal((await post('/api/demandes', { texte: 'x'.repeat(2001) })).status, 400);
    const c = await post('/api/demandes', { texte: '8 personnes, spa, du 10 au 17 février, budget 3000 € par nuit' });
    assert.equal(c.status, 201); const d = await c.json();
    assert.equal(d.statut, 'à valider'); assert.ok(d.options.length >= 1);
    assert.equal((await fetch(base + '/api/demandes')).status, 401);                       // liste protégée
    assert.equal((await post('/api/demandes/' + d.id + '/valider')).status, 401);
    const H = { 'x-code': 'demo' };
    const maj = await fetch(base + '/api/demandes/' + d.id, { method: 'PATCH', headers: H, body: JSON.stringify({ brouillon: 'Bonjour, version corrigée par le concierge.' }) });
    assert.equal((await maj.json()).brouillon.startsWith('Bonjour, version corrigée'), true);
    const v = await post('/api/demandes/' + d.id + '/valider', null, H);
    assert.equal((await v.json()).statut, 'validée (envoi simulé)');
    assert.equal((await post('/api/demandes/' + d.id + '/valider', null, H)).status, 409);   // pas de double validation
    assert.equal((await fetch(base + '/api/demandes/' + d.id, { method: 'PATCH', headers: H, body: '{"brouillon":"modif après validation"}' })).status, 409);
    assert.equal((await fetch(base + '/../server.js')).status, 404);
    assert.equal((await fetch(base + '/%2e%2e/server.js')).status, 404);                   // pas de sortie du dossier docs/
    assert.equal((await fetch(base + '/')).status, 200);
  } finally { s.close(); }
});

test('historique client : le bien aimé remonte, le bien mal noté est signalé', () => {
  const f = extract('6 personnes, du 10 au 17 février, spa', { now: NOW });
  const sans = C.classer(f).map(o => o.id);
  const pr = C.profil(C.client('delorme'));
  const sub = C.BIENS.filter(b => ['alpage', 'meleze', 'aiguille'].includes(b.id));
  const avec = C.classer(f, sub, pr);
  assert.equal(pr.aimes.length, 2);
  assert.ok(avec.find(o => o.id === 'alpage').raisons.some(r => r.includes('déjà séjourné')));
  assert.ok(avec.length >= 1 && sans.length >= 1);
  const pa = C.profil(C.client('aubry'));
  const fa = extract('4 personnes, du 10 au 17 février, spa', { now: NOW });
  assert.ok(C.classer(fa, C.BIENS.filter(b => ['cristal', 'calanque'].includes(b.id)), pa).find(o => o.id === 'cristal').alertes.some(a => a.includes('2/5')));
});
test('historique client : brouillon mentionne la mémoire, client inconnu refusé', async () => {
  const f = extract('6 personnes, février, spa', { now: NOW }); f.client = C.profil(C.client('keller'));
  assert.match(C.brouillon(f, C.classer(f, C.BIENS, f.client)), /gardé en mémoire/);
  const { handler } = creerApp({ now: () => NOW });
  const s = http.createServer(handler); await new Promise(r => s.listen(0, r)); const base = 'http://127.0.0.1:' + s.address().port;
  try {
    const bad = await fetch(base + '/api/demandes', { method: 'POST', body: JSON.stringify({ texte: '6 personnes en février avec spa', client_id: 'inconnu' }) });
    assert.equal(bad.status, 400);
    const ok = await fetch(base + '/api/demandes', { method: 'POST', body: JSON.stringify({ texte: '6 personnes du 10 au 17 février avec spa', client_id: 'keller' }) });
    const d = await ok.json(); assert.equal(ok.status, 201); assert.equal(d.fiche.client.client, 'Mme Keller');
  } finally { s.close(); }
});
