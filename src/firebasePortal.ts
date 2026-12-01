import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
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

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export type PortalGameThemeKey = 'chess' | 'gomoku' | 'baduk' | 'bomb';

export interface EquippedThemes {
  chess: 'default' | 'medieval_castle';
  gomoku: 'tapgol_park' | 'bamboo_forest' | 'default';
  baduk: 'tapgol_park' | 'sky_temple' | 'default';
  bomb: 'cyber_space' | 'default';
}

export interface PortalUserProfile {
  uid: string;
  nickname: string;
  role: 'user';
  wins: {
    chess: number;
    gomoku: number;
    baduk: number;
  };
  bestBombStage: number;
  bestNeonDashScore: number;
  equipped: EquippedThemes;
}

const DEFAULT_THEMES: EquippedThemes = {
  chess: 'default',
  gomoku: 'tapgol_park',
  baduk: 'tapgol_park',
  bomb: 'cyber_space',
};

const VALID_THEMES: Record<PortalGameThemeKey, readonly string[]> = {
  chess: ['default', 'medieval_castle'],
  gomoku: ['tapgol_park', 'bamboo_forest', 'default'],
  baduk: ['tapgol_park', 'sky_temple', 'default'],
  bomb: ['cyber_space', 'default'],
};

const UID_REGEX = /^[a-zA-Z0-9_\-]+$/;

