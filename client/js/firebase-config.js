/**
 * Firebase initialization for StudyFlow.
 *
 * Web config values identify your Firebase project in the browser and are safe
 * to include in frontend code. Data privacy is enforced by Firestore Security
 * Rules (firestore.rules) so each user can only access their own records.
 */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

export const firebaseConfig = {
  apiKey: 'AIzaSyDLjZYnPvOimXsNfom69sDJ-VsoSy--um4',
  authDomain: 'study-flow-8d35a.firebaseapp.com',
  projectId: 'study-flow-8d35a',
  storageBucket: 'study-flow-8d35a.firebasestorage.app',
  messagingSenderId: '222518357190',
  appId: '1:222518357190:web:664fa46bf0994337f2bbc7',
  measurementId: 'G-JVJLSQ2SKF',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
