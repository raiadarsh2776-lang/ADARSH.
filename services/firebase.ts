
import { initializeApp } from "firebase/app";
import { getFirestore, doc, setDoc, serverTimestamp } from "firebase/firestore";
import { User } from "../types";

// Safely access process.env to prevent ReferenceErrors if process is undefined
const getEnv = (key: string): string | undefined => {
  try {
    return (typeof process !== 'undefined' && process.env) ? (process.env[key] as string) : undefined;
  } catch {
    return undefined;
  }
};

const apiKey = getEnv('API_KEY');
const projectId = getEnv('PROJECT_ID');

// Firebase configuration using environment variables
const firebaseConfig = {
  apiKey: apiKey,
  authDomain: getEnv('AUTH_DOMAIN') || (projectId ? `${projectId}.firebaseapp.com` : undefined),
  projectId: projectId,
  storageBucket: getEnv('STORAGE_BUCKET'),
  messagingSenderId: getEnv('MESSAGING_SENDER_ID'),
  appId: getEnv('APP_ID')
};

// Only initialize if we have the minimum requirements, otherwise export a dummy or fail gracefully
let dbInstance: any = null;
if (projectId) {
  try {
    const app = initializeApp(firebaseConfig);
    dbInstance = getFirestore(app);
  } catch (err) {
    console.error("Firebase Initialization Failed:", err);
  }
}

export const db = dbInstance;

/**
 * Syncs user data to Firestore for global admin tracking.
 * Operates in parallel with localStorage to ensure redundancy and global visibility.
 */
export const syncUserToFirestore = async (user: User) => {
  if (!db || !projectId) {
    console.warn("Firebase not initialized. Skipping global sync.");
    return;
  }

  try {
    const userRef = doc(db, "users", user.id);
    await setDoc(userRef, {
      uid: user.id,
      name: user.name,
      email: user.email || null,
      phone: user.phone || null,
      authMethod: user.authMethod,
      isSubscribed: user.isSubscribed,
      loginTime: serverTimestamp(),
      lastActive: serverTimestamp(),
      platform: "web-mastery-portal"
    }, { merge: true });
  } catch (error) {
    // Fail gracefully to not block user access
    console.error("Firestore Sync Error:", error);
  }
};
