// Create a new file: components/AppStartupSync.js
import { useEffect, useState, useContext } from "react";
import { AppInitialization } from "../utils/app-initialization";
import { AuthContext } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";

export const AppStartupSync = ({ children }) => {
  const [isInitialized, setIsInitialized] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const { user, userData } = useContext(AuthContext);
  const { showToast } = useToast();

  useEffect(() => {
    const initializeApp = async () => {
      try {
        console.log("🚀 Starting app initialization...");

        // Only initialize if user is authenticated
        if (!user) {
          setIsLoading(false);
          setIsInitialized(true);
          return;
        }

        const result = await AppInitialization.initialize();

        if (result.success) {
          console.log(`✅ App initialized successfully`);
          if (!result.skipped) {
            showToast({
              message: `Inventory synced: ${result.inventoryCount} items ready for offline use`,
              type: "success",
            });
          }
        } else {
          console.log(`⚠️ App initialization had issues: ${result.error}`);
          // Don't show error toast on startup, just log it
        }
      } catch (error) {
        console.error("❌ App initialization error:", error);
      } finally {
        setIsInitialized(true);
        setIsLoading(false);
      }
    };

    initializeApp();
  }, [user]);

  // Show loading screen while initializing (optional)
  if (isLoading && user) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" />
        <Text style={{ marginTop: 16 }}>Preparing app data...</Text>
      </View>
    );
  }

  return children;
};

// Alternative: Add this initialization directly to your AuthContext
// Add this to your AuthContext.js in the useEffect where you handle authentication:

/*
useEffect(() => {
  const unsubscribe = onAuthStateChanged(auth, async (user) => {
    if (user) {
      // ... your existing user setup code ...

      // Initialize app data after user is authenticated
      try {
        const initResult = await AppInitialization.initialize();
        if (initResult.success && !initResult.skipped) {
          console.log(`App data initialized: ${initResult.inventoryCount} items available offline`);
        }
      } catch (error) {
        console.error("Failed to initialize app data:", error);
      }

    } else {
      // ... your existing logout code ...
    }
  });

  return unsubscribe;
}, []);
*/
