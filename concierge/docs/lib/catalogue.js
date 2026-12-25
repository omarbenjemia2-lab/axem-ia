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
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  function nuits(f) {
    const d = f.dates;
    if (!d || !d.debut || !d.fin) return null;
    return Math.max(1, Math.round((new Date(d.fin) - new Date(d.debut)) / 864e5));
  }

  function classer(fiche, biens = BIENS) {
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

  return { BIENS, classer, brouillon, nuits };
});
