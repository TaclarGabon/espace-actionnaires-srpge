import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {
  initializeAuth, browserSessionPersistence, connectAuthEmulator,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, sendEmailVerification, signOut, onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  getFirestore, connectFirestoreEmulator, doc, collection, query, where,
  onSnapshot, getDocFromServer, getDocsFromServer, setDoc, updateDoc, writeBatch, runTransaction, serverTimestamp, Timestamp
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {
  getStorage, connectStorageEmulator, ref, uploadBytes, getBlob
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-storage.js';
import { firebaseConfig } from './firebase-config.js';

const adminPage = document.documentElement.dataset.role === 'admin';
const emulator = ['localhost', '127.0.0.1'].includes(location.hostname)
  && new URLSearchParams(location.search).has('emulators');
const app = initializeApp(emulator ? {
  ...firebaseConfig, projectId: 'demo-srpge', storageBucket: 'demo-srpge.appspot.com'
} : firebaseConfig, adminPage ? 'administration' : 'actionnaire');
export const auth = initializeAuth(app, { persistence: browserSessionPersistence });
auth.languageCode='fr';
const db = getFirestore(app);
const storage = getStorage(app);
if (emulator) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectStorageEmulator(storage, '127.0.0.1', 9199);
}

export { createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, sendEmailVerification, signOut, onAuthStateChanged };
const users = uid => doc(db, 'srpge_users', uid);
const dossiers = collection(db, 'dossiers');
const dossiersFor = uid => query(dossiers, adminPage
  ? where('status', '!=', 'Brouillon')
  : where('uid', '==', uid));

export const watchAdmin = (uid, next, error) =>
  onSnapshot(doc(db, 'admins', uid), { includeMetadataChanges: true }, snapshot => {
    if (!snapshot.metadata.fromCache) next(snapshot.exists() ? snapshot.data() : null);
  }, error);
export const loadProfile = async uid => (await getDocFromServer(users(uid))).data();
const identityRef = uid => doc(db, 'srpge_identity', uid);
export const loadIdentity = async uid => (await getDocFromServer(identityRef(uid))).data() || null;
export async function saveProfileData(uid, profile, identity) {
 if(auth.currentUser?.uid!==uid||adminPage)throw Error('Session non autorisée.');
 if(identity.issuer!=='GA')throw Error('Une pièce d’identité gabonaise est obligatoire.');
 const expiry=Timestamp.fromDate(new Date(identity.expiry+'T00:00:00Z'));
 let fileId=identity.fileId;
 if(identity.file instanceof File){
  const file=await prepareAttachment(identity.file);
  fileId=crypto.randomUUID();
  await uploadBytes(ref(storage,'identity-copies/'+uid+'/'+fileId),file,{contentType:file.type});
 }
 if(auth.currentUser?.uid!==uid)throw Error('Session modifiée.');
 const data={type:identity.type,number:identity.number,expiry,fileId,issuer:'GA'};
 const batch=writeBatch(db);batch.set(users(uid),{...profile,registrationComplete:true,identityExpiresAt:expiry,identityIssuer:'GA'});
 batch.set(identityRef(uid),data);
 await batch.commit();
 return data;
}
export async function deleteDraft(uid,record){
 if(adminPage||auth.currentUser?.uid!==uid||!record?.id)throw Error('Session non autorisée.');
 const pointer=doc(dossiers,record.id);
 await runTransaction(db,async tx=>{
  if(auth.currentUser?.uid!==uid)throw Error('Session modifiée.');
  const current=await tx.get(pointer),data=current.data();
  if(!data||data.uid!==uid||data.status!=='Brouillon'||data.version!==record.version)throw Error('Le dossier a changé ou a déjà été transmis. Actualisez la page.');
  tx.delete(pointer);
 });
}

const toRecords = snapshot => snapshot.docs.map(item => ({ ...item.data(), id: item.id }));
export const watchRecords = (uid, next, error) =>
  onSnapshot(dossiersFor(uid), {includeMetadataChanges:true}, snapshot => {if(!snapshot.metadata.hasPendingWrites) next(toRecords(snapshot));}, error);
export const loadRecords = async uid => toRecords(await getDocsFromServer(dossiersFor(uid)));
const adminEvents = collection(db, 'admin_events');
export const loadProfiles = async () => toRecords(await getDocsFromServer(collection(db, 'srpge_users')));
export const watchProfiles = (next,error) => onSnapshot(collection(db,'srpge_users'), {includeMetadataChanges:true}, snap=>{if(!snap.metadata.hasPendingWrites)next(toRecords(snap));},error);
export const loadAdminEvents = async () => toRecords(await getDocsFromServer(adminEvents));
export const watchAdminEvents = (next, error) => onSnapshot(adminEvents, {includeMetadataChanges:true}, snap => {
 if (!snap.metadata.hasPendingWrites) next(toRecords(snap));
}, error);
function auditKind(before, after) {
 if (after.status === 'Annulé') return 'annulation';
 if (after.sentAt !== null && after.sentAt !== before.sentAt) return 'envoi';
 if (after.confirmation === 'total' && before.confirmation !== 'total') return 'validation';
 if (after.confirmation === 'partial') return 'correction';
 return 'verification';
}

export const FILE_LIMIT = 10_000_000;
export const FILE_ACCEPT='application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif';
const imageTypes = ['image/jpeg','image/png','image/webp'];
const cache=new WeakMap();
function signature(bytes){
 const starts=s=>s.every((v,i)=>bytes[i]===v);
 if(starts([37,80,68,70,45]))return 'application/pdf';
 if(starts([137,80,78,71,13,10,26,10]))return 'image/png';
 if(starts([255,216,255]))return 'image/jpeg';
 if(starts([82,73,70,70])&&bytes[8]===87&&bytes[9]===69&&bytes[10]===66&&bytes[11]===80)return 'image/webp';
 return null;
}
async function decodeImage(file){
 if(typeof createImageBitmap==='function'){try{const b=await createImageBitmap(file);return {image:b,width:b.width,height:b.height,close:()=>b.close()};}catch(_){}}
 const url=URL.createObjectURL(file);
 try{const img=new Image();img.src=url;await img.decode();return {image:img,width:img.naturalWidth,height:img.naturalHeight,close:()=>URL.revokeObjectURL(url)};}
 catch(e){URL.revokeObjectURL(url);throw e;}
}
async function jpegFromImage(file){
 const decoded=await decodeImage(file);
 try{
  if(!decoded.width||!decoded.height||decoded.width*decoded.height>60_000_000)throw Error('Image trop grande. Prenez une photo de résolution inférieure.');
  const canvas=document.createElement('canvas'),scale=Math.min(1,3200/Math.max(decoded.width,decoded.height));
  canvas.width=Math.max(1,Math.round(decoded.width*scale));canvas.height=Math.max(1,Math.round(decoded.height*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Conversion indisponible sur cet appareil.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(decoded.image,0,0,canvas.width,canvas.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.92));
  if(!blob)throw Error('Conversion JPEG impossible.');
  return new File([blob],file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'});
 }finally{decoded.close();}
}
async function convertAttachment(file){
 if(!(file instanceof File)||!file.size||file.size>30_000_000)throw Error('Pièce vide ou trop volumineuse (30 Mo avant conversion).');
 const bytes=new Uint8Array(await file.slice(0,128).arrayBuffer());
 let type=signature(bytes),output=file;
 const brand=String.fromCharCode(...bytes.slice(4,Math.min(bytes.length,64)));
 const heic=!type&&brand.startsWith('ftyp')&&(/heic|heix|hevc|hevx|heim|heis|hevm|hevs|mif1|msf1/.test(brand));
 if(heic){
  try{output=await jpegFromImage(new File([file],file.name,{type:'image/heic'}));}
  catch(_){
   try{
    // Decoder local, pinned at build time. No document is sent to a conversion service.
    const {heicTo,isHeic}=await import('./vendor/heic-to/csp/heic-to.js');
    if(!await isHeic(file))throw Error('HEIF non reconnu');
    const blob=await heicTo({blob:file,type:'image/jpeg',quality:0.92});
    output=await jpegFromImage(new File([blob],file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'}));
   }catch(e){throw Error('Photo HEIC/HEIF non lisible sur cet appareil. Réessayez en JPEG ou choisissez Réglages > Appareil photo > Formats > Le plus compatible sur iPhone.');}
  }
 }else if(type){
  const suffix={'application/pdf':'.pdf','image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'}[type];
  const extensions={'application/pdf':/\.pdf$/i,'image/jpeg':/\.jpe?g$/i,'image/png':/\.png$/i,'image/webp':/\.webp$/i};
  if(type!==file.type||!extensions[type].test(file.name))output=new File([file],file.name.replace(/\.[^.]+$/,'')+suffix,{type});
  if(imageTypes.includes(type)){
   // Check decoding immediately; compress large images only when useful.
   let checked;
   try{checked=await decodeImage(output);if(!checked.width||!checked.height||checked.width*checked.height>60_000_000)throw Error('Dimensions non prises en charge.');}
   catch(e){throw Error('Image illisible : '+file.name);}finally{checked?.close();}
   if(output.size>1_000_000){try{const jpeg=await jpegFromImage(output);if(jpeg.size<output.size)output=jpeg;}catch(e){if(output.size>FILE_LIMIT)throw e;}}
  }
 }else throw Error('Format non accepté : '+file.name+'. Utilisez PDF, JPEG, PNG, WebP, HEIC ou HEIF.');
 if(output.size>FILE_LIMIT)throw Error('La pièce dépasse 10 Mo après traitement : '+file.name);
 if(signature(new Uint8Array(await output.slice(0,12).arrayBuffer()))!==output.type)throw Error('Format de sortie non valide.');
 return output;
}
export async function prepareAttachment(file){
 if(cache.has(file))return cache.get(file);
 const task=convertAttachment(file);cache.set(file,task);
 try{const output=await task;cache.set(output,Promise.resolve(output));return output;}catch(e){cache.delete(file);throw e;}
}

const fileRef = (uid, dossierId, category, fileId) =>
  ref(storage, `dossiers/${uid}/${dossierId}/${category}/${fileId}`);

export function downloadAttachment(file) {
  return getBlob(file.category==='identity'?ref(storage,'identity-copies/'+file.uid+'/'+file.id):fileRef(file.uid, file.dossierId, file.category, file.id), FILE_LIMIT);
}


const quotaRef=uid=>doc(db,'srpge_quota',uid);
const messageRef=(uid,id,version)=>doc(db,'srpge_messages',uid,'items',id+'_'+version);
const contribution=d=>d&&!['Brouillon','Annulé'].includes(d.status)?d.qty:0;
function quotaChanges(before,after){return contribution(before)!==contribution(after);}
function nextQuotaTotal(old,before,after){
 const next=old-contribution(before)+contribution(after);
 if(!Number.isSafeInteger(old)||old<0||!Number.isSafeInteger(next)||next<0)throw Error('Compteur de souscription incohérent. Contactez l’administration.');
 if(next>40&&next>=old)throw Error('Plafond atteint : 40 actions SRPGE cumulées par actionnaire, tous projets confondus.');
 return next;
}
export const watchShareMessages=(uid,next,error)=>onSnapshot(collection(db,'srpge_messages',uid,'items'),{includeMetadataChanges:true},snap=>{
 if(!snap.metadata.hasPendingWrites&&!snap.metadata.fromCache)next(toRecords(snap));
},error);
export async function loadShareMessages(uid,dossierId){if(!adminPage)throw Error('Accès réservé à l’administration.');return toRecords(await getDocsFromServer(query(collection(db,'srpge_messages',uid,'items'),where('dossierId','==',dossierId))));}
// The mail outbox is written only by Cloud Functions, never by browser clients.
export async function loadMailDelivery(dossierId){
 if(!adminPage||!auth.currentUser)throw Error('Accès réservé à l’administration.');
 return toRecords(await getDocsFromServer(query(collection(db,'srpge_mail_outbox'),where('dossierId','==',dossierId))));
}
export async function markShareMessageRead(uid,id){
 if(adminPage||auth.currentUser?.uid!==uid)throw Error('Session non autorisée.');
 const pointer=doc(db,'srpge_messages',uid,'items',id);
 await runTransaction(db,async tx=>{const snap=await tx.get(pointer);if(snap.exists()&&snap.data().readAt==null)tx.update(pointer,{readAt:serverTimestamp()});});
}

export async function setShareMessageMailbox(uid,id,mailbox){
 if(adminPage||auth.currentUser?.uid!==uid||!['inbox','archive','trash'].includes(mailbox))throw Error('Action non autorisée.');
 const pointer=doc(db,'srpge_messages',uid,'items',id);
 await runTransaction(db,async tx=>{
  const snap=await tx.get(pointer);
  if(!snap.exists())throw Error('Message indisponible.');
  const m=snap.data();
  if(m.actor==='administration'&&m.readAt==null)throw Error('Marquez ce message comme lu avant de le ranger.');
  if((m.mailbox||'inbox')!==mailbox)tx.update(pointer,{mailbox});
 });
}

export async function saveRecord(uid, record, previous) {
  const pointer = previous ? doc(dossiers, previous.id) : doc(dossiers);
  const owner = previous?.uid ?? uid;
  const { id, ...data } = record;
  data.uid = owner;
  data.version = (previous?.version ?? 0) + 1;

  const uploads = [];
  for (const category of ['proof', 'payment', 'official']) {
    const files = data[category];
    if (files.length > 10) throw Error('Ajoutez au maximum 10 pièces par catégorie.');
    data[category] = {};
    for (const item of files) {
      if (!(item instanceof File)) {
        data[category][item.id] = item.name;
        continue;
      }
      const file = await prepareAttachment(item);
      const fileId = crypto.randomUUID();
      data[category][fileId] = file.name.slice(0, 255);
      uploads.push({ pointer: fileRef(owner, pointer.id, category, fileId), file });
    }
  }

  for (const upload of uploads) {
    if (auth.currentUser?.uid !== uid) throw Error('La session a changé.');
    await uploadBytes(upload.pointer, upload.file, { contentType: upload.file.type });
  }

  await runTransaction(db, async transaction => {
    if (auth.currentUser?.uid !== uid) throw Error('La session a changé.');
    const current = await transaction.get(pointer);
    if ((current.data()?.version ?? 0) !== (previous?.version ?? 0)) {
      throw Error('Le dossier a été modifié. Rouvrez-le pour consulter sa dernière version.');
    }
    const before=current.data();
    let quotaUpdate=null;
    if(quotaChanges(before,data)){
      const pointerQuota=quotaRef(owner),snapshot=await transaction.get(pointerQuota),old=snapshot.exists()?snapshot.data().total:0;
      quotaUpdate={pointer:pointerQuota,data:{total:nextQuotaTotal(old,before,data),dossierId:pointer.id,dossierVersion:data.version}};
    }
    if (!adminPage) {
      // Preserve server timestamps even when the owner edits a returned dossier.
      for(const key of ['submittedAt','lastSubmittedAt']) {
        if(before && Object.prototype.hasOwnProperty.call(before,key)) data[key]=before[key];
        else delete data[key];
      }
      if(data.status==='Transmis' && (!before || ['Brouillon','À corriger','Transmis'].includes(before.status))){
        if(!before || before.status==='Brouillon') data.submittedAt=serverTimestamp();
        data.lastSubmittedAt=serverTimestamp();
      }
    }
    if (adminPage) {
      const administrator = await transaction.get(doc(db, 'admins', uid));
      if (!administrator.exists()) throw Error('Accès administrateur retiré.');
      const email = auth.currentUser.email;
      transaction.set(doc(adminEvents, pointer.id+'_'+data.version), {
        dossierId:pointer.id, version:data.version, actorUid:uid, actorEmail:email,
        actorName:administrator.data().name ?? email, action:auditKind(current.data(), data),
        status:data.status, confirmation:data.confirmation, docOK:data.docOK, payOK:data.payOK,
        at:serverTimestamp()
      });
    }
    if(quotaUpdate)transaction.set(quotaUpdate.pointer,quotaUpdate.data);
    if(data.status!=='Brouillon')transaction.set(messageRef(owner,pointer.id,data.version),{
      dossierId:pointer.id,version:data.version,branch:data.branch,status:data.status,actor:adminPage?'administration':'actionnaire',
      reason:data.reason,docOK:data.docOK,payOK:data.payOK,officialCount:Object.keys(data.official).length,
      at:serverTimestamp(),readAt:null
    });
    transaction.set(pointer, data);
    // Le profil est enregistré uniquement par saveProfileData, jamais par un dossier.
  });
  // The committed document contains resolved server timestamps. A failed read must not undo the successful write.
  try {const saved=await getDocFromServer(pointer);if(saved.exists())return decodeRecord({...saved.data(),id:pointer.id});} catch (_) {}
  return decodeRecord({ ...data, id: pointer.id });
}

export function decodeRecord(record) {
  const result = { ...record };
  for (const category of ['proof', 'payment', 'official']) {
    result[category] = Object.entries(record[category]).map(([id, name]) => ({
      uid: record.uid, dossierId: record.id, category, id, name
    }));
  }
  return result;
}

const activities=collection(db,'admin_activity');
export const watchActivity=(next,error)=>onSnapshot(activities,{includeMetadataChanges:true},snap=>{if(!snap.metadata.hasPendingWrites&&!snap.metadata.fromCache)next(toRecords(snap));},error);
export async function openActivity(uid,kind,dossierId=''){
 const user=auth.currentUser;if(user?.uid!==uid)throw Error('Session modifiée');
 const ref=doc(activities);await setDoc(ref,{uid,email:user.email,kind,dossierId,startedAt:serverTimestamp(),lastSeenAt:serverTimestamp(),endedAt:null});return ref.id;
}
export async function touchActivity(id,end=false){await updateDoc(doc(activities,id),end?{lastSeenAt:serverTimestamp(),endedAt:serverTimestamp()}:{lastSeenAt:serverTimestamp()});}
