// Local storage utilities for offline functionality
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";

export const LocalStorage = {
  // Keys for different data types
  KEYS: {
    INVENTORY: "offline_inventory",
    CATEGORIES: "offline_categories",
    RECEIPTS: "offline_receipts",
    SYNC_QUEUE: "sync_queue",
    LAST_SYNC: "last_sync_timestamp",
  },

  // Get data from AsyncStorage
  get: async (key) => {
    try {
      const data = await AsyncStorage.getItem(key);
      return data ? JSON.parse(data) : null;
    } catch (error) {
      console.error("Error reading from AsyncStorage:", error);
      return null;
    }
  },

  // Set data to AsyncStorage
  set: async (key, data) => {
    try {
      await AsyncStorage.setItem(key, JSON.stringify(data));
      return true;
    } catch (error) {
      console.error("Error writing to AsyncStorage:", error);
      return false;
    }
  },

  // Remove data from AsyncStorage
  remove: async (key) => {
    try {
      await AsyncStorage.removeItem(key);
      return true;
    } catch (error) {
      console.error("Error removing from AsyncStorage:", error);
      return false;
    }
  },

  // Clear all app data
  clearAll: async () => {
    try {
      const keys = Object.values(LocalStorage.KEYS);
      await AsyncStorage.multiRemove(keys);
      return true;
    } catch (error) {
      console.error("Error clearing AsyncStorage:", error);
      return false;
    }
  },

  getInventory: async () => {
    return (await LocalStorage.get(LocalStorage.KEYS.INVENTORY)) || [];
  },

  setInventory: async (inventory) => {
    return await LocalStorage.set(LocalStorage.KEYS.INVENTORY, inventory);
  },
};

// Helper function to deduplicate receipts
const deduplicateReceipts = (receipts) => {
  const seen = new Set();
  const unique = [];

  for (const receipt of receipts) {
    // Create unique identifier using multiple fields
    const identifier = `${receipt.serial || "no-serial"}_${receipt.createdAt}_${
      receipt.amount || 0
    }`;

    if (!seen.has(identifier)) {
      seen.add(identifier);
      unique.push(receipt);
    } else {
      console.log(
        `[LocalStorage] Removing duplicate receipt: ${
          receipt.serial || receipt.id
        }`
      );
    }
  }

  return unique;
};

// Inventory management for offline mode
export const OfflineInventory = {
  // Load inventory from AsyncStorage
  load: async () => {
    return (await LocalStorage.get(LocalStorage.KEYS.INVENTORY)) || [];
  },

  // Save inventory to AsyncStorage
  save: async (inventory) => {
    return await LocalStorage.set(LocalStorage.KEYS.INVENTORY, inventory);
  },

  // Load categories from AsyncStorage
  loadCategories: async () => {
    return (await LocalStorage.get(LocalStorage.KEYS.CATEGORIES)) || [];
  },

  // Save categories to AsyncStorage
  saveCategories: async (categories) => {
    return await LocalStorage.set(LocalStorage.KEYS.CATEGORIES, categories);
  },

  // Get items by category
  getItemsByCategory: async (categoryName) => {
    const inventory = await OfflineInventory.load();
    return inventory.filter(
      (item) =>
        item.category &&
        item.category.toLowerCase() === categoryName.toLowerCase()
    );
  },

  // Get all categories with their items
  getCategorizedInventory: async () => {
    const inventory = await OfflineInventory.load();
    const categorized = {};

    inventory.forEach((item) => {
      const category = item.category || "Uncategorized";
      if (!categorized[category]) {
        categorized[category] = [];
      }
      categorized[category].push(item);
    });

    return categorized;
  },
};

