/* Catalogue FICTIF (données inventées pour la démo) + classement des options + brouillon de réponse. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Catalogue = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const BIENS = [
    { id: 'meleze',  nom: 'Chalet Mélèze',      zone: 'Courchevel',   type: 'chalet', capacite: 10, prix_nuit: 3200, atouts: ['spa','ski','cheminée','chef privé','transfert','enfants'] },
    { id: 'alpage',  nom: 'Chalet L\'Alpage',   zone: 'Megève',       type: 'chalet', capacite: 8,  prix_nuit: 2400, atouts: ['spa','ski','cheminée','enfants'] },
    { id: 'cristal', nom: 'Suite du Cristal',   zone: 'Chamonix',     type: 'suite',  capacite: 4,  prix_nuit: 1100, atouts: ['spa','ski','transfert'] },
    { id: 'aiguille',nom: 'Résidence Aiguille', zone: 'Val d\'Isère', type: 'appartement', capacite: 6, prix_nuit: 1500, atouts: ['ski','cheminée','enfants','animaux'] },
    { id: 'bergerie',nom: 'La Bergerie',        zone: 'Méribel',      type: 'chalet', capacite: 12, prix_nuit: 4100, atouts: ['spa','ski','piscine','chef privé','transfert','cheminée','enfants'] },
    { id: 'calanque',nom: 'Villa Calanque',     zone: 'Saint-Tropez', type: 'villa',  capacite: 10, prix_nuit: 3800, atouts: ['piscine','chef privé','transfert','spa'] },
  ];
  /* Clients FICTIFS et leur historique (séjours passés notés par l'équipe). */
  const CLIENTS = [
    { id: 'delorme', nom: 'Famille Delorme', sejours: [
      { bien: 'alpage', annee: 2024, note: 5, notes: 'enfants ravis, cheminée, calme' },
      { bien: 'meleze', annee: 2025, note: 4, notes: 'spa très apprécié' } ] },
    { id: 'aubry', nom: 'M. Aubry', sejours: [
      { bien: 'calanque', annee: 2025, note: 5, notes: 'chef privé, piscine' },
      { bien: 'cristal', annee: 2024, note: 2, notes: 'trop petit, bruyant' } ] },
    { id: 'keller', nom: 'Mme Keller', sejours: [
      { bien: 'aiguille', annee: 2023, note: 3, notes: 'bien situé, peu de services' },
      { bien: 'bergerie', annee: 2025, note: 5, notes: 'transfert, chef, tout parfait' } ] },
  ];
  const client = id => CLIENTS.find(c => c.id === id) || null;

  /* Profil déduit de l'historique : ce qu'il a aimé (note >= 4) et ce qu'il faut éviter (note <= 2). */
  function profil(c, biens = BIENS) {
    if (!c) return null;
    const aimes = [], evites = [], zones = new Set(), types = new Set(), atouts = {};
    for (const sj of c.sejours) {
      const b = biens.find(x => x.id === sj.bien); if (!b) continue;
      if (sj.note >= 4) { aimes.push({ ...sj, nom: b.nom }); zones.add(b.zone); types.add(b.type); b.atouts.forEach(a => atouts[a] = (atouts[a] || 0) + 1); }
      else if (sj.note <= 2) evites.push({ ...sj, nom: b.nom });
    }
    return { client: c.nom, aimes, evites, zones: [...zones], types: [...types], atouts };
  }

  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  function nuits(f) {
    const d = f.dates;
    if (!d || !d.debut || !d.fin) return null;
    return Math.max(1, Math.round((new Date(d.fin) - new Date(d.debut)) / 864e5));
  }

  function classer(fiche, biens = BIENS, pr = null) {
    const n = nuits(fiche);
    const res = [];
    for (const b of biens) {
      const raisons = [], alertes = [];
      let score = 0;
      const p = fiche.personnes && fiche.personnes.total;
      if (p !== null && p !== undefined) {
        if (b.capacite < p) continue;                       // capacité insuffisante : écarté
        raisons.push(`capacité ${b.capacite} pour ${p} personnes`); score += 30;
      }
      const voulus = (fiche.services || []).filter(s => s !== 'transfert' || true);
      let ok = 0;
      for (const s of voulus) { if (b.atouts.includes(s)) { ok++; raisons.push(`${s} ✓`); } else alertes.push(`${s} à organiser hors du bien`); }
      if (voulus.length) score += Math.round(40 * ok / voulus.length); else score += 20;
      if (fiche.zone && norm(b.zone) === norm(fiche.zone)) { score += 20; raisons.push(`situé à ${b.zone}`); }
      else if (fiche.zone && !/alpes|savoie/i.test(fiche.zone)) { score -= 10; alertes.push(`situé à ${b.zone}, pas à ${fiche.zone}`); }
      if (fiche.budget) {
        let total = null;
        if (fiche.budget.unite === 'nuit') total = b.prix_nuit;
        else if (n && (fiche.budget.unite === 'séjour' || fiche.budget.unite === 'semaine')) total = b.prix_nuit * n;
        const cible = fiche.budget.montant;
        if (total !== null) {
          if (total <= cible) { score += 10; raisons.push('dans le budget'); }
          else { score -= 15; alertes.push(`environ ${Math.round(100 * (total - cible) / cible)} % au-dessus du budget`); }
        } else alertes.push('budget à confirmer (unité non précisée)');
      }
      if (pr) {
        const dejaAime = pr.aimes.find(a => a.bien === b.id), dejaEvite = pr.evites.find(a => a.bien === b.id);
        if (dejaEvite) { score -= 25; alertes.push(`déjà séjourné (${dejaEvite.annee}), noté ${dejaEvite.note}/5 : « ${dejaEvite.notes} »`); }
        else if (dejaAime) { score += 8; raisons.push(`déjà séjourné en ${dejaAime.annee} (${dejaAime.note}/5)`); }
        else {
          if (pr.zones.includes(b.zone)) { score += 8; raisons.push(`vous avez apprécié ${b.zone}`); }
          if (pr.types.includes(b.type)) { score += 5; raisons.push(`vous aimez les ${b.type}s`); }
          const communs = b.atouts.filter(a => pr.atouts[a] >= 2);
          if (communs.length) { score += 5; raisons.push(`atouts appréciés : ${communs.join(', ')}`); }
        }
      }
      res.push({ ...b, score, raisons, alertes, total_estime: n ? b.prix_nuit * n : null });
    }
    return res.sort((a, b) => b.score - a.score).slice(0, 3);
  }

  const fr = iso => iso ? new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : '';
  const euro = n => new Intl.NumberFormat('fr-FR').format(n) + ' €';

  function brouillon(fiche, options, nom = 'Madame, Monsieur') {
    const L = [`Bonjour ${nom},`, '', 'Merci pour votre demande. Voici ce que nous avons bien noté :'];
    const d = fiche.dates;
    if (d) L.push(`• Dates : ${d.fin ? `du ${fr(d.debut)} au ${fr(d.fin)}` : `arrivée le ${fr(d.debut)}`}${d.precision !== 'exacte' ? ' (à confirmer)' : ''}`);
    if (fiche.personnes && fiche.personnes.total) L.push(`• Voyageurs : ${fiche.personnes.total}${fiche.personnes.enfants ? ` dont ${fiche.personnes.enfants} enfant(s)` : ''}`);
    if (fiche.occasion) L.push(`• Occasion : ${fiche.occasion}`);
    if (fiche.services && fiche.services.length) L.push(`• Souhaits : ${fiche.services.map(x => x === 'enfants' ? 'adapté aux enfants' : x).join(', ')}`);
    if (fiche.allergies && fiche.allergies.length) L.push(`• Allergies / régimes : ${fiche.allergies.join(', ')} (transmis à l'équipe cuisine)`);
    if (fiche.client && fiche.client.aimes.length) {
      const a = fiche.client.aimes.map(x => `${x.nom} (${x.annee})`).join(' et ');
      L.push('', `Nous avons gardé en mémoire votre séjour à ${a} : nous en avons tenu compte dans nos propositions.`);
    }
    if (options.length) {
      L.push('', 'Nous vous proposons, sous réserve de disponibilité :');
      options.forEach((o, i) => L.push(`${i + 1}. ${o.nom} (${o.zone}) – ${euro(o.prix_nuit)} / nuit${o.total_estime ? `, soit environ ${euro(o.total_estime)}` : ''}${o.alertes.length ? ` – à noter : ${o.alertes[0]}` : ''}`));
    } else L.push('', 'Nous revenons vers vous avec une sélection dès que nous avons ces précisions.');
    if (fiche.manquants && fiche.manquants.length) {
      L.push('', 'Pour affiner, pourriez-vous nous préciser :');
      fiche.manquants.forEach(m => L.push(`– ${m.question}`));
    }
    L.push('', 'Bien cordialement,', 'L\'équipe conciergerie');
    return L.join('\n');
  }

  return { BIENS, CLIENTS, client, profil, classer, brouillon, nuits };
});
