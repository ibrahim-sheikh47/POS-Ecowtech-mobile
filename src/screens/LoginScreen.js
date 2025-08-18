"use client";

import { useState, useContext } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AuthContext } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";
import { useToast } from "../contexts/ToastContext";
import { TextInput } from "../components/ui/TextInput";
import { Button } from "../components/ui/Button";
import { Ionicons } from "@expo/vector-icons";

const LoginScreen = ({ navigation }) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // Add error handling for context
  const authContext = useContext(AuthContext);
  const themeContext = useTheme();
  const toastContext = useToast();

  // Check if contexts are available
  if (!authContext || !themeContext || !toastContext) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>
          Error: Required contexts not available
        </Text>
      </View>
    );
  }

  const { signIn } = authContext;
  const { theme, themeMode, toggleTheme } = themeContext;
  const { showToast } = toastContext;

  const handleLogin = async () => {
    if (!email || !password) {
      showToast({ message: "Please enter email and password", type: "error" });
      return;
    }

    try {
      setLoading(true);
      const result = await signIn(email, password);

      if (!result.success) {
        // Handle different error types
        let errorMessage = "Login failed. Please try again.";

        if (result.error === "User not authorized for this application") {
          errorMessage = "You are not authorized to access this application.";
        } else if (result.error.includes("user-not-found")) {
          errorMessage = "No account found with this email address.";
        } else if (result.error.includes("wrong-password")) {
          errorMessage = "Incorrect password. Please try again.";
        } else if (result.error.includes("invalid-email")) {
          errorMessage = "Please enter a valid email address.";
        } else if (result.error.includes("too-many-requests")) {
          errorMessage = "Too many failed attempts. Please try again later.";
        }

        showToast({ message: errorMessage, type: "error" });
      }
      // If successful, the onAuthStateChanged listener will handle navigation
    } catch (error) {
      console.error("Login error:", error);
      showToast({ message: "An unexpected error occurred. Please try again.", type: "error" });
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = () => {
    navigation.navigate("ForgotPassword");
  };

  return (
    <SafeAreaView
      style={[
        styles.container,
        { backgroundColor: theme?.colors?.background || "#fff" },
      ]}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.keyboardAvoidView}
      >
        <ScrollView contentContainerStyle={styles.scrollView}>
          <TouchableOpacity style={styles.themeToggle} onPress={toggleTheme}>
            <Ionicons
              name={themeMode === "dark" ? "sunny" : "moon"}
              size={24}
              color={theme?.colors?.text || "#000"}
            />
          </TouchableOpacity>

          <Image
            source={require("../../assets/logo.png")}
            style={styles.logo}
          />

          <Text
            style={[styles.title, { color: theme?.colors?.text || "#000" }]}
          >
            EcowTech POS
          </Text>
          <Text
            style={[styles.subtitle, { color: theme?.colors?.gray || "#666" }]}
          >
            Sign in to your account
          </Text>

          <View style={styles.form}>
            <TextInput
              label="Email"
              value={email}
              onChangeText={setEmail}
              placeholder="Enter your email"
              keyboardType="email-address"
              autoCapitalize="none"
              leftIcon="mail"
            />

            <TextInput
              label="Password"
              value={password}
              onChangeText={setPassword}
              placeholder="Enter your password"
              secureTextEntry={!showPassword}
              rightIcon={showPassword ? "eye-off" : "eye"}
              onRightIconPress={() => setShowPassword(!showPassword)}
              leftIcon="lock-closed"
            />

            <TouchableOpacity
              onPress={handleForgotPassword}
              style={styles.forgotPassword}
            >
              <Text
                style={[
                  styles.forgotPasswordText,
                  { color: theme?.colors?.primary || "#007AFF" },
                ]}
              >
                Forgot Password?
              </Text>
            </TouchableOpacity>

            <Button
              title="Sign In"
              onPress={handleLogin}
              disabled={loading}
              style={styles.loginButton}
            >
              {loading ? (
                <ActivityIndicator color="white" size="small" />
              ) : (
                <>
                  <Text style={{ color: "white", fontWeight: "600" }}>
                    Sign In
                  </Text>
                </>
              )}
            </Button>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  keyboardAvoidView: {
    flex: 1,
  },
  scrollView: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 20,
  },
  themeToggle: {
    position: "absolute",
    top: 20,
    right: 20,
    padding: 10,
    zIndex: 1,
  },
  logoContainer: {
    alignItems: "center",
  },
  logo: {
    width: 300,
    height: 200,
    objectFit: "contain",
    marginHorizontal: "auto",
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    textAlign: "center",
    marginBottom: 30,
  },
  form: {
    width: "100%",
  },
  forgotPassword: {
    alignSelf: "flex-end",
    marginTop: 8,
    marginBottom: 24,
  },
  forgotPasswordText: {
    fontSize: 14,
  },
  loginButton: {
    marginTop: 10,
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  errorText: {
    fontSize: 16,
    color: "red",
    textAlign: "center",
  },
});

export default LoginScreen;