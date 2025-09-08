import { LocalStorage } from "./local-storage.js";
import { OfflineSync } from "./offline-sync.js";

// Generate serial number for receipts
export const OfflineReceiptUtils = {
  // Generate offline serial number
  generateOfflineSerial: () => {
    const now = new Date();
    const year = now.getFullYear();
    const timestamp = now.getTime();
    return `#ECO-${year}-${timestamp.toString().slice(-6)}`;
  },

  // Create receipt (works offline and online)
  createOfflineReceipt: async (receiptData) => {
    try {
      console.log("[v0] 📝 Creating receipt (offline-capable)...");

      const serial = OfflineReceiptUtils.generateOfflineSerial();
      const totalAmount = OfflineReceiptUtils.calculateTotal(
        receiptData.items || [],
        receiptData.amount || 0
      );

      const receipt = {
        ...receiptData,
        id: `offline_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        serial,
        amount: totalAmount,
        status: "printed",
        createdAt: new Date().toISOString(),
        isOffline: true,
        synced: false,
      };

      // Save locally
      const receipts =
        (await LocalStorage.get(LocalStorage.KEYS.RECEIPTS)) || [];
      receipts.unshift(receipt);
      await LocalStorage.set(LocalStorage.KEYS.RECEIPTS, receipts);

      console.log("[v0] ✅ Receipt saved locally:", receipt.serial);

      // Try to sync immediately if online
      if (OfflineSync.isOnline) {
        try {
          console.log("[v0] 🌐 Online - attempting immediate sync...");
          const syncResult = await OfflineSync.uploadPendingReceipts();
          if (syncResult.success && syncResult.syncedCount > 0) {
            console.log("[v0] ✅ Receipt synced immediately");
          }
        } catch (error) {
          console.log(
            "[v0] ⚠️ Immediate sync failed, will retry later:",
            error.message
          );
        }
      } else {
        console.log(
          "[v0] 📴 Offline - receipt will sync when connection returns"
        );
      }

      return {
        success: true,
        receipt: receipt,
        isOffline: !OfflineSync.isOnline,
      };
    } catch (error) {
      console.error("[v0] ❌ Error creating receipt:", error);
      return { success: false, error: error.message };
    }
  },

  // Calculate receipt total (no stock tracking)
  calculateTotal: (items = [], additionalAmount = 0) => {
    const itemsTotal = items.reduce((total, item) => {
      return total + (item.price || 0) * (item.quantity || 1);
    }, 0);
    return itemsTotal + (Number.parseFloat(additionalAmount) || 0);
  },

  // Get all local receipts
  getAllLocalReceipts: async () => {
    return (await LocalStorage.get(LocalStorage.KEYS.RECEIPTS)) || [];
  },

  // Get user receipts (from local storage)
  getUserReceipts: async (userId) => {
    const allReceipts = await OfflineReceiptUtils.getAllLocalReceipts();
    return allReceipts.filter((receipt) => receipt.userId === userId);
  },

  // Check if receipt is pending sync
  isPendingSync: (receipt) => {
    return receipt.isOffline && !receipt.synced;
  },

  // Format date for display
  formatDate: (dateString) => {
    if (!dateString) return "N/A";

    try {
      const date = new Date(dateString);
      return (
        date.toLocaleDateString() +
        " " +
        date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      );
    } catch (error) {
      return "Invalid Date";
    }
  },

  // Get sync status information
  getSyncStatus: async () => {
    const receipts = await OfflineReceiptUtils.getAllLocalReceipts();
    const unsyncedCount = receipts.filter((r) => !r.synced).length;
    const lastSync = await OfflineSync.getLastSyncTime();

    return {
      isOnline: OfflineSync.isOnline,
      unsyncedReceipts: unsyncedCount,
      lastSync: lastSync ? new Date(lastSync) : null,
      needsSync: await OfflineSync.isSyncNeeded(),
    };
  },

  // Search inventory items from local storage
  searchInventory: async (query, userCategories = []) => {
    const inventory = await LocalStorage.getInventory();

    // Filter by user categories first
    let filteredInventory = inventory;
    if (userCategories && userCategories.length > 0) {
      filteredInventory = inventory.filter((item) => {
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

    if (!query || query.trim() === "") {
      return filteredInventory;
    }

    const searchTerm = query.toLowerCase().trim();
    return filteredInventory.filter(
      (item) =>
        (item.productName || "").toLowerCase().includes(searchTerm) ||
        (item.category || "").toLowerCase().includes(searchTerm)
    );
  },
};
