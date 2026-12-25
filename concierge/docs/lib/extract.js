/* Extraction d'une demande client (français) -> fiche structurée.
   Moteur à règles, sans dépendance. Même fichier côté serveur (Node) et navigateur. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Extract = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MOIS = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
  const MOIS_ALT = { fevrier: 1, aout: 7, decembre: 11 };
  const NOMBRES = { un:1, une:1, deux:2, trois:3, quatre:4, cinq:5, six:6, sept:7, huit:8, neuf:9, dix:10, onze:11, douze:12 };
  const ORDINAUX = { premiere:1, première:1, '1ere':1, '1re':1, deuxieme:2, deuxième:2, '2eme':2, '2e':2, troisieme:3, troisième:3, '3eme':3, '3e':3, quatrieme:4, quatrième:4, '4eme':4, '4e':4, derniere:4, dernière:4 };
  const SERVICES = [
    ['spa', /\bspa\b|\bmassages?\b|\bsauna\b|\bhammam\b/i],
    ['ski', /\bski\b|\bski[- ]in\b|\bpistes?\b|\bforfaits?\b/i],
    ['chef privé', /\bchef\b|\bcuisinier\b|\bdîner privé\b/i],
    ['transfert', /\btransferts?\b|\bnavette\b|\bchauffeur\b|\bvoiturier\b|\bhélicoptère\b|\bdepuis (?:l'?|le |la )?(?:aéroport|gare|genève|geneve|lyon|nice|paris)/i],
    ['cheminée', /\bchemin[ée]e\b|\bfeu de bois\b/i],
    ['piscine', /\bpiscine\b|\bjacuzzi\b|\bbain nordique\b/i],
    ['enfants', /\benfants?\b|\bbébé\b|\bbebe\b|\bfamille\b/i],
    ['animaux', /\bchien\b|\bchat\b|\banimaux?\b/i],
  ];
  const OCCASIONS = [
    ['anniversaire', /anniversaire/i], ['lune de miel', /lune de miel/i], ['mariage', /mariage/i],
    ['séminaire', /s[ée]minaire|team building/i], ['Nouvel An', /nouvel an|réveillon|reveillon/i], ['Noël', /\bno[ëe]l\b/i],
  ];
  const ZONES = ['Courchevel','Megève','Megeve','Chamonix','Val d\'Isère','Méribel','Meribel','Saint-Tropez','Ibiza','Alpes','Savoie','Haute-Savoie'];

  const strip = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const pad = n => String(n).padStart(2, '0');
  const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
  const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();

  function moisIndex(w) {
    w = w.toLowerCase();
    let i = MOIS.indexOf(w);
    if (i >= 0) return i;
    i = MOIS.map(strip).indexOf(strip(w));
    return i;
  }
  const MOIS_RE = '(janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre)';

  function yearFor(m, d, now) {
    let y = now.getFullYear();
    if (new Date(y, m, d) < new Date(now.getFullYear(), now.getMonth(), now.getDate())) y += 1;
    return y;
  }

  function parseDates(t, now) {
    let m;
    // du 10 au 17 février
    m = t.match(new RegExp(`du\\s+(\\d{1,2})(?:er)?\\s+au\\s+(\\d{1,2})(?:er)?\\s+${MOIS_RE}`, 'i'));
    if (m) {
      const mo = moisIndex(m[3]), y = yearFor(mo, +m[1], now);
      return { debut: iso(y, mo, +m[1]), fin: iso(y, mo, +m[2]), precision: 'exacte' };
    }
    // du 28 décembre au 4 janvier
    m = t.match(new RegExp(`du\\s+(\\d{1,2})(?:er)?\\s+${MOIS_RE}\\s+au\\s+(\\d{1,2})(?:er)?\\s+${MOIS_RE}`, 'i'));
    if (m) {
      const m1 = moisIndex(m[2]), m2 = moisIndex(m[4]), y1 = yearFor(m1, +m[1], now), y2 = m2 < m1 ? y1 + 1 : y1;
      return { debut: iso(y1, m1, +m[1]), fin: iso(y2, m2, +m[3]), precision: 'exacte' };
    }
    // deuxième semaine de février
    m = t.match(new RegExp(`(premi[èe]re|deuxi[èe]me|troisi[èe]me|quatri[èe]me|derni[èe]re|1[èe]?re|2[èe]?me|3[èe]?me|4[èe]?me)\\s+semaine\\s+(?:de|d'|du mois de)\\s*${MOIS_RE}`, 'i'));
    if (m) {
      const k = ORDINAUX[m[1].toLowerCase()] || ORDINAUX[strip(m[1].toLowerCase())] || 1;
      const mo = moisIndex(m[2]), y = yearFor(mo, 1, now), dim = daysIn(y, mo);
      const d1 = 1 + 7 * (k - 1), d2 = Math.min(d1 + 6, dim);
      return { debut: iso(y, mo, d1), fin: iso(y, mo, d2), precision: 'semaine approximative' };
    }
    // le 14 février (une nuit ou arrivée)
    m = t.match(new RegExp(`(?:le|à partir du|arriv\\w+ le)\\s+(\\d{1,2})(?:er)?\\s+${MOIS_RE}`, 'i'));
    if (m) {
      const mo = moisIndex(m[2]), y = yearFor(mo, +m[1], now);
      return { debut: iso(y, mo, +m[1]), fin: null, precision: 'arrivée seule' };
    }
    // vacances / fin / début / février
    m = t.match(new RegExp(`(?:(d[ée]but|fin|mi)[\\s-]*(?:de\\s+|d')?)?${MOIS_RE}`, 'i'));
    if (m) {
      const mo = moisIndex(m[2]), y = yearFor(mo, 28, now), dim = daysIn(y, mo);
      const q = (m[1] || '').toLowerCase().replace('é', 'e');
      const [a, b] = q === 'debut' ? [1, 10] : q === 'fin' ? [20, dim] : q === 'mi' ? [10, 20] : [1, dim];
      return { debut: iso(y, mo, a), fin: iso(y, mo, b), precision: 'mois seulement' };
    }
    return null;
  }

  function parsePersonnes(t) {
    const nb = s => (NOMBRES[s.toLowerCase()] !== undefined ? NOMBRES[s.toLowerCase()] : parseInt(s, 10));
    const N = '(\\d{1,2}|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze)';
    let adultes = null, enfants = 0, total = null, m;
    m = t.match(new RegExp(`${N}\\s+adultes?`, 'i')); if (m) adultes = nb(m[1]);
    m = t.match(new RegExp(`${N}\\s+enfants?`, 'i')); if (m) enfants = nb(m[1]);
    m = t.match(new RegExp(`${N}\\s+(?:personnes?|pers\\b|invit[ée]s?|amis|voyageurs?|convives?|couchages?)`, 'i')); if (m) total = nb(m[1]);
    m = t.match(new RegExp(`famille de ${N}`, 'i')); if (m) total = nb(m[1]);
    if (total === null && /\bcouple\b|\bnous deux\b|\ben amoureux\b/i.test(t)) total = 2;
    if (total === null && adultes !== null) total = adultes + enfants;
    if (adultes === null && total !== null) adultes = total - enfants;
    return { total, adultes, enfants };
  }

  function parseBudget(t) {
    const m = t.match(/(\d[\d\s.]*\d|\d)\s*(k)?\s*(?:€|euros?\b|eur\b)(?:\s*(?:\/|par|la|pour le|pour la|le|la)\s*(nuit|semaine|séjour|sejour))?/i);
    if (!m) return null;
    let v = parseInt(m[1].replace(/[\s.]/g, ''), 10);
    if (m[2]) v *= 1000;
    const u = (m[3] || '').toLowerCase().replace('sejour', 'séjour');
    return { montant: v, unite: u || 'non précisé' };
  }

  function parseAllergies(t) {
    const out = [];
    const re = /allerg\w*\s+(?:aux?|à la|à l'|aux|au)\s+([a-zéèêàùç' -]+?)(?=[.,;!?\n]|\s+et\s+(?:on|nous|je|il|elle)|$)/gi;
    let m;
    while ((m = re.exec(t))) out.push(m[1].trim());
    if (/sans gluten|cœliaque|coeliaque/i.test(t)) out.push('gluten');
    if (/végétarien|vegetarien/i.test(t)) out.push('régime végétarien');
    if (/végan|vegan/i.test(t)) out.push('régime végan');
    return [...new Set(out)];
  }

  function parseDepuis(t) {
    const m = t.match(/(?:depuis|au départ de|arriv\w+ (?:à|a|en|par))\s+(?:l'|le |la |les )?(a[ée]roport de [A-ZÉa-zéèç-]+|gare de [A-ZÉa-zéèç-]+|[A-ZÉ][a-zéèêç-]+)/);
    return m ? m[1] : null;
  }

  function extract(texte, opts = {}) {
    const now = opts.now || new Date();
    const t = String(texte || '').trim();
    const dates = parseDates(t, now);
    const personnes = parsePersonnes(t);
    const budget = parseBudget(t);
    const services = SERVICES.filter(([, re]) => re.test(t)).map(([k]) => k);
    if (personnes.enfants > 0 && !services.includes('enfants')) services.push('enfants');
    const occasion = (OCCASIONS.find(([, re]) => re.test(t)) || [])[0] || null;
    const zone = ZONES.find(z => new RegExp(z, 'i').test(t)) || null;
    const allergies = parseAllergies(t);
    const depuis = parseDepuis(t);
    const urgent = /urgent|au plus vite|dès que possible|demain|ce week-?end|cette semaine/i.test(t) ||
      (dates && dates.debut && (new Date(dates.debut) - now) / 864e5 < 14 && new Date(dates.debut) >= new Date(now.toDateString()));

    const manquants = [];
    if (!dates) manquants.push({ champ: 'dates', question: 'Quelles sont vos dates d\'arrivée et de départ ?' });
    else if (!dates.fin) manquants.push({ champ: 'duree', question: 'Combien de nuits souhaitez-vous séjourner ?' });
    else if (dates.precision !== 'exacte') manquants.push({ champ: 'dates_exactes', question: 'Pouvez-vous préciser vos dates exactes d\'arrivée et de départ ?' });
    if (personnes.total === null) manquants.push({ champ: 'personnes', question: 'Pour combien de personnes (adultes et enfants) ?' });
    if (!budget) manquants.push({ champ: 'budget', question: 'Avez-vous une enveloppe de budget en tête (par nuit ou pour le séjour) ?' });

    const champsClefs = [dates, personnes.total, budget, services.length ? 1 : null, zone || depuis];
    const confiance = Math.round(100 * champsClefs.filter(Boolean).length / champsClefs.length);

    return {
      source: 'regles',
      dates, personnes, budget, services, occasion, zone, depuis, allergies,
      urgence: urgent ? 'élevée' : 'normale',
      manquants, confiance,
    };
  }

  return { extract, MOIS };
});
