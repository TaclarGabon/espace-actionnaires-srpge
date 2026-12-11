// Server-only notification queue. No credentials in this repository.
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { defineString } = require("firebase-functions/params");
const app=initializeApp(),db=getFirestore(app),auth=getAuth(app);
const enabled=defineString("SRPGE_MAIL_ENABLED",{default:"false"});
const testRecipient=defineString("SRPGE_MAIL_TEST_RECIPIENT",{default:""});
const project=app.options.projectId||process.env.GCLOUD_PROJECT||process.env.GOOGLE_CLOUD_PROJECT;
const origins={"srpge-production":"https://srpge-production.web.app","srpge-actionnaires":"https://srpge-actionnaires--recette-14kq3yda.web.app"};
exports.queueShareholderEmail=onDocumentCreated({document:"srpge_messages/{uid}/items/{messageId}",region:"europe-west1",retry:true},async event=>{
 if(enabled.value()!=="true"||!origins[project]||!event.data)return;
 const m=event.data.data(),{uid,messageId}=event.params;
 if(m.actor!=="administration"||!Number.isSafeInteger(m.version)||messageId!==m.dossierId+"_"+m.version)return;
 const [audit,dossier]=await Promise.all([db.doc("admin_events/"+messageId).get(),db.doc("dossiers/"+m.dossierId).get()]);
 if(!audit.exists||!dossier.exists||dossier.data().uid!==uid||audit.data().dossierId!==m.dossierId||audit.data().version!==m.version)return;
 let user;
 try{user=await auth.getUser(uid)}catch(e){if(e.code==="auth/user-not-found")return;throw e;}
 if(!user.emailVerified||user.disabled||!user.email)return;
 if(project==="srpge-actionnaires"&&(!testRecipient.value()||user.email.toLowerCase()!==testRecipient.value().trim().toLowerCase()))return;
 const target=db.collection("srpge_mail_outbox").doc(messageId);
 const link=origins[project]+"/";
 const subject=(project==="srpge-actionnaires"?"[RECETTE] ":"")+"SRPGE — Nouveau message dans votre espace";
 const body="Bonjour,\n\nUne nouvelle information concernant votre dossier est disponible dans votre espace SRPGE. Connectez-vous et consultez la rubrique Profil, puis la notification correspondante.\n\n"+link+"\n\nPour votre confidentialité, les messages détaillés et pièces officielles restent dans votre espace sécurisé.\n\nL’équipe SRPGE";
 await db.runTransaction(async tx=>{if((await tx.get(target)).exists)return;tx.create(target,{to:[user.email],message:{subject,text:body}});});
});
