# Concierge IA – concept personnel

Outil full stack de démonstration pour une conciergerie : un client écrit sa demande en langage naturel, l'outil prépare une **fiche structurée**, des **options** (catalogue fictif) et un **brouillon de réponse** ; le concierge relit, corrige, puis valide. **Rien ne part sans validation humaine** (l'envoi est simulé).

> Projet personnel d'Omar BEN JEMIA. Données entièrement inventées, aucun lien avec une entreprise existante.

## Ce que ça montre
- **Interface** (HTML/JS, adaptée au téléphone) – `docs/index.html`
- **Serveur Node 22 sans dépendance** + **base SQLite** (`node:sqlite`) – `server.js`
- **Extraction** (dates, personnes, budget, souhaits, allergies, urgence) par règles, avec détection de ce qui **manque** pour poser les bonnes questions – `docs/lib/extract.js`
- **Adaptateur LLM optionnel** (`llm.js`) : si `ANTHROPIC_API_KEY` est défini, un modèle extrait la fiche ; la sortie est **validée** (types, bornes) et on **retombe sur les règles** au moindre problème. Testé avec un appel simulé ; **non testé avec une vraie clé**.
- **Accès concierge** par code (`x-code`, variable `CONCIERGE_CODE`, défaut `demo`) pour la liste, la modification et la validation ; création de demande publique, limitée en taille.
- **10 tests automatiques** (extraction, classement, validation LLM, repli, API complète, accès protégé, double validation refusée, sortie de dossier refusée).

## Lancer
```bash
node --test test/concierge.test.js     # tests
PORT=3000 node server.js               # http://localhost:3000
```
La démo en ligne (GitHub Pages) tourne en **mode navigateur** (même logique d'extraction, données dans le navigateur, pas de serveur).

## Limites assumées
Extraction par règles : elle comprend les formulations courantes, pas toute la langue française. Le catalogue est fictif. L'envoi de messages est simulé. Pas de vraie authentification par compte (code partagé de démonstration).
