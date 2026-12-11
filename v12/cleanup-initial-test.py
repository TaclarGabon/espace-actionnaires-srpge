#!/usr/bin/env python3
"""Nettoyage ciblé du dossier de test initial. Aucune action sans confirmation explicite."""
import json, os, pathlib, subprocess, urllib.request, urllib.parse, datetime
P="srpge-production"
ROOT=pathlib.Path(__file__).resolve().parents[1]
def check(ok,msg):
    if not ok:raise SystemExit("ARRÊT : "+msg)
check(subprocess.check_output(["git","branch","--show-current"],cwd=ROOT,text=True).strip()=="v1.2-production","Branche inattendue")
token=subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()
base=f"https://firestore.googleapis.com/v1/projects/{P}/databases/(default)/documents"
bucket=P+".firebasestorage.app"
storage="https://storage.googleapis.com/storage/v1/b/"+bucket+"/o"
def req(url,method="GET",data=None,raw=False):
    request=urllib.request.Request(url,method=method,headers={"Authorization":"Bearer "+token,"Content-Type":"application/json"},data=None if data is None else json.dumps(data).encode())
    with urllib.request.urlopen(request,timeout=60) as r:
        body=r.read()
        return body if raw else (json.loads(body) if body else {})
def pages(url,key):
    cursor=None
    while True:
        params={("maxResults" if key=="items" else "pageSize"):300}
        if cursor:params["pageToken"]=cursor
        data=req(url+"?"+urllib.parse.urlencode(params))
        yield from data.get(key,[])
        cursor=data.get("nextPageToken")
        if not cursor:break
def docs(c):return list(pages(base+"/"+c,"documents"))
def field(d,k,t,default=None):return d.get("fields",{}).get(k,{}).get(t,default)
def ident(d):return d["name"].rsplit("/",1)[1]
def snapshot():
    ds={c:docs(c) for c in ["admins","srpge_users","srpge_identity","dossiers","srpge_quota","admin_events","srpge_config"]}
    check({c:len(ds[c]) for c in ds}=={"admins":1,"srpge_users":1,"srpge_identity":1,"dossiers":1,"srpge_quota":1,"admin_events":2,"srpge_config":1},"Inventaire modifié ; aucune suppression")
    d=ds["dossiers"][0];uid=field(d,"uid","stringValue");did=ident(d)
    check(uid and all(ident(ds[c][0])==uid for c in ["admins","srpge_users","srpge_identity","srpge_quota"]),"Propriétaires incohérents")
    check(field(d,"branch","stringValue")=="G10 Automobile" and field(d,"qty","integerValue")=="2" and field(d,"status","stringValue") not in ("Annulé","Brouillon"),"Dossier différent du test attendu")
    check(field(ds["srpge_quota"][0],"total","integerValue")=="2","Compteur inattendu")
    check(ident(ds["srpge_config"][0])=="quota_global_v12" and field(ds["srpge_config"][0],"ready","booleanValue") is True,"Migration non active")
    check(all(field(e,"dossierId","stringValue")==did for e in ds["admin_events"]),"Événements non liés au dossier")
    check(not docs("srpge_messages/"+urllib.parse.quote(uid,safe="")+"/items"),"Messages nouveaux ; vérifier avant nettoyage")
    objs=list(pages(storage,"items"))
    check(len(objs)==4 and sum(o["name"].startswith("identity-copies/"+uid+"/") for o in objs)==1 and sum(o["name"].startswith("dossiers/"+uid+"/"+did+"/") for o in objs)==3,"Objets différents de l’inventaire")
    selected=[d for c in ["srpge_users","srpge_identity","dossiers","srpge_quota","admin_events"] for d in ds[c]]
    return ds,selected,objs
ds,selected,objs=snapshot()
print("PRODUCTION uniquement. Dossier : G10 Automobile, 2 actions.")
print("Profil concerné :",field(ds["srpge_users"][0],"fullname","stringValue","Non renseigné"))
print("À retirer : 1 profil, 1 identité, 1 dossier, 1 compteur, 2 événements de ce dossier et 4 fichiers.")
print("À conserver : tous les comptes Firebase Authentication, le rôle admin, les journaux de connexion, la configuration, les règles et toute la Recette.")
print("Avant toute opération : arrêter les saisies sur Production et vérifier que ce dossier et ces fichiers sont exclusivement des données de test.")
check(input("Confirmer le périmètre et la maintenance (tapez PREPARER-NETTOYAGE) : ")=="PREPARER-NETTOYAGE","Annulé")
os.umask(0o077)
folder=pathlib.Path.home()/("srpge-sauvegarde-test-"+datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ"))
folder.mkdir(mode=0o700)
(folder/"firestore.json").write_text(json.dumps(selected,ensure_ascii=False,indent=2))
(folder/"storage-metadata.json").write_text(json.dumps(objs,ensure_ascii=False,indent=2))
def objecturl(o):return storage+"/"+urllib.parse.quote(o["name"],safe="")
for i,o in enumerate(objs):
    data=req(objecturl(o)+"?"+urllib.parse.urlencode({"alt":"media","generation":o["generation"]}),raw=True)
    check(len(data)==int(o["size"]),"Sauvegarde fichier incomplète")
    (folder/("objet-"+str(i))).write_bytes(data)
print("Sauvegarde ciblée locale créée :",folder)
print("Contient des données personnelles : ne pas partager, conserver dans un espace protégé.")
print("Contrôlez cette sauvegarde dans Cloud Shell avant de confirmer. Une restauration nécessiterait une intervention administrative.")
check(input("Supprimer exclusivement les données du test ci-dessus (tapez NETTOYER-srpge-production) : ")=="NETTOYER-srpge-production","Annulé ; sauvegarde conservée")
_,fresh,latest=snapshot()
check({d["name"]:d["updateTime"] for d in fresh}=={d["name"]:d["updateTime"] for d in selected},"Documents modifiés depuis la sauvegarde")
check({o["name"]:o["generation"] for o in latest}=={o["name"]:o["generation"] for o in objs},"Fichiers modifiés depuis la sauvegarde")
req(base+":commit","POST",{"writes":[{"delete":d["name"],"currentDocument":{"updateTime":d["updateTime"]}} for d in selected]})
print("Documents Firestore de test supprimés en une opération atomique.")
for o in objs:
    req(objecturl(o)+"?"+urllib.parse.urlencode({"ifGenerationMatch":o["generation"]}),"DELETE")
print("4 objets de test supprimés. Comptes Auth et administrateur conservés.")
check(not docs("dossiers") and not docs("srpge_users") and not docs("srpge_quota") and not list(pages(storage,"items")),"Vérification finale incomplète")
print("NETTOYAGE TERMINÉ — 0 dossier, 0 profil, 0 action, 0 objet. Relancer l’inventaire.")
