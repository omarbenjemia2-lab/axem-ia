import subprocess,glob,re,sys
attendu={"a":True,"b":True,"c":True,"d":False,"e":True,"f":False}
ok=0
for k,v in attendu.items():
    out=subprocess.run([sys.executable,"-I","agent_prospection.py","--fichier",f"entrainement/{k}.html"],capture_output=True,text=True).stdout
    brouillon="À VALIDER" in out
    complet=(not brouillon) or all(x in out for x in ["gratuit","accord","contact@axem-ia.fr","omarbenjemia2-lab.github.io"])
    r=(brouillon==v) and complet; ok+=r
    print(k,"OK" if r else "RATÉ", "brouillon" if brouillon else "ignoré")
print(f"{ok}/{len(attendu)} cas réussis")
