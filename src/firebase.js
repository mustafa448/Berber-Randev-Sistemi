import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// Doğrudan Firebase panelinden gelen güncel bilgiler
const firebaseConfig = {
  apiKey: "AIzaSyBCv_H3lDs-HjhAyMwRhGoVk-bfh30HXMg",
  authDomain: "arenlyberber.firebaseapp.com",
  projectId: "arenlyberber",
  storageBucket: "arenlyberber.firebasestorage.app",
  messagingSenderId: "839425243905",
  appId: "1:839425243905:web:73755e5a108a4db1dcb900",
  measurementId: "G-97PNR5DCWX"
};

// Firebase'i başlat
const app = initializeApp(firebaseConfig);

// Uygulama içinde kullanacağımız servisleri dışa aktar
export const auth = getAuth(app);
export const db = getFirestore(app);