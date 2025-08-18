"use client";

import { createContext, useState, useContext, useEffect } from "react";
import { useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const lightTheme = {
  dark: false,
  colors: {
    primary: "#5fb0e5", // Green-600
    background: "#f9fafb", // Gray-50
    card: "#ffffff",
    text: "#1f2937", // Gray-800
    border: "#e5e7eb", // Gray-200
    notification: "#f87171", // Red-400
    error: "#f87171", // Red-400

    success: "#4ade80", // Green-400

    warning: "#f59e0b", // Amber-500
    info: "#3b82f6", // Blue-500
    gray: "#6b7280", // Gray-500
    lightGray: "#e5e7eb", // Gray-200
  },
};

const darkTheme = {
  dark: true,
  colors: {
    primary: "#5fb0e5", // Green-600
    background: "#111827", // Gray-900
    card: "#1f2937", // Gray-800
    text: "#f9fafb", // Gray-50
    border: "#374151", // Gray-700
    notification: "#f87171", // Red-400
    error: "#f87171", // Red-400

    success: "#4ade80", // Green-400

    warning: "#f59e0b", // Amber-500
    info: "#3b82f6", // Blue-500
    gray: "#9ca3af", // Gray-400
    lightGray: "#374151", // Gray-700
  },
};

export const ThemeContext = createContext();

export const ThemeProvider = ({ children }) => {
  const deviceTheme = useColorScheme();
  const [theme, setTheme] = useState(
    deviceTheme === "dark" ? darkTheme : lightTheme
  );
  const [themeMode, setThemeMode] = useState(deviceTheme || "light");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadThemePreference = async () => {
      try {
        const savedThemeMode = await AsyncStorage.getItem("themeMode");
        if (savedThemeMode) {
          setThemeMode(savedThemeMode);
          setTheme(savedThemeMode === "dark" ? darkTheme : lightTheme);
        }
      } catch (error) {
        console.error("Error loading theme preference:", error);
        // Fallback to device theme if AsyncStorage fails
        setThemeMode(deviceTheme || "light");
        setTheme(deviceTheme === "dark" ? darkTheme : lightTheme);
      } finally {
        setIsLoading(false);
      }
    };

    loadThemePreference();
  }, [deviceTheme]);

  const toggleTheme = async () => {
    try {
      const newThemeMode = themeMode === "light" ? "dark" : "light";
      setThemeMode(newThemeMode);
      setTheme(newThemeMode === "dark" ? darkTheme : lightTheme);

      await AsyncStorage.setItem("themeMode", newThemeMode);
    } catch (error) {
      console.error("Error saving theme preference:", error);
    }
  };

  // Don't render children until theme is loaded
  if (isLoading) {
    return null; // or a loading spinner
  }

  return (
    <ThemeContext.Provider value={{ theme, themeMode, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
};
