// Server-only notification delivery via Hostinger. Never store SMTP credentials in Firestore.
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { defineString, defineSecret } = require("firebase-functions/params");
const nodemailer = require("nodemailer");
const app=initializeApp(),db=getFirestore(app),auth=getAuth(app);
const enabled=defineString("SRPGE_MAIL_ENABLED",{default:"false"});
const testRecipient=defineString("SRPGE_MAIL_TEST_RECIPIENT",{default:""});
const smtpPassword=defineSecret("SRPGE_SMTP_PASSWORD");
const project=app.options.projectId||process.env.GCLOUD_PROJECT||process.env.GOOGLE_CLOUD_PROJECT;
const origins={"srpge-production":"https://srpge-production.web.app","srpge-actionnaires":"https://srpge-actionnaires.web.app"};
const sender="contact@srpge.ga";
const region=defineString("SRPGE_MAIL_REGION",{default:"europe-west9"});
exports.sendShareholderEmail=onDocumentCreated({
 document:"srpge_messages/{uid}/items/{messageId}",region,secrets:[smtpPassword],
 retry:true,timeoutSeconds:90,maxInstances:2,concurrency:1
},async event=>{
 if(enabled.value()!=="true"||!origins[project]||!event.data)return;
 const m=event.data.data(),{uid,messageId}=event.params;
 if(m.actor!=="administration"||!Number.isSafeInteger(m.version)||typeof m.dossierId!=="string"||! /^[A-Za-z0-9]{20}$/.test(m.dossierId)||messageId!==m.dossierId+"_"+m.version)return;
 const [audit,dossier]=await Promise.all([db.doc("admin_events/"+messageId).get(),db.doc("dossiers/"+m.dossierId).get()]);
 if(!audit.exists||!dossier.exists||dossier.data().uid!==uid||audit.data().dossierId!==m.dossierId||audit.data().version!==m.version)return;
 let user;
 try{user=await auth.getUser(uid)}catch(e){if(e.code==="auth/user-not-found")return;throw e;}
 if(!user.emailVerified||user.disabled||!user.email)return;
 if(project==="srpge-actionnaires"&&(!testRecipient.value()||user.email.toLowerCase()!==testRecipient.value().trim().toLowerCase()))return;
 const password=smtpPassword.value();
 if(!password)throw Error("SMTP secret unavailable");
 const target=db.collection("srpge_mail_outbox").doc(messageId);
 // Reserve the message before contacting SMTP. A retry never sends an already reserved message.
 // A crash after SMTP acceptance leaves sending/uncertain for operator review, not automatic duplication.
 const claimed=await db.runTransaction(async tx=>{
  if((await tx.get(target)).exists)return false;
  tx.create(target,{uid,dossierId:m.dossierId,version:m.version,state:"sending",createdAt:FieldValue.serverTimestamp()});
  return true;
 });
 if(!claimed)return;
 const link=origins[project]+"/";
 // Only fixed notification labels; no names, amounts, documents or correction details in email.
 const label=m.status==="Documents officiels envoyés"?"Vos documents officiels sont disponibles":
  m.status==="À corriger"?"Votre dossier nécessite un complément":
  m.status==="Annulé"?"Votre dossier a été annulé":
  m.status==="Validé"?"Votre dossier a été validé":
  m.payOK===true?"Votre paiement a été confirmé":
  "Nouveau message dans votre espace";
 const subject=(project==="srpge-actionnaires"?"[RECETTE] ":"")+"SRPGE — "+label;
 const body="Bonjour,\n\nUne nouvelle information concernant votre dossier est disponible dans votre espace SRPGE. Connectez-vous et consultez la rubrique Profil, puis la notification correspondante.\n\n"+link+"\n\nPour votre confidentialité, les messages détaillés et pièces officielles restent dans votre espace sécurisé.\n\nL’administration SRPGE";
 try{
  const transport=nodemailer.createTransport({host:"smtp.hostinger.com",port:465,secure:true,auth:{user:sender,pass:password},tls:{minVersion:"TLSv1.2"},connectionTimeout:15000,greetingTimeout:15000,socketTimeout:30000});
  const result=await transport.sendMail({from:{name:"SRPGE – Administration",address:sender},replyTo:sender,to:{name:"",address:user.email},subject,text:body,messageId:"<srpge-"+project+"-"+messageId+"@srpge.ga>"});
  if(!Array.isArray(result.accepted)||!result.accepted.length)throw Error("SMTP not accepted");
 }catch(error){
  // Do not log recipient, SMTP response, password or content.
  await target.update({state:"uncertain",updatedAt:FieldValue.serverTimestamp()});
  console.error("SRPGE SMTP delivery requires review",messageId);
  return;
 }
 await target.update({state:"accepted",updatedAt:FieldValue.serverTimestamp()});
});
