import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, User, getAuth, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { SaveData, getLevelFromXp, validateSaveData } from './game/progression';
import { LeaderboardEntry } from './game/types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function signInWithGoogle(): Promise<User | null> {
  const res = await signInWithPopup(auth, googleProvider);
  return res.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export async function loadCloudSave(uid: string): Promise<SaveData | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return validateSaveData(snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function writeCloudSave(uid: string, save: SaveData): Promise<void> {
  const path = `users/${uid}`;
  const safeName = (save.callsign || 'OPERATIVE').trim().slice(0, 16) || 'OPERATIVE';
  const payload = {
    ownerId: uid,
    callsign: safeName,
    dCoins: Math.max(0, Math.floor(save.dCoins)),
    xp: Math.max(0, Math.floor(save.xp)),
    totalKills: Math.max(0, Math.floor(save.totalKills)),
    totalDeaths: Math.max(0, Math.floor(save.totalDeaths)),
    mpKills: Math.max(0, Math.floor(save.mpKills)),
    mpDeaths: Math.max(0, Math.floor(save.mpDeaths)),
    mpWins: Math.max(0, Math.floor(save.mpWins)),
    matchesPlayed: Math.max(0, Math.floor(save.matchesPlayed)),
    headshots: Math.max(0, Math.floor(save.headshots)),
    clearedMissions: save.clearedMissions.slice(0, 40),
    secretsFound: save.secretsFound.slice(0, 10),
    unlockedSkins: save.unlockedSkins.slice(0, 20),
    unlockedGunSkins: save.unlockedGunSkins.slice(0, 20),
    equippedSkin: save.equippedSkin.slice(0, 40),
    equippedGunSkin: save.equippedGunSkin.slice(0, 40),
    achievements: save.achievements.slice(0, 40),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  // Mirror compact non-PII stats row onto shared leaderboard
  const lbPath = `leaderboard/${uid}`;
  const kd = save.totalDeaths > 0 ? Number((save.totalKills / save.totalDeaths).toFixed(2)) : save.totalKills;
  const lvl = getLevelFromXp(save.xp).level;
  try {
    await setDoc(doc(db, 'leaderboard', uid), {
      ownerId: uid,
      name: safeName,
      kills: Math.max(0, Math.floor(save.totalKills)),
      deaths: Math.max(0, Math.floor(save.totalDeaths)),
      kd,
      wins: Math.max(0, Math.floor(save.mpWins)),
      xp: Math.max(0, Math.floor(save.xp)),
      level: lvl,
      missionsCleared: Math.min(40, save.clearedMissions.length),
      secretsFound: Math.min(10, save.secretsFound.length),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, lbPath);
  }
}

export async function fetchCloudLeaderboard(maxRows = 50): Promise<LeaderboardEntry[]> {
  const path = 'leaderboard';
  try {
    const safeLimit = Math.min(50, Math.max(1, Math.floor(maxRows)));
    const q = query(
      collection(db, 'leaderboard'),
      where('kills', '>=', 0),
      orderBy('kills', 'desc'),
      limit(safeLimit),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const kills = Number(data.kills) || 0;
      const deaths = Number(data.deaths) || 0;
      return {
        name: String(data.name || 'OPERATIVE'),
        kills,
        deaths,
        kd: typeof data.kd === 'number' ? data.kd : deaths > 0 ? Number((kills / deaths).toFixed(2)) : kills,
        wins: Number(data.wins) || 0,
        xp: Number(data.xp) || 0,
        level: Number(data.level) || 1,
        missionsCleared: Number(data.missionsCleared) || 0,
        secretsFound: Number(data.secretsFound) || 0,
        updatedAt: data.updatedAt?.toMillis?.() ?? Date.now(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
