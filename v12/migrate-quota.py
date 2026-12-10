#!/usr/bin/env python3
"""Migration V1.2 des compteurs. Exécution manuelle, après publication des règles V1.2.
Par défaut : vérification et rapport uniquement. Aucune suppression.
"""
import argparse,json,subprocess,urllib.request,urllib.parse,urllib.error,pathlib
p=argparse.ArgumentParser()
p.add_argument('project',choices=['srpge-actionnaires','srpge-production'])
p.add_argument('--apply',action='store_true')
a=p.parse_args()
root=pathlib.Path(__file__).resolve().parents[1]
branch=subprocess.check_output(['git','branch','--show-current'],cwd=root,text=True).strip()
assert branch==('v1.2-production' if a.project=='srpge-production' else 'v1.2-recette'), 'Branche / projet incohérents'
token=subprocess.check_output(['gcloud','auth','print-access-token'],text=True).strip()
def req(url,method='GET',data=None,missing=False):
    r=urllib.request.Request(url,method=method,headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'},data=None if data is None else json.dumps(data).encode())
    try:
        with urllib.request.urlopen(r,timeout=60) as response:return json.load(response)
    except urllib.error.HTTPError as e:
        if e.code==404 and missing:return None
        raise RuntimeError(f'API {method}: HTTP {e.code}') from None
base=f'https://firestore.googleapis.com/v1/projects/{a.project}/databases/(default)/documents'
rulesbase='https://firebaserules.googleapis.com/v1/'
def verify_rules():
    release=req(rulesbase+f'projects/{a.project}/releases/cloud.firestore')
    rs=req(rulesbase+release['rulesetName'])
    expected=(root/'firestore.rules').read_text().strip()
    if not any(f.get('content','').strip()==expected for f in rs['source']['files']):
        raise RuntimeError('Les règles V1.2 ne sont pas publiées. Aucune migration possible.')
def docs(collection):
    cursor=None
    while True:
        params={'pageSize':300}
        if cursor:params['pageToken']=cursor
        data=req(base+'/'+collection+'?'+urllib.parse.urlencode(params),missing=True) or {}
        yield from data.get('documents',[])
        cursor=data.get('nextPageToken')
        if not cursor:break
def snapshot():
    totals={}
    for d in docs('dossiers'):
        f=d['fields'];uid=f['uid']['stringValue'];status=f['status']['stringValue']
        if status in ('Brouillon','Annulé'):continue
        project=f['branch']['stringValue'];qty=int(f['qty']['integerValue'])
        if qty<0 or not project:raise RuntimeError('Dossier incohérent : vérification manuelle requise')
        m=totals.setdefault(uid,{})
        m[project]=m.get(project,0)+qty
    return totals
def patch(path,fields):
    req(base+'/'+path,'PATCH',{'fields':fields})
def marker():
    return (req(base+'/srpge_config/quota_v12',missing=True) or {}).get('fields',{}).get('ready',{}).get('booleanValue',False)
totals=snapshot()
excess=[v for m in totals.values() for v in m.values() if v>40]
print(f'{a.project}: {len(totals)} compteurs actionnaires ; {len(excess)} couples actionnaire/projet au-dessus de 40.')
print('Les anciens dépassements restent enregistrés ; aucune suppression ni réduction automatique.')
if not a.apply:
    print('Mode lecture seule. Rien ne sera modifié.')
    raise SystemExit(0)
verify_rules()
if marker():raise RuntimeError('Migration déjà activée : arrêt sans écrasement.')
if input('Confirmer la migration V1.2 du projet '+a.project+' (tapez MIGRER) : ')!='MIGRER':raise SystemExit(1)
patch('srpge_config/quota_v12',{'ready':{'booleanValue':False}})
# Les règles V1.2 empêchent désormais tout changement du nombre d’actions tant que ready=false.
totals=snapshot()
# Ne pas réinitialiser de quotas déjà actifs. En reprise d'une migration non terminée, vérifier les documents existants.
existing={d['name'].rsplit('/',1)[1] for d in docs('srpge_quota')}
for uid in sorted(existing|set(totals)):
    m=totals.get(uid,{})
    patch('srpge_quota/'+urllib.parse.quote(uid,safe=''),{'totals':{'mapValue':{'fields':{k:{'integerValue':str(v)} for k,v in m.items()}}},'dossierId':{'stringValue':'migration'},'dossierVersion':{'integerValue':'0'}})
if snapshot()!=totals:raise RuntimeError('Données modifiées pendant la migration ; reste bloqué, ne pas activer.')
verify_rules()
patch('srpge_config/quota_v12',{'ready':{'booleanValue':True}})
print('Compteurs initialisés. Les dossiers, pièces, comptes et journaux existants sont conservés.')
