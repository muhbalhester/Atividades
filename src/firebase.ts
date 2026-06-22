import { useState, useEffect } from 'react';
import { initializeApp } from 'firebase/app';

import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, onSnapshot, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, query, where, orderBy, Timestamp } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager()
  })
}, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();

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
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const login = () => signInWithPopup(auth, googleProvider);
export const logout = () => signOut(auth);

// Setores de Banco de Dados: Produção e Teste
let activeDbEnv: 'production' | 'test' = (localStorage.getItem('db_env') as any) || 'production';

export function getActiveDbEnv(): 'production' | 'test' {
  return activeDbEnv;
}

export function setActiveDbEnv(env: 'production' | 'test') {
  activeDbEnv = env;
  localStorage.setItem('db_env', env);
  window.dispatchEvent(new Event('db-env-changed'));
}

export function getColName(baseName: string): string {
  if (baseName === 'authorized_users') {
    return 'authorized_users';
  }
  if (activeDbEnv === 'test') {
    return `test_${baseName}`;
  }
  return baseName;
}

export function useDbEnv(): 'production' | 'test' {
  const [env, setEnv] = useState<'production' | 'test'>(getActiveDbEnv());

  useEffect(() => {
    const handleEnvChanged = () => {
      setEnv(getActiveDbEnv());
    };
    window.addEventListener('db-env-changed', handleEnvChanged);
    return () => {
      window.removeEventListener('db-env-changed', handleEnvChanged);
    };
  }, []);

  return env;
}
