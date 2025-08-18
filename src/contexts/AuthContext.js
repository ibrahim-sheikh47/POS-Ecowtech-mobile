"use client";

import { createContext, useState, useEffect } from "react";
import { auth, firestoreDb } from "../config/firebase";
import {
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        try {
          // Check if user exists in POS-users collection
          const userDoc = await getDoc(
            doc(firestoreDb, "POS-users", firebaseUser.uid)
          );

          if (userDoc.exists()) {
            const userData = userDoc.data();
            setUser(firebaseUser);
            setUserData(userData);
            await AsyncStorage.setItem("userData", JSON.stringify(userData));
          } else {
            // User exists in Firebase Auth but not in POS-users collection
            console.log(
              "User not found in POS-users collection, signing out..."
            );
            await firebaseSignOut(auth);
            setUser(null);
            setUserData(null);
            await AsyncStorage.removeItem("userData");
          }
        } catch (error) {
          console.error("Error fetching user data:", error);
          // Sign out on error to prevent inconsistent state
          await firebaseSignOut(auth);
          setUser(null);
          setUserData(null);
          await AsyncStorage.removeItem("userData");
        }
      } else {
        setUser(null);
        setUserData(null);
        await AsyncStorage.removeItem("userData");
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signIn = async (email, password) => {
    try {
      const userCredential = await signInWithEmailAndPassword(
        auth,
        email,
        password
      );

      // Check if user exists in POS-users collection immediately after sign in
      const userDoc = await getDoc(
        doc(firestoreDb, "POS-users", userCredential.user.uid)
      );

      if (!userDoc.exists()) {
        // Sign out immediately if user not found in POS-users
        await firebaseSignOut(auth);
        return {
          success: false,
          error: "User not authorized for this application",
        };
      }

      return { success: true, user: userCredential.user };
    } catch (error) {
      console.error("Sign in error:", error);
      return { success: false, error: error.message };
    }
  };

  const signOut = async () => {
    try {
      await firebaseSignOut(auth);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  const resetPassword = async (email) => {
    try {
      // Optional: Check if user exists in POS-users before sending reset email
      // This requires knowing the user's UID, which we don't have from email alone
      // So we'll let Firebase handle the email validation
      await sendPasswordResetEmail(auth, email);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        userData,
        loading,
        signIn,
        signOut,
        resetPassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
