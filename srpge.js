import {
 auth, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, signOut, onAuthStateChanged,
 watchAdmin, loadProfile, saveProfileData, watchRecords, loadRecords, decodeRecord, saveRecord,
 downloadAttachment, loadProfiles, loadAdminEvents, watchAdminEvents, watchProfiles
} from './firebase-service.js';


const $=id=>document.getElementById(id);const ADMIN = document.documentElement.dataset.role==='admin';let records=[],editing=null,pending=null,activeUid=null,expandedGroups=new Set(),expandedSubs=new Set(),expandedOwn=new Set(),archiveOpen=false,savedProfile=null;const fmt=n=>Number(n).toLocaleString('fr-FR').replace(/\u202f/g,' ');const money=n=>fmt(n)+' FCFA';const el=(tag,t)=>{let x=document.createElement(tag);x.textContent=t;return x};function btn(t,fn){let b=el('button',t);b.type='button';b.className='alt';b.onclick=fn;return b}function show(id){let was=!$(id).classList.contains('hide');document.querySelectorAll('.panel').forEach(e=>e.classList.add('hide'));if(!was){if(id==='list'){expandedOwn.clear();$('items').querySelectorAll('details').forEach(d=>d.open=false)}$(id).classList.remove('hide')}} function openSub(){if(!$('sub').classList.contains('hide'))show('sub');else if(!started)newSub();else show('sub')} let started=false;function attachmentMime(bytes) {
 const starts = signature => signature.every((v,i)=>bytes[i]===v);
 if (starts([37,80,68,70,45])) return 'application/pdf';
 if (starts([137,80,78,71,13,10,26,10])) return 'image/png';
 if (starts([255,216,255])) return 'image/jpeg';
 if (starts([82,73,70,70]) && bytes[8]===87 && bytes[9]===69 && bytes[10]===66 && bytes[11]===80) return 'image/webp';
 return null;
}
async function view(file) {
 const popup = window.open('about:blank', '_blank');
 if (popup) popup.opener = null;
 try {
  const blob = file instanceof File ? file : await downloadAttachment(file);
  const mime = attachmentMime(new Uint8Array(await blob.slice(0,12).arrayBuffer()));
  if (!mime) throw Error('Format non reconnu : utilisez un PDF, JPEG, PNG ou WebP valide.');
  const url = URL.createObjectURL(new Blob([blob], {type:mime}));
  if (popup && !popup.closed) popup.location.href = url;
  else {
   const link = document.createElement('a');
   link.href = url;
   link.download = file.name;
   link.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 120000);
 } catch (error) {
  popup?.close();
  alert('Ouverture impossible : ' + error.message);
 }
}
function fileRow(parent,f,remove){let r=el('p',f.name+' ');r.append(btn('Voir',()=>view(f)));if(remove)r.append(btn('Retirer',remove));parent.append(r)}function addFile(id){let row=document.createElement('div'),f=document.createElement('input');f.type='file';f.accept='image/jpeg,image/png,image/webp,.pdf';f.multiple=true;f.onchange=()=>{for(let file of f.files){let holder=document.createElement('div');holder.file=file;fileRow(holder,file,()=>holder.remove());$(id).append(holder)}row.remove()};row.append(f,btn('Annuler',()=>row.remove()));$(id).append(row)}function files(id){return [...$(id).children].map(x=>x.file).filter(Boolean)}function restore(id,fs){$(id).replaceChildren();for(let f of fs){let h=document.createElement('div');h.file=f;fileRow(h,f,()=>h.remove());$(id).append(h)}}function toggle(){$('old').classList.toggle('hide',$('type').value==='new');$('new').classList.toggle('hide',$('type').value==='old');calc()}function amount(){return Number($('paid').value.replace(/\D/g,''))||0}function calc(){let t=Number($('qty').value)*100000,m=$('paymode').value;$('paid').readOnly=m!=='other';$('paid').value=m==='total'?fmt(t):m==='other'?($('paid').value.replace(/\D/g,'')?fmt(amount()):''):'';$('total').textContent=money(t);$('balance').textContent=money(Math.max(0,t-amount()))}

let stopRecords, stopAdmin, stopAudit, stopProfiles, session = 0, saving = false, adminEvents=[], adminName='', allProfiles=[], expandedArchives=new Set(), adminTab='todo', adminFilter='', adminEdits=new Map();
let registering=false;
function setLoginMode(mode){
 registering=!ADMIN&&mode==='register';
 $('login').querySelector('h2').textContent=ADMIN?'Connexion — Administration':registering?'Créer mon compte actionnaire':'Connexion à mon espace';
 $('loginbutton').textContent=registering?'Créer mon compte':'Me connecter';
 $('loginpass').autocomplete=registering?'new-password':'current-password';
 const c=$('confirm-password');if(c){c.required=registering;c.value='';c.closest('label').style.display=registering?'':'none';}
 $('registerbutton').textContent=registering?'Déjà inscrit ? Me connecter':'Pas encore de compte ? Créer mon compte';
 if($('reset-password'))$('reset-password').style.display=registering?'none':'';
 $('loginerror').textContent='';
}
if(!ADMIN){
 const c=document.createElement('input');c.id='confirm-password';c.type='password';c.minLength=6;c.autocomplete='new-password';
 const label=el('label','Confirmer le mot de passe');label.append(c);$('loginpass').closest('label').after(label);
 $('registerbutton').type='button';$('registerbutton').onclick=()=>setLoginMode(registering?'login':'register');
 const forgot=btn('Mot de passe oublié ?',async()=>{
  const email=$('loginemail').value.trim();if(!email||!$('loginemail').checkValidity()){ $('loginerror').textContent='Renseignez votre adresse e-mail.';return;}
  forgot.disabled=true;try{await sendPasswordResetEmail(auth,email);$('loginerror').textContent='Si un compte correspond à cette adresse, consultez votre messagerie.';}catch(error){$('loginerror').textContent=error.code==='auth/user-not-found'?'Si un compte correspond à cette adresse, consultez votre messagerie.':'Impossible de traiter la demande pour le moment. Réessayez.';}finally{forgot.disabled=false;}
 });forgot.id='reset-password';$('registerbutton').before(forgot);setLoginMode('login');
}
function setLogin() {
 $('landing').classList.add('hide');
 $('login').classList.remove('hide');
 document.body.classList.remove('gemini-home');
 if (ADMIN) $('login').querySelector('h2').textContent = 'Connexion — Administration';
 window.scrollTo(0, 0);
}

