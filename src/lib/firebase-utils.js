import {
  collection,
  addDoc,
  getDocs,
  doc,
  updateDoc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
  getDoc,
  setDoc,
  where,
  limit,
} from "firebase/firestore";
import { firestoreDb } from "../config/firebase"; // Adjust path as needed

// Add this new function to handle inventory updates when items are sold
export const updateInventoryQuantities = async (soldItems) => {
  try {
    console.log("=== UPDATING INVENTORY QUANTITIES ===");
    console.log("Items to update:", soldItems);

    const updatePromises = soldItems.map(async (soldItem) => {
      console.log(
        `Processing item: ${soldItem.id} - ${soldItem.productName} - Qty: ${soldItem.quantity}`
      );

      if (!soldItem.id || !soldItem.quantity) {
        console.warn("Invalid sold item:", soldItem);
        return { success: false, error: "Invalid item data" };
      }

      // Get current inventory item
      const itemRef = doc(firestoreDb, "POS-inventory", soldItem.id);
      const itemDoc = await getDoc(itemRef);

      if (!itemDoc.exists()) {
        console.warn(`Inventory item ${soldItem.id} not found`);
        return { success: false, error: "Item not found" };
      }

      const currentItem = itemDoc.data();
      const currentQuantity = currentItem.quantity || 0;
      const soldQuantity = soldItem.quantity || 0;

      console.log(
        `Current quantity for ${currentItem.productName}: ${currentQuantity}`
      );
      console.log(`Sold quantity: ${soldQuantity}`);

      // Calculate new quantity (ensure it doesn't go below 0)
      const newQuantity = Math.max(0, currentQuantity - soldQuantity);
      console.log(`New quantity will be: ${newQuantity}`);

      // Update the inventory item
      await updateDoc(itemRef, {
        quantity: newQuantity,
        lastSold: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      console.log(
        `✅ Updated ${currentItem.productName}: ${currentQuantity} -> ${newQuantity}`
      );

      return {
        success: true,
        itemId: soldItem.id,
        itemName: currentItem.productName,
        previousQuantity: currentQuantity,
        newQuantity: newQuantity,
        soldQuantity: soldQuantity,
      };
    });

    const results = await Promise.all(updatePromises);
    console.log("All update results:", results);

    // Check if all updates were successful
    const failedUpdates = results.filter((result) => !result.success);

    if (failedUpdates.length > 0) {
      console.error("Some inventory updates failed:", failedUpdates);
      return {
        success: false,
        error: "Some inventory updates failed",
        details: failedUpdates,
      };
    }

    console.log("=== INVENTORY UPDATE COMPLETE ===");
    return {
      success: true,
      updatedItems: results,
      message: `Successfully updated ${results.length} inventory items`,
    };
  } catch (error) {
    console.error("Error updating inventory quantities:", error);
    return { success: false, error: error.message };
  }
};

// Modified createReceipt function to include inventory updates
export const createReceipt = async (receiptData) => {
  try {
    console.log("=== CREATING RECEIPT ===");
    console.log("Receipt data:", receiptData);
    console.log("Items to process:", receiptData.items);

    const receipt = {
      ...receiptData,
      createdAt: serverTimestamp(),
      status: "printed",
    };

    // Create the receipt first
    const docRef = await addDoc(
      collection(firestoreDb, "POS-receipts"),
      receipt
    );
    console.log("Receipt created with ID:", docRef.id);

    // Update inventory quantities if there are items in the receipt
    if (receiptData.items && receiptData.items.length > 0) {
      console.log("Updating inventory for receipt items:", receiptData.items);

      const inventoryUpdateResult = await updateInventoryQuantities(
        receiptData.items
      );
      console.log("Inventory update result:", inventoryUpdateResult);

      if (!inventoryUpdateResult.success) {
        console.error("Inventory update failed:", inventoryUpdateResult.error);
        // You might want to handle this differently - maybe still create the receipt
        // but log the inventory update failure
      } else {
        console.log(
          "Inventory updated successfully:",
          inventoryUpdateResult.message
        );
      }

      // Add inventory update info to the receipt document
      await updateDoc(docRef, {
        inventoryUpdated: inventoryUpdateResult.success,
        inventoryUpdateDetails: inventoryUpdateResult.success
          ? inventoryUpdateResult.updatedItems
          : inventoryUpdateResult.error,
        inventoryUpdateTimestamp: serverTimestamp(),
      });
    } else {
      console.log("No items to update in inventory");
    }

    console.log("=== RECEIPT CREATION COMPLETE ===");
    return { success: true, id: docRef.id };
  } catch (error) {
    console.error("Error creating receipt:", error);
    return { success: false, error: error.message };
  }
};

// Optional: Function to reverse inventory updates (for receipt cancellations/returns)
export const reverseInventoryUpdate = async (receiptId) => {
  try {
    // Get the receipt to see what items were sold
    const receiptRef = doc(firestoreDb, "POS-receipts", receiptId);
    const receiptDoc = await getDoc(receiptRef);

    if (!receiptDoc.exists()) {
      return { success: false, error: "Receipt not found" };
    }

    const receiptData = receiptDoc.data();

    if (!receiptData.items || receiptData.items.length === 0) {
      return { success: true, message: "No items to reverse" };
    }

    // Reverse the inventory updates by adding back the quantities
    const reversePromises = receiptData.items.map(async (item) => {
      const itemRef = doc(firestoreDb, "POS-inventory", item.id);
      const itemDoc = await getDoc(itemRef);

      if (!itemDoc.exists()) {
        console.warn(`Inventory item ${item.id} not found for reversal`);
        return { success: false, error: "Item not found" };
      }

      const currentItem = itemDoc.data();
      const currentQuantity = currentItem.quantity || 0;
      const returnQuantity = item.quantity || 0;
      const newQuantity = currentQuantity + returnQuantity;

      await updateDoc(itemRef, {
        quantity: newQuantity,
        lastReturned: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return {
        success: true,
        itemId: item.id,
        previousQuantity: currentQuantity,
        newQuantity: newQuantity,
        returnedQuantity: returnQuantity,
      };
    });

    const results = await Promise.all(reversePromises);

    // Update receipt status
    await updateDoc(receiptRef, {
      status: "cancelled",
      inventoryReversed: true,
      inventoryReversalTimestamp: serverTimestamp(),
      cancelledAt: serverTimestamp(),
    });

    return {
      success: true,
      reversedItems: results,
      message: `Successfully reversed inventory for ${results.length} items`,
    };
  } catch (error) {
    console.error("Error reversing inventory update:", error);
    return { success: false, error: error.message };
  }
};

// Function to check inventory availability before creating receipt
export const checkInventoryAvailability = async (requestedItems) => {
  try {
    console.log("=== CHECKING INVENTORY AVAILABILITY ===");
    console.log("Requested items:", requestedItems);

    const availabilityChecks = await Promise.all(
      requestedItems.map(async (requestedItem) => {
        const itemRef = doc(firestoreDb, "POS-inventory", requestedItem.id);
        const itemDoc = await getDoc(itemRef);

        if (!itemDoc.exists()) {
          console.warn(`Item ${requestedItem.id} not found`);
          return {
            itemId: requestedItem.id,
            available: false,
            reason: "Item not found",
            requested: requestedItem.quantity,
            availableQuantity: 0,
          };
        }

        const currentItem = itemDoc.data();
        const availableQuantity = currentItem.quantity || 0;
        const requestedQuantity = requestedItem.quantity || 0;

        console.log(
          `${currentItem.productName}: Available ${availableQuantity}, Requested ${requestedQuantity}`
        );

        return {
          itemId: requestedItem.id,
          itemName: currentItem.productName,
          available: availableQuantity >= requestedQuantity,
          reason:
            availableQuantity >= requestedQuantity
              ? "Available"
              : "Insufficient stock",
          requested: requestedQuantity,
          availableQuantity: availableQuantity,
        };
      })
    );

    const unavailableItems = availabilityChecks.filter(
      (check) => !check.available
    );

    console.log("Availability check results:", availabilityChecks);
    console.log("Unavailable items:", unavailableItems);

    return {
      success: unavailableItems.length === 0,
      allItemsAvailable: unavailableItems.length === 0,
      unavailableItems: unavailableItems,
      availabilityDetails: availabilityChecks,
    };
  } catch (error) {
    console.error("Error checking inventory availability:", error);
    return { success: false, error: error.message };
  }
};

// ============================================
// SETTINGS FUNCTIONS (Read-Only for Mobile)
// ============================================

export const getSettings = async () => {
  try {
    const docRef = doc(firestoreDb, "POS-settings", "company");
    const docSnap = await getDoc(docRef);

    if (docSnap.exists()) {
      return docSnap.data();
    } else {
      // Return default settings if document doesn't exist
      return {
        companyName: "EcowTech Waste Management",
        receiptHeader: "Thank you for choosing EcowTech!",
        receiptFooter: "Keep your city clean. Visit us at www.ecowtech.com",
        ticketPrice: "50",
        currency: "D",
        companyLogo: null,
      };
    }
  } catch (error) {
    console.error("Error getting settings:", error);
    return null;
  }
};

// ============================================
// INVENTORY FUNCTIONS (Read-Only for Mobile)
// ============================================

export const getInventoryItems = async () => {
  try {
    const querySnapshot = await getDocs(
      query(
        collection(firestoreDb, "POS-inventory"),
        orderBy("createdAt", "desc")
      )
    );
    const items = [];
    querySnapshot.forEach((doc) => {
      items.push({ id: doc.id, ...doc.data() });
    });
    return items;
  } catch (error) {
    console.error("Error getting inventory items:", error);
    return [];
  }
};

export const getInventoryByCategories = async () => {
  try {
    const items = await getInventoryItems();
    const categorizedItems = {};

    items.forEach((item) => {
      const category = item.category || "Uncategorized";
      if (!categorizedItems[category]) {
        categorizedItems[category] = [];
      }
      categorizedItems[category].push(item);
    });

    return categorizedItems;
  } catch (error) {
    console.error("Error getting categorized inventory:", error);
    return {};
  }
};

export const getCategoriesFromCollection = async () => {
  try {
    const querySnapshot = await getDocs(
      query(collection(firestoreDb, "POS-categories"), orderBy("name"))
    );
    const categories = [];
    querySnapshot.forEach((doc) => {
      categories.push({ id: doc.id, ...doc.data() });
    });
    return categories;
  } catch (error) {
    console.error("Error getting categories from collection:", error);
    return [];
  }
};

export const getUserInventoryItems = async (userId) => {
  try {
    // Get user's assigned inventories
    const userDoc = await getDoc(doc(firestoreDb, "POS-users", userId));
    if (!userDoc.exists()) {
      return [];
    }

    const userData = userDoc.data();
    const assignedInventories = userData.assignedInventories || [];

    if (assignedInventories.length === 0) {
      return [];
    }

    // Get inventory items that are assigned to this user
    const inventoryQuery = query(collection(firestoreDb, "POS-inventory"));
    const querySnapshot = await getDocs(inventoryQuery);
    const items = [];

    querySnapshot.forEach((doc) => {
      const itemData = doc.data();
      // Check if this inventory item is assigned to the user
      if (assignedInventories.includes(doc.id)) {
        items.push({ id: doc.id, ...itemData });
      }
    });

    return items;
  } catch (error) {
    console.error("Error getting user inventory items:", error);
    return [];
  }
};

// ============================================
// RECEIPT FUNCTIONS (Core Mobile Operations)
// ============================================

export const generateSerialNumber = () => {
  const now = new Date();
  const year = now.getFullYear();
  const timestamp = now.getTime();
  return `#ECO-${year}-${timestamp.toString().slice(-6)}`;
};

export const getReceipts = async () => {
  try {
    const querySnapshot = await getDocs(
      query(
        collection(firestoreDb, "POS-receipts"),
        orderBy("createdAt", "desc")
      )
    );
    const receipts = [];
    querySnapshot.forEach((doc) => {
      receipts.push({ id: doc.id, ...doc.data() });
    });
    return receipts;
  } catch (error) {
    console.error("Error getting receipts:", error);
    return [];
  }
};

export const getUserReceipts = async (userId) => {
  try {
    const q = query(
      collection(firestoreDb, "POS-receipts"),
      where("userId", "==", userId),
      orderBy("createdAt", "desc")
    );
    const querySnapshot = await getDocs(q);
    const receipts = [];
    querySnapshot.forEach((doc) => {
      receipts.push({ id: doc.id, ...doc.data() });
    });
    return receipts;
  } catch (error) {
    console.error("Error getting user receipts:", error);
    return [];
  }
};

// ============================================
// LOCATION TRACKING (Mobile Only)
// ============================================

export const updateUserLocation = async (userId, locationData) => {
  try {
    const locationRef = doc(firestoreDb, "POS-user-locations", userId);
    await setDoc(
      locationRef,
      {
        userId,
        ...locationData,
        lastUpdated: serverTimestamp(),
      },
      { merge: true }
    );
    return { success: true };
  } catch (error) {
    console.error("Error updating user location:", error);
    return { success: false, error: error.message };
  }
};

export const getUserLocationHistory = async (userId, limitCount = 50) => {
  try {
    const q = query(
      collection(firestoreDb, "POS-location-history"),
      where("userId", "==", userId),
      orderBy("timestamp", "desc"),
      limit(limitCount)
    );
    const querySnapshot = await getDocs(q);
    const history = [];
    querySnapshot.forEach((doc) => {
      history.push({ id: doc.id, ...doc.data() });
    });
    return history;
  } catch (error) {
    console.error("Error getting user location history:", error);
    return [];
  }
};

// ============================================
// REAL-TIME LISTENERS (For Live Updates)
// ============================================

export const subscribeToInventory = (callback) => {
  const q = query(
    collection(firestoreDb, "POS-inventory"),
    orderBy("createdAt", "desc")
  );
  return onSnapshot(q, (querySnapshot) => {
    const items = [];
    querySnapshot.forEach((doc) => {
      items.push({ id: doc.id, ...doc.data() });
    });
    callback(items);
  });
};

export const subscribeToInventoryByCategories = (callback) => {
  const q = query(
    collection(firestoreDb, "POS-inventory"),
    orderBy("category"),
    orderBy("createdAt", "desc")
  );
  return onSnapshot(q, (querySnapshot) => {
    const categorizedItems = {};
    querySnapshot.forEach((doc) => {
      const item = { id: doc.id, ...doc.data() };
      const category = item.category || "Uncategorized";
      if (!categorizedItems[category]) {
        categorizedItems[category] = [];
      }
      categorizedItems[category].push(item);
    });
    callback(categorizedItems);
  });
};

export const subscribeToReceipts = (callback) => {
  const q = query(
    collection(firestoreDb, "POS-receipts"),
    orderBy("createdAt", "desc")
  );
  return onSnapshot(q, (querySnapshot) => {
    const receipts = [];
    querySnapshot.forEach((doc) => {
      receipts.push({ id: doc.id, ...doc.data() });
    });
    callback(receipts);
  });
};

export const subscribeToUserReceipts = (userId, callback) => {
  const q = query(
    collection(firestoreDb, "POS-receipts"),
    where("userId", "==", userId),
    orderBy("createdAt", "desc")
  );
  return onSnapshot(q, (querySnapshot) => {
    const receipts = [];
    querySnapshot.forEach((doc) => {
      receipts.push({ id: doc.id, ...doc.data() });
    });
    callback(receipts);
  });
};

export const subscribeToCategories = (callback) => {
  const q = query(collection(firestoreDb, "POS-categories"), orderBy("name"));
  return onSnapshot(q, (querySnapshot) => {
    const categories = [];
    querySnapshot.forEach((doc) => {
      categories.push({ id: doc.id, ...doc.data() });
    });
    callback(categories);
  });
};

// ============================================
// USER DATA FUNCTIONS (Read-Only)
// ============================================

export const getUserData = async (userId) => {
  try {
    const userDoc = await getDoc(doc(firestoreDb, "POS-users", userId));
    if (userDoc.exists()) {
      return { id: userDoc.id, ...userDoc.data() };
    }
    return null;
  } catch (error) {
    console.error("Error getting user data:", error);
    return null;
  }
};

// ============================================
// UTILITY FUNCTIONS
// ============================================

export const formatTimestamp = (timestamp) => {
  if (!timestamp) return "Unknown";

  try {
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleString();
  } catch (error) {
    console.error("Error formatting timestamp:", error);
    return "Invalid Date";
  }
};

export const calculateReceiptTotal = (items, additionalAmount = 0) => {
  const itemsTotal = items.reduce(
    (total, item) => total + (item.price || 0) * (item.quantity || 0),
    0
  );
  return itemsTotal + (Number.parseFloat(additionalAmount) || 0);
};

// ============================================
// ERROR HANDLING UTILITIES
// ============================================

export const handleFirebaseError = (error) => {
  console.error("Firebase Error:", error);

  if (error.code === "permission-denied") {
    return "You don't have permission to perform this action";
  } else if (error.code === "unavailable") {
    return "Service temporarily unavailable. Please try again.";
  } else if (error.code === "network-request-failed") {
    return "Network error. Please check your connection.";
  }

  return error.message || "An unexpected error occurred";
};
