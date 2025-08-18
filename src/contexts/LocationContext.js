"use client";

import { createContext, useState, useEffect, useContext } from "react";
import * as Location from "expo-location";
import {
  doc,
  setDoc,
  serverTimestamp,
  addDoc,
  collection,
} from "firebase/firestore";
import { firestoreDb } from "../config/firebase";
import { AuthContext } from "./AuthContext";
import { AppState } from "react-native";

export const LocationContext = createContext();

export const LocationProvider = ({ children }) => {
  const { user } = useContext(AuthContext);
  const [location, setLocation] = useState(null);
  const [address, setAddress] = useState("");
  const [isTracking, setIsTracking] = useState(false);
  const [locationPermission, setLocationPermission] = useState(null);
  const [isUpdatingLocation, setIsUpdatingLocation] = useState(false);
  const [locationSubscription, setLocationSubscription] = useState(null);

  // Auto-start tracking when app opens and user is available
  useEffect(() => {
    if (user) {
      startAutoTracking();
    }

    return () => {
      stopTracking();
    };
  }, [user]);

  // Handle app state changes (foreground/background)
  useEffect(() => {
    const handleAppStateChange = (nextAppState) => {
      console.log("App state changed to:", nextAppState);

      if (nextAppState === "active" && user) {
        // App came to foreground - start tracking
        startAutoTracking();
      } else if (nextAppState === "background" || nextAppState === "inactive") {
        // App went to background - mark as offline but keep minimal tracking
        markAsOffline();
      }
    };

    const subscription = AppState.addEventListener(
      "change",
      handleAppStateChange
    );
    return () => subscription?.remove();
  }, [user]);

  const requestLocationPermission = async () => {
    try {
      console.log("Requesting location permission...");

      // Check current permission status
      const { status: currentStatus } =
        await Location.getForegroundPermissionsAsync();
      console.log("Current permission status:", currentStatus);

      if (currentStatus === "granted") {
        setLocationPermission("granted");
        return true;
      }

      // Request foreground permission
      const { status } = await Location.requestForegroundPermissionsAsync();
      console.log("Permission request result:", status);

      setLocationPermission(status);
      return status === "granted";
    } catch (error) {
      console.error("Error requesting location permission:", error);
      setLocationPermission("denied");
      return false;
    }
  };

  const startAutoTracking = async () => {
    if (!user || isTracking) return;

    console.log("Starting auto location tracking for user:", user.uid);

    try {
      // Request permission if not already granted
      const hasPermission = await requestLocationPermission();

      if (!hasPermission) {
        console.log("Location permission not granted, cannot track");
        await markAsOffline();
        return;
      }

      setIsTracking(true);

      // Get initial location
      await updateUserLocation();

      // Start continuous location tracking
      const subscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 30000, // Update every 30 seconds
          distanceInterval: 10, // Update when moved 10 meters
        },
        async (newLocation) => {
          console.log("New location received:", newLocation);
          await handleLocationUpdate(newLocation);
        }
      );

      setLocationSubscription(subscription);
      console.log("Location tracking started successfully");
    } catch (error) {
      console.error("Error starting auto tracking:", error);
      await markAsOffline();
    }
  };

  const stopTracking = async () => {
    console.log("Stopping location tracking");

    if (locationSubscription) {
      locationSubscription.remove();
      setLocationSubscription(null);
    }

    setIsTracking(false);
    await markAsOffline();
  };

  const markAsOffline = async () => {
    if (!user) return;

    try {
      await setDoc(
        doc(firestoreDb, "POS-user-locations", user.uid),
        {
          userId: user.uid,
          isTracking: false,
          isOnline: false,
          lastUpdated: serverTimestamp(),
        },
        { merge: true }
      );
      console.log("User marked as offline");
    } catch (error) {
      console.error("Error marking user as offline:", error);
    }
  };

  const handleLocationUpdate = async (newLocation) => {
    if (!user || isUpdatingLocation) return;

    setIsUpdatingLocation(true);

    try {
      setLocation(newLocation);

      // Get address from coordinates
      const addressResult = await getAddressFromCoordinates(
        newLocation.coords.latitude,
        newLocation.coords.longitude
      );

      setAddress(addressResult);

      // Save to Firebase
      await saveLocationToFirebase(newLocation, addressResult);

      console.log("Location updated successfully");
    } catch (error) {
      console.error("Error handling location update:", error);
    } finally {
      setIsUpdatingLocation(false);
    }
  };

  const getAddressFromCoordinates = async (latitude, longitude) => {
    try {
      const result = await Location.reverseGeocodeAsync({
        latitude,
        longitude,
      });

      if (result && result.length > 0) {
        const addr = result[0];
        const addressParts = [
          addr.streetNumber,
          addr.street,
          addr.district,
          addr.city,
          addr.region,
        ].filter(Boolean);

        return addressParts.join(", ") || "Unknown location";
      }

      return "Unknown location";
    } catch (error) {
      console.error("Error getting address:", error);
      return "Unknown location";
    }
  };

  const saveLocationToFirebase = async (locationData, addressString) => {
    if (!user) return;

    try {
      const locationDoc = {
        userId: user.uid,
        latitude: locationData.coords.latitude,
        longitude: locationData.coords.longitude,
        accuracy: locationData.coords.accuracy,
        altitude: locationData.coords.altitude,
        speed: locationData.coords.speed,
        heading: locationData.coords.heading,
        address: addressString,
        timestamp: locationData.timestamp,
        lastUpdated: serverTimestamp(),
        isTracking: true,
        isOnline: true,
      };

      // Update current location
      await setDoc(
        doc(firestoreDb, "POS-user-locations", user.uid),
        locationDoc,
        { merge: true }
      );

      // Add to location history
      await addDoc(collection(firestoreDb, "POS-location-history"), {
        ...locationDoc,
        createdAt: serverTimestamp(),
      });

      console.log("Location saved to Firebase successfully");
    } catch (error) {
      console.error("Error saving location to Firebase:", error);
    }
  };

  const updateUserLocation = async () => {
    if (!user || locationPermission !== "granted") return;

    try {
      console.log("Getting current location...");
      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      await handleLocationUpdate(currentLocation);
    } catch (error) {
      console.error("Error getting current location:", error);
    }
  };

  const getCurrentLocation = async () => {
    try {
      if (locationPermission !== "granted") {
        const granted = await requestLocationPermission();
        if (!granted) return null;
      }

      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      const addressResult = await getAddressFromCoordinates(
        currentLocation.coords.latitude,
        currentLocation.coords.longitude
      );

      return {
        ...currentLocation,
        address: addressResult,
      };
    } catch (error) {
      console.error("Error getting current location:", error);
      return null;
    }
  };

  return (
    <LocationContext.Provider
      value={{
        location,
        address,
        isTracking,
        locationPermission,
        isUpdatingLocation,
        updateUserLocation,
        getCurrentLocation,
        requestLocationPermission,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
};