function clearSession() {
 stopRecords?.();
 stopAdmin?.(); stopAudit?.(); stopProfiles?.();
 stopRecords = stopAdmin = stopAudit = stopProfiles = undefined;
 allProfiles=[]; expandedArchives.clear(); adminTab='todo';adminFilter='';adminEdits.clear();
 adminEvents=[]; adminName=''; document.getElementById('connected-admin')?.remove();
 activeUid = null;
 records = [];
 expandedGroups.clear(); expandedSubs.clear(); expandedOwn.clear(); archiveOpen=false; savedProfile=null;
 editing = pending = null;
 started = false;
 $('app').classList.add('hide');
 document.querySelectorAll('.panel').forEach(panel => panel.classList.add('hide'));
 for (const id of ['items','reviews','stats','officialDocs','checks','proof','manualproof','payment']) {
  $(id).replaceChildren();
 }
 for (const key of profileFields) $(key).value = '';
 $('subform').reset();
 $('welcome').textContent = '';
 refreshProfileBadge();
}

const profileFields = ['firstname','lastname','birth','address','city','country','phone','email','fullname'];
const profileNav = !ADMIN ? document.querySelector('#app nav button') : null;
function refreshProfileBadge(){
 if(!profileNav)return;
 const complete=!!savedProfile && validProfile(savedProfile) && profileFields.filter(k=>k!=='fullname').every(k=>$(k).value.trim()===savedProfile[k]);
 profileNav.textContent=complete?'✓ 1. Mon dossier — complet / modifier':'1. Compléter mon dossier';
 profileNav.style.background=complete?'#176b44':'';
 profileNav.style.color=complete?'#fff':'';
}
for(const key of profileFields.filter(k=>k!=='fullname'))$(key).addEventListener('input',refreshProfileBadge);
$('birth').max = new Date().toISOString().slice(0, 10);

async function sessionError(message) {
 clearSession();
 setLogin();
 $('loginerror').textContent = message;
 await signOut(auth).catch(() => {});
}

function showRecords(raw) {
 records = raw.map(decodeRecord);
 render();
}

onAuthStateChanged(auth, async user => {
 const current = ++session;
 clearSession();
 if (!user) return;
 setLogin();
 $('loginerror').textContent = '';
 const activate = () => {
  if (session !== current || activeUid === user.uid) return;
  activeUid = user.uid;
  $('login').classList.add('hide');
  $('app').classList.remove('hide');
  if (ADMIN) {enterDirection(); stopProfiles=watchProfiles(profiles=>{if(session===current){allProfiles=profiles;render();}},error=>{if(session===current){allProfiles=[];render();alert('Registre des profils indisponible : '+error.message);}}); stopAudit=watchAdminEvents(events=>{if(session===current){adminEvents=events;refreshAuditLabels();}}, error=>{if(session===current){adminEvents=[];refreshAuditLabels();alert('Journal administratif indisponible : '+error.message);}});}
  else {
   $('profile').classList.remove('hide');
   render();
  }
  stopRecords = watchRecords(user.uid, raw => {
   if (session === current && activeUid === user.uid) showRecords(raw);
  }, error => {
   if (session !== current || activeUid !== user.uid) return;
   records = [];
   render();
   alert('Synchronisation impossible : ' + error.message);
  });
 };
 if (ADMIN) {
  stopAdmin = watchAdmin(user.uid, identity => {
   if (session !== current) return;
   if (identity) {adminName=identity.name || user.email; activate(); showAdminIdentity();}
   else void sessionError('Ce compte ne dispose pas d’un accès administrateur.');
  }, () => {
   if (session === current) void sessionError('Impossible de vérifier l’accès administrateur.');
  });
  return;
 }
 try {
  const saved = await loadProfile(user.uid);
  if (session !== current) return;
  for (const key of profileFields) $(key).value = saved?.[key] || '';
  $('email').value = user.email;
  savedProfile=saved||null; refreshProfileBadge();
  $('welcome').textContent = saved?.fullname ? 'Bienvenue, ' + saved.fullname : 'Bienvenue';
  activate();
 } catch (error) {
  if (session === current) void sessionError('Chargement du compte impossible : ' + error.message);
 }
});

$('loginform').onsubmit = async event => {
 event.preventDefault();
 const form = event.currentTarget;
 const email = $('loginemail').value.trim().toLowerCase();
 const password = $('loginpass').value;
 const register = !ADMIN && registering;
 if(register && password!==$('confirm-password').value){$('loginerror').textContent='Les mots de passe ne correspondent pas.';return;}
 const buttons = [...form.querySelectorAll('button')];
 buttons.forEach(button => button.disabled = true);
 $('loginerror').textContent = '';
 try {
  const authenticate = register ? createUserWithEmailAndPassword : signInWithEmailAndPassword;
  await authenticate(auth, email, password);
  $('loginpass').value = '';if($('confirm-password'))$('confirm-password').value='';
 } catch (error) {
  $('loginerror').textContent = ['auth/invalid-credential','auth/wrong-password','auth/user-not-found'].includes(error.code)
   ? 'Adresse e-mail ou mot de passe incorrect.'
   : 'Connexion impossible. Vérifiez vos identifiants et réessayez.';
 } finally {
  buttons.forEach(button => button.disabled = false);
 }
};

async function saveProfile() {
 const data = profile();
 if (!validProfile(data)) return alert('Complétez toutes les coordonnées.');
 if (!activeUid || saving) return;
 const uid = activeUid;
 saving = true;
 try {
  await saveProfileData(uid, data);
  if (activeUid === uid) {savedProfile=data; refreshProfileBadge(); newSub();}
 } catch (error) {
  alert('Enregistrement impossible : ' + error.message);
 } finally {
  saving = false;
 }
}

async function logout() {
 if (!confirm('Se déconnecter ? Les modifications non enregistrées seront perdues.')) return;
 try {
  await signOut(auth);
  location.reload();
 } catch (error) {
  alert('Déconnexion impossible : ' + error.message);
 }
}

async function refreshRecords() {
 const uid = activeUid;
 if (!uid) return;
 try {
  const fresh = await loadRecords(uid);
  if (activeUid === uid) showRecords(fresh);
 } catch (error) {
  alert('Actualisation impossible : ' + error.message);
 }
}

async function commit(record, previous) {
 if (!activeUid || saving) return false;
 saving = true;
 try {
  const uid=activeUid;
  const saved=await saveRecord(uid, record, previous);
  if(activeUid!==uid)return false;
  const index=records.findIndex(r=>r.id===saved.id);
  if(index<0)records.push(saved);else if(records[index].version<saved.version)records[index]=saved;
  if(ADMIN&&previous)adminEdits.delete(previous.id);
  render();
  if(!ADMIN && activeUid===uid && record.status!=='Annulé'){savedProfile=record.profile; refreshProfileBadge();}
  return true;
 } catch (error) {
  alert('Enregistrement impossible : ' + error.message);
  return false;
 } finally {
  saving = false;
 }
}