function sanitizeNickname(raw: unknown, fallback = '네온플레이어'): string {
  const cleaned = String(raw || '').trim().slice(0, 40);
  if (cleaned.length >= 1) return cleaned;
  return String(fallback || '네온플레이어').trim().slice(0, 40) || '네온플레이어';
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? Math.floor(val) : parseInt(String(val ?? ''), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeEquipped(raw: unknown): EquippedThemes {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pick = <T extends string>(game: PortalGameThemeKey, fallback: T): T => {
    const val = String(src[game] || '');
    return (VALID_THEMES[game].includes(val) ? val : fallback) as T;
  };
  return {
    chess: pick('chess', DEFAULT_THEMES.chess),
    gomoku: pick('gomoku', DEFAULT_THEMES.gomoku),
    baduk: pick('baduk', DEFAULT_THEMES.baduk),
    bomb: pick('bomb', DEFAULT_THEMES.bomb),
  };
}

function sanitizeWins(raw: unknown): PortalUserProfile['wins'] {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    chess: clampInt(src.chess, 0, 1000000, 0),
    gomoku: clampInt(src.gomoku, 0, 1000000, 0),
    baduk: clampInt(src.baduk, 0, 1000000, 0),
  };
}

let pendingCustomNickname: string | null = null;
let currentProfile: PortalUserProfile | null = null;

async function ensureAndLoadUserProfile(fbUser: User): Promise<PortalUserProfile> {
  if (!UID_REGEX.test(fbUser.uid) || fbUser.uid.length > 128) {
    throw new Error('Invalid Firebase UID format.');
  }
  const path = `users/${fbUser.uid}`;
  const userRef = doc(db, 'users', fbUser.uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) {
    const chosenNickname = sanitizeNickname(
      pendingCustomNickname || fbUser.displayName || fbUser.email?.split('@')[0],
      '네온플레이어'
    );
    pendingCustomNickname = null;

    const initialEquipped = sanitizeEquipped(
      typeof window !== 'undefined' && typeof (window as unknown as { getEquippedThemes?: () => unknown }).getEquippedThemes === 'function'
        ? (window as unknown as { getEquippedThemes: () => unknown }).getEquippedThemes()
        : DEFAULT_THEMES
    );

    try {
      await setDoc(userRef, {
        uid: fbUser.uid,
        nickname: chosenNickname,
        role: 'user',
        wins: { chess: 0, gomoku: 0, baduk: 0 },
        bestBombStage: 1,
        bestNeonDashScore: 0,
        equipped: initialEquipped,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }

    return {
      uid: fbUser.uid,
      nickname: chosenNickname,
      role: 'user',
      wins: { chess: 0, gomoku: 0, baduk: 0 },
      bestBombStage: 1,
      bestNeonDashScore: 0,
      equipped: initialEquipped,
    };
  }

  pendingCustomNickname = null;
  const data = snap.data() as Record<string, unknown>;
  return {
    uid: fbUser.uid,
    nickname: sanitizeNickname(data.nickname, fbUser.displayName || '네온플레이어'),
    role: 'user',
    wins: sanitizeWins(data.wins),
    bestBombStage: clampInt(data.bestBombStage, 1, 20, 1),
    bestNeonDashScore: clampInt(data.bestNeonDashScore, 0, 100000000, 0),
    equipped: sanitizeEquipped(data.equipped),
  };
}

declare global {
  interface Window {
    __onFirebaseUserChanged?: (profile: PortalUserProfile | null, ready: boolean) => void;
    FirebasePortal?: {
      isReady: () => boolean;
      getCachedProfile: () => PortalUserProfile | null;
      loginWithGoogle: (preferredNickname?: string) => Promise<{
        ok: boolean;
        profile?: PortalUserProfile;
        code?: string;
        message?: string;
      }>;
      logout: () => Promise<void>;
      saveFieldPatch: (
        uid: string,
        field: 'nickname' | 'equipped' | 'wins' | 'bestBombStage' | 'bestNeonDashScore',
        value: unknown
      ) => Promise<void>;
    };
  }
}

let authReady = false;

onAuthStateChanged(auth, async (fbUser) => {
  if (!fbUser) {
    currentProfile = null;
    authReady = true;
    window.__onFirebaseUserChanged?.(null, true);
    return;
  }

  try {
    const profile = await ensureAndLoadUserProfile(fbUser);
    currentProfile = profile;
    authReady = true;
    window.__onFirebaseUserChanged?.(profile, true);
  } catch (err) {
    console.error('Failed to load user profile from Firestore:', err);
    currentProfile = null;
    authReady = true;
    window.__onFirebaseUserChanged?.(null, true);
  }
});

window.FirebasePortal = {
  isReady: () => authReady,
  getCachedProfile: () => currentProfile,

  async loginWithGoogle(preferredNickname?: string) {
    const cleanedNick = String(preferredNickname || '').trim().slice(0, 40);
    pendingCustomNickname = cleanedNick.length >= 1 ? cleanedNick : null;

    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const profile = await ensureAndLoadUserProfile(cred.user);
      currentProfile = profile;
      authReady = true;
      window.__onFirebaseUserChanged?.(profile, true);
      return { ok: true, profile };
    } catch (error: unknown) {
      pendingCustomNickname = null;
      const errObj = error as { code?: string; message?: string };
      const code = errObj?.code || 'auth/unknown';
      let message = 'Google 로그인 중 오류가 발생했습니다.';
      if (code === 'auth/popup-closed-by-user') {
        message = '로그인 팝업이 닫혔습니다. 다시 시도해 주세요.';
      } else if (code === 'auth/popup-blocked') {
        message = '브라우저에서 팝업이 차단되었습니다. 팝업 차단을 해제한 뒤 다시 시도해 주세요.';
      } else if (code === 'auth/unauthorized-domain') {
        message = '현재 도메인이 Firebase 승인 도메인에 등록되어 있지 않습니다. Firebase Console에서 도메인을 추가해 주세요.';
      } else if (errObj?.message) {
        message = errObj.message;
      }
      return { ok: false, code, message };
    }
  },

  async logout() {
    await signOut(auth);
    currentProfile = null;
    window.__onFirebaseUserChanged?.(null, true);
  },

  async saveFieldPatch(
    uid: string,
    field: 'nickname' | 'equipped' | 'wins' | 'bestBombStage' | 'bestNeonDashScore',
    value: unknown
  ) {
    if (!auth.currentUser || auth.currentUser.uid !== uid) {
      return;
    }
    const path = `users/${uid}`;
    const userRef = doc(db, 'users', uid);

    let payload: Record<string, unknown>;
    if (field === 'nickname') {
      payload = {
        nickname: sanitizeNickname(value, currentProfile?.nickname || '네온플레이어'),
        updatedAt: serverTimestamp(),
      };
    } else if (field === 'equipped') {
      payload = {
        equipped: sanitizeEquipped(value),
        updatedAt: serverTimestamp(),
      };
    } else if (field === 'wins') {
      const nextWins = sanitizeWins(value);
      const curWins = currentProfile?.wins || { chess: 0, gomoku: 0, baduk: 0 };
      payload = {
        wins: {
          chess: Math.max(curWins.chess, nextWins.chess),
          gomoku: Math.max(curWins.gomoku, nextWins.gomoku),
          baduk: Math.max(curWins.baduk, nextWins.baduk),
        },
        updatedAt: serverTimestamp(),
      };
    } else if (field === 'bestBombStage') {
      const curStage = currentProfile?.bestBombStage || 1;
      payload = {
        bestBombStage: Math.max(curStage, clampInt(value, 1, 20, 1)),
        updatedAt: serverTimestamp(),
      };
    } else if (field === 'bestNeonDashScore') {
      const curScore = currentProfile?.bestNeonDashScore || 0;
      payload = {
        bestNeonDashScore: Math.max(curScore, clampInt(value, 0, 100000000, 0)),
        updatedAt: serverTimestamp(),
      };
    } else {
      return;
    }

    if (currentProfile) {
      currentProfile = {
        ...currentProfile,
        [field]: payload[field],
      } as PortalUserProfile;
    }

    try {
      await updateDoc(userRef, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },
};
