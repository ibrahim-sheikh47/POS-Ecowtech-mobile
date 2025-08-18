import { getApps, initializeApp } from "firebase/app"
import {
  getAuth,
  initializeAuth,
  getReactNativePersistence,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore"
import { getStorage } from "firebase/storage"
import AsyncStorage from "@react-native-async-storage/async-storage";

const firebaseConfig = {
  apiKey: "AIzaSyBC9Hg3gxmocaYQom4pSy8rWc9FyaUXItI",
  authDomain: "hoc-smart-attendance.firebaseapp.com",
  projectId: "hoc-smart-attendance",
  storageBucket: "hoc-smart-attendance.firebasestorage.app",
  messagingSenderId: "75763552277",
  appId: "1:75763552277:web:43ab0c3a8df76cde62be1c",
  measurementId: "G-4FWJN1ZPBM",
}

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(AsyncStorage), // Use AsyncStorage for persistence
});
const firestoreDb = getFirestore(app);
const storage = getStorage(app);


export { auth, firestoreDb, storage };
