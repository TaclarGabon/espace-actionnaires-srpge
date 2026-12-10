import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import { initializeAuth,inMemoryPersistence,checkActionCode,applyActionCode,verifyPasswordResetCode,confirmPasswordReset,sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import { firebaseConfig } from './firebase-config.js';
const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search),mode=params.get('mode'),code=params.get('oobCode');
const auth=initializeAuth(initializeApp(firebaseConfig,'srpge-email-action'),{persistence:inMemoryPersistence});auth.languageCode='fr';
// Never follow an arbitrary URL supplied in an email action link.
const allowedOrigins=new Set(['https://'+firebaseConfig.projectId+'.web.app','https://'+firebaseConfig.projectId+'.firebaseapp.com']);
let target=new URL('/?retour=connexion','https://'+firebaseConfig.projectId+'.web.app');
try{const candidate=new URL(params.get('continueUrl'));if(allowedOrigins.has(candidate.origin)&&['/','/index.html','/administration.html'].includes(candidate.pathname)){target=new URL(candidate.pathname,candidate.origin);target.searchParams.set('retour','connexion');}}catch(_){}
$('back').href=target.href;
const message=t=>$('status').textContent=t;
const finish=t=>{message(t);$('confirm').hidden=true;$('reset').hidden=true;$('back').textContent='Accéder à mon espace';setTimeout(()=>location.replace(target.href),1300);};
const failure=e=>{message(e?.code==='auth/network-request-failed'?'Connexion indisponible. Réessayez en ouvrant de nouveau ce lien.':'Ce lien est invalide, expiré ou déjà utilisé. Retournez dans votre espace pour demander un nouveau lien, si nécessaire.');};
async function start(){
 if(!code||params.get('apiKey')&&params.get('apiKey')!==firebaseConfig.apiKey){failure();return;}
 // Remove the one-time code from the visible address and browsing history.
 history.replaceState(null,'',location.pathname);
 if(mode==='verifyEmail'||mode==='recoverEmail'||mode==='verifyAndChangeEmail'){
  const info=await checkActionCode(auth,code);
  const expected={verifyEmail:'VERIFY_EMAIL',recoverEmail:'RECOVER_EMAIL',verifyAndChangeEmail:'VERIFY_AND_CHANGE_EMAIL'}[mode];
  if(info.operation!==expected){failure();return;}
  const recovery=mode==='recoverEmail';
  $('title').textContent=recovery?'Rétablir votre adresse e-mail':mode==='verifyAndChangeEmail'?'Confirmer votre nouvelle adresse':'Confirmer votre adresse e-mail';
  message(recovery?'Confirmez uniquement si vous souhaitez rétablir l’adresse précédente.':'Cliquez pour confirmer votre adresse et revenir à votre espace SRPGE.');
  const button=$('confirm');button.hidden=false;button.textContent=recovery?'Rétablir mon adresse':'Confirmer mon adresse e-mail';
  button.onclick=async()=>{button.disabled=true;try{await applyActionCode(auth,code);if(recovery){button.hidden=true;message('Adresse rétablie. Si vous ne reconnaissez pas cette modification, réinitialisez votre mot de passe.');const reset=document.createElement('button');reset.textContent='Recevoir un lien de réinitialisation';reset.onclick=async()=>{reset.disabled=true;try{await sendPasswordResetEmail(auth,info.data.email,{url:target.href});message('Consultez votre messagerie.');}catch(e){failure(e);reset.disabled=false;}};button.after(reset);}else finish('Adresse e-mail confirmée. Retour vers votre espace…');}catch(e){failure(e);button.disabled=false;}};
 }else if(mode==='resetPassword'){
  $('title').textContent='Réinitialiser votre mot de passe';
  await verifyPasswordResetCode(auth,code);message('Choisissez votre nouveau mot de passe.');$('reset').hidden=false;
  $('reset').onsubmit=async event=>{event.preventDefault();const password=$('password').value;if(password!==$('repeat').value){message('Les mots de passe ne correspondent pas.');return;}$('save').disabled=true;try{await confirmPasswordReset(auth,code,password);$('reset').reset();finish('Mot de passe modifié. Reconnectez-vous avec votre nouveau mot de passe.');}catch(e){if(e.code==='auth/weak-password'||e.code==='auth/password-does-not-meet-requirements')message('Choisissez un mot de passe plus robuste.');else failure(e);$('save').disabled=false;}};
 }else {message('Cette action de sécurité n’est pas prise en charge. Contactez la SRPGE.');}
}
start().catch(failure);
