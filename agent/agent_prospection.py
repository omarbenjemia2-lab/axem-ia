#!/usr/bin/env python3
"""Agent de prospection AXEM IA (prototype) — par Omar BEN JEMIA.
Principe : gagnant-gagnant. Chaque message doit offrir quelque chose au prospect ET dire ce que nous y gagnons, sinon il n'est pas écrit.
Règle d'or : l'agent N'ENVOIE RIEN. Il lit le site public d'une entreprise
(en respectant robots.txt), repère un cas d'usage précis, rédige un premier
message court, puis le met « À VALIDER » dans drafts.md. Un humain relit.

Usage :  python3 agent_prospection.py https://exemple.fr [autre-url ...]
         python3 agent_prospection.py --fichier page.html --nom "Exemple SA"
Mode LLM optionnel : export ANTHROPIC_API_KEY=... (reformule le message).
"""
import sys, re, json, os, argparse, datetime, urllib.request, urllib.robotparser, urllib.parse
from html.parser import HTMLParser

UA = "AXEM-prospection-prototype/0.1 (candidat, lecture seule)"

# Les trois gestes d'AXEM : (nom, mots-clés repérés sur le site, tâche concrète, gain proposé)
CAS = [
 ("Automatiser", ["devis","facture","relance","commande","planning","rendez-vous","réservation","chantier","livraison","stock"],
  "les devis, relances et comptes rendus", "un agent prépare le document, un humain valide avant envoi"),
 ("Former", ["équipe","collaborateurs","recrute","rejoignez","recrutement","commerciaux","conseillers","service client","atelier"],
  "la prise en main de Claude, ChatGPT ou Copilot par vos équipes", "une formation sur vos vrais dossiers, dès le premier jour"),
 ("Accompagner", ["groupe","agences","sites","filiales","clients","partenaires","international","réseau"],
  "le suivi dans la durée d'un premier usage de l'IA", "un seul interlocuteur, des heures gagnées mesurées"),
]

class Txt(HTMLParser):
    def __init__(s): super().__init__(); s.t=[]; s.skip=0; s.title=""; s._ti=False
    def handle_starttag(s,tag,a):
        if tag in("script","style","noscript","svg"): s.skip+=1
        if tag=="title": s._ti=True
    def handle_endtag(s,tag):
        if tag in("script","style","noscript","svg") and s.skip: s.skip-=1
        if tag=="title": s._ti=False
    def handle_data(s,d):
        if s._ti: s.title+=d
        elif not s.skip and d.strip(): s.t.append(d.strip())

def lire_html(html):
    p=Txt(); p.feed(html); return p.title.strip(), " ".join(p.t)

def telecharger(url):
    u=urllib.parse.urlparse(url)
    rp=urllib.robotparser.RobotFileParser(f"{u.scheme}://{u.netloc}/robots.txt")
    try: rp.read()
    except Exception as e:
        raise PermissionError(f"robots.txt illisible ({e.__class__.__name__}) : par prudence, on ne lit pas.")
    if not rp.can_fetch(UA,url):
        raise PermissionError("robots.txt interdit la lecture : on s'arrête là.")
    req=urllib.request.Request(url,headers={"User-Agent":UA})
    return urllib.request.urlopen(req,timeout=15).read().decode("utf-8","ignore")

def analyser(texte):
    t=texte.lower(); scores=[]
    for nom,mots,tache,gain in CAS:
        trouves=[m for m in mots if m in t]
        scores.append((len(trouves),nom,tache,gain,trouves))
    scores.sort(reverse=True)
    return scores[0] if scores[0][0]>0 else None

GAIN_CLIENT = {  # ce que le prospect gagne, sans chiffre inventé
 "Automatiser": "récupérer du temps sur les tâches répétitives, avec une validation humaine avant tout envoi",
 "Former": "des équipes à l'aise avec l'IA dès le premier jour, sur leurs vrais dossiers",
 "Accompagner": "un seul interlocuteur et des heures gagnées mesurées, pas promises",
}
LIEN = os.environ.get("LIEN_SITE","https://omarbenjemia2-lab.github.io/axem-ia/")
CONTACT = "contact@axem-ia.fr"
GESTE_OFFERT = "un mini-diagnostic gratuit de 20 minutes : vous repartez avec une idée chiffrée, même si on ne travaille jamais ensemble"
CE_QUON_GAGNE = "Pour nous, l'intérêt est simple : une conversation avec une entreprise concrète, et un cas qu'on pourra, avec votre accord écrit, citer."

def gagnant_gagnant(msg, cas):
    """Garde-fou : pas de message si l'un des deux ne gagne rien."""
    n,geste,_,_,preuves=cas
    return bool(preuves) and GAIN_CLIENT[geste] in msg and "gratuit" in msg and "accord" in msg and CONTACT in msg and LIEN in msg

