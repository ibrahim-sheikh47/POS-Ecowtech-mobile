"use client";
import { useState, useContext, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  FlatList,
  Modal,
  Dimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AuthContext } from "../contexts/AuthContext";
import { LocationContext } from "../contexts/LocationContext";
import { PrinterContext } from "../contexts/PrinterContext";
import { useTheme } from "../contexts/ThemeContext";
import { useToast } from "../contexts/ToastContext";
import {
  getDocs,
  query,
  orderBy,
  collection,
  serverTimestamp,
} from "firebase/firestore";
import { firestoreDb } from "../config/firebase";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Ionicons } from "@expo/vector-icons";
import BluetoothPrinterModal from "../components/BluetoothPrinterModal";
import {
  LocalStorage,
  isOnline as isNetworkAvailable,
  addNetworkListener,
  removeNetworkListener,
} from "../utils/local-storage";
import { OfflineSync } from "../utils/offline-sync";
import { AppInitialization } from "../utils/app-initialization";

const { width: screenWidth } = Dimensions.get("window");

const NewReceiptScreen = ({ navigation }) => {
  const { user, userData } = useContext(AuthContext);
  const { address, updateUserLocation } = useContext(LocationContext);
  const { printReceipt, selectedPrinter } = useContext(PrinterContext);
  const { theme } = useTheme();
  const { showToast } = useToast();
  // Add this function to your NewReceiptScreen or import it
  const saveReceiptToStorage = async (receipt) => {
    try {
      const receipts =
        (await LocalStorage.get(LocalStorage.KEYS.RECEIPTS)) || [];
      const newReceipt = {
        ...receipt,
        id: `offline_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        createdAt: new Date().toISOString(),
        isOffline: true,
        synced: false,
      };
      receipts.unshift(newReceipt);
      await LocalStorage.set(LocalStorage.KEYS.RECEIPTS, receipts);
      return { success: true, id: newReceipt.id };
    } catch (error) {
      console.error("Error saving receipt:", error);
      return { success: false, error: error.message };
    }
  };

  const [receiptData, setReceiptData] = useState({
    customerName: "",
    customerPhone: "",
    amount: "",
    description: "Waste Collection Service",
    items: [],
  });

  const [loading, setLoading] = useState(false);
  const [inventoryItems, setInventoryItems] = useState([]);
  const [selectedItems, setSelectedItems] = useState([]);
  const [assignedCategories, setAssignedCategories] = useState([]);
  const [showInventoryModal, setShowInventoryModal] = useState(false);
  const [showPrinterModal, setShowPrinterModal] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    if (userData && userData.assignedCategories) {
      setAssignedCategories(userData.assignedCategories);
      loadInventoryItems();
    }
    updateUserLocation();

    const checkNetworkStatus = async () => {
      const online = await isNetworkAvailable();
      setIsOnline(online);
    };

    checkNetworkStatus();
    const unsubscribe = addNetworkListener(setIsOnline);

    return () => {
      removeNetworkListener(unsubscribe);
    };
  }, [userData]);

  const loadInventoryItems = async () => {
    try {
      if (
        !userData ||
        !userData.assignedCategories ||
        userData.assignedCategories.length === 0
      ) {
        console.log("No assigned categories for user");
        setInventoryItems([]);
        return;
      }

      const userCategories = userData.assignedCategories || [];
      console.log("👤 User categories:", userCategories);

      // ALWAYS load from local storage first - this is the main data source
      console.log("📱 Loading from local storage...");
      const localInventory = await LocalStorage.getInventory();
      console.log(
        `📦 Found ${localInventory.length} total items in local storage`
      );

      if (localInventory && localInventory.length > 0) {
        // Filter items by user's assigned categories
        const filteredLocalItems = localInventory.filter((item) => {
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

        console.log(
          `✅ Filtered to ${filteredLocalItems.length} items for user categories`
        );
        setInventoryItems(filteredLocalItems);

        // Show appropriate message based on online status
        if (filteredLocalItems.length > 0) {
          showToast({
            message: `${filteredLocalItems.length} items loaded
            }`,
            type: "success",
          });
        } else {
          showToast({
            message: "No items found for your assigned categories",
            type: "warning",
          });
        }
      } else {
        // No local data at all
        console.log("📱 No local inventory found");
        setInventoryItems([]);

        if (isOnline) {
          // Only try to sync if online and no local data
          showToast({
            message: "No local data found. Downloading inventory...",
            type: "info",
          });
          await handleInitialSync(userCategories);
        } else {
          showToast({
            message:
              "No offline data available. Please connect to internet first.",
            type: "error",
          });
        }
        return;
      }

      // OPTIONAL: Background sync only if online (don't block UI)
      if (isOnline) {
        // Check if data is stale and needs refresh (but don't block the UI)
        backgroundSync(userCategories);
      }
    } catch (error) {
      console.error("❌ Error loading inventory:", error);
      showToast({
        message: "Error loading inventory from storage",
        type: "error",
      });
      setInventoryItems([]);
    }
  };

  // Separate function for initial sync (only when no local data)
  const handleInitialSync = async (userCategories) => {
    try {
      console.log("🔄 No local data - performing initial sync...");
      const result = await AppInitialization.initialInventorySync();

      if (result.success) {
        // Reload from local storage after sync
        const syncedInventory = await LocalStorage.getInventory();
        const filteredItems = syncedInventory.filter((item) => {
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

        setInventoryItems(filteredItems);
        showToast({
          message: `Downloaded ${filteredItems.length} items for offline use`,
          type: "success",
        });
      } else {
        throw new Error(result.error);
      }
    } catch (error) {
      console.error("❌ Initial sync failed:", error);
      showToast({
        message: "Failed to download inventory: " + error.message,
        type: "error",
      });
    }
  };

  // Background sync (non-blocking)
  const backgroundSync = async (userCategories) => {
    try {
      // Check if sync is needed (don't block UI)
      const needsSync = await AppInitialization.shouldInitialSync();
      if (!needsSync) {
        console.log("✅ Data is fresh, no background sync needed");
        return;
      }

      console.log("🔄 Background sync starting...");
      const result = await AppInitialization.initialInventorySync();

      if (result.success) {
        // Silently update the inventory in background
        const updatedInventory = await LocalStorage.getInventory();
        const filteredUpdated = updatedInventory.filter((item) => {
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

        // Update UI with fresh data
        setInventoryItems(filteredUpdated);
        console.log("✅ Background sync completed, UI updated");
      }
    } catch (error) {
      // Silently fail background sync - don't disturb user
      console.log("⚠️ Background sync failed (silent):", error.message);
    }
  };

  // Update manual sync to be more robust
  const handleManualSync = async () => {
    if (!userData?.assignedCategories) {
      showToast({
        message: "No user categories assigned",
        type: "error",
      });
      return;
    }

    if (!isOnline) {
      showToast({
        message: "No internet connection for sync",
        type: "error",
      });
      return;
    }

    setLoading(true);
    try {
      showToast({
        message: "Syncing inventory...",
        type: "info",
      });

      const syncResult = await AppInitialization.initialInventorySync();

      if (syncResult.success) {
        // Reload filtered inventory after successful sync
        const userCategories = userData.assignedCategories;
        const syncedInventory = await LocalStorage.getInventory();
        const filteredItems = syncedInventory.filter((item) => {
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

        setInventoryItems(filteredItems);
        showToast({
          message: `Sync complete: ${filteredItems.length} items ready`,
          type: "success",
        });
      } else {
        throw new Error(syncResult.error);
      }
    } catch (error) {
      console.error("Manual sync error:", error);
      showToast({
        message: "Sync failed: " + error.message,
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };
  // Add this debug function to your NewReceiptScreen component

  const debugLocalData = async () => {
    try {
      console.log("🔍 DEBUG - Checking local storage...");

      const inventory = await LocalStorage.getInventory();
      const categories = await LocalStorage.get(LocalStorage.KEYS.CATEGORIES);
      const lastSync = await LocalStorage.get(LocalStorage.KEYS.LAST_SYNC);

      console.log(
        "📦 Total inventory items in storage:",
        inventory?.length || 0
      );
      console.log("📂 Categories in storage:", categories?.length || 0);
      console.log("🕐 Last sync time:", lastSync);

      if (inventory?.length > 0) {
        // Show first few items
        console.log("📦 Sample inventory items:", inventory.slice(0, 3));

        // Show unique categories in inventory
        const inventoryCategories = [
          ...new Set(inventory.map((item) => item.category).filter(Boolean)),
        ];
        console.log("📂 Categories found in inventory:", inventoryCategories);

        // Show user's assigned categories
        console.log(
          "👤 User's assigned categories:",
          userData?.assignedCategories || []
        );

        // Check filtering logic
        if (userData?.assignedCategories) {
          const userCategories = userData.assignedCategories;
          const filteredItems = inventory.filter((item) => {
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

          console.log(
            "✅ Items matching user categories:",
            filteredItems.length
          );
          if (filteredItems.length > 0) {
            console.log("📋 Sample filtered items:", filteredItems.slice(0, 2));
          }
        }
      }

      // Show in toast for easy viewing
      showToast({
        message: `Debug: ${inventory?.length || 0} total items, ${
          userData?.assignedCategories?.length || 0
        } user categories`,
        type: "info",
      });
    } catch (error) {
      console.error("Debug error:", error);
      showToast({
        message: "Debug failed: " + error.message,
        type: "error",
      });
    }
  };

  // Add this debug button to your header (only in development)
  // Add this after your sync button in the header:

  {
    __DEV__ && (
      <TouchableOpacity
        style={[
          styles.debugButton,
          {
            backgroundColor: "orange",
            marginLeft: 8,
            paddingHorizontal: 8,
            paddingVertical: 4,
            borderRadius: 4,
          },
        ]}
        onPress={debugLocalData}
      >
        <Text style={{ color: "white", fontSize: 10 }}>DEBUG</Text>
      </TouchableOpacity>
    );
  }

  const generateSerialNumber = () => {
    const now = new Date();
    const year = now.getFullYear().toString().slice(-2);
    const month = (now.getMonth() + 1).toString().padStart(2, "0");
    const day = now.getDate().toString().padStart(2, "0");
    const hours = now.getHours().toString().padStart(2, "0");
    const minutes = now.getMinutes().toString().padStart(2, "0");
    const seconds = now.getSeconds().toString().padStart(2, "0");
    const random = Math.floor(Math.random() * 1000)
      .toString()
      .padStart(3, "0");
    return `${year}${month}${day}${hours}${minutes}${seconds}${random}`;
  };

  const handleSelectItem = (item) => {
    setSelectedItems((prevSelectedItems) => {
      const existingItem = prevSelectedItems.find(
        (selected) => selected.id === item.id
      );
      if (existingItem) {
        return prevSelectedItems.map((selected) =>
          selected.id === item.id
            ? { ...selected, quantity: selected.quantity + 1 }
            : selected
        );
      } else {
        return [...prevSelectedItems, { ...item, quantity: 1 }];
      }
    });
  };

  const removeInventoryItem = useCallback((itemId) => {
    setSelectedItems((prevSelectedItems) =>
      prevSelectedItems.filter((item) => item.id !== itemId)
    );
  }, []);

  const updateItemQuantity = useCallback(
    (itemId, quantity) => {
      if (quantity <= 0) {
        removeInventoryItem(itemId);
        return;
      }

      setSelectedItems((prevSelectedItems) =>
        prevSelectedItems.map((item) =>
          item.id === itemId ? { ...item, quantity } : item
        )
      );
    },
    [removeInventoryItem]
  );

  const calculateTotal = useCallback(() => {
    const itemsTotal = selectedItems.reduce(
      (total, item) => total + (item.price || 0) * (item.quantity || 0),
      0
    );
    const customAmount = Number.parseFloat(receiptData.amount) || 0;
    const finalTotal = itemsTotal + customAmount;
    setReceiptData((prev) => ({
      ...prev,
      items: selectedItems,
      calculatedTotal: finalTotal,
    }));
  }, [selectedItems, receiptData.amount]);

  useEffect(() => {
    calculateTotal();
  }, [calculateTotal]);

  const validateReceipt = () => {
    if (selectedItems.length === 0 && !receiptData.amount) {
      showToast({
        message: "Please add items or enter an amount",
        type: "error",
      });
      return false;
    }

    return true;
  };

  const handleCreateReceipt = async () => {
    if (!validateReceipt()) return;

    setLoading(true);
    try {
      const serial = generateSerialNumber();
      const itemsTotal = selectedItems.reduce(
        (total, item) => total + (item.price || 0) * (item.quantity || 0),
        0
      );
      const customAmount = Number.parseFloat(receiptData.amount) || 0;
      const totalAmount = itemsTotal + customAmount;

      const formattedItems = selectedItems.map((item) => ({
        id: item.id,
        name: item.productName || item.name || "Unknown Item",
        productName: item.productName || item.name || "Unknown Item",
        price: item.price || 0,
        quantity: item.quantity || 1,
        category: item.category || "Unknown Category",
      }));

      const receipt = {
        serial,
        userId: user.uid,
        userName: `${userData?.firstName || ""} ${
          userData?.lastName || ""
        }`.trim(),
        customerName: receiptData.customerName || "Walk-in Customer",
        customerPhone: receiptData.customerPhone || "",
        amount: totalAmount,
        description: receiptData.description,
        items: formattedItems,
        location: address || "Unknown location",
        createdAt: isOnline ? serverTimestamp() : new Date(),
        status: "printed",
        isOffline: !isOnline,
        needsSync: !isOnline,
      };

      console.log("Creating receipt with items:", formattedItems);

      let result;
      if (isOnline) {
        const { createReceipt } = await import("../lib/firebase-utils");
        result = await createReceipt(receipt);
        if (!result.success) {
          throw new Error(result.error || "Failed to create receipt");
        }
      } else {
        result = await saveReceiptToStorage(receipt);
        if (!result.success) {
          throw new Error("Failed to save receipt locally");
        }
      }

      const printData = {
        ...receipt,
        id: result.id,
        createdAt: new Date(),
      };

      const printResult = await printReceipt(printData);
      if (printResult.success) {
        const printMethod =
          printResult.method === "bluetooth" ? "Bluetooth printer" : "PDF";
        const statusMessage = isOnline
          ? `Receipt created and printed via ${printMethod}!`
          : `Receipt saved offline and printed via ${printMethod}! Will sync when online.`;

        showToast({
          message: statusMessage,
          type: "success",
        });
        resetReceiptState();
        navigation.replace("ReceiptDetails", { receipt: printData });
      } else {
        const statusMessage = isOnline
          ? "Receipt saved but printing failed"
          : "Receipt saved offline but printing failed. Will sync when online.";

        showToast({
          message: statusMessage,
          type: "warning",
        });
        resetReceiptState();
        navigation.goBack();
      }

      if (isOnline) {
        syncOfflineReceipts();
      }
    } catch (error) {
      console.error("Error creating receipt:", error);
      showToast({
        message: isOnline
          ? "Failed to create receipt"
          : "Failed to save receipt offline",
        type: "error",
      });
      resetReceiptState();
    } finally {
      setLoading(false);
    }
  };

  const handlePreview = () => {
    if (!validateReceipt()) return;

    const itemsTotal = selectedItems.reduce(
      (total, item) => total + (item.price || 0) * (item.quantity || 0),
      0
    );
    const customAmount = Number.parseFloat(receiptData.amount) || 0;
    const totalAmount = itemsTotal + customAmount;

    const formattedItems = selectedItems.map((item) => ({
      id: item.id,
      name: item.productName || item.name || "Unknown Item",
      productName: item.productName || item.name || "Unknown Item",
      price: item.price || 0,
      quantity: item.quantity || 1,
      category: item.category || "Unknown Category",
    }));

    const previewData = {
      serial: generateSerialNumber(),
      userName: `${userData?.firstName || ""} ${
        userData?.lastName || ""
      }`.trim(),
      customerName: receiptData.customerName || "Walk-in Customer",
      amount: totalAmount,
      items: formattedItems,
      location: address,
      createdAt: new Date(),
    };

    navigation.navigate("ReceiptDetails", {
      receipt: previewData,
      isPreview: true,
    });
  };

  const renderInventoryItem = ({ item }) => (
    <TouchableOpacity
      style={[styles.inventoryItem, { backgroundColor: theme.cardBackground }]}
      onPress={() => handleSelectItem(item)}
    >
      <View style={styles.itemInfo}>
        <Text style={[styles.itemName, { color: theme.text }]}>
          {item.productName || item.name}
        </Text>
        <Text style={[styles.itemCategory, { color: theme.textSecondary }]}>
          {item.category}
        </Text>
        <Text style={[styles.itemPrice, { color: theme.primary }]}>
          ${(item.price || 0).toFixed(2)}
        </Text>
        <Text style={[styles.itemStock, { color: theme.success }]}>
          Available
        </Text>
      </View>
      <Ionicons name="add-circle-outline" size={24} color={theme.primary} />
    </TouchableOpacity>
  );

  const renderEmptyInventoryState = () => {
    if (assignedCategories.length === 0) {
      return (
        <View style={styles.emptyState}>
          <Ionicons
            name="lock-closed-outline"
            size={48}
            color={theme.colors.gray}
          />
          <Text style={[styles.emptyStateTitle, { color: theme.colors.text }]}>
            No Categories Assigned
          </Text>
          <Text style={[styles.emptyStateText, { color: theme.colors.gray }]}>
            You don't have access to any inventory categories. Contact your
            admin to assign categories.
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.emptyState}>
        <Ionicons name="cube-outline" size={48} color={theme.colors.gray} />
        <Text style={[styles.emptyStateTitle, { color: theme.colors.text }]}>
          No Items Available
        </Text>
        <Text style={[styles.emptyStateText, { color: theme.colors.gray }]}>
          No inventory items found in your assigned categories.
        </Text>
      </View>
    );
  };

  const handleCloseModal = useCallback(() => {
    setShowInventoryModal(false);
  }, []);

  const handleOpenModal = useCallback(() => {
    setShowInventoryModal(true);
  }, []);

  const InventoryModal = useMemo(
    () => (
      <Modal
        visible={showInventoryModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={handleCloseModal}
      >
        <SafeAreaView
          style={[
            styles.modalContainer,
            { backgroundColor: theme.colors.background },
          ]}
        >
          <View
            style={[
              styles.modalHeader,
              { borderBottomColor: theme.colors.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.colors.text }]}>
              Select Items
            </Text>
            <TouchableOpacity
              onPress={handleCloseModal}
              style={styles.modalCloseButton}
            >
              <Ionicons name="close" size={24} color={theme.colors.text} />
            </TouchableOpacity>
          </View>
          {inventoryItems.length > 0 ? (
            <FlatList
              data={inventoryItems}
              renderItem={renderInventoryItem}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.modalList}
              showsVerticalScrollIndicator={false}
              removeClippedSubviews={true}
              maxToRenderPerBatch={10}
              windowSize={10}
              getItemLayout={(data, index) => ({
                length: 100,
                offset: 100 * index,
                index,
              })}
            />
          ) : (
            renderEmptyInventoryState()
          )}
          <View
            style={[
              styles.modalFooter,
              {
                backgroundColor: theme.colors.background,
                borderTopColor: theme.colors.border,
              },
            ]}
          >
            <Button onPress={handleCloseModal} style={styles.modalDoneButton}>
              <Text style={{ color: "white", fontWeight: "600" }}>
                Done ({selectedItems.length} items selected)
              </Text>
            </Button>
          </View>
        </SafeAreaView>
      </Modal>
    ),
    [
      showInventoryModal,
      inventoryItems,
      selectedItems.length,
      theme.colors,
      handleCloseModal,
    ]
  );

  const resetReceiptState = () => {
    setReceiptData({
      customerName: "",
      customerPhone: "",
      amount: "",
      description: "Waste Collection Service",
      items: [],
    });
    setSelectedItems([]);
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.keyboardAvoid}
      >
        <View
          style={[styles.header, { backgroundColor: theme.cardBackground }]}
        >
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backButton}
          >
            <Ionicons name="arrow-back" size={24} color={theme.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: theme.text }]}>
            New Receipt
          </Text>
          <View style={styles.networkStatus}>
            <Ionicons
              name={isOnline ? "wifi" : "wifi-off"}
              size={20}
              color={isOnline ? theme.success : theme.error}
            />
            <Text
              style={[
                styles.networkText,
                { color: isOnline ? theme.success : theme.error },
              ]}
            >
              {isOnline ? "Online" : "Offline"}
            </Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          {assignedCategories.length > 0 && (
            <Card style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
                Your Categories ({assignedCategories.length})
              </Text>
              <View style={styles.categoriesList}>
                {assignedCategories.map((category, index) => (
                  <View
                    key={index}
                    style={[
                      styles.categoryBadge,
                      { backgroundColor: theme.colors.primary + "20" },
                    ]}
                  >
                    <Text
                      style={[
                        styles.categoryText,
                        { color: theme.colors.primary },
                      ]}
                    >
                      {category}
                    </Text>
                  </View>
                ))}
              </View>
            </Card>
          )}

          <Card style={styles.section}>
            <TouchableOpacity
              style={[
                styles.addItemsButton,
                { borderColor: theme.colors.primary },
              ]}
              onPress={handleOpenModal}
            >
              <View style={styles.addItemsContent}>
                <Ionicons
                  name="add-circle"
                  size={24}
                  color={theme.colors.primary}
                />
                <View style={styles.addItemsText}>
                  <Text
                    style={[styles.addItemsTitle, { color: theme.colors.text }]}
                  >
                    Add Items from Inventory
                  </Text>
                  <Text
                    style={[
                      styles.addItemsSubtitle,
                      { color: theme.colors.gray },
                    ]}
                  >
                    {inventoryItems.length} items available
                  </Text>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={theme.colors.gray}
              />
            </TouchableOpacity>
          </Card>

          {selectedItems.length > 0 && (
            <Card style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
                Selected Items ({selectedItems.length})
              </Text>
              {selectedItems.map((item) => {
                return (
                  <View
                    key={item.id}
                    style={[
                      styles.selectedItem,
                      { borderBottomColor: theme.colors.border },
                    ]}
                  >
                    <View style={styles.selectedItemInfo}>
                      <Text
                        style={[
                          styles.selectedItemName,
                          { color: theme.colors.text },
                        ]}
                      >
                        {item.productName || "Unknown Item"}
                      </Text>
                      <Text
                        style={[
                          styles.selectedItemPrice,
                          { color: theme.colors.gray },
                        ]}
                      >
                        ${(item.price || 0).toFixed(2)} x {item.quantity || 1} =
                        ${(item.price || 0) * (item.quantity || 1)}.toFixed(2)
                      </Text>
                    </View>
                    <View style={styles.quantityControls}>
                      <TouchableOpacity
                        style={[
                          styles.quantityButton,
                          { backgroundColor: theme.colors.error },
                        ]}
                        onPress={() =>
                          updateItemQuantity(item.id, (item.quantity || 1) - 1)
                        }
                      >
                        <Ionicons name="remove" size={16} color="white" />
                      </TouchableOpacity>
                      <Text
                        style={[
                          styles.quantityText,
                          { color: theme.colors.text },
                        ]}
                      >
                        {item.quantity || 1}
                      </Text>
                      <TouchableOpacity
                        style={[
                          styles.quantityButton,
                          { backgroundColor: theme.colors.success },
                        ]}
                        onPress={() =>
                          updateItemQuantity(item.id, (item.quantity || 1) + 1)
                        }
                      >
                        <Ionicons name="add" size={16} color="white" />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </Card>
          )}

          <Card style={styles.section}>
            <View style={styles.totalContainer}>
              <Text style={[styles.totalLabel, { color: theme.colors.text }]}>
                Total Amount:
              </Text>
              <Text
                style={[styles.totalAmount, { color: theme.colors.success }]}
              >
                {(
                  selectedItems.reduce(
                    (total, item) =>
                      total + (item.price || 0) * (item.quantity || 0),
                    0
                  ) + (Number.parseFloat(receiptData.amount) || 0)
                ).toFixed(2)}
              </Text>
            </View>
          </Card>

          <Card style={styles.section}>
            <TouchableOpacity
              style={styles.printerContainer}
              onPress={() => setShowPrinterModal(true)}
            >
              <View style={styles.printerInfo}>
                <View style={styles.printerStatus}>
                  <Ionicons
                    name={selectedPrinter ? "print" : "print-outline"}
                    size={16}
                    color={
                      selectedPrinter
                        ? theme.colors.success
                        : theme.colors.error
                    }
                  />
                  <Text
                    style={[styles.printerText, { color: theme.colors.gray }]}
                  >
                    {selectedPrinter
                      ? `Bluetooth: ${selectedPrinter.name}`
                      : "No Bluetooth printer connected"}
                  </Text>
                </View>
                <Text
                  style={[styles.printerSubtext, { color: theme.colors.gray }]}
                >
                  {selectedPrinter
                    ? "Tap to change printer"
                    : "Tap to connect Bluetooth printer"}
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={theme.colors.gray}
              />
            </TouchableOpacity>
          </Card>
        </ScrollView>

        <View
          style={[styles.actionButtons, { backgroundColor: theme.background }]}
        >
          <Button
            variant="outline"
            onPress={handlePreview}
            style={styles.actionButton}
          >
            <Text style={{ color: "#5fb0e5", fontWeight: "600" }}>Preview</Text>
          </Button>
          <Button
            onPress={handleCreateReceipt}
            loading={loading}
            style={styles.actionButton}
          >
            <Text style={{ color: "white", fontWeight: "600" }}>
              Print Receipt
            </Text>
          </Button>
        </View>
      </KeyboardAvoidingView>

      {InventoryModal}

      <BluetoothPrinterModal
        visible={showPrinterModal}
        onClose={() => setShowPrinterModal(false)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  keyboardAvoid: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 100,
  },
  section: {
    marginBottom: 16,
    padding: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 12,
  },
  categoriesList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  categoryBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  categoryText: {
    fontSize: 12,
    fontWeight: "500",
  },
  addItemsButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 2,
    borderStyle: "dashed",
  },
  addItemsContent: {
    flexDirection: "row",
    alignItems: "center",
  },
  addItemsText: {
    marginLeft: 12,
  },
  addItemsTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 2,
  },
  addItemsSubtitle: {
    fontSize: 12,
  },
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "bold",
  },
  modalCloseButton: {
    padding: 4,
  },
  modalList: {
    padding: 16,
  },
  inventoryItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    marginBottom: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 8,
  },
  itemCategory: {
    fontSize: 14,
    marginBottom: 8,
  },
  itemPrice: {
    fontSize: 16,
    fontWeight: "bold",
  },
  itemStock: {
    fontSize: 12,
    fontWeight: "500",
  },
  modalFooter: {
    padding: 16,
    borderTopWidth: 1,
  },
  modalDoneButton: {
    width: "100%",
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 48,
  },
  emptyStateTitle: {
    fontSize: 16,
    fontWeight: "bold",
    marginTop: 12,
    marginBottom: 8,
  },
  emptyStateText: {
    fontSize: 14,
    textAlign: "center",
    paddingHorizontal: 16,
  },
  selectedItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  selectedItemInfo: {
    flex: 1,
  },
  selectedItemName: {
    fontSize: 14,
    fontWeight: "500",
    marginBottom: 4,
  },
  selectedItemPrice: {
    fontSize: 12,
    marginBottom: 2,
  },
  quantityControls: {
    flexDirection: "row",
    alignItems: "center",
  },
  quantityButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  quantityText: {
    fontSize: 16,
    fontWeight: "bold",
    marginHorizontal: 12,
    minWidth: 20,
    textAlign: "center",
  },
  totalContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  totalLabel: {
    fontSize: 18,
    fontWeight: "bold",
  },
  totalAmount: {
    fontSize: 24,
    fontWeight: "bold",
  },
  printerContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
  },
  printerInfo: {
    flex: 1,
  },
  printerStatus: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },
  printerText: {
    fontSize: 14,
    marginLeft: 8,
    fontWeight: "500",
  },
  printerSubtext: {
    fontSize: 12,
    marginLeft: 24,
  },
  actionButtons: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    padding: 16,
    paddingBottom: 32,
  },
  actionButton: {
    flex: 1,
    marginHorizontal: 8,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: "bold",
  },
  networkStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  networkText: {
    fontSize: 12,
    fontWeight: "500",
  },
});

export default NewReceiptScreen;