// Receipt management for offline mode
export const OfflineReceipts = {
  // Load receipts from AsyncStorage
  load: async () => {
    const receipts = (await LocalStorage.get(LocalStorage.KEYS.RECEIPTS)) || [];
    return deduplicateReceipts(receipts);
  },

  // Save receipts to AsyncStorage with deduplication
  save: async (receipts) => {
    const uniqueReceipts = deduplicateReceipts(receipts);
    console.log(
      `[LocalStorage] Saving ${uniqueReceipts.length} unique receipts (was ${receipts.length})`
    );
    return await LocalStorage.set(LocalStorage.KEYS.RECEIPTS, uniqueReceipts);
  },

  // Merge online receipts with offline receipts (smart merge)
  mergeWithOnlineReceipts: async (onlineReceipts) => {
    try {
      console.log(
        `[LocalStorage] Merging ${onlineReceipts.length} online receipts with local storage`
      );

      const localReceipts =
        (await LocalStorage.get(LocalStorage.KEYS.RECEIPTS)) || [];
      console.log(
        `[LocalStorage] Found ${localReceipts.length} local receipts`
      );

      // Separate synced and unsynced local receipts
      const unsyncedReceipts = localReceipts.filter(
        (receipt) => receipt.isOffline && !receipt.synced
      );

      console.log(
        `[LocalStorage] Found ${unsyncedReceipts.length} unsynced offline receipts`
      );

      // Combine online receipts with unsynced offline receipts
      const mergedReceipts = [...onlineReceipts, ...unsyncedReceipts];

      // Deduplicate the merged list
      const uniqueReceipts = deduplicateReceipts(mergedReceipts);

      // Sort by creation date (newest first)
      uniqueReceipts.sort((a, b) => {
        const dateA = a.createdAt?.toDate
          ? a.createdAt.toDate()
          : new Date(a.createdAt);
        const dateB = b.createdAt?.toDate
          ? b.createdAt.toDate()
          : new Date(b.createdAt);
        return dateB - dateA;
      });

      console.log(
        `[LocalStorage] Final merged list: ${uniqueReceipts.length} unique receipts`
      );

      await LocalStorage.set(LocalStorage.KEYS.RECEIPTS, uniqueReceipts);
      return uniqueReceipts;
    } catch (error) {
      console.error("[LocalStorage] Error merging receipts:", error);
      return onlineReceipts; // Fallback to online receipts only
    }
  },

  // Add new receipt (offline)
  add: async (receipt) => {
    const receipts = await OfflineReceipts.load();
    const newReceipt = {
      ...receipt,
      id: `offline_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      createdAt: new Date().toISOString(),
      isOffline: true,
      synced: false,
    };

    // Add to beginning of array (newest first)
    receipts.unshift(newReceipt);

    // Save with deduplication
    await OfflineReceipts.save(receipts);
    return newReceipt;
  },

  // Get receipts by user
  getByUser: async (userId) => {
    const receipts = await OfflineReceipts.load();
    return receipts.filter((receipt) => receipt.userId === userId);
  },

  // Mark receipt as synced and update with online ID
  markSynced: async (localReceiptId, onlineId = null) => {
    try {
      const receipts =
        (await LocalStorage.get(LocalStorage.KEYS.RECEIPTS)) || [];
      const receiptIndex = receipts.findIndex((r) => r.id === localReceiptId);

      if (receiptIndex !== -1) {
        console.log(
          `[LocalStorage] Marking receipt ${localReceiptId} as synced with online ID: ${onlineId}`
        );

        // Instead of just marking as synced, remove the offline receipt
        // since it now exists online and will be fetched from Firebase
        receipts.splice(receiptIndex, 1);

        await LocalStorage.set(LocalStorage.KEYS.RECEIPTS, receipts);
        console.log(
          `[LocalStorage] Removed synced offline receipt from local storage`
        );
      }
    } catch (error) {
      console.error(`[LocalStorage] Error marking receipt as synced:`, error);
    }
  },

  // Clean up synced receipts (remove offline receipts that are now online)
  cleanupSyncedReceipts: async () => {
    try {
      const receipts =
        (await LocalStorage.get(LocalStorage.KEYS.RECEIPTS)) || [];
      const unsyncedOnly = receipts.filter(
        (receipt) => !receipt.synced || !receipt.isOffline
      );

      if (unsyncedOnly.length !== receipts.length) {
        console.log(
          `[LocalStorage] Cleaned up ${
            receipts.length - unsyncedOnly.length
          } synced receipts`
        );
        await LocalStorage.set(LocalStorage.KEYS.RECEIPTS, unsyncedOnly);
      }

      return unsyncedOnly;
    } catch (error) {
      console.error("[LocalStorage] Error cleaning up synced receipts:", error);
      return await OfflineReceipts.load();
    }
  },
};

// Sync queue management
export const SyncQueue = {
  // Load sync queue
  load: async () => {
    return (await LocalStorage.get(LocalStorage.KEYS.SYNC_QUEUE)) || [];
  },

  // Save sync queue
  save: async (queue) => {
    return await LocalStorage.set(LocalStorage.KEYS.SYNC_QUEUE, queue);
  },

  // Add item to sync queue
  add: async (item) => {
    const queue = await SyncQueue.load();
    queue.push({
      ...item,
      id: `sync_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date().toISOString(),
    });
    await SyncQueue.save(queue);
  },

  // Remove item from sync queue
  remove: async (itemId) => {
    const queue = await SyncQueue.load();
    const filteredQueue = queue.filter((item) => item.id !== itemId);
    await SyncQueue.save(filteredQueue);
  },

  // Clear sync queue
  clear: async () => {
    return await LocalStorage.set(LocalStorage.KEYS.SYNC_QUEUE, []);
  },
};

// Network status functions for offline detection
export const isOnline = async () => {
  try {
    const netInfo = await NetInfo.fetch();
    return netInfo.isConnected && netInfo.isInternetReachable;
  } catch (error) {
    console.error("Error checking network status:", error);
    return false;
  }
};

const networkListeners = [];

export const addNetworkListener = (callback) => {
  const unsubscribe = NetInfo.addEventListener((state) => {
    const online = state.isConnected && state.isInternetReachable;
    callback(online);
  });

  networkListeners.push({ callback, unsubscribe });
  return unsubscribe;
};

export const removeNetworkListener = (callback) => {
  const index = networkListeners.findIndex(
    (listener) => listener.callback === callback
  );
  if (index !== -1) {
    networkListeners[index].unsubscribe();
    networkListeners.splice(index, 1);
  }
};

// Updated convenience functions for receipts screen
export const getStoredReceipts = async () => {
  return await OfflineReceipts.load(); // Already includes deduplication
};

export const storeReceipts = async (onlineReceipts) => {
  // Use the new merge function instead of simple save
  return await OfflineReceipts.mergeWithOnlineReceipts(onlineReceipts);
};

// Convenience functions for inventory screen
export const getStoredInventory = async () => {
  return await OfflineInventory.load();
};

export const storeInventory = async (inventory) => {
  return await OfflineInventory.save(inventory);
};

export const getStoredCategories = async () => {
  return await OfflineInventory.loadCategories();
};

export const storeCategories = async (categories) => {
  return await OfflineInventory.saveCategories(categories);
};
