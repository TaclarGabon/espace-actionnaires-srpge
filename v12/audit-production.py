#!/usr/bin/env python3
"""Inventaire Production strictement en lecture seule. Ne montre ni noms, ni e-mails, ni identités."""
import json, subprocess, urllib.request, urllib.parse
P="srpge-production"
base=f"https://firestore.googleapis.com/v1/projects/{P}/databases/(default)/documents"
token=subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()
def get(url):
    with urllib.request.urlopen(urllib.request.Request(url,headers={"Authorization":"Bearer "+token}),timeout=60) as r:
        return json.load(r)
def pages(url,key,limit=300):
    cursor=None
    while True:
        params={("maxResults" if key=="items" else "pageSize"):limit}
        if cursor:params["pageToken"]=cursor
        data=get(url+"?"+urllib.parse.urlencode(params))
        yield from data.get(key,[])
        cursor=data.get("nextPageToken")
        if not cursor:break
def docs(c):return list(pages(base+"/"+c,"documents"))
def field(d,k,t,default=None):return d.get("fields",{}).get(k,{}).get(t,default)
def ident(d):return d["name"].rsplit("/",1)[1]
collections={c:docs(c) for c in ["admins","srpge_users","srpge_identity","dossiers","srpge_quota","admin_events","admin_activity","srpge_config"]}
for c,ds in collections.items():print(c+":",len(ds))
owners={field(d,"uid","stringValue") for d in collections["dossiers"]}
uids=owners|{ident(d) for c in ["srpge_users","srpge_identity","srpge_quota","admins"] for d in collections[c]}
admins={ident(d) for d in collections["admins"]}
totals={}
for d in collections["dossiers"]:
    uid=field(d,"uid","stringValue")
    if uid is None:raise RuntimeError("Dossier sans propriétaire: arrêt")
    if field(d,"status","stringValue") not in ("Brouillon","Annulé"):
        totals[uid]=totals.get(uid,0)+int(field(d,"qty","integerValue"))
quotas={ident(d):int(field(d,"total","integerValue",0)) for d in collections["srpge_quota"]}
msg_count=0
for uid in sorted(uids):
    msg_count+=len(docs("srpge_messages/"+urllib.parse.quote(uid,safe="")+"/items"))
print("Messages des propriétaires identifiés:",msg_count)
print("Dossiers actifs:",sum(field(d,"status","stringValue") not in ("Brouillon","Annulé") for d in collections["dossiers"]))
print("Actions actives:",sum(totals.values()))
print("Comptes avec dossiers:",len(owners))
print("Administrateurs avec dossiers:",len(admins&owners))
print("Compteurs incohérents:",sum(totals.get(u,0)!=quotas.get(u,0) for u in set(totals)|set(quotas)))
print("Dépassements historiques:",sum(q>40 for q in totals.values()))
marker=next((d for d in collections["srpge_config"] if ident(d)=="quota_global_v12"),{})
print("Migration active:",field(marker,"ready","booleanValue",False))
bucket="srpge-production.firebasestorage.app"
objects=list(pages("https://storage.googleapis.com/storage/v1/b/"+bucket+"/o","items"))
for prefix in ["identity-copies/","dossiers/"]:
    print("Objets "+prefix+":",sum(o["name"].startswith(prefix) for o in objects))
print("Autres objets:",sum(not o["name"].startswith(("identity-copies/","dossiers/")) for o in objects))
print("Inventaire fini. Aucun fichier, compte ou document modifié.")
