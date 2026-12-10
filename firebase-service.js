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
 const expiry=Timestamp.fromDate(new Date(identity.expiry+'T00:00:00Z'));
 let fileId=identity.fileId;
 if(identity.file instanceof File){
  const file=identity.file;
  if(!file.size||file.size>FILE_LIMIT||!['application/pdf',...imageTypes].includes(file.type))throw Error('Copie non acceptée. PDF, JPEG, PNG ou WebP, 10 Mo maximum.');
  fileId=crypto.randomUUID();
  await uploadBytes(ref(storage,'identity-copies/'+uid+'/'+fileId),file,{contentType:file.type});
 }
 if(auth.currentUser?.uid!==uid)throw Error('Session modifiée.');
 const data={type:identity.type,number:identity.number,expiry,fileId};
 const batch=writeBatch(db);batch.set(users(uid),{...profile,registrationComplete:true,identityExpiresAt:expiry});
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
const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];

async function prepareFile(file) {
  if (!file.size || !['application/pdf', ...imageTypes].includes(file.type)) {
    throw Error('Format non accepté : ' + file.name + '. Utilisez PDF, JPEG, PNG ou WebP.');
  }
  let output = file;
  if (imageTypes.includes(file.type) && file.size > 1_000_000) {
    const bitmap = await createImageBitmap(file);
    try {
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 3200 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const compressed = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
      if (compressed && compressed.size < file.size) {
        output = new File([compressed], file.name.replace(/\.[^.]+$/, '') + '.jpg', {
          type: 'image/jpeg'
        });
      }
    } finally {
      bitmap.close();
    }
  }
  if (output.size > FILE_LIMIT) throw Error('La pièce dépasse 10 Mo : ' + file.name);
  return output;
}

const fileRef = (uid, dossierId, category, fileId) =>
  ref(storage, `dossiers/${uid}/${dossierId}/${category}/${fileId}`);

export function downloadAttachment(file) {
  return getBlob(file.category==='identity'?ref(storage,'identity-copies/'+file.uid+'/'+file.id):fileRef(file.uid, file.dossierId, file.category, file.id), FILE_LIMIT);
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
      const file = await prepareFile(item);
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
