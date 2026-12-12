const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync(__dirname+"/index.js","utf8");
async function run(){
 const id="abcdefghijklmnopqrst",messageId=id+"_2";
 let project="srpge-actionnaires",enabled="false",recipient="",owner="u",user={email:"test@example.invalid",emailVerified:true,disabled:false},records=new Map(),sends=0,fail=false,mail;
 const target={update:async data=>Object.assign(records.get(messageId),data)};
 const db={doc:path=>({get:async()=>({exists:true,data:()=>path.startsWith("admin_events/")?{dossierId:id,version:2}:{uid:owner}})}),collection:()=>({doc:()=>target}),runTransaction:async fn=>fn({get:async()=>({exists:records.has(messageId)}),create:(_,v)=>records.set(messageId,v)})};
 const modules={"firebase-admin/app":{initializeApp:()=>({options:{projectId:project}})},"firebase-admin/firestore":{getFirestore:()=>db,FieldValue:{serverTimestamp:()=>0}},"firebase-admin/auth":{getAuth:()=>({getUser:async()=>user})},"firebase-functions/v2/firestore":{onDocumentCreated:(o,cb)=>cb},"firebase-functions/params":{defineString:n=>({value:()=>n==="SRPGE_MAIL_ENABLED"?enabled:recipient}),defineSecret:()=>({value:()=>"fake-secret"})},nodemailer:{createTransport:opts=>{assert.equal(opts.port,465);assert.equal(opts.secure,true);return{sendMail:async m=>{mail=m;sends++;if(fail)throw Error("fake SMTP failure");return{accepted:[user.email]};}}}}};
 function load(){const exports={};vm.runInNewContext(source,{require:n=>modules[n],exports,process:{env:{}},console:{error:()=>{}}});return exports.sendShareholderEmail;}
 const evt=(actor="administration",fields={})=>({data:{data:()=>({actor,dossierId:id,version:2,reason:"PRIVATE",...fields})},params:{uid:"u",messageId}});
 let fn=load();await fn(evt());assert.equal(sends,0);enabled="true";await fn(evt());assert.equal(sends,0);
 recipient=user.email;await fn(evt("actionnaire"));assert.equal(sends,0);
 user.emailVerified=false;await fn(evt());assert.equal(sends,0);user.emailVerified=true;
 owner="other";await fn(evt());assert.equal(sends,0);owner="u";
 await fn(evt());await fn(evt());assert.equal(sends,1);assert.equal(records.get(messageId).state,"accepted");assert.equal(mail.to.address,user.email);assert.ok(mail.subject.startsWith("[RECETTE]"));assert.ok(mail.text.includes("https://srpge-actionnaires.web.app/"));assert.ok(!mail.text.includes("--recette-"));assert.ok(!mail.text.includes("PRIVATE"));assert.ok(!JSON.stringify(records.get(messageId)).includes(user.email));
 records.clear();fail=true;await fn(evt());await fn(evt());assert.equal(sends,2);assert.equal(records.get(messageId).state,"uncertain");
 project="srpge-production";records.clear();fail=false;recipient="";fn=load();await fn(evt());assert.equal(sends,3);assert.ok(mail.text.includes("https://srpge-production.web.app"));
 for(const [fields,label] of [
  [{status:"À corriger"},"Votre dossier nécessite un complément"],
  [{status:"Transmis",payOK:true},"Votre paiement a été confirmé"],
  [{status:"Validé",payOK:true},"Votre dossier a été validé"],
  [{status:"Documents officiels envoyés",payOK:true},"Vos documents officiels sont disponibles"],
  [{status:"Annulé"},"Votre dossier a été annulé"]
 ]){records.clear();await fn(evt("administration",fields));assert.equal(mail.subject,"SRPGE — "+label);assert.ok(!mail.text.includes("PRIVATE"));}
 console.log("OK : protections SMTP, séparation Production, lien Recette permanent et cinq types de notifications.");
}
run().catch(e=>{console.error(e);process.exitCode=1;});
