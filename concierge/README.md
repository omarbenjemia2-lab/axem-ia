# Concierge IA – concept personnel

Outil full stack de démonstration pour une conciergerie : un client écrit sa demande en langage naturel, l'outil prépare une **fiche structurée**, des **options** (catalogue fictif) et un **brouillon de réponse** ; le concierge relit, corrige, puis valide. **Rien ne part sans validation humaine** (l'envoi est simulé).

> Projet personnel d'Omar BEN JEMIA. Données entièrement inventées, aucun lien avec une entreprise existante.

## Ce que ça montre
- **Interface** (HTML/JS, adaptée au téléphone) – `docs/index.html`
- **Serveur Node 22 sans dépendance** + **base SQLite** (`node:sqlite`) – `server.js`
- **Extraction** (dates, personnes, budget, souhaits, allergies, urgence) par règles, avec détection de ce qui **manque** pour poser les bonnes questions – `docs/lib/extract.js`
- **Adaptateur LLM optionnel** (`llm.js`) : si `ANTHROPIC_API_KEY` est défini, un modèle extrait la fiche ; la sortie est **validée** (types, bornes) et on **retombe sur les règles** au moindre problème. Testé avec un appel simulé ; **non testé avec une vraie clé**.
- **Accès concierge** par code (`x-code`, variable `CONCIERGE_CODE`, défaut `demo`) pour la liste, la modification et la validation ; création de demande publique, limitée en taille.
- **12 tests automatiques** (extraction, classement, validation LLM, repli, API complète, accès protégé, double validation refusée, sortie de dossier refusée).

## Mémoire client (historique de séjours)
Chaque client (fictif) a un historique de séjours notés par l'équipe. L'outil en déduit ce qu'il a aimé (note ≥ 4) ou ce qu'il faut éviter (note ≤ 2) et **le classement des biens en tient compte**, avec la raison affichée (« déjà séjourné en 2024, 5/5 », « vous avez apprécié Megève »). Le brouillon rappelle ces séjours.

**Données personnelles :** un vrai historique de séjours est une donnée personnelle (RGPD). En production : consentement du client, collecte limitée à ce qui est utile, accès restreint, droit d'accès et d'effacement. Ici, tout est fictif.

## Lancer
```bash
node --test test/concierge.test.js     # tests
PORT=3000 node server.js               # http://localhost:3000
```
La démo en ligne (GitHub Pages) tourne en **mode navigateur** (même logique d'extraction, données dans le navigateur, pas de serveur).

## Limites assumées
Extraction par règles : elle comprend les formulations courantes, pas toute la langue française. Le catalogue est fictif. L'envoi de messages est simulé. Pas de vraie authentification par compte (code partagé de démonstration).
