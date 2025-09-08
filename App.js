import "react-native-gesture-handler";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { NavigationContainer } from "@react-navigation/native";
import { AuthProvider } from "./src/contexts/AuthContext";
import { ThemeProvider } from "./src/contexts/ThemeContext";

import { ToastProvider } from "./src/contexts/ToastContext";
import { LocationProvider } from "./src/contexts/LocationContext";
import { PrinterProvider } from "./src/contexts/PrinterContext";
import { AppStartupSync } from "./src/components/AppStartupSync";
import RootNavigator from "./src/navigation/RootNavigator";

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <LocationProvider>
            <PrinterProvider>
              <ToastProvider>
                <AppStartupSync>
                  <NavigationContainer>
                    <StatusBar style="auto" />
                    <RootNavigator />
                  </NavigationContainer>
                </AppStartupSync>
              </ToastProvider>
            </PrinterProvider>
          </LocationProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