if (ADMIN) setLogin();

function newSub(){started=true;editing=null;pending=null;$('subform').reset();['proof','payment','manualproof'].forEach(id=>$(id).replaceChildren());toggle();if($('sub').classList.contains('hide'))show('sub')}function profile(){$('fullname').value=$('firstname').value.trim()+' '+$('lastname').value.trim();$('welcome').textContent='Bienvenue, '+$('fullname').value;return Object.fromEntries(['fullname','firstname','lastname','birth','address','city','country','phone','email'].map(k=>[k,$(k).value.trim()]))}
function validProfile(p){return profileFields.every(k=>p[k] && p[k].length<=(k==='address'?500:255)) && p.birth<=$('birth').max}
function collect(){return {subscriptionDate:$('subscriptionDate').value,type:$('type').value,branch:$('branch').value,qty:Number($('qty').value),paid:amount(),paymode:$('paymode').value,entered:$('paid').value,proof:files($('type').value==='old'?'proof':'manualproof'),payment:files('payment'),profile:profile(),status:'Brouillon',docOK:false,payOK:false,reason:'',confirmation:null,sentAt:null,official:[]}}function conditions(r){return [['Coordonnées de l’actionnaire', ['firstname','lastname','birth','address','city','country','phone','email'].every(k=>r.profile[k].trim())&&r.profile.birth<=new Date().toISOString().slice(0,10)&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.profile.email),r.profile.fullname],['Projet',r.branch,r.branch],['Date de souscription',validDate(r.subscriptionDate),displayDate(r.subscriptionDate)],['Nombre d’actions',Number.isSafeInteger(r.qty)&&r.qty<=100000000&&r.qty>0,fmt(r.qty)],['Situation du paiement (obligatoire)',paymentChoiceValid(r),r.paymode==='total'?'Totalité déclarée payée':r.paymode==='other'?'Paiement partiel / autre montant déclaré':'Choix non renseigné'],['Montant déclaré payé',paymentChoiceValid(r),money(r.paid)],['Fiche de souscription (facultative)',true,r.proof],['Justificatifs de paiement (obligatoires)',r.payment.length>0,r.payment]]}function paymentChoiceValid(r){return r.entered!==''&&Number.isSafeInteger(r.paid)&&r.paid>0&&r.paid<=r.qty*100000&&(r.paymode==='other'||(r.paymode==='total'&&r.paid===r.qty*100000));}
const payMode=$('paymode');payMode.required=true;payMode.options[0].textContent='— Choix obligatoire —';payMode.options[2].textContent='J’ai effectué un paiement partiel / autre montant';
payMode.closest('label').firstChild.textContent='Situation du paiement (obligatoire)';
$('paid').closest('label').firstChild.textContent='Montant déclaré payé (FCFA)';
$('balance').parentElement.firstChild.textContent='Reste à payer selon votre déclaration : ';
$('old').querySelector('button').textContent='+ Joindre un bulletin de souscription';
$('new').querySelector('button').textContent='+ Joindre un bulletin signé';
payMode.closest('label').after(el('small','La direction confirmera séparément l’encaissement bancaire.'));
function validDate(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return false;
 const day=new Date(value+'T00:00:00Z');
 return !Number.isNaN(day.getTime())&&day.toISOString().slice(0,10)===value&&value>='1900-01-01'&&value<=localToday();
}
function localToday(){const now=new Date();return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');}
function displayDate(value){return value&&/^\d{4}-\d{2}-\d{2}$/.test(value)?value.split('-').reverse().join('/'):'Non renseignée';}
function displayTimestamp(value){return value?.toDate?value.toDate().toLocaleString('fr-FR',{timeZone:'Africa/Libreville'}):'Non enregistrée';}
const subscriptionDate=document.createElement('input');subscriptionDate.type='date';subscriptionDate.id='subscriptionDate';subscriptionDate.min='1900-01-01';subscriptionDate.max=localToday();
const subscriptionLabel=el('label','Date de souscription (date figurant sur le bulletin)');subscriptionLabel.append(subscriptionDate);
$('branch').closest('label').after(subscriptionLabel,el('small','La date de transmission à l’administration est enregistrée automatiquement, séparément.'));
function recap(parent,r){for(let [label,ok,value] of conditions(r)){let optional=label.includes('(facultative)');let a=el('article','');const missing=optional&&!value.length;const heading=el('strong',(missing?'✗ ':ok?'✓ ':'✗ ')+(optional?'Bulletin de souscription (obligatoire pour validation)':label));heading.style.color=missing||!ok?'#a12727':'#176b44';a.append(heading);if(Array.isArray(value)){if(!value.length)a.append(el('p',optional?'Non fourni — transmission initiale possible ; obligatoire pour validation définitive.':'Aucun justificatif fourni — pièce obligatoire'));value.forEach(f=>fileRow(a,f))}else a.append(el('p',value||'Non renseigné'));parent.append(a)}if(r.status!=='Brouillon'){parent.append(el('p','Première transmission à l’administration : '+displayTimestamp(r.submittedAt)+' (heure du Gabon)'));if(r.lastSubmittedAt?.toDate && (!r.submittedAt?.toDate || r.lastSubmittedAt.toMillis()!==r.submittedAt.toMillis()))parent.append(el('p','Dernière transmission : '+displayTimestamp(r.lastSubmittedAt)+' (heure du Gabon)'));}parent.append(el('p','Actions couvertes par le montant déclaré : '+Math.floor(r.paid/100000)+' / '+r.qty+' · Reste : '+money(Math.max(0,r.qty*100000-r.paid))))}function save(send){let r=collect();if(send){pending=r;const modify=$('summary').querySelector('button.alt');modify.textContent='Modifier';modify.onclick=()=>show('sub');$('send').textContent='Transmettre à l’administration';$('send').style.background='';$('checks').replaceChildren();recap($('checks'),r);$('send').disabled=!conditions(r).every(x=>x[1]);$('checks').append(el('p',$('send').disabled?'Dossier incomplet : corrigez les éléments manquants.':(r.proof.length?'Dossier prêt à transmettre.':'Dossier prêt à transmettre — bulletin à compléter.')));show('summary')}else{store(r)}}async function store(record) {
 if (saving) return;
 if (!validProfile(record.profile)) return alert('Complétez vos coordonnées avant d’enregistrer.');
 if (editing?.status === 'À corriger' && record.status === 'Brouillon') {
  record.status = 'À corriger';
  record.reason = editing.reason;
  record.confirmation = 'partial';
 }
 if (await commit(record, editing)) {
  editing = pending = null;
  started = false;
  $('subform').reset();
  ['proof','payment','manualproof'].forEach(id=>$(id).replaceChildren());
  toggle();
  if(record.status==='Transmis'){
   $('checks').replaceChildren();
   const success=el('div','✓ Dossier transmis à l’administration avec succès.');
   success.className='status-box ok';success.setAttribute('role','status');
   $('checks').append(success,el('p',record.branch+' · '+fmt(record.qty)+' action(s) · '+money(record.qty*100000)));
   $('send').textContent='✓ Dossier transmis';$('send').style.background='#176b44';$('send').disabled=true;
   const close=$('summary').querySelector('button.alt');close.textContent='Consulter mes souscriptions';close.onclick=()=>{show('list');void refreshRecords();};
   $('checks').append(btn('+ Déclarer une autre souscription',()=>newSub()));
  }else if ($('list').classList.contains('hide')) show('list');
  return true;
 }
 return false;
}
async function transmit() {
 if (saving || !pending || !conditions(pending).every(x=>x[1])) return;
 $('send').disabled=true;$('send').textContent='Transmission en cours…';
 const ok=await store({ ...pending, status: 'Transmis' });
 if(!ok){$('send').disabled=false;$('send').textContent='Transmettre à l’administration';}
}
$('subform').noValidate=true;
$('subform').onsubmit=event=>{event.preventDefault();save(true)};
function edit(record) {
 if (!$('sub').classList.contains('hide')) $('sub').classList.add('hide');
 newSub();
 editing = record;
 for (const key of ['type','branch','qty','paymode','paid','subscriptionDate']) $(key).value = record[key]||'';
 restore(record.type==='old'?'proof':'manualproof',record.proof);
 restore('payment',record.payment);
 toggle();
}
function accordion(title){let d=document.createElement('details');d.append(el('summary',title));return d}function removeRecord(record) {
 if(saving || document.getElementById('cancel-confirmation'))return;
 const dialog=document.createElement('dialog');
 dialog.id='cancel-confirmation';
 dialog.style.cssText='max-width:min(440px,85vw);border:1px solid #c8d4e4;border-radius:12px;padding:20px;color:#1d2e43';
 const title=el('h3','Confirmer l’annulation du dossier');
 title.id='cancel-title';
 dialog.setAttribute('aria-labelledby',title.id);
 dialog.append(title,el('p',record.branch+' · '+fmt(record.qty)+' action(s)'));
 dialog.append(el('p','Ce dossier sera retiré des dossiers actifs et conservé dans les dossiers annulés. Les contrôles et les documents officiels associés ne seront plus affichés comme validés.'));
 const keep=btn('Non, conserver le dossier',()=>dialog.close('keep'));
 const confirmButton=btn('Oui, annuler le dossier',()=>dialog.close('cancel-dossier'));
 confirmButton.style.cssText='background:#a12727;color:#fff';
 dialog.append(keep,confirmButton);
 dialog.addEventListener('close',()=>{
  const confirmed=dialog.returnValue==='cancel-dossier';
  dialog.remove();
  if(confirmed && activeUid && records.some(r=>r.id===record.id && r.version===record.version)){
   void commit({...record,status:'Annulé',docOK:false,payOK:false,confirmation:null,reason:'',sentAt:null,official:[]},record);
  }else if(confirmed && activeUid){alert('Le dossier a changé. Actualisez et recommencez.');}
 },{once:true});
 document.body.append(dialog);
 if(typeof dialog.showModal==='function'){dialog.showModal();keep.focus();}
 else{dialog.remove();if(confirm('Annuler définitivement cette déclaration active ? Le dossier restera archivé.'))void commit({...record,status:'Annulé',docOK:false,payOK:false,confirmation:null,reason:'',sentAt:null,official:[]},record);}
}
function enterDirection(){if(!ADMIN)return;expandedGroups.clear();expandedSubs.clear();$('reviews').replaceChildren();document.body.classList.add('direction-mode');document.querySelectorAll('.panel').forEach(e=>e.classList.add('hide'));$('direction').classList.remove('hide');$('search').value='';render();window.scrollTo(0,0)}
function status(r){if(['Annulé','Brouillon'].includes(r.status))return r.status;if(r.sentAt)return 'Dossier confirmé — document officiel disponible';if(r.confirmation==='total')return 'Dossier complet — contrôles confirmés';if(r.confirmation==='partial')return 'Dossier partiel — à compléter';if(r.status==='À corriger')return r.status;if(r.docOK&&r.payOK)return 'Contrôles enregistrés — confirmation à transmettre';if(r.payOK)return 'Paiement confirmé — documents à vérifier';return 'Transmis à l’administration — en attente de validation'}
function missingItems(r){
 const issues=conditions(r).filter(([label,ok])=>!ok).map(([label])=>label);
 if(!r.proof.length)issues.push('bulletin de souscription signé');
 return issues;
}
function suggestedCorrection(r){
 const issues=missingItems(r);
 const greeting=r.profile.firstname?'Bonjour '+r.profile.firstname+',':'Bonjour,';
 const lines=issues.length?['Votre dossier de souscription concernant '+r.branch+' nécessite les compléments suivants :',...issues.map(x=>'• '+x),'Merci de compléter votre dossier, de joindre les pièces nécessaires et de le retransmettre à l’administration.']:['Votre dossier de souscription concernant '+r.branch+' nécessite un complément ou une correction. Merci de prendre connaissance des précisions de l’administration.'];
 return [greeting,'',...lines,'','Merci pour votre collaboration.','Administration SRPGE'].join('\n');
}
function paymentDetail(r){
 const box=el('div','');box.className='demo-note';box.append(el('p','Montant souscrit : '+money(r.qty*100000)),el('p','Montant déclaré payé : '+money(r.paid)),el('p','Encaissement bancaire confirmé : '+money(r.payOK?r.paid:0)),el('p','Reste à payer selon la déclaration : '+money(Math.max(0,r.qty*100000-r.paid))),el('p','Reste sur montants confirmés : '+money(Math.max(0,r.qty*100000-(r.payOK?r.paid:0)))));
 if(!r.payOK){const p=el('p','⏳ Paiement en attente de vérification bancaire.');p.style.color='#946200';box.append(p);}return box;
}
function statusBox(r){let box=el('div','');box.className='status-box '+(r.sentAt||r.confirmation==='total'?'ok':r.status==='À corriger'||r.status==='Annulé'?'bad':'pending');box.append(el('strong','Statut du dossier : '+status(r)));if(!['Brouillon','Annulé'].includes(r.status)){box.append(el('p',(r.docOK?'✓':'○')+' Documents '+(r.docOK?'conformes':'à vérifier')),el('p',(r.payOK?'✓':'○')+' Encaissement bancaire '+(r.payOK?'confirmé':'à vérifier')),el('p','Bulletin signé : '+(r.proof.length?'joint — à contrôler':'non fourni')),el('p','Confirmation administrative : '+(r.confirmation==='total'?'dossier complet':r.confirmation==='partial'?'dossier partiel':'en attente')))}if(r.reason)box.append(el('p','Message Administration : '+r.reason));if(!['Annulé','Brouillon'].includes(r.status)){const issues=missingItems(r);const p=el('p',issues.length?'Éléments manquants ou à corriger : '+issues.join(' ; '):'Éléments renseignés — conformité des pièces à contrôler.');p.style.color=issues.length?'#a12727':'#176b44';box.append(p);}return box}
function attestCard(r){let a=el('div','');a.className='attestation-document';a.append(el('h3','Documents officiels transmis par la SRPGE'));for(let f of r.official||[])fileRow(a,f);return a}
function checkLine(label,checked){let lab=el('label',label);lab.className='check-line';let input=document.createElement('input');input.type='checkbox';input.checked=checked;lab.prepend(input);return [lab,input]}
const adminTabs=[['todo','À traiter'],['partial','Partiels'],['finalize','À finaliser'],['done','Terminés'],['registered','Inscrits'],['cancelled','Annulés'],['all','Tous']];
function dossierBucket(r){
 if(r.status==='Annulé')return 'cancelled';
 if(r.status==='Brouillon')return 'draft';
 if(r.status==='Documents officiels envoyés'&&r.sentAt)return 'done';
 if(r.status==='Validé'||r.confirmation==='total')return 'finalize';
 if(r.status==='À corriger'||r.confirmation==='partial')return 'partial';
 return 'todo';
}
function rowsForTab(rows,tab){return rows.filter(r=>tab==='all'?r.status!=='Brouillon':dossierBucket(r)===tab);}
function adminControls(groups){
 let area=$('admin-filters');if(!area){area=el('div','');area.id='admin-filters';$('search').before(area);}
 area.replaceChildren();
 const selected=el('select','');selected.setAttribute('aria-label','Sélectionner un actionnaire');const all=el('option','Tous les actionnaires');all.value='';selected.append(all);
 for(const entry of [...groups.values()].sort(comparePeople)){const o=el('option',entry.profile.fullname+' · '+entry.profile.email);o.value=entry.uid;selected.append(o);}
 if(adminFilter&&!groups.has(adminFilter))adminFilter='';selected.value=adminFilter;selected.onchange=()=>{adminFilter=selected.value;adminTab='all';$('search').value='';expandedGroups.clear();expandedSubs.clear();$('reviews').replaceChildren();render();};
 const label=el('label','Sélectionner un actionnaire');label.append(selected);area.append(label);
 const tabs=el('div','');tabs.style.cssText='display:flex;flex-wrap:wrap;gap:6px;margin:12px 0';
 for(const [key,name] of adminTabs){const count=key==='registered'?groups.size:key==='all'?groups.size:records.filter(r=>dossierBucket(r)===key).length;const button=btn(name+' ('+count+')',()=>{adminTab=key;expandedGroups.clear();expandedSubs.clear();expandedArchives.clear();$('reviews').replaceChildren();render();});button.setAttribute('aria-pressed',String(adminTab===key));if(adminTab===key){button.style.background='#3159a8';button.style.color='#fff';}tabs.append(button);}area.append(tabs);
 area.append(el('small','Les onglets de traitement comptent les dossiers ; Inscrits et Tous comptent les profils. Un actionnaire peut avoir plusieurs dossiers à des étapes différentes.'));
}
function showAdminIdentity(){
 if(!ADMIN)return;
 let node=document.getElementById('connected-admin');
 if(!node){node=el('p','');node.id='connected-admin';node.className='demo-note';$('direction').querySelector('.direction-top').after(node);}
 node.textContent='Administrateur connecté : '+adminName;
}
function auditSummary(events,id){
 const sorted=events.filter(e=>e.dossierId===id).sort((a,b)=>b.version-a.version);
 return {validation:sorted.find(e=>e.action==='validation'),envoi:sorted.find(e=>e.action==='envoi'),last:sorted[0]};
}
function auditText(e){return e ? e.actorName+' · '+(e.at?.toDate ? e.at.toDate().toLocaleString('fr-FR',{timeZone:'Africa/Libreville'}):'date en cours de synchronisation') : 'Non enregistré (ancienne version)';}
function fillAudit(node,record){
 node.replaceChildren();
 const a=auditSummary(adminEvents,record.id);
 if(record.confirmation==='total')node.append(el('p','Validé par : '+auditText(a.validation)));
 if(record.sentAt)node.append(el('p','Dernier envoi officiel par : '+auditText(a.envoi)));
 if(a.last)node.append(el('p','Dernière intervention administrative : '+auditText(a.last)+' · '+({annulation:'annulation',correction:'correction',validation:'validation',envoi:'envoi',verification:'vérifications'}[a.last.action]||a.last.action)));
}
function auditBlock(r){const node=el('div','');node.dataset.auditId=r.id;node.className='demo-note';fillAudit(node,r);return node;}
function refreshAuditLabels(){for(const node of $('reviews').querySelectorAll('[data-audit-id]')){const r=records.find(x=>x.id===node.dataset.auditId);if(r)fillAudit(node,r);}}
function subscriptionSummary(rows){
 const active=rows.filter(r=>!['Brouillon','Annulé'].includes(r.status));
 const projects=new Map();let qty=0,declared=0,confirmed=0;
 for(const r of active){qty+=r.qty;declared+=r.paid;confirmed+=r.payOK?r.paid:0;const p=projects.get(r.branch)||{qty:0,count:0};p.qty+=r.qty;p.count++;projects.set(r.branch,p);}
 return {count:active.length,projects,qty,declared,confirmed};
}
function renderOwnSummary(rows){
 const t=subscriptionSummary(rows),card=el('div','');card.className='demo-note';card.append(el('h3','Récapitulatif de mes souscriptions'));
 const grid=el('div','');grid.className='stat-grid';
 for(const [label,value] of [['Souscriptions actives',t.count],['Projets distincts',t.projects.size],['Actions déclarées',fmt(t.qty)],['Montant souscrit',money(t.qty*100000)],['Montant déclaré payé',money(t.declared)],['Paiements confirmés',money(t.confirmed)],['Reste sur montants confirmés',money(Math.max(0,t.qty*100000-t.confirmed))]]){
  const tile=el('div','');tile.className='stat-tile';tile.append(el('small',label),el('strong',value));grid.append(tile);
 }
 card.append(grid);
 for(const [branch,p] of [...t.projects].sort((a,b)=>a[0].localeCompare(b[0],'fr')))card.append(el('p',branch+' · '+fmt(p.qty)+' action(s) · '+money(p.qty*100000)+' · '+p.count+' déclaration(s)'));
 card.append(el('small','Brouillons et dossiers annulés exclus des totaux. Les paiements déclarés ne valent pas confirmation bancaire.'));
 card.append(btn('+ Déclarer une nouvelle souscription',()=>{if(started&&!confirm('Ouvrir un nouveau formulaire ? Les modifications non enregistrées seront perdues.'))return;newSub();}));
 $('items').append(card);
}
function render(){
 for(const archive of $('reviews').querySelectorAll('[data-cancelled-archive]')){if(archive.open)expandedArchives.add(archive.dataset.cancelledArchive);else expandedArchives.delete(archive.dataset.cancelledArchive);}
 for(const a of $('items').querySelectorAll('details')){if(a._ownRecord){if(a.open)expandedOwn.add(a._ownRecord);else expandedOwn.delete(a._ownRecord);}}
 for(let g of $('reviews').querySelectorAll('details')){if(g._groupKey!==undefined){if(g.open)expandedGroups.add(g._groupKey);else expandedGroups.delete(g._groupKey)}if(g._record){if(g.open)expandedSubs.add(g._record);else expandedSubs.delete(g._record)}}
 $('items').replaceChildren();$('reviews').replaceChildren();$('stats').replaceChildren();
 let active=records.filter(r=>!['Brouillon','Annulé'].includes(r.status));
 let stats=[['Profils enregistrés',new Set([...allProfiles.map(p=>p.id),...records.map(r=>r.uid)]).size],['Actionnaires actifs',new Set(active.map(r=>r.uid)).size],['Dossiers transmis',active.length],['En attente / à corriger',active.filter(r=>!r.sentAt).length],['Documents officiels envoyés',active.filter(r=>r.sentAt).length],['Actions déclarées',fmt(active.reduce((a,r)=>a+r.qty,0))],['Montant souscrit',money(active.reduce((a,r)=>a+r.qty*100000,0))],['Paiements confirmés',money(active.reduce((a,r)=>a+(r.payOK?r.paid:0),0))],['Reste sur montants confirmés',money(active.reduce((a,r)=>a+Math.max(0,r.qty*100000-(r.payOK?r.paid:0)),0))]];
 for(let [label,v] of stats){let tile=el('div','');tile.className='stat-tile';tile.append(el('small',label),el('strong',v));$('stats').append(tile)}
 let own=records.filter(r=>r.uid===activeUid);if(!ADMIN)renderOwnSummary(own);if(!own.length)$('items').append(el('p','Aucune souscription enregistrée.'));
 records.forEach(r=>{if(ADMIN||r.uid!==activeUid)return;let a=accordion(r.branch+' · '+displayDate(r.subscriptionDate)+' · '+r.qty+' actions · '+status(r));a._ownRecord=r.id;a.open=expandedOwn.has(r.id);a.ontoggle=()=>{if(a.isConnected){if(a.open)expandedOwn.add(r.id);else expandedOwn.delete(r.id)}};recap(a,r);if(['Brouillon','À corriger'].includes(r.status)||r.confirmation==='partial')a.append(btn('Modifier / compléter',()=>edit(r)));if(['Brouillon','Transmis','À corriger'].includes(r.status)&&!r.docOK&&!r.payOK)a.append(btn('Annuler ma déclaration',()=>removeRecord(r)));a.append(statusBox(r));if(r.sentAt)a.append(attestCard(r));$('items').append(a)});if(!ADMIN){$('officialDocs').replaceChildren();for(const r of own.filter(r=>r.sentAt)){$('officialDocs').append(el('h3',r.branch),attestCard(r))}$('reviews').replaceChildren();$('stats').replaceChildren();return;}
 const submitted=records.filter(r=>r.status!=='Brouillon');
 const groups=new Map();
 for(const r of submitted){if(!groups.has(r.uid))groups.set(r.uid,{uid:r.uid,profile:r.profile,rows:[]});groups.get(r.uid).rows.push(r);}
 for(const p of allProfiles){if(!groups.has(p.id))groups.set(p.id,{uid:p.id,profile:p,rows:[]});else groups.get(p.id).profile=p;}
 adminControls(groups);
 for(const entry of [...groups.values()].sort(comparePeople)){
 const {uid:groupKey,profile:pr,rows}=entry;
 if(adminFilter&&groupKey!==adminFilter)continue;
 const visible=rowsForTab(rows,adminTab);if(!['all','registered'].includes(adminTab)&&!visible.length)continue;
 if(!Object.values(pr).join(' ').toLowerCase().includes($('search').value.toLowerCase()))continue;
 const rs=adminTab==='registered'?[]:visible.filter(r=>r.status!=='Annulé'),cancelled=adminTab==='registered'?[]:visible.filter(r=>r.status==='Annulé');
 const group=accordion(pr.fullname);group._groupKey=groupKey;group.open=expandedGroups.has(groupKey);group.ontoggle=()=>{if(group.isConnected){if(group.open)expandedGroups.add(groupKey);else expandedGroups.delete(groupKey)}};
 for(const k of ['birth','address','city','country','phone','email'])group.append(el('p',({birth:'Naissance',address:'Adresse',city:'Ville',country:'Pays',phone:'Téléphone',email:'E-mail'})[k]+' : '+pr[k]));
 const totals=subscriptionSummary(rows),info=el('div','');info.className='demo-note';info.append(el('strong',totals.count+' souscription(s) active(s) · '+fmt(totals.qty)+' action(s) · '+money(totals.qty*100000)),el('p','Paiements confirmés : '+money(totals.confirmed)));
 for(const [branch,p] of [...totals.projects].sort((a,b)=>a[0].localeCompare(b[0],'fr')))info.append(el('p',branch+' · '+fmt(p.qty)+' action(s) · '+money(p.qty*100000)));
 group.append(info);
 for(let r of rs){let a=accordion(r.branch+' · '+fmt(r.qty)+' action(s) · '+money(r.qty*100000)+' · '+status(r));a._record=r.id;a.open=expandedSubs.has(r.id);a.ontoggle=()=>{if(a.isConnected){if(a.open)expandedSubs.add(r.id);else expandedSubs.delete(r.id)}};recap(a,r);a.append(paymentDetail(r),statusBox(r),auditBlock(r));
 if(r.status!=='Annulé'){let [docLab,doc]=checkLine('Documents contrôlés et conformes (bulletin signé compris)',r.docOK),[bankLab,bank]=checkLine('Encaissement vérifié auprès de la banque',r.payOK);a.append(el('h3','Contrôle Administration'),docLab,bankLab);
 const draft=adminEdits.get(r.id),stale=!!draft&&draft.version!==r.version;
 if(stale){adminEdits.delete(r.id);const warning=el('p','⚠ Ce dossier a changé. Les anciennes saisies non enregistrées ne sont pas appliquées. Vérifiez la nouvelle version.');warning.style.color='#946200';a.append(warning);}
 if(draft&&!stale){doc.checked=draft.doc;bank.checked=draft.bank;}
 if(!r.proof.length){doc.disabled=true;docLab.style.color='#a12727';docLab.append(el('small',' — bulletin signé manquant'));}
 a.append(el('small','Contrôle de version actif : un enregistrement fondé sur une ancienne version est refusé.'));
 a.append(btn('Enregistrer les vérifications',async()=>{if(doc.checked&&!r.proof.length)return alert('Bulletin signé manquant : confirmez un dossier partiel.');const next = { ...r, docOK:doc.checked, payOK:bank.checked };
 if (r.confirmation==='total' && (!next.docOK || !next.payOK)) {
  Object.assign(next, {status:'Transmis',confirmation:null,sentAt:null,official:[]});
 }
 if(r.confirmation==='partial'){next.docOK=doc.checked&&r.proof.length>0;}
 await commit(next,r)}));
 let reason=document.createElement('textarea');reason.placeholder='Indiquer les pièces manquantes ou les corrections nécessaires';reason.value=draft&&!stale?draft.reason:(r.reason||(missingItems(r).length?suggestedCorrection(r):''));reason.maxLength=2000;
 const remember=()=>adminEdits.set(r.id,{version:r.version,doc:doc.checked,bank:bank.checked,reason:reason.value});
 doc.onchange=bank.onchange=reason.oninput=remember;
 const suggest=btn('Proposer un message de correction',()=>{if(reason.value.trim()&&!confirm('Remplacer le message actuellement saisi ?'))return;reason.value=suggestedCorrection(r);remember();});a.append(suggest,reason,btn('Confirmer un dossier partiel',async()=>{if(!reason.value.trim())return alert('Indiquez les éléments à compléter.');await commit({...r,reason:reason.value.trim(),confirmation:'partial',status:'À corriger',docOK:doc.checked&&r.proof.length>0,payOK:bank.checked,sentAt:null,official:[]},r)}));
 a.append(btn('Confirmer un dossier complet',async()=>{if(r.status==='À corriger')return alert('Attendez la retransmission du dossier corrigé par l’actionnaire.');if(!doc.checked||!bank.checked||!r.proof.length)return alert('Le bulletin signé, la conformité des pièces et l’encaissement vérifié sont nécessaires.');await commit({...r,docOK:true,payOK:true,confirmation:'total',reason:'',status:r.sentAt?r.status:'Validé'},r)}));
 if(r.confirmation==='total'&&r.docOK&&r.payOK){
 a.append(el('h3','Documents officiels SRPGE'));
 const upload=el('div','');upload.append(el('p','Joindre les documents établis et signés par la SRPGE. Aucun document officiel n’est généré par l’outil.'));
 const f=document.createElement('input');f.type='file';f.accept='application/pdf,image/jpeg,image/png,image/webp';f.multiple=true;f.setAttribute('aria-label','Joindre des documents officiels');upload.append(f);
 const send=el('button','Transmettre les documents officiels');send.type='button';send.className='send-attestation';
 send.onclick=async()=>{if(!f.files.length)return alert('Joignez au moins un document officiel.');if(saving)return;send.disabled=true;send.textContent='Transmission en cours…';
 const ok=await commit({...r,official:[...r.official,...f.files],sentAt:new Date().toISOString(),status:'Documents officiels envoyés'},r);
 send.textContent=ok?'✓ Documents transmis':'Transmettre les documents officiels';send.disabled=ok;
 };upload.append(send);
 if(r.sentAt){const done=el('div','✓ Documents transmis le '+new Date(r.sentAt).toLocaleString('fr-FR'));done.className='status-box ok';a.append(done,attestCard(r));upload.classList.add('hide');a.append(btn('Ajouter d’autres documents officiels',()=>upload.classList.toggle('hide')));}
 a.append(upload);
 }
 a.append(btn('Annuler / doublon',()=>removeRecord(r)));}
 group.append(a)}
 if(cancelled.length){
  const archive=accordion('Dossiers annulés ('+cancelled.length+')');archive.dataset.cancelledArchive=groupKey;archive.open=expandedArchives.has(groupKey);
  archive.ontoggle=()=>{if(archive.isConnected){if(archive.open)expandedArchives.add(groupKey);else expandedArchives.delete(groupKey);}};
  archive.append(el('p','Conservés pour la traçabilité, hors dossiers actifs, statistiques et export Excel.'));
  for(const r of cancelled){const a=accordion(r.branch+' · '+fmt(r.qty)+' action(s) · Annulé');recap(a,r);a.append(statusBox(r),auditBlock(r));archive.append(a);}
  group.append(archive);
 }
 $('reviews').append(group);
 }
 if(!$('reviews').children.length)$('reviews').append(el('p',groups.size?'Aucun dossier correspondant dans cette rubrique.':'Aucun profil enregistré.'));

}
// Classeur Office Open XML natif, ZIP sans compression, sans bibliothèque ni connexion externe.
function makeXlsx(sheets){
 const enc=new TextEncoder(), esc=x=>String(x??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c])), xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships', pkg='http://schemas.openxmlformats.org/package/2006/relationships';
 let parts={};parts['[Content_Types].xml']=xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')+'</Types>';
 parts['_rels/.rels']=xml+`<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
 parts['xl/workbook.xml']=xml+`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>`+sheets.map((s,i)=>`<sheet name="${esc(s[0])}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')+'</sheets></workbook>';
 parts['xl/_rels/workbook.xml.rels']=xml+`<Relationships xmlns="${pkg}">`+sheets.map((s,i)=>`<Relationship Id="rId${i+1}" Type="${rel}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')+`<Relationship Id="rId${sheets.length+1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`;
 parts['xl/styles.xml']=xml+`<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF17365B"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEAF1FA"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="3" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
 const col=n=>{let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s};
 sheets.forEach(([name,head,rows],i)=>{let all=[head,...rows],end=col(head.length-1)+all.length;let columns=head.map((h,j)=>`<col min="${j+1}" max="${j+1}" width="${Math.min(55,Math.max(14,...all.map(r=>String(r[j]??'').length+3)))}" customWidth="1"/>`).join('');let data=all.map((r,y)=>`<row r="${y+1}">`+r.map((v,x)=>{let n=typeof v==='number'&&Number.isFinite(v),style=y===0?1:n?(y%2?3:4):(y%2?0:2),ref=col(x)+(y+1);return n?`<c r="${ref}" s="${style}"><v>${v}</v></c>`:`<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`}).join('')+'</row>').join('');parts[`xl/worksheets/sheet${i+1}.xml`]=xml+`<worksheet xmlns="${ns}"><dimension ref="A1:${end}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${columns}</cols><sheetData>${data}</sheetData><autoFilter ref="A1:${end}"/></worksheet>`});
 let crcTable=Array.from({length:256},(_,i)=>{for(let k=0;k<8;k++)i=i&1?0xedb88320^(i>>>1):i>>>1;return i>>>0});const crc=b=>{let c=0xffffffff;for(let x of b)c=crcTable[(c^x)&255]^(c>>>8);return(c^0xffffffff)>>>0};let local=[],central=[],offset=0,cdSize=0;const header=(len,fields)=>{let b=new Uint8Array(len),v=new DataView(b.buffer);for(let [o,n,wide] of fields)wide?v.setUint32(o,n,true):v.setUint16(o,n,true);return b};
 for(let [name,content] of Object.entries(parts)){let n=enc.encode(name),b=enc.encode(content),c=crc(b),l=header(30,[[0,0x04034b50,1],[4,20],[6,0x800],[12,0x21],[14,c,1],[18,b.length,1],[22,b.length,1],[26,n.length]]),d=header(46,[[0,0x02014b50,1],[4,20],[6,20],[8,0x800],[14,0x21],[16,c,1],[20,b.length,1],[24,b.length,1],[28,n.length],[42,offset,1]]);local.push(l,n,b);central.push(d,n);offset+=l.length+n.length+b.length;cdSize+=d.length+n.length}let count=Object.keys(parts).length,tail=header(22,[[0,0x06054b50,1],[8,count],[10,count],[12,cdSize,1],[16,offset,1]]);return new Blob([...local,...central,tail],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function comparePeople(a,b){return a.profile.lastname.localeCompare(b.profile.lastname,'fr')||a.profile.firstname.localeCompare(b.profile.firstname,'fr')||a.uid.localeCompare(b.uid);}
async function exportRegister(){
 if(!ADMIN||!activeUid)return;
 const uid=activeUid;
 try{
  const [profiles,raw,events]=await Promise.all([loadProfiles(),loadRecords(uid),loadAdminEvents()]);
  if(activeUid!==uid)return;
  const rows=raw.map(decodeRecord).filter(r=>!['Brouillon','Annulé'].includes(r.status));
  const peopleByUid=new Map(rows.map(r=>[r.uid,r.profile]));
  for(const p of profiles)peopleByUid.set(p.id,p);
  rows.sort((a,b)=>comparePeople({uid:a.uid,profile:peopleByUid.get(a.uid)},{uid:b.uid,profile:peopleByUid.get(b.uid)})||a.branch.localeCompare(b.branch,'fr')||a.id.localeCompare(b.id));
  const people=[...peopleByUid].map(([uid,profile])=>({uid,profile})).sort(comparePeople);
  const personRows=people.map(({uid,profile:p})=>{const t=subscriptionSummary(rows.filter(r=>r.uid===uid));return [p.lastname,p.firstname,p.address,p.city,p.country,p.phone,p.email,t.count,t.qty,t.qty*100000,t.declared,t.confirmed,t.count===0?'Profil enregistré — aucune souscription active':t.confirmed>0?'Paiement confirmé (total ou partiel)':'En attente de confirmation bancaire'];});
  const subRows=rows.map(r=>{const a=auditSummary(events,r.id);return [r.profile.fullname,r.profile.email,r.branch,displayDate(r.subscriptionDate),displayTimestamp(r.submittedAt),displayTimestamp(r.lastSubmittedAt),r.qty,r.qty*100000,r.paid,r.payOK?r.paid:0,status(r),r.reason||'',r.confirmation||'',r.docOK?'Oui':'Non',r.payOK?'Oui':'Non',r.sentAt?new Date(r.sentAt).toLocaleString('fr-FR'):'',r.confirmation==='total'?(a.validation?.actorName||'Non enregistré'):'',r.sentAt?(a.envoi?.actorName||'Non enregistré'):''];});
  const summary=[...new Set(rows.map(r=>r.branch))].sort((a,b)=>a.localeCompare(b,'fr')).map(b=>{const t=subscriptionSummary(rows.filter(r=>r.branch===b));return [b,t.qty,t.qty*100000,t.declared,t.confirmed];});const totals=subscriptionSummary(rows);summary.push(['TOTAL',totals.qty,totals.qty*100000,totals.declared,totals.confirmed]);
  const blob=makeXlsx([['Actionnaires',['Nom','Prénom','Adresse','Ville','Pays','Téléphone','Email','Souscriptions actives','Actions déclarées','Montant souscrit (FCFA)','Déclaré payé (FCFA)','Confirmé (FCFA)','Situation'],personRows],['Souscriptions',['Actionnaire','Email','Projet','Date de souscription','Première transmission (heure Gabon)','Dernière transmission (heure Gabon)','Actions','Montant souscrit (FCFA)','Déclaré payé (FCFA)','Confirmé (FCFA)','Statut','Motif','Confirmation du dossier','Documents conformes','Paiement vérifié','Documents officiels envoyés le','Validé par','Dernier envoi par'],subRows],['Synthèse',['Projet','Actions déclarées','Montant souscrit (FCFA)','Déclaré payé (FCFA)','Montant confirmé (FCFA)'],summary]]);
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='SRPGE-registre.xlsx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }catch(error){alert('Export impossible : '+error.message);}
}


Object.assign(window, { setLogin, show, openSub, refreshRecords, logout, saveProfile, toggle, calc, addFile, save, transmit, render, exportRegister });
