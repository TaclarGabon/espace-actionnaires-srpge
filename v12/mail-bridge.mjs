// Source à intégrer à Cloud Functions après validation du service d'envoi.
// Aucune activation automatique. L'extension Trigger Email doit viser srpge_mail.
import {onDocumentCreated} from 'firebase-functions/v2/firestore';
import {initializeApp,getApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
initializeApp();
const db=getFirestore(),auth=getAuth();
const safeText=v=>String(v||'').replace(/[\r\n]/g,' ').slice(0,200);
const subjects={
 'Transmis':'Votre dossier a été transmis',
 'À corriger':'Une correction est demandée',
 'Validé':'Votre dossier a été validé',
 'Documents officiels envoyés':'Vos documents officiels sont disponibles',
 'Annulé':'Votre dossier a été annulé'
};
export const queueSRPGEMail=onDocumentCreated({document:'srpge_messages/{uid}/items/{messageId}',region:'europe-west1',retry:true},async event=>{
 const p=getApp().options.projectId||process.env.GCLOUD_PROJECT||process.env.GOOGLE_CLOUD_PROJECT;
 if(!['srpge-production','srpge-actionnaires'].includes(p))return;
 const config=(await db.doc('srpge_config/email_v12').get()).data();
 if(config?.enabled!==true)return;
 const uid=event.params.uid,m=event.data?.data();
 if(!m||!m.dossierId||!Number.isInteger(m.version))return;
 if(m.actor!=='administration'&&!(m.actor==='actionnaire'&&m.status==='Transmis'))return;
 const dossier=(await db.collection('dossiers').doc(m.dossierId).get()).data();
 if(!dossier||dossier.uid!==uid)return;
 // Never trust a recipient supplied by the browser or a historic profile.
 let user;try{user=await auth.getUser(uid);}catch(e){if(e.code==='auth/user-not-found')return;throw e;}
 if(user.disabled||!user.emailVerified||!user.email)return;
 if(p==='srpge-actionnaires'&&(!Array.isArray(config.testRecipients)||!config.testRecipients.includes(user.email)))return;
 const base=p==='srpge-production'?'https://srpge-production.web.app/':config.recetteUrl;
 if(typeof base!=='string')return;
 const url=new URL(base);
 if(url.protocol!=='https:'||(p==='srpge-actionnaires'&&!/^srpge-actionnaires--recette-[a-z0-9-]+\.web\.app$/.test(url.hostname)&&url.hostname!=='srpge-actionnaires.web.app'))return;
 const subject=subjects[m.status]||'Mise à jour de votre dossier';
 const title=safeText(m.branch);
 const text=['Bonjour,','',subject+' — '+title+'.',
  'Connectez-vous à votre espace actionnaire pour consulter les détails, les demandes de correction et les documents officiels.',
  url.href,'','Cordialement,','L’administration SRPGE'].join('\n');
 // Queue created once per immutable event. No sensitive personal documents or public storage links.
 // The Trigger Email extension is the only service that sends the email.
 const out=db.collection('srpge_mail').doc(uid+'_'+event.params.messageId);
 try{await out.create({to:[user.email],message:{subject:'SRPGE — '+subject,text},createdAt:FieldValue.serverTimestamp()});}
 catch(e){if(e.code!==6&&e.code!=='already-exists')throw e;}
});