# Étude citée selon le geste (chiffres publiés, avec leurs limites ; jamais une promesse)
ETUDE = {
 "Automatiser": "Dans une étude Harvard/BCG (2023, 758 consultants), les tâches adaptées à l'IA ont été faites environ 25 % plus vite",
 "Former": "Dans une étude sur 5 179 agents (Brynjolfsson et al., 2025), les débutants ont gagné 34 % de productivité, les plus expérimentés peu : la formation compte",
 "Accompagner": "Dans une étude sur 5 179 agents (Brynjolfsson et al., 2025), la productivité a augmenté de 14 % en moyenne",
}
LIMITE_ETUDE = "Ce sont des repères d'autres métiers, pas une promesse pour vous : on le vérifie ensemble sur un petit pilote."

def rediger(nom, cas, source="site"):
    """Message construit sur des principes étudiés : curiosité (Loewenstein), perte (Kahneman & Tversky),
    réciprocité (Regan), chiffre sourcé et limité. Rien d'inventé sur l'entreprise."""
    n,geste,tache,gain,preuves=cas
    lu="J'ai lu votre site" if source=="site" else "J'ai lu un document public de votre entreprise"
    sujets=" et ".join(preuves[:2])
    msg=(f"Bonjour,\n\n"
         f"{lu} : vous parlez de {sujets}. Question simple : combien d'heures par semaine vos équipes y passent-elles ? "
         f"Ce sont probablement des heures que vous perdez déjà.\n\n"
         f"{ETUDE[geste]}. {LIMITE_ETUDE}\n"
         f"Ce que vous pourriez y gagner : {GAIN_CLIENT[geste]}.\n\n"
         f"Ce qu'on vous offre d'abord : {GESTE_OFFERT}.\n"
         f"{CE_QUON_GAGNE}\n\n"
         f"Voyez votre chiffre en 20 secondes : {LIEN}\n"
         f"Puis écrivez-nous : {CONTACT}\n\nCordialement")
    return msg
def affiner_llm(brouillon, extrait):
    """Optionnel, NON TESTÉ ici (pas d'accès réseau dans mon environnement)."""
    cle=os.environ.get("ANTHROPIC_API_KEY")
    if not cle: return brouillon
    body=json.dumps({"model":"claude-sonnet-5-5","max_tokens":400,"messages":[{"role":"user","content":
      "Réécris ce message de prospection en 4 phrases maximum, ton direct et chaleureux, sans jargon, "
      "avec un détail précis tiré de l'extrait. N'invente aucun fait.\n\nEXTRAIT:\n"+extrait[:1500]+"\n\nMESSAGE:\n"+brouillon}]}).encode()
    req=urllib.request.Request("https://api.anthropic.com/v1/messages",body,{"x-api-key":cle,"anthropic-version":"2023-06-01","content-type":"application/json"})
    try: return json.load(urllib.request.urlopen(req,timeout=30))["content"][0]["text"]
    except Exception as e: return brouillon+f"\n\n[LLM indisponible : {e}]"

def traiter(nom, html, source="site"):
    titre,texte=lire_html(html)
    nom=nom or titre or "Entreprise"
    cas=analyser(texte)
    if not cas: return f"## {nom}\nStatut : IGNORÉ — aucun cas d'usage clair repéré. Rien n'est écrit.\n"
    msg=rediger(nom,cas,source)
    if not gagnant_gagnant(msg,cas): return f"## {nom}\nStatut : IGNORÉ — le message n'est pas gagnant-gagnant, rien n'est écrit.\n"
    msg=affiner_llm(msg,texte)
    return (f"## {nom}\nStatut : **À VALIDER** (rien n'a été envoyé)\n"
            f"Geste proposé : {cas[1]} — indices lus sur {'le site' if source=='site' else 'un document public'} : {', '.join(cas[4])}\n\n```\n{msg}\n```\n")

def main():
    ap=argparse.ArgumentParser(); ap.add_argument("urls",nargs="*"); ap.add_argument("--fichier"); ap.add_argument("--nom")
    a=ap.parse_args(); sortie=[f"# Brouillons de prospection — {datetime.date.today()}\n"]
    if a.fichier: sortie.append(traiter(a.nom,open(a.fichier,encoding="utf-8").read(),"document"))
    for u in a.urls:
        try: sortie.append(traiter(a.nom or urllib.parse.urlparse(u).netloc, telecharger(u)))
        except Exception as e: sortie.append(f"## {u}\nStatut : IGNORÉ — {e}\n")
    open("drafts.md","w",encoding="utf-8").write("\n".join(sortie)); print("\n".join(sortie))
    print("→ Relis drafts.md. Aucun message n'est parti : c'est toi qui envoies.")
if __name__=="__main__": main()
