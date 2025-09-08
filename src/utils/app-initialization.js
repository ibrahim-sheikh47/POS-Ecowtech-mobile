// Create a new file: utils/app-initialization.js
import { LocalStorage } from "./local-storage";
import { getDocs, query, collection, orderBy } from "firebase/firestore";
import { firestoreDb } from "../config/firebase";
import NetInfo from "@react-native-community/netinfo";

export const AppInitialization = {
  // Check if this is the first app launch or if data is stale
  shouldInitialSync: async () => {
    const lastSync = await LocalStorage.get(LocalStorage.KEYS.LAST_SYNC);
    const inventory = await LocalStorage.getInventory();

    // If no previous sync or no inventory data, we need to sync
    if (!lastSync || !inventory || inventory.length === 0) {
      return true;
    }

    // If data is older than 24 hours, we should sync
    const lastSyncTime = new Date(lastSync);
    const now = new Date();
    const hoursSinceSync = (now - lastSyncTime) / (1000 * 60 * 60);

    return hoursSinceSync > 24;
  },

  // Download and store all inventory data for offline use
  initialInventorySync: async () => {
    try {
      console.log("🔄 Starting initial inventory sync...");

      // Check network status first
      const netInfo = await NetInfo.fetch();
      if (!netInfo.isConnected) {
        console.log("❌ No internet connection for initial sync");
        return { success: false, error: "No internet connection" };
      }

      // Fetch all inventory items from Firebase
      const inventoryQuery = query(
        collection(firestoreDb, "POS-inventory"),
        orderBy("createdAt", "desc")
      );

      console.log("📥 Fetching inventory from POS-inventory...");
      const inventorySnapshot = await getDocs(inventoryQuery);
      const allInventory = [];

      inventorySnapshot.forEach((doc) => {
        allInventory.push({
          id: doc.id,
          ...doc.data(),
        });
      });

      console.log(`✅ Fetched ${allInventory.length} inventory items`);

      // Fetch categories from Firebase
      const categoriesQuery = query(collection(firestoreDb, "POS-categories"));
      console.log("📥 Fetching categories from POS-categories...");
      const categoriesSnapshot = await getDocs(categoriesQuery);
      const allCategories = [];

      categoriesSnapshot.forEach((doc) => {
        allCategories.push({
          id: doc.id,
          ...doc.data(),
        });
      });

      console.log(`✅ Fetched ${allCategories.length} categories`);

      // Store everything in local storage
      await LocalStorage.setInventory(allInventory);
      await LocalStorage.set(LocalStorage.KEYS.CATEGORIES, allCategories);
      await LocalStorage.set(
        LocalStorage.KEYS.LAST_SYNC,
        new Date().toISOString()
      );

      console.log("💾 All data saved to local storage");

      return {
        success: true,
        inventoryCount: allInventory.length,
        categoriesCount: allCategories.length,
        inventory: allInventory,
        categories: allCategories,
      };
    } catch (error) {
      console.error("❌ Initial inventory sync failed:", error);
      return { success: false, error: error.message };
    }
  },

  // Initialize app data
  initialize: async () => {
    try {
      console.log("🚀 Initializing app data...");

      const needsSync = await AppInitialization.shouldInitialSync();

      if (needsSync) {
        console.log("📱 App needs initial sync");
        const syncResult = await AppInitialization.initialInventorySync();

        if (syncResult.success) {
          console.log(
            `✅ Initial sync completed: ${syncResult.inventoryCount} items, ${syncResult.categoriesCount} categories`
          );
        } else {
          console.log(`❌ Initial sync failed: ${syncResult.error}`);
        }

        return syncResult;
      } else {
        console.log("✅ App data is up to date, no sync needed");
        const inventory = await LocalStorage.getInventory();
        const categories =
          (await LocalStorage.get(LocalStorage.KEYS.CATEGORIES)) || [];

        return {
          success: true,
          inventoryCount: inventory.length,
          categoriesCount: categories.length,
          inventory,
          categories,
          skipped: true,
        };
      }
    } catch (error) {
      console.error("❌ App initialization failed:", error);
      return { success: false, error: error.message };
    }
  },
};
