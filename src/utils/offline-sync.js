import { LocalStorage, OfflineReceipts } from "./local-storage.js";
import NetInfo from "@react-native-community/netinfo";
import { createReceipt as createOnlineReceipt } from "../lib/firebase-utils.js";

// Network status detection for React Native
export const OfflineSync = {
  isOnline: false,
  listeners: [],

  init: () => {
    // Subscribe to network state updates
    const unsubscribe = NetInfo.addEventListener((state) => {
      const wasOnline = OfflineSync.isOnline;
      OfflineSync.isOnline = state.isConnected;

      console.log(
        "[v0] Network status changed:",
        state.isConnected ? "Online" : "Offline"
      );

      if (!wasOnline && OfflineSync.isOnline) {
        console.log("[v0] Back online - triggering auto-sync");
        setTimeout(() => {
          OfflineSync.uploadPendingReceipts().catch((error) => {
            console.error("[v0] Auto-sync failed:", error);
          });
        }, 1000); // Small delay to ensure connection is stable
      }

      // Notify listeners
      OfflineSync.listeners.forEach((listener) => {
        try {
          listener(OfflineSync.isOnline);
        } catch (error) {
          console.error("[v0] Error in network listener:", error);
        }
      });
    });

    return unsubscribe;
  },

  // Add network status listener
  addNetworkListener: (callback) => {
    OfflineSync.listeners.push(callback);

    // Return cleanup function
    return () => {
      const index = OfflineSync.listeners.indexOf(callback);
      if (index > -1) {
        OfflineSync.listeners.splice(index, 1);
      }
    };
  },

  // Download inventory and categories when online
  downloadInventoryData: async (userCategories = []) => {
    try {
      console.log("[v0] 📥 Downloading inventory data for offline use...");

      if (!OfflineSync.isOnline) {
        return { success: false, error: "No internet connection" };
      }

      // Get all inventory items from the correct collection
      console.log("[v0] Fetching from POS-inventory collection...");

      // Direct Firebase query since getInventoryItems might not be working
      const { getDocs, query, collection, orderBy } = await import(
        "firebase/firestore"
      );
      const { firestoreDb } = await import("../config/firebase");

      const inventoryQuery = query(
        collection(firestoreDb, "POS-inventory"),
        orderBy("createdAt", "desc")
      );

      const querySnapshot = await getDocs(inventoryQuery);
      const allInventory = [];
      querySnapshot.forEach((doc) => {
        allInventory.push({
          id: doc.id,
          ...doc.data(),
        });
      });

      console.log(
        `[v0] Downloaded ${allInventory.length} inventory items from POS-inventory`
      );

      // Filter by user's assigned categories if provided
      let filteredInventory = allInventory;
      if (userCategories && userCategories.length > 0) {
        filteredInventory = allInventory.filter((item) => {
          return userCategories.some((assignedCategory) => {
            const itemCategory = (item.category || "").trim().toLowerCase();
            const userCategory = assignedCategory.trim().toLowerCase();
            return (
              itemCategory === userCategory ||
              itemCategory.includes(userCategory) ||
              userCategory.includes(itemCategory)
            );
          });
        });
      }

      // Get categories from POS-categories collection
      console.log("[v0] Fetching from POS-categories collection...");
      const categoriesQuery = query(collection(firestoreDb, "POS-categories"));
      const categoriesSnapshot = await getDocs(categoriesQuery);
      const categories = [];
      categoriesSnapshot.forEach((doc) => {
        categories.push({
          id: doc.id,
          ...doc.data(),
        });
      });

      console.log(
        `[v0] Downloaded ${categories.length} categories from POS-categories`
      );

      // Save to local storage
      await LocalStorage.setInventory(filteredInventory);
      await LocalStorage.set(LocalStorage.KEYS.CATEGORIES, categories);

      // Update last sync timestamp
      await LocalStorage.set(
        LocalStorage.KEYS.LAST_SYNC,
        new Date().toISOString()
      );

      console.log(
        `[v0] ✅ Saved ${filteredInventory.length} filtered inventory items offline`
      );
      return {
        success: true,
        inventory: filteredInventory,
        categories: categories,
        inventoryCount: filteredInventory.length,
        categoriesCount: categories.length,
      };
    } catch (error) {
      console.error("[v0] ❌ Error downloading inventory data:", error);
      return { success: false, error: error.message };
    }
  },

  // Upload pending receipts when online
  uploadPendingReceipts: async () => {
    try {
      const receipts = await OfflineReceipts.load();
      const unsyncedReceipts = receipts.filter(
        (receipt) => receipt.isOffline && !receipt.synced
      );

      if (unsyncedReceipts.length === 0) {
        console.log("[v0] ✅ No receipts to sync");
        return { success: true, syncedCount: 0 };
      }

      console.log(
        `[v0] 📤 Uploading ${unsyncedReceipts.length} pending receipts...`
      );

      let syncedCount = 0;
      const errors = [];

      for (const receipt of unsyncedReceipts) {
        try {
          // Remove offline-specific fields before uploading
          const { id, isOffline, synced, onlineId, ...receiptData } = receipt;

          // Convert ISO string back to timestamp for Firebase
          receiptData.createdAt = new Date(receipt.createdAt);

          console.log(`[v0] Uploading receipt: ${receipt.serial}`);
          const result = await createOnlineReceipt(receiptData);

          if (result.success) {
            // Remove the offline receipt from local storage since it's now online
            await OfflineReceipts.markSynced(receipt.id, result.id);

            syncedCount++;
            console.log(
              `[v0] ✅ Synced receipt ${receipt.serial} -> Online ID: ${result.id}`
            );
          } else {
            console.error(
              `[v0] Failed to sync ${receipt.serial}:`,
              result.error
            );
            errors.push(`Failed to sync ${receipt.serial}: ${result.error}`);
          }
        } catch (error) {
          console.error(
            `[v0] ❌ Error syncing receipt ${receipt.serial}:`,
            error
          );
          errors.push(`Error syncing ${receipt.serial}: ${error.message}`);
        }
      }

      // Clean up any remaining synced receipts
      await OfflineReceipts.cleanupSyncedReceipts();

      console.log(
        `[v0] ✅ Successfully synced ${syncedCount}/${unsyncedReceipts.length} receipts`
      );

      return {
        success: true,
        syncedCount,
        totalCount: unsyncedReceipts.length,
        errors,
      };
    } catch (error) {
      console.error("[v0] ❌ Error uploading pending receipts:", error);
      return { success: false, error: error.message };
    }
  },

  // Full sync process
  syncAll: async (userId, userCategories = []) => {
    try {
      console.log("[v0] 🔄 Starting full sync...");

      if (!OfflineSync.isOnline) {
        return { success: false, error: "No internet connection" };
      }

      // First upload pending receipts
      const uploadResult = await OfflineSync.uploadPendingReceipts();

      // Then download fresh inventory data
      const downloadResult = await OfflineSync.downloadInventoryData(
        userCategories
      );

      const result = {
        success: uploadResult.success && downloadResult.success,
        upload: uploadResult,
        download: downloadResult,
        timestamp: new Date().toISOString(),
      };

      console.log("[v0] 🔄 Full sync completed:", result);
      return result;
    } catch (error) {
      console.error("[v0] ❌ Error during full sync:", error);
      return { success: false, error: error.message };
    }
  },

  // Get last sync timestamp
  getLastSyncTime: async () => {
    return await LocalStorage.get(LocalStorage.KEYS.LAST_SYNC);
  },

  // Check if sync is needed (e.g., data is older than 1 hour)
  isSyncNeeded: async () => {
    const lastSync = await OfflineSync.getLastSyncTime();
    if (!lastSync) return true;

    const lastSyncTime = new Date(lastSync);
    const now = new Date();
    const hoursSinceSync = (now - lastSyncTime) / (1000 * 60 * 60);

    return hoursSinceSync > 1; // Sync if more than 1 hour old
  },

  // Auto-sync if needed
  autoSyncIfNeeded: async (userId, userCategories = []) => {
    try {
      if (!OfflineSync.isOnline) {
        return { success: false, error: "Offline" };
      }

      const needsSync = await OfflineSync.isSyncNeeded();
      if (!needsSync) {
        console.log("[v0] ✅ Sync not needed, data is fresh");
        return { success: true, skipped: true };
      }

      return await OfflineSync.syncAll(userId, userCategories);
    } catch (error) {
      console.error("[v0] ❌ Error in auto-sync:", error);
      return { success: false, error: error.message };
    }
  },
};
