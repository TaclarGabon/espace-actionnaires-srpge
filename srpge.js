import {
 auth, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, sendEmailVerification, signOut, onAuthStateChanged,
 watchActivity, openActivity, touchActivity, watchAdmin, loadProfile, loadIdentity, saveProfileData, deleteDraft, watchRecords, loadRecords, decodeRecord, saveRecord,
 downloadAttachment, prepareAttachment, FILE_ACCEPT, watchShareMessages, markShareMessageRead, setShareMessageMailbox, loadShareMessages, loadMailDelivery, loadProfiles, loadAdminEvents, watchAdminEvents, watchProfiles
} from './firebase-service.js';


const $=id=>document.getElementById(id);const loginFeedback=(message,info=false)=>{const n=$('loginerror');n.style.color=info?'#245e9e':'';n.textContent=message;n.setAttribute('role','status');};const ADMIN = document.documentElement.dataset.role==='admin';let records=[],editing=null,pending=null,activeUid=null,expandedGroups=new Set(),expandedSubs=new Set(),expandedOwn=new Set(),archiveOpen=false,savedProfile=null;const fmt=n=>Number(n).toLocaleString('fr-FR').replace(/\u202f/g,' ');const money=n=>fmt(n)+' FCFA';const el=(tag,t)=>{let x=document.createElement(tag);x.textContent=t;return x};function btn(t,fn){let b=el('button',t);b.type='button';b.className='alt';b.onclick=fn;return b}function show(id){let was=!$(id).classList.contains('hide');document.querySelectorAll(ADMIN?'.panel':'#content > section.panel').forEach(e=>e.classList.add('hide'));if(!was){if(id==='list'){expandedOwn.clear();$('items').querySelectorAll('details').forEach(d=>d.open=false)}if(id==='dashboard'&&!ADMIN){shareDashExpanded.clear();$('share-dash-items').querySelectorAll('details').forEach(d=>d.open=false)}}$(id).classList.remove('hide');if(!ADMIN){shareNav(id);if(id==='profile')$('share-profile-saved').hidden=true;window.scrollTo(0,0)}} function openSub(){if(!ADMIN&&!requireCompleteProfile())return;if(!$('sub').classList.contains('hide'))show('sub');else if(!started)newSub();else show('sub')} let started=false;function attachmentMime(bytes) {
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
function fileRow(parent,f,remove){let r=el('p',f.name+' ');r.append(btn('Voir',()=>view(f)));if(remove)r.append(btn('Retirer',remove));parent.append(r)}const preparingAttachments=new Set();
function addFile(id){
 const row=el('div',''),input=document.createElement('input'),status=el('p','');
 input.type='file';input.accept=FILE_ACCEPT;input.multiple=true;
 status.setAttribute('role','status');
 input.onchange=async()=>{
  if(!input.files.length)return;
  const uid=activeUid,task={};preparingAttachments.add(task);input.disabled=true;status.textContent='Contrôle et préparation des pièces…';status.style.color='#245e9e';
  try{
   if(files(id).length+input.files.length>10)throw Error('Maximum 10 pièces par catégorie.');
   const selected=[];for(const raw of input.files)selected.push(await prepareAttachment(raw));
   if(!row.isConnected||activeUid!==uid)return;
   if(files(id).length+selected.length>10)throw Error('Maximum 10 pièces par catégorie.');
   for(const file of selected){const holder=el('div','');holder.file=file;fileRow(holder,file,()=>{holder.remove();updateSubGuide();});$(id).append(holder);}
   row.remove();updateSubGuide();
  }catch(e){if(row.isConnected){status.textContent=e.message;status.style.color='#a12727';input.value='';input.disabled=false;}}
  finally{preparingAttachments.delete(task);}
 };
 row.append(input,btn('Annuler',()=>row.remove()),status);$(id).append(row);
}
function files(id){return [...$(id).children].map(x=>x.file).filter(Boolean)}function restore(id,fs){$(id).replaceChildren();for(let f of fs){let h=document.createElement('div');h.file=f;fileRow(h,f,()=>{h.remove();updateSubGuide();});$(id).append(h)}}function toggle(){const type=$('type').value;$('old').classList.toggle('hide',type!=='old');$('new').classList.toggle('hide',type!=='new');if(!ADMIN&&type){const source=$(type==='old'?'manualproof':'proof'),target=$(type==='old'?'proof':'manualproof');for(const row of [...source.children]){if(row.file)target.append(row);else row.remove();}}calc();if(!ADMIN&&editing?.payOK)$('paid').readOnly=true;}function amount(){return Number($('paid').value.replace(/\D/g,''))||0}function calc(){
 const valid=ADMIN||updateShareCap(),m=$('paymode').value,paid=$('paid'),locked=!ADMIN&&!!editing?.payOK;
 paid.readOnly=locked||m!=='other';
 if(!valid){
  if(!locked&&m==='total')paid.value='';
  const empty=$('qty').value===''&&!$('qty').validity.badInput&&shareAvailable()>0;
  $('total').textContent=empty?money(0):'—';
  $('balance').textContent=empty?money(0):'—';
  return;
 }
 const t=Number($('qty').value)*100000;
 if(!locked)paid.value=m==='total'?fmt(t):m==='other'?(paid.value.replace(/\D/g,'')?fmt(amount()):''):'';
 $('total').textContent=money(t);$('balance').textContent=money(Math.max(0,t-amount()));
}

let stopRecords, stopAdmin, stopAudit, stopProfiles, session = 0, saving = false, adminEvents=[], adminName='', allProfiles=[], expandedArchives=new Set(), adminTab='todo', adminFilter='', peopleFilter='',peopleSearch='',adminEdits=new Map();
let registering=false;
function setLoginMode(mode){
 registering=!ADMIN&&mode==='register';
 $('login').querySelector('h2').textContent=ADMIN?'Connexion — Administration':registering?'Créer mon compte actionnaire':'Connexion à mon espace';
 $('loginbutton').textContent=registering?'Créer mon compte':'Me connecter';
 $('loginpass').autocomplete=registering?'new-password':'current-password';
 const c=$('confirm-password');if(c){c.required=registering;c.value='';c.closest('label').style.display=registering?'':'none';}
 $('registerbutton').textContent=registering?'Déjà inscrit ? Me connecter':'Pas encore de compte ? Créer mon compte';
 if($('reset-password'))$('reset-password').style.display=registering?'none':'';
 loginFeedback('');
}
if(!ADMIN){
 const c=document.createElement('input');c.id='confirm-password';c.type='password';c.minLength=6;c.autocomplete='new-password';
 const label=el('label','Confirmer le mot de passe');label.append(c);$('loginpass').closest('label').after(label);
 $('registerbutton').type='button';$('registerbutton').onclick=()=>setLoginMode(registering?'login':'register');
 const forgot=btn('Mot de passe oublié ?',async()=>{
  const email=$('loginemail').value.trim();if(!email||!$('loginemail').checkValidity()){ $('loginerror').textContent='Renseignez votre adresse e-mail.';return;}
  forgot.disabled=true;try{await sendPasswordResetEmail(auth,email,emailReturnSettings());loginFeedback('Si un compte correspond à cette adresse, consultez votre boîte de réception et vos courriers indésirables.',true);}catch(error){loginFeedback(error.code==='auth/user-not-found'?'Si un compte correspond à cette adresse, consultez votre boîte de réception et vos courriers indésirables.':'Impossible de traiter la demande pour le moment. Réessayez.',error.code==='auth/user-not-found');}finally{forgot.disabled=false;}
 });forgot.id='reset-password';$('registerbutton').before(forgot);setLoginMode('login');
}
let consolePage='dossiers',consoleSheet='people',gatewayOpened=false,adminActivity=[],stopActivity,activityTimer,activityDisplayTimer,sessionActivity=null,consultations=new Map(),activityGeneration=0,activityBusy=false;
const activityPages=new Map();
const consolePaths={dashboard:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',folder:'<path d="M3 7V5a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v2M3 7v12h17l2-9H6l-3 9"/>',users:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-3a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v3M16 5a3 3 0 0 1 0 6M18 14a4 4 0 0 1 3 4v2"/>',shield:'<path d="M12 3 3 7v5c0 5 5 8 9 10 4-2 9-5 9-10V7zM8 12l3 3 5-6"/>',sheet:'<path d="M5 3h9l5 5v13H5zM14 3v6h5M8 12h8M8 16h8M12 12v7"/>',inbox:'<path d="M3 4h18l1 11v5H2v-5zM2 14h6l2 3h4l2-3h6"/>',alert:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 17h.01"/>',file:'<path d="M5 3h9l5 5v13H5zM14 3v6h5M8 15l3 3 5-6"/>',check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',x:'<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',all:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h10M7 17h6"/>'};const consoleIcon=k=>'<span class="ico" aria-hidden="true"><svg viewBox="0 0 24 24">'+consolePaths[k]+'</svg></span>';

const consoleStages=[{id:'todo',label:'À traiter',c:'#2165b0',t:'#edf5ff',icon:'inbox'},{id:'partial',label:'Partiels',c:'#ad690b',t:'#fff5e3',icon:'alert'},{id:'final',label:'À finaliser',c:'#7652ac',t:'#f4effc',icon:'file'},{id:'done',label:'Terminés',c:'#16784b',t:'#eaf7ef',icon:'check'},{id:'cancel',label:'Annulés',c:'#b13f47',t:'#fceff0',icon:'x'},{id:'all',label:'Tous',c:'#536a85',t:'#edf2f7',icon:'all'}];const consoleMenus=[['dashboard','Tableau de bord','dashboard'],['dossiers','Dossiers','folder'],['people','Actionnaires','users'],['admins','Administrateurs','shield'],['excel','Export Excel','sheet']];
const ui=(tag,className,text)=>{const n=el(tag,text||'');if(className)n.className=className;return n;};
function consoleIconNode(k){const n=ui('span');n.innerHTML=consoleIcon(k);return n;}
function consoleTitle(title,sub){const h=ui('div','heading'),inner=ui('div');inner.append(ui('div','eyebrow','ESPACE ADMINISTRATION'),el('h1',title),ui('p','muted',sub));h.append(inner,ui('span','badge','SRPGE'));return h;}
function consoleStageKey(r){const k=dossierBucket(r);return k==='finalize'?'final':k==='cancelled'?'cancel':k;}
function consoleGroups(){const groups=new Map();for(const r of records.filter(r=>r.status!=='Brouillon')){if(!groups.has(r.uid))groups.set(r.uid,{uid:r.uid,profile:r.profile,rows:[]});groups.get(r.uid).rows.push(r);}for(const p of allProfiles){if(!groups.has(p.id))groups.set(p.id,{uid:p.id,profile:p,rows:[]});else groups.get(p.id).profile=p;}return groups;}
function consoleGo(page){consolePage=page;$('sidebar').classList.remove('open');render();}
function consoleInit(){
 const forgot=btn('Mot de passe oublié ?',async()=>{
  const email=$('loginemail').value.trim();if(!email||!$('loginemail').checkValidity()){$('loginerror').textContent='Renseignez votre adresse e-mail.';return;}
  forgot.disabled=true;try{await sendPasswordResetEmail(auth,email,emailReturnSettings());loginFeedback('Si un compte correspond à cette adresse, consultez votre boîte de réception et vos courriers indésirables.',true);}catch(e){loginFeedback(e.code==='auth/user-not-found'?'Si un compte correspond à cette adresse, consultez votre boîte de réception et vos courriers indésirables.':'Demande indisponible. Réessayez plus tard.',e.code==='auth/user-not-found');}finally{forgot.disabled=false;}
 });
 forgot.style.cssText='width:100%;margin-top:8px;padding:10px;border:1px solid #cbd5e1;border-radius:8px;color:#245e9e;background:transparent';
 $('loginbutton').after(forgot);
 if(new URLSearchParams(location.search).get('retour')==='connexion')gatewayOpened=true;
 $('access-admin').onclick=()=>{gatewayOpened=true;setLogin();$('loginemail').focus();};
 $('back-admin').onclick=()=>{gatewayOpened=false;$('loginform').reset();loginFeedback('');setLogin();};
 $('preview-show').onclick=()=>{const p=$('loginpass');p.type=p.type==='password'?'text':'password';$('preview-show').textContent=p.type==='password'?'Afficher':'Masquer';};
 window.toggleMenu=v=>$('sidebar').classList.toggle('open',v);
}

const sharePaths={home:'<path d="M3 10 12 3l9 7v11h-7v-7h-4v7H3z"/>',user:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',clipboard:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 10h6M9 14h6M9 18h4"/>',layers:'<path d="m12 3 10 6-10 6L2 9zM2 14l10 6 10-6M2 18l10 5 10-5"/>',chart:'<path d="M4 20v-6M10 20V9M16 20V4M22 20H2"/>',file:'<path d="M5 2h10l4 4v16H5zM15 2v5h4M8 12h8M8 16h8"/>',logout:'<path d="M10 3H4v18h6M10 12h12m-5-5 5 5-5 5"/>',menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',money:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v5c0 4 16 4 16 0V5M4 10v5c0 4 16 4 16 0v-5M4 15v4c0 4 16 4 16 0v-4"/>',check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>'};const shareIcon=k=>'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'+sharePaths[k]+'</svg>';
let sharePage='dashboard',shareDashExpanded=new Set();
function shareToggleMenu(open){if(ADMIN)return;$('sidebar').classList.toggle('open',open);$('overlay').classList.toggle('open',open);}
function shareNav(id){if(ADMIN)return;sharePage=id;const actual=id==='summary'?'sub':id;for(const b of $('nav').querySelectorAll('button[data-page]')){const active=b.dataset.page===actual;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
 const labels={dashboard:'Tableau de bord',profile:'Compléter mon dossier',sub:'Déclarer une souscription',summary:'Vérification avant transmission',list:'Mes souscriptions',docs:'Documents officiels',account:'Profil'};
 $('crumb').textContent='Espace Actionnaire / '+(labels[id]||'Tableau de bord');shareToggleMenu(false);
}
function initShare(){for(const b of $('nav').querySelectorAll('[data-ico]')){const icon=el('span','');icon.innerHTML=shareIcon(b.dataset.ico);b.prepend(icon);}for(const n of document.querySelectorAll('[data-icon]'))n.innerHTML=shareIcon(n.dataset.icon);window.toggleMenu=shareToggleMenu;}
function shareIdentity(){if(ADMIN)return;const name=savedProfile?.fullname||auth.currentUser?.email||'Actionnaire';$('who').textContent=name;$('initials').textContent=name.split(/[ .@]+/).filter(Boolean).slice(0,2).map(x=>x[0].toUpperCase()).join('')||'—';const account=$('share-account');account.replaceChildren();const info=el('div','');info.className='who';const avatar=el('div',$('initials').textContent);avatar.className='avatar';const body=el('div','');body.append(el('b',name),el('small',auth.currentUser?.email||''));info.append(avatar,body);account.append(info);renderShareAlerts(records);}
const journeyColors={gray:'#536a85',orange:'#9a5a08',blue:'#2165b0',green:'#16784b',red:'#a12727'};
function dossierFinal(r){return r.status==='Documents officiels envoyés'&&!!r.sentAt&&r.confirmation==='total'&&r.docOK&&r.payOK&&r.official.length>0&&missingItems(r).length===0;}
function dossierPaid(r){return r.payOK&&r.qty>0&&r.paid===r.qty*100000;}
function personState(profile,rows){
 const active=rows.filter(r=>!['Brouillon','Annulé'].includes(r.status));
 if(profile.registrationComplete!==true||profile.identityIssuer!=='GA'||!validExpiry(expiryDate(profile.identityExpiresAt)))return {key:'incomplete',label:'Profil / pièce gabonaise à compléter ou confirmer',color:'orange'};
 if(!active.length)return {key:'registered',label:'Inscription complète — sans souscription active',color:'gray'};
 if(active.every(r=>dossierFinal(r)&&dossierPaid(r)))return {key:'current',label:'À jour — toutes les souscriptions finalisées et payées',color:'green'};
 if(active.some(r=>r.status==='À corriger'||missingItems(r).length>0))return {key:'processing',label:'Complément ou régularisation requis',color:'orange'};
 if(active.every(dossierFinal))return {key:'processing',label:'Dossiers finalisés — solde à régulariser',color:'orange'};
 return {key:'processing',label:'Souscriptions en cours de traitement',color:'blue'};
}
function dossierNext(r){
 if(r.status==='Annulé')return {color:'gray',owner:'Archivé — aucune action sur ce dossier annulé.',admin:'Aucun traitement actif.'};
 if(r.status==='Brouillon')return {color:'orange',owner:'Compléter puis transmettre votre brouillon.',admin:'Dossier non transmis.'};
 const issues=missingItems(r),balance=Math.max(0,r.qty*100000-(r.payOK?r.paid:0));
 if(r.status==='À corriger')return {color:'orange',owner:'Suivre le message de correction, modifier puis retransmettre le même dossier.',admin:'Attendre la retransmission de l’actionnaire.'};
 if(issues.length)return {color:'orange',owner:canEditOwn(r)?'Compléter les éléments manquants : '+issues.join(' ; ')+'. Puis retransmettre.':'Contacter l’administration pour la régularisation : '+issues.join(' ; ')+'.',admin:'Demander les compléments nécessaires à l’actionnaire : '+issues.join(' ; ')+'.'};
 if(dossierFinal(r))return dossierPaid(r)?{color:'green',owner:'Aucune action requise de l’actionnaire.',admin:'Aucune action requise de l’administration.'}:{color:'orange',owner:'Dossier finalisé ; solde à régulariser : '+money(balance)+'. Contacter l’administration pour les versements complémentaires.',admin:'Suivre le solde restant à régulariser.'};
 if(r.confirmation==='total'&&r.docOK&&r.payOK)return {color:'blue',owner:'Aucune correction demandée. Attendre le document officiel de l’administration.'+(balance?' Solde restant : '+money(balance)+'.':''),admin:'Joindre et transmettre le document officiel établi par la SRPGE.'};
 return {color:'blue',owner:'Dossier transmis. Aucune correction demandée pour le moment.',admin:!r.docOK?'Contrôler les documents, puis confirmer leur conformité.':!r.payOK?'Vérifier l’encaissement auprès de la banque.'+(!r.payment.length?' Aucun justificatif disponible : retrouver le versement dans les relevés.':''):'Confirmer le dossier complet.'};
}
function nextBox(r,admin=false){
 const step=dossierNext(r),n=el('div','');n.className='demo-note';n.style.borderLeft='4px solid '+journeyColors[step.color];n.style.padding='10px 12px';
 const title=el('strong',step.color==='green'?'✓ Dossier finalisé et à jour':'Prochaine action');title.style.color=journeyColors[step.color];n.append(title,el('p','Actionnaire : '+step.owner));if(admin)n.append(el('p','Administration : '+step.admin));return n;
}
function personAccent(node,profile,rows){const p=personState(profile,rows);node.style.borderLeft='5px solid '+journeyColors[p.color];return p;}
function quotaWarning(rows){
 const qty=subscriptionSummary(rows).qty;
 return qty>40?'Hors plafond historique : '+qty+' actions (+ '+(qty-40)+') — à vérifier':'';
}
function quotaWarningNode(rows){
 const msg=quotaWarning(rows);const n=el('small',msg);n.hidden=!msg;
 n.style.cssText='display:'+ (msg?'block':'none')+';color:#a12727;font-weight:650;margin-top:5px;';
 return n;
}
function personStatusLabel(p){const n=el('strong',p.label);n.style.color=journeyColors[p.color];n.style.fontSize='0.88em';return n;}
function normalizeSearch(v){return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();}


let shareMessages=[],stopShareMessages,shareMessageError=false,shareMailbox='inbox';
function renderShareAlerts(rows){
 if(ADMIN)return;
 const uid=activeUid;
 const alerts=uid?shareMessages.filter(m=>m.actor==='administration').sort((a,b)=>(b.at?.toMillis?.()||0)-(a.at?.toMillis?.()||0)||b.version-a.version):[];
 const history=uid?shareMessages.slice().sort((a,b)=>(b.at?.toMillis?.()||0)-(a.at?.toMillis?.()||0)||b.version-a.version):[];
 const boxOf=n=>['archive','trash'].includes(n.mailbox)?n.mailbox:'inbox';
 const unread=alerts.filter(n=>!n.readAt&&boxOf(n)==='inbox').length;
 const nav=$('nav').querySelector('button[data-page="account"]');
 if(nav){nav.querySelector('[data-alert-count]')?.remove();if(unread){const count=el('span',String(unread));count.dataset.alertCount='1';count.style.cssText='background:#b54708;color:white;border-radius:20px;padding:2px 8px;font-size:12px;margin-left:auto';nav.append(count);}nav.setAttribute('aria-label','Profil'+(unread?' — '+unread+' notification(s) non lue(s)':''));}
 const jump=async n=>{
  if(auth.currentUser?.uid!==uid||activeUid!==uid)return;
  const r=records.find(r=>r.id===n.dossierId&&r.uid===uid);
  if(r?.sentAt&&n.status==='Documents officiels envoyés'){show('docs');const item=[...$('officialDocs').children].find(x=>x.dataset.alertDossier===r.id);item?.scrollIntoView({block:'start'});}
  else{show('list');const item=[...$('items').querySelectorAll('details')].find(x=>x._ownRecord===n.dossierId);if(item){if(item.parentElement?.tagName==='DETAILS')item.parentElement.open=true;item.open=true;item.scrollIntoView({block:'start'});}}
  if(n.actor==='administration'&&!n.readAt){try{await markShareMessageRead(uid,n.id);}catch(e){if(activeUid===uid)alert('Lecture non synchronisée. Vous pourrez réessayer.');}}
 };
 const root=$('share-account');
 if(root){
  root.querySelector('[data-alert-panel]')?.remove();
  root.querySelector('[data-email-verification]')?.remove();
  if(auth.currentUser?.uid===uid&&auth.currentUser?.emailVerified){
   const verified=el('p','✓ Adresse e-mail vérifiée');verified.dataset.emailVerification='1';verified.style.color='#176b44';root.append(verified);
  }
  const panel=el('section','');panel.dataset.alertPanel='1';panel.className='demo-note';panel.style.marginTop='16px';
  panel.append(el('h3','Notifications et historique'+(unread?' ('+unread+' non lue(s))':'')));
  const tabs=el('div','');tabs.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin:12px 0';
  for(const [key,label] of [['inbox','Réception'],['archive','Archives'],['trash','Corbeille']]){
   const b=btn(label+' ('+history.filter(n=>boxOf(n)===key).length+')',()=>{shareMailbox=key;renderShareAlerts(records);});
   b.setAttribute('aria-pressed',String(shareMailbox===key));
   if(shareMailbox===key)b.style.cssText='background:#245e9e;color:white';
   tabs.append(b);
  }
  panel.append(tabs);
  const visible=history.filter(n=>boxOf(n)===shareMailbox);
  if(shareMessageError)panel.append(el('p','Historique indisponible. Actualisez la page.'));
  else if(!visible.length)panel.append(el('p',shareMailbox==='inbox'?'Votre boîte de réception est vide.':shareMailbox==='archive'?'Aucun message archivé.':'La corbeille est vide.'));
  const change=async(n,box)=>{if(activeUid!==uid||auth.currentUser?.uid!==uid)return;try{await setShareMessageMailbox(uid,n.id,box);}catch(e){if(activeUid===uid)alert(e.message||'Rangement impossible. Réessayez.');}};
  for(const n of visible){
   const fresh=n.actor==='administration'&&!n.readAt;
   const item=el('article','');item.style.cssText='margin:10px 0;border:1px solid '+(fresh?'#a9c8ef':'#d5e0e9')+';border-radius:8px;padding:12px;background:'+(fresh?'#e6f0ff':'#fff')+';color:#24364b';
   const title=n.actor==='actionnaire'?(n.status==='Annulé'?'Déclaration annulée':'Déclaration transmise'):n.status==='À corriger'?'Correction demandée':n.status==='Annulé'?'Dossier annulé':n.status==='Documents officiels envoyés'?'Documents officiels disponibles':n.status==='Validé'?'Dossier validé':n.payOK?'Paiement confirmé':'Vérification administrative';
   const heading=el(fresh?'strong':'span',title+' — '+n.branch);heading.style.cssText=fresh?'color:#174a83;font-weight:700':'font-weight:400';
   const state=el('small',fresh?' · Non lu':n.actor==='administration'?' · Lu ✓':' · Envoyé');state.style.color=fresh?'#245e9e':'#586779';
   item.append(heading,state,el('small',' · '+displayTimestamp(n.at)),el('p',n.reason||'Statut enregistré : '+n.status));
   const actions=el('div','');actions.style.cssText='display:flex;flex-wrap:wrap;gap:8px';
   actions.append(btn(n.status==='Documents officiels envoyés'?'Consulter les documents':'Voir la souscription',()=>void jump(n)));
   if(fresh){actions.append(btn('Marquer comme lu',async()=>{if(activeUid!==uid)return;try{await markShareMessageRead(uid,n.id);}catch(e){if(activeUid===uid)alert('Lecture non synchronisée. Réessayez.');}}));}
   else{
    if(shareMailbox==='inbox')actions.append(btn('Archiver',()=>void change(n,'archive')));
    else actions.append(btn('Restaurer dans la réception',()=>void change(n,'inbox')));
    if(shareMailbox!=='trash')actions.append(btn('Supprimer',()=>{if(confirm('Déplacer ce message dans la corbeille ? Le dossier et le journal administratif restent conservés.'))void change(n,'trash');}));
   }
   item.append(actions);panel.append(item);
  }
  root.append(panel);
 }
 document.querySelector('[data-alert-link]')?.remove();const dash=$('registration-progress');if(dash&&unread){const b=btn('🔔 '+unread+' notification(s) de la SRPGE',()=>show('account'));b.dataset.alertLink='1';b.style.cssText='background:#245e9e;color:white;border-radius:8px;padding:10px;margin-top:8px';dash.before(b);}
}
function shareAvailable(ignoreId=editing?.id){
 return Math.max(0,40-records.filter(r=>r.uid===activeUid&&r.id!==ignoreId&&!['Brouillon','Annulé'].includes(r.status)).reduce((sum,r)=>sum+Number(r.qty||0),0));
}
function shareQuantityError(value,available,badInput=false){
 if(available===0)return 'Plafond atteint : aucune action SRPGE disponible.';
 if(badInput)return 'Saisissez un nombre entier de 1 à '+available+'.';
 if(value==='')return '';
 const n=Number(value);
 if(!Number.isSafeInteger(n)||n<1)return 'Saisissez un nombre entier de 1 à '+available+'.';
 if(n>available)return 'Plafond dépassé : vous ne pouvez souscrire que '+available+' action(s) SRPGE au maximum.';
 return '';
}
function updateShareCap(){
 if(ADMIN)return true;
 const available=shareAvailable(),qty=$('qty'),hint=$('share-cap-hint');
 const error=shareQuantityError(qty.value,available,qty.validity.badInput);
 const valid=!error&&qty.value!==''&&validShareQuantity({qty:Number(qty.value)});
 qty.max=String(available);
 qty.setCustomValidity(error);
 qty.setAttribute('aria-invalid',error?'true':'false');
 qty.style.borderColor=error?'#a12727':'';
 qty.style.backgroundColor=error?'#fff2f2':'';
 if(hint){
  hint.textContent=error||'Actions SRPGE disponibles, tous projets confondus : '+available+' / 40.';
  hint.style.color=error?'#a12727':'#245e9e';
  hint.style.fontWeight=error?'600':'';
 }
 $('save-draft').disabled=!valid;
 const verify=$('subform').querySelector('button:not([type])');
 if(verify)verify.disabled=!valid;
 return valid;
}
function validShareQuantity(r){return Number.isSafeInteger(r.qty)&&r.qty>=1&&r.qty<=40&&r.qty<=shareAvailable();}

function updateShareJourney(){
 if(ADMIN)return;const node=$('share-journey');if(!node)return;node.replaceChildren();
 const own=records.filter(r=>r.uid===activeUid),p=personState({registrationComplete:registrationComplete(),identityIssuer:savedProfile?.identityIssuer,identityExpiresAt:savedProfile?.identityExpiresAt},own);
 const title=personStatusLabel(p);node.append(title);
 const active=own.filter(r=>!['Brouillon','Annulé'].includes(r.status));node.append(el('p',active.length+' souscription(s) active(s) · '+active.filter(dossierFinal).length+' finalisée(s).'));
}
function actionHint(message){const n=el('p','➜ '+message);n.style.cssText='padding:10px 12px;border-left:4px solid #2165b0;background:#edf5ff;color:#194b82;border-radius:6px;margin:10px 0;font-weight:600;';n.setAttribute('role','status');return n;}
function updateSubGuide(){
 if(ADMIN||!started)return;document.getElementById('sub-guide')?.remove();
 const type=$('type').value,date=$('subscriptionDate'),target=!type?$('type'):!$('branch').value?$('branch'):!validDate(date.value)?date:!Number.isSafeInteger(Number($('qty').value))||Number($('qty').value)<=0||Number($('qty').value)>shareAvailable()?$('qty'):!$('paymode').value?$('paymode'):!paymentChoiceValid({entered:$('paid').value,paid:amount(),qty:Number($('qty').value),paymode:$('paymode').value})?$('paid'):type==='new'&&!files('payment').length?$('payment'):editing?.status==='À corriger'&&!files(type==='old'?'proof':'manualproof').length?$(type==='old'?'proof':'manualproof'):$('subform').querySelector('button:not([type])');
 if(!target)return;
 const msg=target===date?'Indiquez la date initiale de votre souscription.':target.id==='type'?'Choisissez le type de souscription.':target.id==='branch'?'Choisissez le projet concerné.':target.id==='qty'?'Plafond global : '+shareAvailable()+' action(s) encore disponible(s), tous projets confondus.':target.id==='paymode'?'Choisissez votre situation de paiement.':target.id==='paid'?'Renseignez le montant déclaré payé.':target.id==='payment'?'Joignez le justificatif de paiement.':target.id==='proof'||target.id==='manualproof'?'Joignez le bulletin signé demandé.':'Vérifiez votre dossier, puis transmettez-le.';
 // The live field hint already announces a quota error; avoid a duplicate.
 if(shareQuantityError($('qty').value,shareAvailable(),$('qty').validity.badInput))return;
 const hint=actionHint(msg);hint.id='sub-guide';(target.closest('label')||target).before(hint);
}
function sharePill(r){if(r.status==='Annulé')return ['Annulé','red'];if(r.status==='Brouillon')return ['Brouillon','gray'];if(r.sentAt)return missingItems(r).length?['À régulariser','orange']:!dossierPaid(r)?['Finalisée — solde restant','orange']:['Finalisée','green'];if(r.status==='À corriger'||r.confirmation==='partial')return ['À compléter','orange'];if(r.confirmation==='total')return missingItems(r).length?['À régulariser','orange']:['Attente document officiel','blue'];return ['En cours','blue'];}
function canEditOwn(r){return !!r&& (r.status==='Brouillon'||r.status==='À corriger'||(r.status==='Transmis'&&!r.docOK&&!r.payOK&&r.confirmation===null&&!r.sentAt));}
function sameVerifiedPayment(before,after){
 if(!before?.payOK)return true;
 const scalar=['type','branch','qty','paid','paymode'];
 if(!scalar.every(k=>before[k]===after[k]))return false;
 const key=f=>f?.id&&f?.name?f.id+'\u0000'+f.name:'';
 const a=before.payment.map(key).sort(),b=after.payment.map(key).sort();
 return a.length===b.length&&b.every((v,i)=>v&&v===a[i]);
}
function updateEditNotice(){
 if(ADMIN)return;
 const existing=editing&&editing.status!=='Brouillon';
 $('save-draft').hidden=!!existing;
 $('edit-notice').hidden=!existing;
 $('edit-notice').textContent=existing?'Modification du même dossier : les pièces déjà jointes sont conservées. Vérifiez puis retransmettez les changements.'+(editing.payOK?' Le paiement déjà confirmé reste inchangé. Pour le rectifier, contactez l’administration.':''):'';
 for(const id of ['type','branch','qty','paymode'])$(id).disabled=!!(existing&&editing.payOK);
}
function shareRecord(r,expanded,editable){const d=accordion('');d.className='sub';const top=d.querySelector('summary'),sm=el('div',''),pill=el('span',sharePill(r)[0]),amt=el('span',fmt(r.qty)+' action(s) · '+money(r.qty*100000));sm.className='submain';sm.append(el('b',r.branch||'Projet non renseigné'),el('small','Souscription du '+displayDate(r.subscriptionDate)));pill.className='pill '+sharePill(r)[1];amt.className='amount';top.append(sm,pill,amt);d.open=expanded.has(r.id);d.ontoggle=()=>{if(d.isConnected){if(d.open)expanded.add(r.id);else expanded.delete(r.id);}};
 const detail=el('div','');detail.className='detail';const grid=el('div','');grid.className='detailgrid';const confirmed=r.payOK?r.paid:0,total=r.qty*100000;
 for(const [label,value] of [['Date de souscription',displayDate(r.subscriptionDate)],['Montant déclaré payé',money(r.paid)],['Paiement confirmé',money(confirmed)],['Reste sur montants confirmés',money(Math.max(0,total-confirmed))]]){const cell=el('div','');cell.append(el('span',label),el('strong',value));grid.append(cell);}detail.append(grid);
 if(total>0&&r.status!=='Annulé'){const ratio=Math.max(0,Math.min(100,100*confirmed/total));const progress=el('div',''),fill=el('i','');progress.className='progress';fill.style.width=ratio+'%';if(ratio===100)fill.style.background='#249653';progress.append(fill);const note=el('p',Math.round(ratio)+' % du montant souscrit confirmé par l’administration.');note.className='note';detail.append(progress,note);}
 if(r.reason){const note=el('p','Message Administration : '+r.reason);note.className='notice';detail.append(note);}
 detail.append(nextBox(r));
 if(editable){const body=el('div','');body.className='record-body';recap(body,r);if(canEditOwn(r))body.append(btn('Modifier / compléter mon dossier',()=>edit(r)));if(r.status==='Brouillon')body.append(btn('Supprimer ce brouillon',()=>removeDraft(r)));
 else if(['Transmis','À corriger'].includes(r.status)&&!r.docOK&&!r.payOK)body.append(btn('Annuler ma déclaration',()=>removeRecord(r)));
 else if(!canEditOwn(r)&&!['Annulé','Brouillon'].includes(r.status))body.append(el('small','Pour rectifier ou annuler un dossier déjà contrôlé, contactez l’administration.'));body.append(statusBox(r));if(r.sentAt)body.append(attestCard(r));detail.append(body);}
 d.append(detail);return d;}
function compareSubscriptionDate(a,b){
 const date=r=>typeof r.subscriptionDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.subscriptionDate)?r.subscriptionDate:'';
 const first=date(a),second=date(b);
 if(first!==second)return second.localeCompare(first);
 const time=r=>r.submittedAt?.toMillis?.()??0;
 return time(b)-time(a)||String(a.id??'').localeCompare(String(b.id??''));
}
function renderShareDashboard(rows){if(ADMIN)return;shareIdentity();registrationProgress();updateShareJourney();const root=$('share-dash-items');for(const d of root.querySelectorAll('details')){if(d._dashRecord){if(d.open)shareDashExpanded.add(d._dashRecord);else shareDashExpanded.delete(d._dashRecord);}}
 const t=subscriptionSummary(rows),metrics=$('share-metrics');metrics.replaceChildren();for(const [label,value,k] of [['Souscriptions actives',t.count,'layers'],['Actions',fmt(t.qty),'user'],['Montant souscrit',money(t.qty*100000),'money'],['Paiements confirmés',money(t.confirmed),'check']]){const card=el('div',''),pic=el('div',''),body=el('div','');card.className='metric';pic.className='pic';pic.innerHTML=shareIcon(k);body.append(el('small',label),el('strong',String(value)));card.append(pic,body);metrics.append(card);}
 root.replaceChildren();for(const r of rows.filter(r=>!['Brouillon','Annulé'].includes(r.status))){const d=shareRecord(r,shareDashExpanded,false);d._dashRecord=r.id;root.append(d);}if(!root.children.length){const empty=el('div','Aucune souscription active.');empty.className='panel empty';root.append(empty);}
}

function setLogin() {
 if(ADMIN){document.body.classList.add('admin-entry');$('admin-gateway').hidden=false;$('admin-welcome').hidden=gatewayOpened;$('login').hidden=!gatewayOpened;return;}
 $('landing').classList.add('hide');
 $('login').classList.remove('hide');
 document.body.classList.remove('gemini-home');
 // Administration uses the approved gateway.
 window.scrollTo(0, 0);
}

let stopEmailVerification=()=>{};
function clearSession() {
 closeRegisterPreview();
 stopShareMessages?.();stopShareMessages=undefined;shareMessages=[];shareMessageError=false;shareMailbox='inbox';
 identityTask++;identityPreparing=false;identityPrepared=null;preparingAttachments.clear();if(!ADMIN)$('identity-file').disabled=false;
 if(!ADMIN){document.querySelector('[data-alert-link]')?.remove();$('nav').querySelector('[data-alert-count]')?.remove();$('nav').querySelector('button[data-page="account"]')?.setAttribute('aria-label','Profil');}
 stopEmailVerification();
 document.getElementById('verify-email-panel')?.remove();$('loginform').style.removeProperty('display');
 stopRecords?.();
 stopAdmin?.(); stopAudit?.(); stopProfiles?.();
 stopRecords = stopAdmin = stopAudit = stopProfiles = undefined;
 allProfiles=[]; expandedArchives.clear(); adminTab='all';adminFilter='';peopleFilter='';peopleSearch='';adminEdits.clear();if(ADMIN){stopActivity?.();clearInterval(activityTimer);clearInterval(activityDisplayTimer);activityGeneration++;activityBusy=false;sessionActivity=null;consultations.clear();activityPages.clear();adminActivity=[];$('direction').append($('reviews'));$('console-content').replaceChildren();$('admin-identity').textContent='';$('admin-avatar').textContent='—';consolePage='dossiers';}
 adminEvents=[]; adminName=''; document.getElementById('connected-admin')?.remove();
 activeUid = null;
 records = [];
 expandedGroups.clear(); expandedSubs.clear(); expandedOwn.clear(); archiveOpen=false; savedProfile=null;
 editing = pending = null;
 started = false;
 if(!ADMIN){document.getElementById('sub-guide')?.remove();updateEditNotice();}
 $('app').classList.add('hide');
 document.querySelectorAll(ADMIN?'.panel':'#content > section.panel').forEach(panel => panel.classList.add('hide'));if(!ADMIN){shareDashExpanded.clear();$('share-dash-items').replaceChildren();$('share-metrics').replaceChildren();$('share-account').replaceChildren();$('who').textContent='Actionnaire';$('initials').textContent='—';$('share-profile-saved').hidden=true;shareNav('dashboard');}
 for (const id of ['items','reviews','stats','officialDocs','checks','proof','manualproof','payment']) {
  $(id).replaceChildren();
 }
 for (const key of profileFields) $(key).value = '';
 savedIdentity=null;if(!ADMIN){$('identity-type').value='';$('identity-number').value='';$('identity-expiry').value='';$('identity-gabon').checked=false;$('identity-file').value='';updateIdentityLabel();identityCopyStatus();}
 $('subform').reset();
 $('welcome').textContent = '';
 refreshProfileBadge();
}

let savedIdentity=null,identityPrepared=null,identityTask=0,identityPreparing=false;
function identityLabel(type){return type==='passport'?'Numéro de passeport':type==='cni'?'Numéro de la carte nationale d’identité':'Numéro de la pièce d’identité';}
function expiryDate(value){return value?.toDate?value.toDate().toISOString().slice(0,10):typeof value==='string'?value:'';}
function validExpiry(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return false;const dt=new Date(value+'T00:00:00Z');return !Number.isNaN(dt.getTime())&&dt.toISOString().slice(0,10)===value;}
function validIdentity(value){return !!value&&value.issuer==='GA'&&['passport','cni'].includes(value.type)&&typeof value.number==='string'&&value.number.length>=1&&value.number.length<=64&&value.number.trim()===value.number&&!/[\x00-\x1f\x7f]/.test(value.number)&&validExpiry(expiryDate(value.expiry))&&(value.file instanceof File||/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value.fileId||''));}
function identityFromForm(){const type=$('identity-type').value,number=$('identity-number').value.trim(),expiry=$('identity-expiry').value,raw=$('identity-file').files[0]||null,file=identityPrepared?.raw===raw?identityPrepared.file:null;const same=savedIdentity?.type===type&&savedIdentity?.number===number&&expiryDate(savedIdentity?.expiry)===expiry;return {type,number,expiry,issuer:$('identity-gabon').checked?'GA':'',file,fileId:same?savedIdentity?.fileId||'':''};}
function sameSavedIdentity(){const current=identityFromForm();return !!savedIdentity&&!current.file&&current.issuer===savedIdentity.issuer&&current.type===savedIdentity.type&&current.number===savedIdentity.number&&current.expiry===expiryDate(savedIdentity.expiry)&&current.fileId===savedIdentity.fileId;}
function updateIdentityLabel(){if(ADMIN)return;const type=$('identity-type').value;$('identity-number-label').textContent=identityLabel(type);$('identity-number').disabled=!type;$('identity-number').required=!!type;}
function identityCopyStatus(){if(ADMIN)return;const node=$('identity-copy-status'),current=identityFromForm();node.replaceChildren();if(current.file){node.append(el('p','Nouvelle copie sélectionnée — enregistrez votre dossier.'));return;}if(current.fileId){node.append(el('p','Copie enregistrée'),btn('Voir ma pièce d’identité',()=>view({uid:activeUid,category:'identity',id:current.fileId,name:'piece-identite'})));}else node.append(el('p','Joignez la copie correspondant aux informations renseignées.'));}
if(!ADMIN){
 const input=$('identity-file');input.accept=FILE_ACCEPT;
 const feedback=el('p','');feedback.setAttribute('role','status');input.after(feedback);
 $('identity-type').addEventListener('change',()=>{identityTask++;identityPreparing=false;identityPrepared=null;input.disabled=false;feedback.textContent='';$('identity-number').value='';$('identity-expiry').value='';$('identity-gabon').checked=false;input.value='';updateIdentityLabel();refreshProfileBadge();});
 $('identity-gabon').addEventListener('change',refreshProfileBadge);
 for(const id of ['identity-number','identity-expiry'])$(id).addEventListener(id==='identity-number'?'input':'change',refreshProfileBadge);
 input.addEventListener('change',async()=>{
  const token=++identityTask,raw=input.files[0],uid=activeUid;identityPrepared=null;identityPreparing=!!raw;input.disabled=!!raw;feedback.textContent=raw?'Contrôle de la copie…':'';
  feedback.style.color='#245e9e';refreshProfileBadge();
  if(!raw)return;
  try{const file=await prepareAttachment(raw);if(token!==identityTask||activeUid!==uid)return;identityPrepared={raw,file};feedback.textContent='✓ Copie prête : '+file.name;feedback.style.color='#176b44';}
  catch(e){if(token===identityTask&&activeUid===uid){input.value='';feedback.textContent=e.message;feedback.style.color='#a12727';}}
  finally{if(token===identityTask){identityPreparing=false;input.disabled=false;refreshProfileBadge();}}
 });
}
const profileFields = ['firstname','lastname','birth','address','city','country','phone','email','fullname'];
const profileNav = !ADMIN ? document.querySelector('#app nav button[data-page="profile"]') : null;
function registrationComplete(){return !!savedProfile&&savedProfile.registrationComplete===true&&savedProfile.identityIssuer==='GA'&&validProfile(savedProfile)&&validIdentity(savedIdentity)&&validExpiry(expiryDate(savedProfile.identityExpiresAt));}
function requireCompleteProfile(){
 if(ADMIN)return true;
 const same=registrationComplete()&&profileFields.filter(k=>k!=='fullname').every(k=>$(k).value.trim()===savedProfile[k])&&sameSavedIdentity();
 if(same)return true;
 show('profile');alert('Veuillez compléter et enregistrer votre dossier personnel avant de déclarer ou modifier une souscription.');return false;
}
function registrationStats(groups,profiles){
 const states={incomplete:0,registered:0,processing:0,current:0};
 for(const g of groups.values())states[personState(g.profile,g.rows).key]++;
 return {...states,total:groups.size,complete:states.registered+states.processing+states.current};
}
function registrationSituation(profile,rows){return personState(profile,rows).label;}
function registrationProgress(){
 if(ADMIN)return;
 const node=$('registration-progress');node.replaceChildren();
 const ok=registrationComplete();
 node.append(el('h2',ok?'Inscription complète':'Inscription à compléter'),el('p',ok?'Votre dossier personnel est enregistré. La confirmation des souscriptions relève de l’administration.':'Votre compte est créé. Complétez et enregistrez votre dossier personnel pour pouvoir déclarer une souscription.'));
 if(!ok)node.append(btn('Compléter mon dossier',()=>show('profile')));
 $('registration-profile-note').textContent=ok?'✓ Inscription enregistrée.':'Inscription non terminée : enregistrez toutes les informations obligatoires.';
}
function refreshProfileBadge(){
 if(!profileNav)return;
 identityCopyStatus();const complete=registrationComplete() && profileFields.filter(k=>k!=='fullname').every(k=>$(k).value.trim()===savedProfile[k]) && sameSavedIdentity();
 profileNav.classList.toggle('profile-complete',complete);profileNav.title=complete?'Dossier personnel complet':'Dossier personnel à compléter';profileNav.setAttribute('aria-label',complete?'Compléter mon dossier — complet':'Compléter mon dossier');registrationProgress();
}
for(const key of profileFields.filter(k=>k!=='fullname'))$(key).addEventListener('input',refreshProfileBadge);
$('birth').max = new Date().toISOString().slice(0, 10);

async function sessionError(message) {
 clearSession();
 setLogin();
 loginFeedback(message);
 await signOut(auth).catch(() => {});
}

function showRecords(raw) {
 records = raw.map(decodeRecord);
 render();
}

// La vérification est toujours effectuée par Firebase, jamais par un état local.
function emailReturnSettings(){
 const url=new URL(ADMIN?'/administration.html':'/',location.origin);
 url.searchParams.set('retour','connexion');
 if(['localhost','127.0.0.1'].includes(location.hostname))return undefined;
 return {url:url.href,handleCodeInApp:false};
}
function showEmailVerification(user){
 stopEmailVerification();
 if(ADMIN){gatewayOpened=true;setLogin();}
 const form=$('loginform');form.style.display='none';
 document.getElementById('verify-email-panel')?.remove();
 const panel=el('div','');panel.id='verify-email-panel';panel.className='demo-note';
 const heading=el('h3','Vérification de votre adresse e-mail');
 const message=el('p','Envoyez un lien à votre adresse, puis ouvrez le message reçu (y compris les courriers indésirables).');
 message.setAttribute('role','status');message.setAttribute('aria-live','polite');
 const address=el('p',user.email||'');
 const controls=el('div','');controls.style.cssText='display:grid;gap:10px;margin-top:12px';
 let disposed=false,busy=false,sending=false,verified=false,redirectTimer,interval,nextCheck=0,cooldown=0;
 const cooldownKey='srpge-email-resend:'+user.uid;
 try{cooldown=Number(sessionStorage.getItem(cooldownKey))||0;}catch(_){}
 const active=()=>!disposed&&auth.currentUser?.uid===user.uid&&panel.isConnected;
 const paint=()=>{
  const seconds=Math.max(0,Math.ceil((cooldown-Date.now())/1000));
  resend.disabled=verified||sending||seconds>0;
  resend.textContent=verified?'Lien confirmé':sending?'Envoi en cours…':seconds?'Renvoyer le lien ('+seconds+' s)':cooldown?'Renvoyer le lien':'Envoyer le lien de vérification';
  resend.style.opacity=resend.disabled?'0.55':'1';
  check.disabled=!verified;check.style.opacity=verified?'1':'0.5';
 };
 const enter=()=>{if(active()&&verified)location.reload();};
 const check=btn('J’ai confirmé mon adresse',enter);
 const resend=btn('Envoyer le lien de vérification',async()=>{
  if(!active()||sending||verified||Date.now()<cooldown)return;
  sending=true;paint();
  try{
   await sendEmailVerification(user,emailReturnSettings());
   if(!active())return;
   cooldown=Date.now()+60000;try{sessionStorage.setItem(cooldownKey,String(cooldown));}catch(_){}
   message.textContent='Lien envoyé. Ouvrez votre boîte de réception ou les courriers indésirables, puis cliquez sur le lien. La confirmation sera détectée automatiquement.';
  }catch(e){if(active())message.textContent=e.code==='auth/too-many-requests'?'Trop de tentatives. Réessayez plus tard.':'Envoi impossible. Vérifiez votre connexion et réessayez.';}
  finally{sending=false;if(active())paint();}
 });
 const logout=btn('Se déconnecter',async()=>{try{await signOut(auth);location.reload();}catch(e){if(active())message.textContent='Déconnexion impossible. Réessayez.';}});
 for(const button of [resend,check,logout])button.style.cssText='width:100%;padding:12px;border-radius:8px;font:inherit;cursor:pointer';
 resend.style.background='#245e9e';resend.style.color='white';resend.style.border='0';
 check.style.background='#e8eef5';check.style.color='#17365e';check.style.border='1px solid #cbd5e1';
 logout.style.background='transparent';logout.style.color='#245e9e';logout.style.border='1px solid #cbd5e1';
 controls.append(resend,check,logout);panel.append(heading,address,message,controls);form.after(panel);paint();
 if(cooldown>Date.now())message.textContent='Lien récemment envoyé. Consultez votre messagerie. La confirmation sera détectée automatiquement.';
 async function refresh(){
  if(!active()||busy||verified||document.hidden||Date.now()<nextCheck)return;
  busy=true;nextCheck=Date.now()+5000;
  try{
   await user.reload();
   if(!active()||!user.emailVerified)return;
   await user.getIdToken(true);
   if(!active())return;
   verified=true;message.textContent='Adresse e-mail vérifiée. Ouverture de votre espace…';paint();
   redirectTimer=setTimeout(enter,900);
  }catch(e){if(active()&&e.code==='auth/user-disabled')message.textContent='Compte indisponible. Contactez la SRPGE.';}
  finally{busy=false;}
 }
 const onFocus=()=>{void refresh();};
 const onVisibility=()=>{if(!document.hidden)void refresh();};
 window.addEventListener('focus',onFocus);document.addEventListener('visibilitychange',onVisibility);
 interval=setInterval(()=>{if(active()){paint();void refresh();}},1000);
 stopEmailVerification=()=>{disposed=true;clearInterval(interval);clearTimeout(redirectTimer);window.removeEventListener('focus',onFocus);document.removeEventListener('visibilitychange',onVisibility);};
 void refresh();
}
onAuthStateChanged(auth, async user => {
 const current = ++session;
 clearSession();
 if (!user) return;
 setLogin();
 loginFeedback('');
 if(!user.emailVerified){showEmailVerification(user);return;}
 const activate = () => {
  if (session !== current || activeUid === user.uid) return;
  activeUid = user.uid;
  if(ADMIN){$('admin-gateway').hidden=true;document.body.classList.remove('admin-entry');}else $('login').classList.add('hide');
  $('app').classList.remove('hide');
  if (ADMIN) {enterDirection(); startActivity(user.uid); stopProfiles=watchProfiles(profiles=>{if(session===current){allProfiles=profiles;render();}},error=>{if(session===current){allProfiles=[];render();alert('Registre des profils indisponible : '+error.message);}}); stopAudit=watchAdminEvents(events=>{if(session===current){adminEvents=events;refreshAuditLabels();}}, error=>{if(session===current){adminEvents=[];refreshAuditLabels();alert('Journal administratif indisponible : '+error.message);}});}
  else {
   show(registrationComplete()?'dashboard':'profile');
   render();
   stopShareMessages=watchShareMessages(user.uid,items=>{if(session===current&&activeUid===user.uid){shareMessages=items;shareMessageError=false;renderShareAlerts(records);}},()=>{if(session===current&&activeUid===user.uid){shareMessageError=true;renderShareAlerts(records);}});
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
  const [saved,identity] = await Promise.all([loadProfile(user.uid),loadIdentity(user.uid)]);
  if (session !== current) return;
  for (const key of profileFields) $(key).value = saved?.[key] || '';
  $('email').value = user.email;
  savedProfile=saved||null;savedIdentity=identity;$('identity-gabon').checked=identity?.issuer==='GA';$('identity-type').value=identity?.type||'';$('identity-number').value=identity?.number||'';$('identity-expiry').value=expiryDate(identity?.expiry);$('identity-file').value='';updateIdentityLabel();refreshProfileBadge();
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
 loginFeedback('');
 try {
  const authenticate = register ? createUserWithEmailAndPassword : signInWithEmailAndPassword;
  await authenticate(auth, email, password);
  $('loginpass').value = '';if($('confirm-password'))$('confirm-password').value='';
 } catch (error) {
  $('loginerror').style.color='';$('loginerror').textContent = register
   ? (error.code==='auth/weak-password'?'Choisissez un mot de passe plus robuste.':error.code==='auth/network-request-failed'?'Connexion réseau indisponible. Réessayez.':'Impossible de créer votre compte. Si vous avez déjà un compte SRPGE, utilisez « Déjà inscrit ? Me connecter » ou « Mot de passe oublié ».')
   : (['auth/invalid-credential','auth/wrong-password','auth/user-not-found'].includes(error.code)?'Adresse e-mail ou mot de passe incorrect.':error.code==='auth/too-many-requests'?'Trop de tentatives. Réessayez plus tard.':'Connexion impossible. Vérifiez vos identifiants et réessayez.');
 } finally {
  buttons.forEach(button => button.disabled = false);
 }
};

async function saveProfile() {
 if(identityPreparing)return alert('Attendez la fin du contrôle de la copie.');
 const data = profile(),identity=identityFromForm();
 if (!validProfile(data)) return alert('Complétez toutes les coordonnées.');
 if(!validIdentity(identity))return alert('Confirmez que la pièce est gabonaise, renseignez son type, son numéro, sa date d’expiration et joignez sa copie lisible. Une pièce expirée est acceptée.');
 if (!activeUid || saving) return;
 const uid = activeUid;
 saving = true;
 try {
  const saved=await saveProfileData(uid, data, identity);
  if (activeUid === uid) {savedProfile={...data,registrationComplete:true,identityExpiresAt:saved.expiry,identityIssuer:'GA'};savedIdentity=saved;$('identity-file').value='';refreshProfileBadge(); shareIdentity();updateShareJourney();renderShareAlerts(records); $('share-profile-saved').hidden=false;}
 } catch (error) {
  alert('Enregistrement impossible : ' + error.message);
 } finally {
  saving = false;
 }
}

async function logout() {
 if (!confirm('Se déconnecter ? Les modifications non enregistrées seront perdues.')) return;
 try {
  if(ADMIN)await finishActivity();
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
  if(!ADMIN && activeUid===uid)refreshProfileBadge();
  return true;
 } catch (error) {
  alert('Enregistrement impossible : ' + error.message);
  return false;
 } finally {
  saving = false;
 }
}

if (ADMIN) {consoleInit();setLogin();}else {initShare();if(new URLSearchParams(location.search).get('retour')==='connexion')setLogin();}

function newSub(){if(!ADMIN&&!requireCompleteProfile())return;started=true;editing=null;pending=null;$('subform').reset();['proof','payment','manualproof'].forEach(id=>$(id).replaceChildren());updateEditNotice();toggle();if($('sub').classList.contains('hide'))show('sub');updateSubGuide()}function profile(){$('fullname').value=$('firstname').value.trim()+' '+$('lastname').value.trim();$('welcome').textContent='Bienvenue, '+$('fullname').value;return Object.fromEntries(['fullname','firstname','lastname','birth','address','city','country','phone','email'].map(k=>[k,$(k).value.trim()]))}
function validProfile(p){return profileFields.every(k=>p[k] && p[k].length<=(k==='address'?500:255)) && p.birth<=$('birth').max}
function collect(){return {subscriptionDate:$('subscriptionDate').value,type:$('type').value,branch:$('branch').value,qty:Number($('qty').value),paid:amount(),paymode:$('paymode').value,entered:$('paid').value,proof:files($('type').value==='old'?'proof':'manualproof'),payment:files('payment'),profile:profile(),status:'Brouillon',docOK:false,payOK:false,reason:'',confirmation:null,sentAt:null,official:[]}}function conditions(r){return [['Coordonnées de l’actionnaire', ['firstname','lastname','birth','address','city','country','phone','email'].every(k=>r.profile[k].trim())&&r.profile.birth<=new Date().toISOString().slice(0,10)&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.profile.email),r.profile.fullname],['Type de souscription',['old','new'].includes(r.type),r.type==='old'?'Souscription existante':r.type==='new'?'Nouvelle souscription':'Non renseigné'],['Projet',r.branch,r.branch],['Date de souscription',validDate(r.subscriptionDate),displayDate(r.subscriptionDate)],['Nombre d’actions',Number.isSafeInteger(r.qty)&&r.qty<=40&&r.qty>0,fmt(r.qty)],['Situation du paiement (obligatoire)',paymentChoiceValid(r),r.paymode==='total'?'Totalité déclarée payée':r.paymode==='other'?'Paiement partiel / autre montant déclaré':'Choix non renseigné'],['Montant déclaré payé',paymentChoiceValid(r),money(r.paid)],['Fiche de souscription (facultative)',true,r.proof],[r.type==='old'?'Justificatifs de paiement (si disponibles)':'Justificatifs de paiement (obligatoires)',r.type==='old'||r.payment.length>0,r.payment]]}function paymentChoiceValid(r){return r.entered!==''&&Number.isSafeInteger(r.paid)&&r.paid>0&&r.paid<=r.qty*100000&&(r.paymode==='other'||(r.paymode==='total'&&r.paid===r.qty*100000));}
$('qty').max='40';$('qty').min='1';$('qty').step='1';if(!ADMIN){const hint=el('small','Maximum : 40 actions SRPGE cumulées par actionnaire, tous projets confondus.');hint.id='share-cap-hint';hint.setAttribute('aria-live','polite');$('qty').setAttribute('aria-describedby',hint.id);$('qty').closest('label').after(hint);$('branch').addEventListener('change',calc);}
if(!ADMIN)$('type').closest('label').after(el('small','Souscription existante : déclarer un engagement déjà effectué. Nouvelle souscription : enregistrer un nouvel engagement.'));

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
function recap(parent,r){for(let [label,ok,value] of conditions(r)){let optional=label.includes('(facultative)');let a=el('article','');const missing=optional&&!value.length;const bankMissing=label.includes('(si disponibles)')&&!value.length,bankPending=bankMissing&&!r.payOK;const heading=el('strong',(bankPending?'○ ':missing?'✗ ':ok?'✓ ':'✗ ')+(optional?'Bulletin de souscription (obligatoire pour validation)':label));heading.style.color=bankPending?'#9a5a08':missing||!ok?'#a12727':'#176b44';a.append(heading);if(Array.isArray(value)){if(!value.length)a.append(el('p',optional?'Non fourni — transmission initiale possible ; obligatoire pour validation définitive.':bankMissing?(r.payOK?'Justificatif ancien indisponible — encaissement confirmé par l’administration.':'Justificatif non disponible — rapprochement bancaire à effectuer par l’administration.'):'Aucun justificatif fourni — pièce obligatoire'));value.forEach(f=>fileRow(a,f))}else a.append(el('p',value||'Non renseigné'));parent.append(a)}if(r.status!=='Brouillon'&&(r.submittedAt?.toDate||r.lastSubmittedAt?.toDate)){const history=el('details','');history.append(el('summary','Historique de transmission (heure du Gabon)'));if(r.submittedAt?.toDate)history.append(el('p','Première transmission : '+displayTimestamp(r.submittedAt)));if(r.lastSubmittedAt?.toDate&&(!r.submittedAt?.toDate||r.lastSubmittedAt.toMillis()!==r.submittedAt.toMillis()))history.append(el('p','Dernière transmission : '+displayTimestamp(r.lastSubmittedAt)));parent.append(history);}parent.append(el('p','Actions couvertes par le montant déclaré : '+Math.floor(r.paid/100000)+' / '+r.qty+' · Reste : '+money(Math.max(0,r.qty*100000-r.paid))))}function save(send){if(preparingAttachments.size)return alert('Attendez la fin du contrôle des pièces sélectionnées.');if(!requireCompleteProfile())return;let r=collect();if(!validShareQuantity(r)){alert('Plafond cumulé : il vous reste '+shareAvailable()+' action(s) SRPGE, tous projets confondus (maximum 40).');$('qty').focus();return;}if(!['old','new'].includes(r.type)){alert('Choisissez le type de souscription : existante ou nouvelle.');$('type').focus();return;}if(editing&&!canEditOwn(editing))return alert('Ce dossier est déjà contrôlé. Contactez l’administration.');if(editing?.payOK&&!sameVerifiedPayment(editing,r))return alert('Le paiement a déjà été confirmé. Ne modifiez ni le montant, ni les justificatifs de paiement, ni le projet ou le nombre d’actions. Contactez l’administration si nécessaire.');if(!send&&editing&&editing.status!=='Brouillon')return alert('Vérifiez puis retransmettez les modifications de ce dossier.');if(send){pending=r;const modify=$('summary').querySelector(':scope > button.alt');modify.textContent='Modifier';modify.onclick=()=>show('sub');$('send').textContent='Transmettre à l’administration';$('send').style.background='';$('checks').replaceChildren();recap($('checks'),r);$('send').disabled=!conditions(r).every(x=>x[1]);$('checks').append(el('p',$('send').disabled?'Dossier incomplet : corrigez les éléments manquants.':(!r.payment.length&&r.type==='old'?'Dossier prêt à transmettre — justificatif ancien à retrouver avec l’administration.':r.proof.length?'Dossier prêt à transmettre.':'Dossier prêt à transmettre — bulletin à compléter.')));show('summary')}else{store(r)}}async function store(record) {
 if (saving || !requireCompleteProfile()) return;
 if(!validShareQuantity(record)){alert('Plafond cumulé : il vous reste '+shareAvailable()+' action(s) SRPGE, tous projets confondus.');return false;}
 if (!validProfile(record.profile)) return alert('Complétez vos coordonnées avant d’enregistrer.');
 if (!['old','new'].includes(record.type)) return alert('Choisissez le type de souscription.');
 if(editing&&!canEditOwn(editing))return alert('Ce dossier ne peut plus être modifié directement.');
 if(editing&&editing.status!=='Brouillon'&&record.status!=='Transmis')return alert('Vérifiez puis retransmettez ce dossier.');
 if(editing?.payOK){if(!sameVerifiedPayment(editing,record))return alert('Paiement déjà confirmé : contactez l’administration pour le rectifier.');record.payOK=true;record.entered=editing.entered;}
 const wasUpdate=!!editing&&editing.status!=='Brouillon';
 if (await commit(record, editing)) {
  editing = pending = null;
  started = false;
  document.getElementById('sub-guide')?.remove();$('subform').reset();updateEditNotice();
  ['proof','payment','manualproof'].forEach(id=>$(id).replaceChildren());
  toggle();
  if(record.status==='Transmis'){
   $('checks').replaceChildren();
   const success=el('div',wasUpdate?'✓ Dossier modifié et retransmis à l’administration avec succès.':'✓ Dossier transmis à l’administration avec succès.');
   success.className='status-box ok';success.setAttribute('role','status');
   $('checks').append(success,el('p',record.branch+' · '+fmt(record.qty)+' action(s) · '+money(record.qty*100000)));
   $('send').textContent='✓ Dossier transmis';$('send').style.background='#176b44';$('send').disabled=true;
   const close=$('summary').querySelector(':scope > button.alt');close.textContent='Consulter mes souscriptions';close.onclick=()=>{show('list');void refreshRecords();};
   $('checks').append(btn('+ Déclarer une autre souscription',()=>newSub()));
  }else if ($('list').classList.contains('hide')) show('list');
  return true;
 }
 return false;
}
async function transmit() {
 if (saving || preparingAttachments.size || !pending || !conditions(pending).every(x=>x[1])) return;
 if(!validShareQuantity(pending))return alert('Votre solde global d’actions a changé. Vérifiez le nombre d’actions.');
 $('send').disabled=true;$('send').textContent='Transmission en cours…';
 const ok=await store({ ...pending, status: 'Transmis' });
 if(!ok){$('send').disabled=false;$('send').textContent='Transmettre à l’administration';}
}
$('subform').noValidate=true;
if(!ADMIN){$('subform').addEventListener('input',updateSubGuide);$('subform').addEventListener('change',updateSubGuide);}
$('subform').onsubmit=event=>{event.preventDefault();save(true)};
function edit(record) {
 if(!ADMIN&&!requireCompleteProfile())return;
 if(ADMIN||saving||record.uid!==activeUid||!canEditOwn(record))return alert('Ce dossier est déjà contrôlé ou ne peut pas être modifié.');
 if(started&&editing?.id!==record.id&&!confirm('Ouvrir ce dossier ? Les modifications non enregistrées du formulaire actuel seront perdues.'))return;
 if (!$('sub').classList.contains('hide')) $('sub').classList.add('hide');
 newSub();
 editing = record;
 for (const key of ['type','branch','qty','paymode','paid','subscriptionDate']) $(key).value = record[key]||'';
 restore(record.type==='old'?'proof':'manualproof',record.proof);
 restore('payment',record.payment);
 updateEditNotice();toggle();updateSubGuide();
}
async function removeDraft(record){
 if(ADMIN||saving||!activeUid||record.status!=='Brouillon')return;
 if(!confirm('Supprimer ce brouillon non transmis ? Cette opération ne peut pas être annulée. Vous pourrez créer une nouvelle souscription.'))return;
 const uid=activeUid;saving=true;
 try{await deleteDraft(uid,record);if(activeUid!==uid)return;records=records.filter(r=>r.id!==record.id);expandedOwn.delete(record.id);
  if(editing?.id===record.id){editing=pending=null;started=false;document.getElementById('sub-guide')?.remove();$('subform').reset();updateEditNotice();['proof','payment','manualproof'].forEach(id=>$(id).replaceChildren());toggle();show('list');}
  render();
 }catch(error){alert('Suppression impossible : '+error.message);}finally{saving=false;}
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
function enterDirection(){if(!ADMIN)return;expandedGroups.clear();expandedSubs.clear();$('reviews').replaceChildren();$('direction').classList.remove('hide');$('search').value='';adminTab='all';consolePage='dossiers';render();window.scrollTo(0,0)}
function status(r){if(['Annulé','Brouillon'].includes(r.status))return r.status;if(r.sentAt)return missingItems(r).length?'Dossier ancien — régularisation nécessaire':'Dossier confirmé — document officiel disponible';if(r.confirmation==='total')return missingItems(r).length?'Dossier ancien — régularisation nécessaire':'Dossier complet — contrôles confirmés';if(r.confirmation==='partial')return 'Dossier partiel — à compléter';if(r.status==='À corriger')return r.status;if(r.docOK&&r.payOK)return 'Contrôles enregistrés — confirmation à transmettre';if(r.payOK)return 'Paiement confirmé — documents à vérifier';return 'Transmis à l’administration — en attente de validation'}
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
function statusBox(r){let box=el('div','');box.className='status-box '+(dossierFinal(r)&&dossierPaid(r)?'ok':r.status==='À corriger'||r.status==='Annulé'||(r.status!=='Brouillon'&&missingItems(r).length)?'bad':'pending');box.append(el('strong','Statut du dossier : '+status(r)));if(!['Brouillon','Annulé'].includes(r.status)){box.append(el('p',(r.docOK?'✓':'○')+' Documents '+(r.docOK?'conformes':'à vérifier')),el('p',(r.payOK?'✓':'○')+' Encaissement bancaire '+(r.payOK?'confirmé':'à vérifier')),el('p','Bulletin signé : '+(r.proof.length?(r.docOK?'contrôlé et conforme':'joint — à contrôler'):'non fourni')),el('p','Confirmation administrative : '+(r.confirmation==='total'?'dossier complet':r.confirmation==='partial'?'dossier partiel':'en attente')))}if(r.reason)box.append(el('p','Message Administration : '+r.reason));if(!['Annulé','Brouillon'].includes(r.status)){const issues=missingItems(r);const p=el('p',issues.length?'Éléments manquants ou à corriger : '+issues.join(' ; '):(r.docOK?'Éléments renseignés — documents contrôlés et conformes.':'Éléments renseignés — conformité des pièces à contrôler.'));p.style.color=issues.length?'#a12727':'#176b44';box.append(p);}return box}
function attestCard(r){let a=el('div','');a.className='attestation-document';a.append(el('h3','Documents officiels transmis par la SRPGE'),el('p','Documents établis par l’administration pour cette souscription (attestation de souscription ou de paiement, selon le cas). Consultez le contenu du document reçu.'));for(let f of r.official||[])fileRow(a,f);return a}
function checkLine(label,checked){let lab=el('label',label);lab.className='check-line';let input=document.createElement('input');input.type='checkbox';input.checked=checked;lab.prepend(input);return [lab,input]}
const adminTabs=[['todo','À traiter'],['partial','Partiels'],['finalize','À finaliser'],['done','Terminés'],['registered','Inscrits'],['cancelled','Annulés'],['all','Tous']];
function dossierBucket(r){
 if(r.status==='Annulé')return 'cancelled';
 if(r.status==='Brouillon')return 'draft';
 if(r.status==='Documents officiels envoyés'&&r.sentAt)return missingItems(r).length?'todo':'done';
 if(r.status==='Validé'||r.confirmation==='total')return missingItems(r).length?'todo':'finalize';
 if(r.status==='À corriger'||r.confirmation==='partial')return 'partial';
 return 'todo';
}
function rowsForTab(rows,tab){return rows.filter(r=>tab==='all'?r.status!=='Brouillon':dossierBucket(r)===tab);}
function adminControls(groups){
 if(adminFilter&&!groups.has(adminFilter))adminFilter='';const scope=records.filter(r=>r.status!=='Brouillon'&&(!adminFilter||r.uid===adminFilter));
 const root=$('console-content');$('direction').append($('reviews'));root.replaceChildren();
 $('nav').replaceChildren();for(const [id,label,ic] of consoleMenus){const button=ui('button',consolePage===id?'active':'');button.append(consoleIconNode(ic),document.createTextNode(label));button.onclick=()=>consoleGo(id);button.setAttribute('aria-current',consolePage===id?'page':'false');$('nav').append(button);}
 $('crumb').textContent=consoleMenus.find(x=>x[0]===consolePage)[1];$('direction').classList.toggle('hide',consolePage!=='dossiers');
 if(consolePage==='dashboard'){root.append(consoleTitle('Tableau de bord','Vue générale de l’activité SRPGE. Les comptes simplement créés ne sont pas inclus ; la confirmation est administrative, non une reconnaissance juridique.'));const t=subscriptionSummary(records),ins=registrationStats(groups,allProfiles);
 const metricSection=(title,items)=>{const metrics=ui('div','metrics');root.append(el('h2',title));for(const [label,value,color] of items){const m=ui('div','metric');if(color)m.style.borderLeft='4px solid '+journeyColors[color];m.append(el('small',label),el('strong',value));metrics.append(m);}root.append(metrics);};
 metricSection('Personnes — '+ins.total+' profils / dossiers connus',[['Profils à compléter',ins.incomplete,'orange'],['Inscrits sans souscription',ins.registered,'gray'],['Souscripteurs en cours / à régulariser',ins.processing,'blue'],['Souscripteurs à jour',ins.current,'green']]);
 root.append(ui('p','muted','Une personne est comptée une seule fois dans ces quatre catégories. Les comptes simplement créés ne sont pas inclus.'));
 metricSection('Dossiers et montants',[['Dossiers actifs',t.count],['Actions déclarées',fmt(t.qty)],['Montant souscrit',money(t.qty*100000)],['Paiements confirmés',money(t.confirmed)],['Reste sur montants confirmés',money(t.qty*100000-t.confirmed)]]);const columns=ui('div','financial'),left=ui('section','panel'),right=ui('section','panel');left.append(el('h2','Traitement des dossiers'));for(const st of consoleStages.filter(x=>x.id!=='all')){const row=ui('div','rowline'),button=ui('button','actionlink',st.label+' ›');button.style.color=st.c;button.onclick=()=>{adminFilter='';adminTab=st.id==='final'?'finalize':st.id==='cancel'?'cancelled':st.id;consoleGo('dossiers');};row.append(button,el('b',String(records.filter(r=>consoleStageKey(r)===st.id).length)));left.append(row);}right.append(el('h2','Souscriptions par projet'));for(const [name,v] of t.projects){const row=ui('div','rowline');row.append(el('span',name),el('b',money(v.qty*100000)));const bar=ui('div','bar'),fill=el('i','');fill.style.width=(t.qty?100*v.qty/t.qty:0)+'%';bar.append(fill);right.append(row,bar);}columns.append(left,right);root.append(columns);return;}
 if(consolePage==='people'){
 root.append(consoleTitle('Actionnaires','Répertoire des profils et dossiers enregistrés. La création d’un compte seule n’est pas une inscription.'));
 const panel=ui('section','panel'),head=ui('div','panelhead'),count=ui('span','muted');head.append(el('h2','Profils enregistrés'),count);panel.append(head);
 const filter=ui('div','filterbar'),control=ui('div','control'),label=el('label','Sélectionner un actionnaire'),select=el('select','');select.id='people-person';label.htmlFor=select.id;
 const all=el('option','Tous les actionnaires');all.value='';select.append(all);
 const sorted=[...groups.values()].sort(comparePeople);
 for(const entry of sorted){const option=el('option',entry.profile.fullname);option.value=entry.uid;select.append(option);}
 if(peopleFilter&&!groups.has(peopleFilter))peopleFilter='';select.value=peopleFilter;control.append(label,select);
 const searchControl=ui('div','control'),searchLabel=el('label','Rechercher un actionnaire'),search=el('input','');search.id='people-search';search.type='search';search.placeholder='Prénom ou nom';search.value=peopleSearch;searchLabel.htmlFor=search.id;searchControl.append(searchLabel,search);filter.append(control,searchControl);panel.append(filter);
 const list=ui('div','list');
 const draw=()=>{list.replaceChildren();let n=0;const query=normalizeSearch(peopleSearch);
 for(const entry of sorted){if(peopleFilter&&entry.uid!==peopleFilter)continue;if(query&&!normalizeSearch(entry.profile.fullname+' '+entry.profile.lastname+' '+entry.profile.firstname).includes(query))continue;n++;
 const c=ui('div','admincard'),name=entry.profile.fullname,t=subscriptionSummary(entry.rows),body=ui('div','stretch'),p=personAccent(c,entry.profile,entry.rows);
 body.append(el('b',name),personStatusLabel(p),quotaWarningNode(entry.rows),ui('p','muted',t.count+' souscription(s) active(s) · '+t.qty+' action(s)'));
 const button=ui('button','button secondary','Voir les dossiers ›');button.onclick=()=>{adminFilter=entry.uid;adminTab='all';consoleGo('dossiers');};c.append(ui('div','avatar',name.split(' ').slice(0,2).map(x=>x[0]||'').join('').toUpperCase()),body,button);list.append(c);}
 count.textContent=n+' profil(s) affiché(s) sur '+groups.size;if(!n)list.append(ui('p','muted','Aucun résultat.'));};
 select.onchange=()=>{peopleFilter=select.value;peopleSearch='';search.value='';draw();};search.oninput=()=>{peopleSearch=search.value;peopleFilter='';select.value='';draw();};draw();panel.append(list);root.append(panel);return;}
 if(consolePage==='admins'){renderActivityPage(root,groups);return;}
 if(consolePage==='excel'){root.append(consoleTitle('Export Excel','Aperçu des trois feuilles du registre SRPGE.'));const panel=ui('section','panel'),head=ui('div','panelhead'),preview=ui('button','button','Prévisualiser / imprimer le registre');preview.onclick=()=>void exportRegister();head.append(el('h2','Registre des souscriptions'),preview);panel.append(head);const tabs=ui('div','sheetbuttons');for(const [id,label] of [['people','Actionnaires'],['subs','Souscriptions'],['sum','Synthèse']]){const b=ui('button',consoleSheet===id?'active':'',label);b.onclick=()=>{consoleSheet=id;render();};tabs.append(b);}panel.append(tabs);let headers,rows;const active=records.filter(r=>!['Brouillon','Annulé'].includes(r.status));if(consoleSheet==='people'){headers=['Actionnaire','Dossiers actifs','Actions','Souscrit','Paiement confirmé par l’administration','Situation','Contrôle du plafond'];rows=[...groups.values()].sort(comparePeople).map(g=>{const t=subscriptionSummary(g.rows);return [g.profile.fullname,t.count,t.qty,money(t.qty*100000),money(t.confirmed),t.count?registrationSituation(g.profile,g.rows):'Inscrit sans souscription active · '+registrationSituation(g.profile,g.rows),quotaWarning(g.rows)];});}else if(consoleSheet==='subs'){headers=['Actionnaire','Projet','Date de souscription','Actions','Statut','Déclaré payé','Paiement confirmé par l’administration'];rows=active.slice().sort((a,b)=>comparePeople(a,b)).map(r=>[r.profile.fullname,r.branch,displayDate(r.subscriptionDate),r.qty,status(r),money(r.paid),money(r.payOK?r.paid:0)]);}else{headers=['Projet','Actions','Montant souscrit','Paiement confirmé par l’administration'];rows=[...new Set(active.map(r=>r.branch))].map(name=>{const t=subscriptionSummary(active.filter(r=>r.branch===name));return [name,t.qty,money(t.qty*100000),money(t.confirmed)];});}panel.append(consoleTable(headers,rows),ui('p','note','Ouvrez la prévisualisation complète pour consulter les trois feuilles, imprimer la feuille choisie ou télécharger le fichier Excel.'));root.append(panel);return;}
 root.append(consoleTitle('Gestion des dossiers','Suivi des souscriptions par état de traitement.'));
 const cards=ui('div','cards');const selectedKey=adminTab==='finalize'?'final':adminTab==='cancelled'?'cancel':adminTab;
 for(const st of consoleStages){const button=ui('button','stage'+(selectedKey===st.id?' selected':''));button.style.setProperty('--c',st.c);button.style.setProperty('--tint',st.t);button.setAttribute('aria-pressed',String(selectedKey===st.id));const label=ui('span','stlabel');label.append(consoleIconNode(st.icon),document.createTextNode(st.label));button.append(label,ui('span','num',String(scope.filter(r=>st.id==='all'||consoleStageKey(r)===st.id).length)),ui('span','unit','Dossiers'));button.onclick=()=>{adminTab=st.id==='final'?'finalize':st.id==='cancel'?'cancelled':st.id;expandedGroups.clear();expandedSubs.clear();expandedArchives.clear();$('reviews').replaceChildren();render();};cards.append(button);}root.append(cards);
 const filter=ui('div','filterbar'),left=ui('div'),control=ui('div','control'),label=el('label','Sélectionner un actionnaire'),select=el('select','');select.id='person';label.htmlFor=select.id;const all=el('option','Tous les actionnaires');all.value='';select.append(all);for(const g of [...groups.values()].sort(comparePeople)){const o=el('option',g.profile.fullname);o.value=g.uid;select.append(o);}select.value=adminFilter;select.onchange=()=>{adminFilter=select.value;adminTab='all';expandedGroups.clear();expandedSubs.clear();expandedArchives.clear();$('reviews').replaceChildren();render();};left.append(el('b',adminFilter?'Dossiers de '+groups.get(adminFilter)?.profile.fullname:'Situation générale'),ui('p','muted',adminFilter?'Les compteurs affichent uniquement les dossiers de cet actionnaire.':'Les compteurs affichent les dossiers de tous les actionnaires.'));control.append(label,select);filter.append(left,control);root.append(filter);
 const panel=ui('section','panel'),head=ui('div','panelhead'),visible=rowsForTab(scope,adminTab);head.append(el('h2',consoleStages.find(x=>x.id===selectedKey)?.label==='Tous'?'Tous les dossiers':consoleStages.find(x=>x.id===selectedKey)?.label||'Dossiers'),ui('span','muted',visible.length+' dossier(s) · '+new Set(visible.map(r=>r.uid)).size+' actionnaire(s)'));const refresh=ui('button','button secondary','Actualiser');refresh.onclick=()=>void refreshRecords();head.append(refresh);panel.append(head);root.append(panel);panel.append($('reviews'));
}
function activityTime(t){return t?.toDate? t.toDate().toLocaleString('fr-FR',{timeZone:'Africa/Libreville'}):'—';}
function activityMs(t){return t?.toMillis?t.toMillis():0;}
function activityOnline(a){return !a.endedAt&&Date.now()-activityMs(a.lastSeenAt)<180000;}
function durationLabel(a){const start=activityMs(a.startedAt),end=activityMs(a.endedAt)||(activityOnline(a)?Date.now():activityMs(a.lastSeenAt));if(!start||!end)return '—';const sec=Math.max(0,Math.floor((end-start)/1000));return (sec>=3600?Math.floor(sec/3600)+' h ':'')+String(Math.floor(sec/60)%60).padStart(2,'0')+' min '+String(sec%60).padStart(2,'0')+' s';}
function activityName(a){return a.uid===activeUid?adminName:(adminEvents.find(e=>e.actorUid===a.uid)?.actorName||a.email);}
function renderActivityPage(root,groups){
 root.append(consoleTitle('Administrateurs','Présence, sessions et traçabilité des interventions.'));
 const sessions=adminActivity.filter(a=>a.kind==='session').sort((a,b)=>activityMs(b.startedAt)-activityMs(a.startedAt)),people=new Map();
 for(const a of sessions){if(!people.has(a.uid)||(!activityOnline(people.get(a.uid))&&activityOnline(a)))people.set(a.uid,a);}
 const p=ui('section','panel');p.append(el('h2','Présence des administrateurs'));const list=ui('div','list');
 for(const a of people.values()){const card=ui('div','admincard'),body=ui('div','stretch'),name=activityName(a),online=activityOnline(a);body.append(el('b',name),ui('p','muted','Connexion : '+activityTime(a.startedAt)+' · Dernière activité détectée : '+activityTime(a.lastSeenAt)),ui('p','muted',(online?'Session en cours : ':a.endedAt?'Dernière session : ':'Dernière session estimée : ')+durationLabel(a)));card.append(ui('div','avatar',name.slice(0,2).toUpperCase()),body,ui('span',online?'status-good':'status-bad',online?'● En ligne (activité récente)':'● Hors ligne'));list.append(card);}
 if(!people.size)list.append(ui('p','muted','Aucune session enregistrée.'));p.append(list);root.append(p);
 const h=ui('section','panel');h.append(el('h2','Historique des sessions'),ui('p','muted','Heure du Gabon · Depuis l’activation de cette fonctionnalité'));
 appendActivityGroups(h,sessions,'session');root.append(h);
 const c=ui('section','panel');c.append(el('h2','Suivi des consultations de dossiers'));
 appendActivityGroups(c,adminActivity.filter(a=>a.kind==='consultation'),'consultation');
 c.append(ui('p','note','Présence estimée par signal périodique ; une fermeture ou une coupure peut produire une fin estimée. La durée d’ouverture ne mesure pas le travail effectif. Aucun verrou exclusif : le contrôle de version protège les enregistrements.'),ui('p','muted','Aucune purge automatique prévue actuellement.'));root.append(c);
}
function groupActivityRows(rows){
 const grouped=new Map();
 for(const a of rows){if(!grouped.has(a.uid))grouped.set(a.uid,[]);grouped.get(a.uid).push(a);}
 return [...grouped.entries()].map(([uid,items])=>[uid,items.sort((a,b)=>activityMs(b.startedAt)-activityMs(a.startedAt))]);
}
function activityPageBounds(total,index){
 const pages=Math.max(1,Math.ceil(total/20)),page=Math.min(pages-1,Math.max(0,Number.isInteger(index)?index:0));
 return {page,pages,start:page*20,end:Math.min(total,(page+1)*20)};
}
function appendActivityGroups(parent,rows,kind){
 const grouped=groupActivityRows(rows).sort((a,b)=>activityName(a[1][0]).localeCompare(activityName(b[1][0]),'fr',{sensitivity:'base'}));
 if(!grouped.length){parent.append(ui('p','muted','Aucun historique enregistré.'));return;}
 for(const [uid,items] of grouped){
  const key=kind+':'+uid,name=activityName(items[0]),group=ui('section','panel'),label=ui('div','summary-main'),body=ui('div','details-body');
  group.style.marginTop='12px';
  label.append(el('b',name),el('small',items.length+(kind==='session'?' session(s)':' consultation(s)')+' · Dernière : '+activityTime(items[0].startedAt)));
  group.append(label);
  const draw=()=>{
   body.replaceChildren();const {page,pages,start,end}=activityPageBounds(items.length,activityPages.get(key));activityPages.set(key,page);
   const mapped=items.slice(start,end).map(a=>{
    const end=a.endedAt?activityTime(a.endedAt):activityOnline(a)?'En cours':activityTime(a.lastSeenAt)+' (estimée)';
    const dates=[activityTime(a.startedAt),end,durationLabel(a)];
    if(kind==='session')return dates;
    const r=records.find(r=>r.id===a.dossierId);return [r?r.profile.fullname+' · '+r.branch:'Dossier non disponible',...dates];
   });
   body.append(consoleTable(kind==='session'?['Connexion','Déconnexion','Durée']:['Dossier','Ouverture','Fermeture','Durée'],mapped));
   const nav=ui('div',''),range=ui('span','muted',(start+1)+'–'+end+' sur '+items.length),controls=ui('div','');
   nav.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:12px';
   controls.style.cssText='display:flex;align-items:center;gap:10px';
   const prev=ui('button','button secondary','‹'),next=ui('button','button secondary','›');
   for(const [button,label] of [[prev,'Page précédente'],[next,'Page suivante']]){button.type='button';button.title=label;button.setAttribute('aria-label',label);button.style.cssText='min-width:40px;min-height:40px;font-size:22px;line-height:1;padding:6px 12px';}
   prev.disabled=page===0;next.disabled=page>=pages-1;
   prev.onclick=()=>{activityPages.set(key,page-1);draw();};
   next.onclick=()=>{activityPages.set(key,page+1);draw();};
   const indicator=el('span','Page '+(page+1)+' / '+pages);indicator.setAttribute('aria-live','polite');
   controls.append(prev,indicator,next);nav.append(range,controls);body.append(nav);
  };
  draw();
  group.append(body);parent.append(group);
 }
}
async function startActivity(uid){const gen=++activityGeneration;stopActivity=watchActivity(list=>{if(gen!==activityGeneration)return;adminActivity=list;if(consolePage==='admins')render();},error=>{console.warn('Suivi administratif indisponible',error.code);});try{const id=await openActivity(uid,'session');if(gen!==activityGeneration)return;sessionActivity=id;syncConsultations();activityTimer=setInterval(()=>void heartbeat(),60000);activityDisplayTimer=setInterval(()=>{if(consolePage==='admins'&&activeUid===uid&&!document.hidden)render();},5000);}catch(e){console.warn('Session non enregistrée',e.code);}}
async function heartbeat(){if(activityBusy||!activeUid||!sessionActivity)return;activityBusy=true;try{await Promise.allSettled([touchActivity(sessionActivity),...Array.from(consultations.values()).filter(x=>x.id).map(x=>touchActivity(x.id))]);if(consolePage==='admins')render();}finally{activityBusy=false;}}
function syncConsultations(){if(!ADMIN||!activeUid||!sessionActivity)return;const uid=activeUid,gen=activityGeneration,wanted=new Set();if(consolePage==='dossiers')for(const a of $('reviews').querySelectorAll('details')){if(a._record&&a.open&&a.parentElement.closest('details')?.open)wanted.add(a._record);}
 for(const [key,item] of consultations){if(!wanted.has(key)){consultations.delete(key);if(item.id)void touchActivity(item.id,true).catch(()=>{});}}
 for(const key of wanted){if(consultations.has(key))continue;const item={id:null};consultations.set(key,item);void openActivity(uid,'consultation',key).then(id=>{if(gen===activityGeneration&&consultations.get(key)===item)item.id=id;else if(auth.currentUser?.uid===uid)void touchActivity(id,true).catch(()=>{});}).catch(()=>{if(consultations.get(key)===item)consultations.delete(key);});}
}
async function finishActivity(){clearInterval(activityTimer);clearInterval(activityDisplayTimer);const ids=[sessionActivity,...[...consultations.values()].map(x=>x.id)].filter(Boolean);consultations.clear();sessionActivity=null;await Promise.race([Promise.allSettled(ids.map(id=>touchActivity(id,true))),new Promise(resolve=>setTimeout(resolve,2000))]);}

function consoleTable(headers,rows){const wrap=ui('div','tablewrap'),table=el('table',''),head=el('thead',''),tr=el('tr','');for(const h of headers)tr.append(el('th',h));head.append(tr);const body=el('tbody','');for(const row of rows){const line=el('tr','');for(const v of row)line.append(el('td',String(v??'')));body.append(line);}table.append(head,body);wrap.append(table);return wrap;}
function identityViewer(uid){
 const box=el('div','');box.className='demo-note';const result=el('p','Pièce d’identité : non consultée.');
 const button=btn('Consulter la pièce d’identité',async()=>{
  if(button.dataset.visible==='yes'){result.textContent='Pièce d’identité : masquée.';button.dataset.visible='no';button.textContent='Consulter la pièce d’identité';return;}
  const sessionUid=activeUid;button.disabled=true;
  try{const id=await loadIdentity(uid);if(!box.isConnected||activeUid!==sessionUid)return;result.replaceChildren();if(id?.number){result.append(el('span',identityLabel(id.type)+' : '+id.number),el('br',''),el('span','Expiration : '+displayDate(expiryDate(id.expiry))+' — '+(validIdentity(id)?(expiryDate(id.expiry)<new Date().toISOString().slice(0,10)?'pièce expirée (acceptée), origine gabonaise à contrôler':'origine gabonaise déclarée, copie à contrôler'):'origine gabonaise à confirmer ou pièce à compléter')));if(id.fileId)result.append(el('br',''),btn('Ouvrir la copie',()=>view({uid,category:'identity',id:id.fileId,name:'piece-identite'})));}else result.textContent='Pièce d’identité non renseignée.';button.dataset.visible='yes';button.textContent='Masquer la pièce';}
  catch(e){if(box.isConnected&&activeUid===sessionUid)result.textContent='Consultation indisponible.';}finally{button.disabled=false;}
 });box.append(result,button);return box;
}
function showAdminIdentity(){if(!ADMIN)return;$('admin-identity').textContent=adminName;$('admin-avatar').textContent=adminName.split(/[ .@]+/).filter(Boolean).slice(0,2).map(x=>x[0].toUpperCase()).join('');}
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
function mailDeliveryStatus(delivery,available){
 if(!available)return {label:'E-mail : état indisponible',color:'#9a4d08'};
 if(!delivery)return {label:'E-mail : aucune tentative enregistrée',color:'#586779'};
 if(delivery.state==='accepted')return {label:'E-mail : accepté par Hostinger (réception non garantie)',color:'#176b44'};
 if(delivery.state==='sending')return {label:'E-mail : envoi engagé — vérifier si le statut persiste',color:'#9a4d08'};
 if(delivery.state==='uncertain')return {label:'E-mail : résultat incertain — contrôle requis avant tout nouvel envoi',color:'#a12727'};
 return {label:'E-mail : état inconnu — contrôle requis',color:'#9a4d08'};
}
function adminMessageHistory(r){
 const root=el('details','');root.append(el('summary','Historique des échanges avec l’actionnaire'));
 const content=el('div','');content.className='demo-note';root.append(content);
 root.ontoggle=async()=>{if(!root.open||!root.isConnected)return;const uid=activeUid;content.replaceChildren(el('p','Chargement…'));try{
  const [messages,delivery]=await Promise.all([loadShareMessages(r.uid,r.id),loadMailDelivery(r.id).then(items=>({available:true,items}),()=>({available:false,items:[]}))]);
  const mailById=new Map(delivery.items.filter(m=>m.uid===r.uid&&m.dossierId===r.id).map(m=>[m.id,m]));
  if(!root.isConnected||activeUid!==uid||!ADMIN)return;
  content.replaceChildren();if(!messages.length)content.append(el('p','Aucun échange historisé depuis la mise à jour.'));
  for(const m of messages.sort((a,b)=>b.version-a.version)){
   const item=el('article','');item.style.cssText='border-top:1px solid #d5e0e9;padding:9px 0';
   item.append(el('strong',(m.actor==='administration'?'Administration':'Actionnaire')+' — '+m.status),el('p',displayTimestamp(m.at)),el('p',m.reason||'Statut enregistré.'),el('small',m.actor==='administration'?(m.readAt?'Lu le '+displayTimestamp(m.readAt):'Non lu'):'Transmission enregistrée'));
   if(m.actor==='administration'){
    const mail=mailById.get(m.id),status=mailDeliveryStatus(mail,delivery.available);
    const line=el('p',status.label);line.style.cssText='font-weight:600;color:'+status.color;item.append(line);
    if(mail?.updatedAt||mail?.createdAt)item.append(el('small','Dernière trace SMTP : '+displayTimestamp(mail.updatedAt||mail.createdAt)));
   }
   content.append(item);
  }
 }catch(e){if(root.isConnected&&activeUid===uid)content.replaceChildren(el('p','Historique indisponible. Réessayez.'));}};
 return root;
}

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
 // La déclaration est accessible depuis le menu latéral.
 $('items').append(card);
}
function render(){
 for(const archive of $('reviews').querySelectorAll('[data-cancelled-archive]')){if(archive.open)expandedArchives.add(archive.dataset.cancelledArchive);else expandedArchives.delete(archive.dataset.cancelledArchive);}
 for(const a of $('items').querySelectorAll('details')){if(a._ownRecord){if(a.open)expandedOwn.add(a._ownRecord);else expandedOwn.delete(a._ownRecord);}}
 for(let g of $('reviews').querySelectorAll('details')){if(g._groupKey!==undefined){if(g.open)expandedGroups.add(g._groupKey);else expandedGroups.delete(g._groupKey)}if(g._record){if(g.open)expandedSubs.add(g._record);else expandedSubs.delete(g._record)}}
 $('items').replaceChildren();$('reviews').replaceChildren();$('stats').replaceChildren();
 let active=records.filter(r=>!['Brouillon','Annulé'].includes(r.status));
 let stats=[['Inscrits — profils complets',allProfiles.filter(p=>p.registrationComplete===true&&p.identityIssuer==='GA'&&validExpiry(expiryDate(p.identityExpiresAt))).length],['Souscripteurs actifs',new Set(active.map(r=>r.uid)).size],['Dossiers transmis',active.length],['En attente / à corriger',active.filter(r=>!r.sentAt).length],['Documents officiels envoyés',active.filter(r=>r.sentAt).length],['Actions déclarées',fmt(active.reduce((a,r)=>a+r.qty,0))],['Montant souscrit',money(active.reduce((a,r)=>a+r.qty*100000,0))],['Paiements confirmés',money(active.reduce((a,r)=>a+(r.payOK?r.paid:0),0))],['Reste sur montants confirmés',money(active.reduce((a,r)=>a+Math.max(0,r.qty*100000-(r.payOK?r.paid:0)),0))]];
 for(let [label,v] of stats){let tile=el('div','');tile.className='stat-tile';tile.append(el('small',label),el('strong',v));$('stats').append(tile)}
 let own=records.filter(r=>r.uid===activeUid).sort(compareSubscriptionDate);if(!ADMIN){if(started){calc();updateSubGuide();}else updateShareCap();renderShareDashboard(own);renderOwnSummary(own);}if(!own.length)$('items').append(el('p','Aucune souscription enregistrée.'));
 for(const r of own.filter(r=>r.status!=='Annulé')){if(ADMIN)break;const d=shareRecord(r,expandedOwn,true);d._ownRecord=r.id;$('items').append(d);}if(!ADMIN){const cancelled=own.filter(r=>r.status==='Annulé');if(cancelled.length){const archive=accordion('Dossiers annulés ('+cancelled.length+')');archive.className='sub';for(const r of cancelled){const d=shareRecord(r,expandedOwn,true);d._ownRecord=r.id;archive.append(d);}$('items').append(archive);}$('officialDocs').replaceChildren();for(const r of own.filter(r=>r.sentAt)){const heading=el('h3',r.branch);heading.dataset.alertDossier=r.id;$('officialDocs').append(heading,attestCard(r))}renderShareAlerts(own);$('reviews').replaceChildren();$('stats').replaceChildren();return;}
 const submitted=records.filter(r=>r.status!=='Brouillon');
 const groups=new Map();
 for(const r of submitted){if(!groups.has(r.uid))groups.set(r.uid,{uid:r.uid,profile:r.profile,rows:[]});groups.get(r.uid).rows.push(r);}
 for(const p of allProfiles){if(!groups.has(p.id))groups.set(p.id,{uid:p.id,profile:p,rows:[]});else groups.get(p.id).profile=p;}
 adminControls(groups);
 for(const entry of [...groups.values()].sort(comparePeople)){
 const {uid:groupKey,profile:pr,rows}=entry;
 if(adminFilter&&groupKey!==adminFilter)continue;
 if(consolePage!=='dossiers')continue;
 const visible=rowsForTab(rows,adminTab);if(!visible.length)continue;
 if(!Object.values(pr).join(' ').toLowerCase().includes($('search').value.toLowerCase()))continue;
 const rs=adminTab==='registered'?[]:visible.filter(r=>r.status!=='Annulé'),cancelled=adminTab==='registered'?[]:visible.filter(r=>r.status==='Annulé');
 const group=accordion('');const top=group.querySelector('summary'),sm=ui('div','summary-main'),se=ui('div','summary-end'),vt=subscriptionSummary(visible);const person=personAccent(group,pr,rows);const current=rows.filter(r=>!['Brouillon','Annulé'].includes(r.status));sm.append(el('b',pr.fullname),personStatusLabel(person),el('small',visible.length+' dossier(s) affiché(s) · '+current.filter(dossierFinal).length+'/'+current.length+' souscription(s) active(s) finalisée(s)'));se.append(document.createTextNode(vt.qty+' action(s) actives'),el('br',''),ui('span','smalltext',money(vt.qty*100000)));sm.append(quotaWarningNode(rows));top.append(sm,se);group._groupKey=groupKey;group.open=expandedGroups.has(groupKey);group.ontoggle=()=>{if(group.isConnected){if(group.open)expandedGroups.add(groupKey);else expandedGroups.delete(groupKey);syncConsultations();}};
 for(const k of ['birth','address','city','country','phone','email'])group.append(el('p',({birth:'Naissance',address:'Adresse',city:'Ville',country:'Pays',phone:'Téléphone',email:'E-mail'})[k]+' : '+pr[k]));
 group.append(identityViewer(groupKey));
 const totals=subscriptionSummary(visible),info=ui('div','totals');for(const [label,val] of [['Souscriptions actives affichées',totals.count],['Montant souscrit',money(totals.qty*100000)],['Paiements confirmés',money(totals.confirmed)]]){const x=el('div','');x.append(el('span',label),el('b',String(val)));info.append(x);}
 const groupBody=ui('div','details-body');for(const child of [...group.children].slice(1))groupBody.append(child);groupBody.append(info);group.append(groupBody);
 for(let r of rs){let a=accordion('');a.className='record';const top=a.querySelector('summary'),sm=ui('div','summary-main'),st=consoleStages.find(x=>x.id===consoleStageKey(r)),pill=ui('span','pill',st.label);pill.style.setProperty('--c',st.c);pill.style.setProperty('--tint',st.t);sm.append(el('b',r.branch),el('small',displayDate(r.subscriptionDate)+' · '+fmt(r.qty)+' action(s) · '+money(r.qty*100000)));top.append(sm,pill);a._record=r.id;a.open=expandedSubs.has(r.id);a.ontoggle=()=>{if(a.isConnected){if(a.open)expandedSubs.add(r.id);else expandedSubs.delete(r.id);syncConsultations();}};recap(a,r);a.append(paymentDetail(r),statusBox(r),nextBox(r,true),auditBlock(r),adminMessageHistory(r));
 if(r.status!=='Annulé'){let [docLab,doc]=checkLine('Documents contrôlés et conformes (bulletin signé compris)',r.docOK),[bankLab,bank]=checkLine('Encaissement vérifié auprès de la banque',r.payOK);a.append(el('h3','Contrôle Administration'),docLab,bankLab);
 const draft=adminEdits.get(r.id),stale=!!draft&&draft.version!==r.version;
 if(stale){adminEdits.delete(r.id);const warning=el('p','⚠ Ce dossier a changé. Les anciennes saisies non enregistrées ne sont pas appliquées. Vérifiez la nouvelle version.');warning.style.color='#946200';a.append(warning);}
 if(draft&&!stale){doc.checked=draft.doc;bank.checked=draft.bank;}
 if(!r.proof.length){doc.disabled=true;docLab.style.color='#a12727';docLab.append(el('small',' — bulletin signé manquant'));}
 a.append(el('small','Contrôle de version actif : un enregistrement fondé sur une ancienne version est refusé.'));
 const saveChecks=btn('Enregistrer les vérifications',async()=>{if(doc.checked&&!r.proof.length)return alert('Bulletin signé manquant : confirmez un dossier partiel.');const next = { ...r, docOK:doc.checked, payOK:bank.checked };
 if (r.confirmation==='total' && (!next.docOK || !next.payOK)) {
  if(r.sentAt&&!confirm('Cette modification retirera les documents officiels précédemment transmis. Continuer ?'))return;
  Object.assign(next, {status:'Transmis',confirmation:null,sentAt:null,official:[]});
 }
 if(r.confirmation==='partial'){next.docOK=doc.checked&&r.proof.length>0;}
 await commit(next,r)});a.append(saveChecks);
 let reason=document.createElement('textarea');reason.placeholder='Indiquer les pièces manquantes ou les corrections nécessaires';reason.value=draft&&!stale?draft.reason:(r.reason||(missingItems(r).length?suggestedCorrection(r):''));reason.maxLength=2000;
 const remember=()=>adminEdits.set(r.id,{version:r.version,doc:doc.checked,bank:bank.checked,reason:reason.value});
 doc.onchange=bank.onchange=reason.oninput=remember;
 const suggest=btn('Proposer un message de correction',()=>{if(reason.value.trim()&&!confirm('Remplacer le message actuellement saisi ?'))return;reason.value=suggestedCorrection(r);remember();});const returnBtn=btn('Renvoyer le dossier pour correction',async()=>{if(!reason.value.trim())return alert('Indiquez les éléments à compléter.');if(r.sentAt&&!confirm('Cette correction retirera les documents officiels déjà transmis. Continuer ?'))return;await commit({...r,reason:reason.value.trim(),confirmation:'partial',status:'À corriger',docOK:doc.checked&&r.proof.length>0,payOK:bank.checked,sentAt:null,official:[]},r)});a.append(suggest,reason,returnBtn);
 const confirmBtn=btn('Confirmer un dossier complet',async()=>{if(r.status==='À corriger')return alert('Attendez la retransmission du dossier corrigé par l’actionnaire.');if(missingItems(r).length)return alert('Compléments nécessaires : '+missingItems(r).join(' ; ')+'. Renvoyez le dossier pour correction.');if(!doc.checked||!bank.checked||!r.proof.length)return alert('Le bulletin signé, la conformité des pièces et l’encaissement vérifié sont nécessaires.');if(r.confirmation!=='total'){try{const id=await loadIdentity(r.uid);if(!validIdentity(id))return alert('Pièce gabonaise manquante ou origine gabonaise non confirmée. Demandez un complément.');const blob=await downloadAttachment({uid:r.uid,category:'identity',id:id.fileId});if(!attachmentMime(new Uint8Array(await blob.slice(0,12).arrayBuffer())))return alert('Copie de pièce d’identité illisible. Demandez sa régularisation.');}catch(e){return alert('Impossible de vérifier la disponibilité de la pièce d’identité. Consultez le profil et demandez une copie gabonaise lisible.');}if(!confirm('Avez-vous contrôlé l’origine gabonaise et l’authenticité de la pièce (expirée ou non), et rapproché le paiement avec les documents bancaires ?'))return;}await commit({...r,docOK:true,payOK:true,confirmation:'total',reason:'',status:r.sentAt?r.status:'Validé'},r)});a.append(confirmBtn);
 const guide=()=>{a.querySelector('[data-admin-guide]')?.remove();if(dossierFinal(r))return;let target,msg;if(r.status==='À corriger'){target=returnBtn;msg='Attendez la retransmission ; renvoyez seulement si le message doit être précisé.';}else if(missingItems(r).length){target=reason;msg='Indiquez les compléments, puis renvoyez le dossier pour correction.';}else if(r.confirmation==='total'){return;}else if(!doc.checked){target=docLab;msg='Contrôlez les pièces puis cochez leur conformité.';}else if(!bank.checked){target=bankLab;msg='Vérifiez l’encaissement bancaire puis cochez la confirmation.';}else{target=confirmBtn;msg='Les deux contrôles sont cochés : confirmez le dossier complet (le bouton enregistre aussi les contrôles).';}const n=actionHint(msg);n.dataset.adminGuide='1';target.before(n);};doc.addEventListener('change',guide);bank.addEventListener('change',guide);guide();
 if(r.confirmation==='total'&&r.docOK&&r.payOK){
 a.append(el('h3','Documents officiels SRPGE'));
 const upload=el('div','');upload.append(el('p','Joindre les documents établis et signés par la SRPGE. Aucun document officiel n’est généré par l’outil.'));
 const f=document.createElement('input');f.type='file';f.accept=FILE_ACCEPT;f.multiple=true;f.setAttribute('aria-label','Joindre des documents officiels');if(!r.sentAt)upload.append(actionHint('Joignez le document officiel établi et signé, puis transmettez-le à l’actionnaire.'));upload.append(f);
 const send=el('button','Transmettre les documents officiels');send.type='button';send.className='send-attestation';
 let officialPrepared=[],officialTask=0,officialPreparing=false;const feedback=el('p','');feedback.setAttribute('role','status');f.after(feedback);
 f.onchange=async()=>{const token=++officialTask,uid=activeUid;officialPrepared=[];officialPreparing=true;send.disabled=true;feedback.style.color='#245e9e';feedback.textContent='Contrôle des documents…';try{const selected=[];if(f.files.length+r.official.length>10)throw Error('Maximum 10 pièces officielles.');for(const raw of f.files)selected.push(await prepareAttachment(raw));if(token===officialTask&&uid===activeUid&&f.isConnected){officialPrepared=selected;feedback.textContent=selected.length?'✓ Documents prêts à transmettre.':'';feedback.style.color='#176b44';}}catch(e){if(token===officialTask){feedback.textContent=e.message;feedback.style.color='#a12727';f.value='';}}finally{if(token===officialTask){officialPreparing=false;send.disabled=!officialPrepared.length;}}};
 send.onclick=async()=>{if(officialPreparing||!officialPrepared.length)return alert('Joignez au moins un document officiel valide.');if(saving)return;send.disabled=true;send.textContent='Transmission en cours…';
 const ok=await commit({...r,official:[...r.official,...officialPrepared],sentAt:new Date().toISOString(),status:'Documents officiels envoyés'},r);
 send.textContent=ok?'✓ Documents transmis':'Transmettre les documents officiels';send.disabled=ok;
 };upload.append(send);
 if(r.sentAt){const done=el('div','✓ Documents transmis le '+new Date(r.sentAt).toLocaleString('fr-FR'));done.className='status-box ok';a.append(done,attestCard(r));upload.classList.add('hide');a.append(btn('Ajouter d’autres documents officiels',()=>upload.classList.toggle('hide')));}
 a.append(upload);
 }
 a.append(btn('Annuler / doublon',()=>removeRecord(r)));}
 const body=ui('div','details-body');for(const child of [...a.children].slice(1))body.append(child);a.append(body);groupBody.append(a)}
 if(cancelled.length){
  const archive=accordion('Dossiers annulés ('+cancelled.length+')');archive.dataset.cancelledArchive=groupKey;archive.open=expandedArchives.has(groupKey);
  archive.ontoggle=()=>{if(archive.isConnected){if(archive.open)expandedArchives.add(groupKey);else expandedArchives.delete(groupKey);}};
  archive.append(el('p','Conservés pour la traçabilité, hors dossiers actifs, statistiques et export Excel.'));
  for(const r of cancelled){const a=accordion(r.branch+' · '+fmt(r.qty)+' action(s) · Annulé');recap(a,r);a.append(statusBox(r),auditBlock(r),adminMessageHistory(r));archive.append(a);}
  groupBody.append(archive);
 }
 $('reviews').append(group);
 }
 if(consolePage==='dossiers'&&!$('reviews').children.length)$('reviews').append(ui('div','empty',groups.size?'Aucun dossier dans cette rubrique.':'Aucun profil enregistré.'));syncConsultations();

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
function comparePeople(a,b){return a.profile.firstname.localeCompare(b.profile.firstname,'fr',{sensitivity:'base'})||a.profile.lastname.localeCompare(b.profile.lastname,'fr',{sensitivity:'base'})||String(a.uid??'').localeCompare(String(b.uid??''));}
function closeRegisterPreview(){
 const dlg=document.getElementById('register-preview');
 if(dlg){if(dlg.open)dlg.close();dlg.remove();}
}
function openRegisterPreview(sheets,uid,generation){
 if(!ADMIN||activeUid!==uid||session!==generation)return;
 closeRegisterPreview();
 if(!document.getElementById('register-preview-style')){
  const css=document.createElement('style');css.id='register-preview-style';
  css.textContent=`
#register-preview{width:min(96vw,1500px);max-width:96vw;max-height:92vh;padding:20px;border:1px solid #dce5ef;border-radius:12px;color:#172a40;background:white}
#register-preview::backdrop{background:rgba(15,35,55,.62)}
#register-preview .preview-controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0}
#register-preview .preview-controls button{padding:9px 13px;border:1px solid #c9d6e5;border-radius:6px;color:#17365b;background:#eef4fa;font:inherit;cursor:pointer}
#register-preview .preview-controls button[aria-pressed=true],#register-preview .preview-download{background:#245aa5!important;color:white!important}
#register-preview .tablewrap{overflow:auto;max-height:58vh}
#register-preview table{border-collapse:collapse;width:100%;font-size:12px}
#register-preview th,#register-preview td{padding:7px 9px;border:1px solid #dce5ef;text-align:left;overflow-wrap:anywhere;white-space:normal}
#register-preview th{background:#17365b;color:white;position:sticky;top:0}
#register-preview tbody tr:nth-child(even){background:#edf3f9}
@media print{
 @page{size:A3 landscape;margin:10mm}
 html,body{height:auto!important;overflow:visible!important;background:#fff!important}
 body:has(> #register-preview[open]) > :not(#register-preview){display:none!important}
 #register-preview[open]{position:static!important;inset:auto!important;margin:0!important;padding:0!important;width:100%!important;max-width:none!important;height:auto!important;max-height:none!important;overflow:visible!important;border:0!important;box-shadow:none!important}
 #register-preview::backdrop{display:none!important}
 #register-preview .preview-controls,#register-preview .preview-note{display:none!important}
 #register-preview .tablewrap{max-height:none!important;overflow:visible!important}
 #register-preview table{width:100%!important;table-layout:fixed;font-size:8pt;print-color-adjust:exact;-webkit-print-color-adjust:exact}
 #register-preview th,#register-preview td{position:static!important;padding:3px!important;white-space:normal!important;overflow-wrap:anywhere!important}
 #register-preview thead{display:table-header-group}
 #register-preview tr{break-inside:avoid}
}
`;document.head.append(css);
 }
 const dlg=document.createElement('dialog');dlg.id='register-preview';dlg.setAttribute('aria-labelledby','register-preview-title');
 const title=el('h2','SRPGE — Prévisualisation du registre');title.id='register-preview-title';
 const time=el('p','Registre arrêté au '+new Date().toLocaleString('fr-FR',{timeZone:'Africa/Libreville'})+' (heure du Gabon) · '+(location.hostname.includes('srpge-production')?'Production':'Recette — données fictives')+' · Confidentiel');
 const controls=ui('div','preview-controls'),tabs=ui('div','preview-controls'),sheetTitle=el('h3',''),content=ui('div','preview-sheet'),note=ui('p','preview-note','Impression de la feuille affichée (paysage conseillé). Le fichier Excel contient les trois feuilles de cet aperçu. Aucun téléchargement automatique.');
 let selected=consoleSheet==='subs'?1:consoleSheet==='sum'?2:0;
 const permitted=()=>ADMIN&&activeUid===uid&&session===generation&&dlg.isConnected;
 const draw=()=>{if(!permitted())return;const [name,headers,rows]=sheets[selected];sheetTitle.textContent=name+' — '+rows.length+' ligne(s)';content.replaceChildren(consoleTable(headers,rows.map(r=>r.map(v=>typeof v==='number'?v.toLocaleString('fr-FR'):v))));[...tabs.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)));};
 sheets.forEach(([name],i)=>{const b=el('button',name);b.type='button';b.onclick=()=>{selected=i;draw();};tabs.append(b);});
 const print=el('button','Imprimer la feuille / PDF');print.type='button';print.onclick=()=>{if(permitted())window.print();};
 const download=el('button','Télécharger Excel (.xlsx)');download.type='button';download.className='preview-download';download.onclick=()=>{if(!permitted())return;const blob=makeXlsx(sheets);const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download='SRPGE-registre.xlsx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);};
 const close=el('button','Fermer');close.type='button';close.onclick=()=>dlg.close();controls.append(print,download,close);
 dlg.append(title,time,tabs,controls,sheetTitle,note,content);
 dlg.addEventListener('close',()=>dlg.remove());document.body.append(dlg);draw();dlg.showModal();
}
async function exportRegister(){
 if(!ADMIN||!activeUid)return;
 const uid=activeUid, generation=session;
 try{
  const [profiles,raw,events]=await Promise.all([loadProfiles(),loadRecords(uid),loadAdminEvents()]);
  if(activeUid!==uid||session!==generation)return;
  const rows=raw.map(decodeRecord).filter(r=>!['Brouillon','Annulé'].includes(r.status));
  const peopleByUid=new Map(rows.map(r=>[r.uid,r.profile]));
  for(const p of profiles)peopleByUid.set(p.id,p);
  rows.sort((a,b)=>comparePeople({uid:a.uid,profile:peopleByUid.get(a.uid)},{uid:b.uid,profile:peopleByUid.get(b.uid)})||a.branch.localeCompare(b.branch,'fr')||a.id.localeCompare(b.id));
  const people=[...peopleByUid].map(([uid,profile])=>({uid,profile})).sort(comparePeople);
  const personRows=people.map(({uid,profile:p})=>{const t=subscriptionSummary(rows.filter(r=>r.uid===uid));return [p.lastname,p.firstname,p.address,p.city,p.country,p.phone,p.email,t.count,t.qty,t.qty*100000,t.declared,t.confirmed,t.count?registrationSituation(p,rows.filter(r=>r.uid===uid)):'Inscrit sans souscription active · '+registrationSituation(p,rows.filter(r=>r.uid===uid)),quotaWarning(rows.filter(r=>r.uid===uid))];});
  const subRows=rows.map(r=>{const a=auditSummary(events,r.id);return [r.profile.fullname,r.profile.email,r.branch,displayDate(r.subscriptionDate),displayTimestamp(r.submittedAt),displayTimestamp(r.lastSubmittedAt),r.qty,r.qty*100000,r.paid,r.payOK?r.paid:0,status(r),r.reason||'',r.confirmation||'',r.docOK?'Oui':'Non',r.payOK?'Oui':'Non',r.sentAt?new Date(r.sentAt).toLocaleString('fr-FR'):'',r.confirmation==='total'?(a.validation?.actorName||'Non enregistré'):'',r.sentAt?(a.envoi?.actorName||'Non enregistré'):''];});
  const summary=[...new Set(rows.map(r=>r.branch))].sort((a,b)=>a.localeCompare(b,'fr')).map(b=>{const t=subscriptionSummary(rows.filter(r=>r.branch===b));return [b,t.qty,t.qty*100000,t.declared,t.confirmed];});const totals=subscriptionSummary(rows);summary.push(['TOTAL',totals.qty,totals.qty*100000,totals.declared,totals.confirmed]);
  const sheets=[['Actionnaires',['Nom','Prénom','Adresse','Ville','Pays','Téléphone','Email','Souscriptions actives','Actions déclarées','Montant souscrit (FCFA)','Déclaré payé (FCFA)','Paiement confirmé par l’administration (FCFA)','Situation','Contrôle du plafond'],personRows],['Souscriptions',['Actionnaire','Email','Projet','Date de souscription','Première transmission (heure Gabon)','Dernière transmission (heure Gabon)','Actions','Montant souscrit (FCFA)','Déclaré payé (FCFA)','Paiement confirmé par l’administration (FCFA)','Statut','Motif','Confirmation du dossier','Documents conformes','Paiement vérifié','Documents officiels envoyés le','Validé par','Dernier envoi par'],subRows],['Synthèse',['Projet','Actions déclarées','Montant souscrit (FCFA)','Déclaré payé (FCFA)','Paiement confirmé par l’administration (FCFA)'],summary]];
  openRegisterPreview(sheets,uid,generation);
 }catch(error){alert('Export impossible : '+error.message);}
}


Object.assign(window, { setLogin, show, openSub, refreshRecords, logout, saveProfile, toggle, calc, addFile, save, transmit, render, exportRegister });
