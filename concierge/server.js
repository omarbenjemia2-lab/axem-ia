/* Concierge IA – serveur (Node 22, zéro dépendance). API + fichiers statiques de docs/. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { extract } = require('./docs/lib/extract.js');
const C = require('./docs/lib/catalogue.js');
const { extractLLM } = require('./llm.js');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml' };
const MAX_TEXTE = 2000;

function creerApp({ dbPath = process.env.DB_PATH || ':memory:', code = process.env.CONCIERGE_CODE || 'demo', apiKey = process.env.ANTHROPIC_API_KEY, fetchImpl, now = () => new Date() } = {}) {
  const db = new DatabaseSync(dbPath);
  db.exec(`CREATE TABLE IF NOT EXISTS demandes(id INTEGER PRIMARY KEY AUTOINCREMENT, cree TEXT NOT NULL, texte TEXT NOT NULL, fiche TEXT NOT NULL,
    options TEXT NOT NULL, brouillon TEXT NOT NULL, statut TEXT NOT NULL DEFAULT 'à valider', valide_le TEXT)`);
  const ligne = r => r && { id: r.id, cree: r.cree, texte: r.texte, fiche: JSON.parse(r.fiche), options: JSON.parse(r.options), brouillon: r.brouillon, statut: r.statut, valide_le: r.valide_le };
  const json = (res, st, o) => { res.writeHead(st, { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff' }); res.end(JSON.stringify(o)); };
  const lireCorps = req => new Promise((ok, ko) => { let b = ''; req.on('data', d => { b += d; if (b.length > 20000) { ko(new Error('trop gros')); req.destroy(); } }); req.on('end', () => ok(b)); });

  async function analyser(texte) {
    let fiche = extract(texte, { now: now() });
    if (apiKey) {
      try { const l = await extractLLM(texte, { apiKey, fetchImpl, today: now() }); fiche = { ...fiche, ...l, manquants: fiche.manquants }; }
      catch (e) { fiche.source = 'regles (repli : ' + e.message + ')'; }
    }
    return fiche;
  }

  const handler = async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      const p = url.pathname;
      if (p.startsWith('/api/')) {
        const auth = req.headers['x-code'] === code;
        if (p === '/api/health') return json(res, 200, { ok: true, llm: !!apiKey });
        if (p === '/api/demandes' && req.method === 'POST') {
          let corps; try { corps = JSON.parse(await lireCorps(req) || '{}'); } catch { return json(res, 400, { erreur: 'JSON invalide' }); }
          const texte = typeof corps.texte === 'string' ? corps.texte.trim() : '';
          if (texte.length < 10) return json(res, 400, { erreur: 'Message trop court' });
          if (texte.length > MAX_TEXTE) return json(res, 400, { erreur: 'Message trop long (max ' + MAX_TEXTE + ')' });
          const cl = corps.client_id ? C.client(String(corps.client_id)) : null;
          if (corps.client_id && !cl) return json(res, 400, { erreur: 'Client inconnu' });
          const fiche = await analyser(texte);
          const pr = C.profil(cl);
          if (pr) fiche.client = pr;
          const options = C.classer(fiche, C.BIENS, pr);
          const brouillon = C.brouillon(fiche, options);
          const r = db.prepare('INSERT INTO demandes(cree,texte,fiche,options,brouillon) VALUES(?,?,?,?,?)').run(now().toISOString(), texte, JSON.stringify(fiche), JSON.stringify(options), brouillon);
          return json(res, 201, ligne(db.prepare('SELECT * FROM demandes WHERE id=?').get(Number(r.lastInsertRowid))));
        }
        if (!auth) return json(res, 401, { erreur: 'Code concierge requis' });
        if (p === '/api/demandes' && req.method === 'GET') return json(res, 200, db.prepare('SELECT * FROM demandes ORDER BY id DESC LIMIT 100').all().map(ligne));
        const m = p.match(/^\/api\/demandes\/(\d+)(\/valider)?$/);
        if (m) {
          const row = db.prepare('SELECT * FROM demandes WHERE id=?').get(+m[1]);
          if (!row) return json(res, 404, { erreur: 'Introuvable' });
          if (!m[2] && req.method === 'GET') return json(res, 200, ligne(row));
          if (!m[2] && req.method === 'PATCH') {
            if (row.statut !== 'à valider') return json(res, 409, { erreur: 'Déjà validée' });
            let c; try { c = JSON.parse(await lireCorps(req) || '{}'); } catch { return json(res, 400, { erreur: 'JSON invalide' }); }
            if (typeof c.brouillon !== 'string' || c.brouillon.length < 10 || c.brouillon.length > 6000) return json(res, 400, { erreur: 'Brouillon invalide' });
            db.prepare('UPDATE demandes SET brouillon=? WHERE id=?').run(c.brouillon, row.id);
            return json(res, 200, ligne(db.prepare('SELECT * FROM demandes WHERE id=?').get(row.id)));
          }
          if (m[2] && req.method === 'POST') {
            if (row.statut !== 'à valider') return json(res, 409, { erreur: 'Déjà validée' });
            db.prepare("UPDATE demandes SET statut='validée (envoi simulé)', valide_le=? WHERE id=?").run(now().toISOString(), row.id);
            return json(res, 200, ligne(db.prepare('SELECT * FROM demandes WHERE id=?').get(row.id)));   // aucun vrai message n'est envoyé
          }
        }
        return json(res, 404, { erreur: 'Route inconnue' });
      }
      // statique (docs/), sans sortir du dossier
      const racine = path.join(__dirname, 'docs');
      const f = path.normalize(path.join(racine, p === '/' ? 'index.html' : p));
      if (!f.startsWith(racine + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('Introuvable'); }
      res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    } catch (e) { json(res, 500, { erreur: 'Erreur interne' }); }
  };
  return { handler, db };
}

if (require.main === module) {
  const { handler } = creerApp({ dbPath: process.env.DB_PATH || 'concierge.db' });
  const port = process.env.PORT || 3000;
  http.createServer(handler).listen(port, () => console.log('Concierge IA sur http://localhost:' + port + ' (code concierge : variable CONCIERGE_CODE, défaut "demo")'));
}
module.exports = { creerApp };
