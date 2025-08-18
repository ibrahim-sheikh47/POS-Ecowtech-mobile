"use client";

import { useState, useContext } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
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

const ForgotPasswordScreen = ({ navigation }) => {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);

  const { resetPassword } = useContext(AuthContext);
  const { theme } = useTheme();
  const { showToast } = useToast();

  const handleResetPassword = async () => {
    if (!email) {
      showToast({ message: "Please enter your email", type: "error" });
      return;
    }

    setLoading(true);
    const result = await resetPassword(email);
    setLoading(false);

    if (result.success) {
      showToast({
        message: "Password reset email sent. Check your inbox.",
        type: "success",
      });
      navigation.goBack();
    } else {
      showToast({
        message: "Failed to send reset email. Please check your email address.",
        type: "error",
      });
    }
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.keyboardAvoidView}
      >
        <ScrollView contentContainerStyle={styles.scrollView}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Ionicons name="arrow-back" size={24} color={theme.colors.text} />
          </TouchableOpacity>

          <Text style={[styles.title, { color: theme.colors.text }]}>
            Reset Password
          </Text>
          <Text style={[styles.subtitle, { color: theme.colors.gray }]}>
            Enter your email address and we'll send you a link to reset your
            password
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

            <Button
              title="Send Reset Link"
              onPress={handleResetPassword}
              disabled={loading}
              style={styles.resetButton}
            >
              {loading ? (
                <ActivityIndicator color="white" size="small" />
              ) : (
                "Send Reset Link"
              )}
            </Button>

            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.backToLogin}
            >
              <Text
                style={[
                  styles.backToLoginText,
                  { color: theme.colors.primary },
                ]}
              >
                Back to Login
              </Text>
            </TouchableOpacity>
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
  backButton: {
    position: "absolute",
    top: 20,
    left: 20,
    padding: 10,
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
  resetButton: {
    marginTop: 24,
  },
  backToLogin: {
    alignSelf: "center",
    marginTop: 24,
  },
  backToLoginText: {
    fontSize: 16,
  },
});

export default ForgotPasswordScreen;
