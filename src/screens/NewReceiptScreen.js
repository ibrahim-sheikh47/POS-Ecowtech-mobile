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
  createReceipt,
  checkInventoryAvailability,
} from "../lib/firebase-utils";

const { width: screenWidth } = Dimensions.get("window");

const NewReceiptScreen = ({ navigation }) => {
  const { user, userData } = useContext(AuthContext);
  const { address, updateUserLocation } = useContext(LocationContext);
  const { printReceipt, selectedPrinter } = useContext(PrinterContext);
  const { theme } = useTheme();
  const { showToast } = useToast();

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

  useEffect(() => {
    if (userData && userData.assignedCategories) {
      setAssignedCategories(userData.assignedCategories);
      loadInventoryItems();
    }
    updateUserLocation();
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

      const inventoryQuery = query(
        collection(firestoreDb, "POS-inventory"),
        orderBy("createdAt", "desc")
      );
      const querySnapshot = await getDocs(inventoryQuery);
      const allItems = [];
      querySnapshot.forEach((doc) => {
        allItems.push({
          id: doc.id,
          ...doc.data(),
        });
      });

      const filteredItems = allItems.filter((item) => {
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
    } catch (error) {
      console.error("Error loading inventory:", error);
      showToast({
        message: "Failed to load inventory items",
        type: "error",
      });
    }
  };

  const generateSerialNumber = () => {
    const now = new Date();
    const year = now.getFullYear();
    const timestamp = now.getTime();
    return `#ECO-${year}-${timestamp.toString().slice(-6)}`;
  };

  const resetReceiptState = () => {
    setReceiptData({
      customerName: "",
      customerPhone: "",
      amount: "",
      description: "Waste Collection Service",
      items: [],
    });
    setSelectedItems([]);
    setLoading(false);
  };

  const getRemainingQuantity = useCallback(
    (itemId) => {
      const inventoryItem = inventoryItems.find((item) => item.id === itemId);
      const selectedItem = selectedItems.find((item) => item.id === itemId);
      if (!inventoryItem) return 0;
      const totalAvailable = inventoryItem.quantity || 0;
      const currentlySelected = selectedItem ? selectedItem.quantity : 0;
      return Math.max(0, totalAvailable - currentlySelected);
    },
    [inventoryItems, selectedItems]
  );

  const addInventoryItem = useCallback(
    (item) => {
      if (item.quantity <= 0) {
        showToast({
          message: `${item.productName} is out of stock`,
          type: "error",
        });
        return;
      }

      setSelectedItems((prevSelectedItems) => {
        const existingItem = prevSelectedItems.find(
          (selected) => selected.id === item.id
        );
        let newQuantity = 1;
        if (existingItem) {
          newQuantity = existingItem.quantity + 1;
        }

        if (newQuantity > item.quantity) {
          const remaining =
            item.quantity - (existingItem ? existingItem.quantity : 0);
          if (remaining <= 0) {
            showToast({
              message: `Maximum quantity reached for ${item.productName}`,
              type: "error",
            });
            return prevSelectedItems;
          } else {
            showToast({
              message: `Only ${remaining} more units of ${item.productName} can be added`,
              type: "error",
            });
            return prevSelectedItems;
          }
        }

        if (existingItem) {
          return prevSelectedItems.map((selected) =>
            selected.id === item.id
              ? { ...selected, quantity: newQuantity }
              : selected
          );
        } else {
          return [...prevSelectedItems, { ...item, quantity: 1 }];
        }
      });
    },
    [showToast]
  );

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

      const inventoryItem = inventoryItems.find((item) => item.id === itemId);
      if (!inventoryItem) {
        showToast({
          message: "Item not found in inventory",
          type: "error",
        });
        return;
      }

      if (quantity > inventoryItem.quantity) {
        showToast({
          message: `Only ${inventoryItem.quantity} units of ${inventoryItem.productName} available`,
          type: "error",
        });
        return;
      }

      setSelectedItems((prevSelectedItems) =>
        prevSelectedItems.map((item) =>
          item.id === itemId ? { ...item, quantity } : item
        )
      );
    },
    [inventoryItems, removeInventoryItem, showToast]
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
    const itemsTotal = selectedItems.reduce(
      (total, item) => total + (item.price || 0) * (item.quantity || 0),
      0
    );
    const customAmount = Number.parseFloat(receiptData.amount) || 0;
    const totalAmount = itemsTotal + customAmount;

    if (totalAmount <= 0) {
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
      if (selectedItems.length > 0) {
        console.log("Checking inventory availability for:", selectedItems);
        const availabilityCheck = await checkInventoryAvailability(
          selectedItems
        );
        if (!availabilityCheck.success) {
          showToast({
            message: "Error checking inventory availability",
            type: "error",
          });
          setLoading(false);
          return;
        }

        if (!availabilityCheck.allItemsAvailable) {
          const unavailableItemsText = availabilityCheck.unavailableItems
            .map(
              (item) =>
                `${item.itemName}: requested ${item.requested}, available ${item.availableQuantity}`
            )
            .join("\n");
          showToast({
            message: `Insufficient inventory:\n${unavailableItemsText}`,
            type: "error",
          });
          setLoading(false);
          return;
        }
      }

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
        createdAt: serverTimestamp(),
        status: "printed",
      };

      console.log("Creating receipt with items:", formattedItems);

      const result = await createReceipt(receipt);
      if (!result.success) {
        throw new Error(result.error || "Failed to create receipt");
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
        showToast({
          message: `Receipt created and printed via ${printMethod}! Inventory updated.`,
          type: "success",
        });
        resetReceiptState();
        navigation.replace("ReceiptDetails", { receipt: printData });
      } else {
        showToast({
          message: "Receipt saved and inventory updated, but printing failed",
          type: "warning",
        });
        resetReceiptState();
        navigation.goBack();
      }
    } catch (error) {
      console.error("Error creating receipt:", error);
      showToast({
        message: "Failed to create receipt",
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

  const renderInventoryModalItem = useCallback(
    ({ item }) => {
      const isSelected = selectedItems.some(
        (selected) => selected.id === item.id
      );
      const selectedItem = selectedItems.find(
        (selected) => selected.id === item.id
      );
      const remainingQuantity = getRemainingQuantity(item.id);
      const canAddMore = remainingQuantity > 0;

      return (
        <TouchableOpacity
          style={[
            styles.modalInventoryItem,
            {
              backgroundColor: isSelected
                ? theme.colors.primary + "10"
                : theme.colors.card,
              borderColor: isSelected
                ? theme.colors.primary
                : theme.colors.border,
              opacity: canAddMore ? 1 : 0.6,
            },
          ]}
          onPress={() => (canAddMore ? addInventoryItem(item) : null)}
          disabled={!canAddMore}
        >
          <View style={styles.modalItemContent}>
            <View style={styles.modalItemHeader}>
              <Text
                style={[styles.modalItemName, { color: theme.colors.text }]}
                numberOfLines={2}
              >
                {item.productName || "Unknown Item"}
              </Text>
              {isSelected && (
                <View
                  style={[
                    styles.selectedBadge,
                    { backgroundColor: theme.colors.primary },
                  ]}
                >
                  <Text style={styles.selectedBadgeText}>
                    {selectedItem?.quantity || 0}
                  </Text>
                </View>
              )}
            </View>
            <Text
              style={[styles.modalItemCategory, { color: theme.colors.gray }]}
            >
              {item.category}
            </Text>
            <View style={styles.modalItemFooter}>
              <Text
                style={[styles.modalItemPrice, { color: theme.colors.success }]}
              >
                D {item.price || 0}
              </Text>
              <View style={styles.stockInfo}>
                <Text
                  style={[
                    styles.modalItemStock,
                    {
                      color:
                        item.quantity > 0
                          ? theme.colors.gray
                          : theme.colors.error,
                    },
                  ]}
                >
                  Stock: {item.quantity || 0}
                </Text>
                {isSelected && (
                  <Text
                    style={[
                      styles.remainingStock,
                      {
                        color:
                          remainingQuantity > 0
                            ? theme.colors.success
                            : theme.colors.error,
                      },
                    ]}
                  >
                    Remaining: {remainingQuantity}
                  </Text>
                )}
              </View>
            </View>
          </View>
          <Ionicons
            name={
              !canAddMore
                ? "ban-outline"
                : isSelected
                ? "checkmark-circle"
                : "add-circle-outline"
            }
            size={24}
            color={
              !canAddMore
                ? theme.colors.error
                : isSelected
                ? theme.colors.primary
                : theme.colors.gray
            }
          />
        </TouchableOpacity>
      );
    },
    [selectedItems, getRemainingQuantity, addInventoryItem, theme.colors]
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
              renderItem={renderInventoryModalItem}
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
      renderInventoryModalItem,
      selectedItems.length,
      theme.colors,
      handleCloseModal,
    ]
  );

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.keyboardView}
      >
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Assigned Categories Info */}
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

          {/* Add Items Button */}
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

          {/* Selected Items */}
          {selectedItems.length > 0 && (
            <Card style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
                Selected Items ({selectedItems.length})
              </Text>
              {selectedItems.map((item) => {
                const inventoryItem = inventoryItems.find(
                  (inv) => inv.id === item.id
                );
                const maxQuantity = inventoryItem ? inventoryItem.quantity : 0;
                const canIncrease = item.quantity < maxQuantity;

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
                        D {item.price || 0} x {item.quantity || 1} = D{" "}
                        {((item.price || 0) * (item.quantity || 1)).toFixed(2)}
                      </Text>
                      <Text
                        style={[
                          styles.selectedItemStock,
                          { color: theme.colors.gray },
                        ]}
                      >
                        Max available: {maxQuantity}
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
                          {
                            backgroundColor: canIncrease
                              ? theme.colors.success
                              : theme.colors.gray,
                            opacity: canIncrease ? 1 : 0.5,
                          },
                        ]}
                        onPress={() => {
                          if (canIncrease) {
                            updateItemQuantity(
                              item.id,
                              (item.quantity || 1) + 1
                            );
                          } else {
                            showToast({
                              message: `Maximum quantity (${maxQuantity}) reached for ${item.productName}`,
                              type: "error",
                            });
                          }
                        }}
                        disabled={!canIncrease}
                      >
                        <Ionicons name="add" size={16} color="white" />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </Card>
          )}

          {/* Total */}
          <Card style={styles.section}>
            <View style={styles.totalContainer}>
              <Text style={[styles.totalLabel, { color: theme.colors.text }]}>
                Total Amount:
              </Text>
              <Text
                style={[styles.totalAmount, { color: theme.colors.success }]}
              >
                D{" "}
                {(
                  selectedItems.reduce(
                    (total, item) =>
                      total + (item.price || 0) * (item.quantity || 1),
                    0
                  ) + (Number.parseFloat(receiptData.amount) || 0)
                ).toFixed(2)}
              </Text>
            </View>
          </Card>

          {/* Printer Status */}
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

        {/* Action Buttons */}
        <View
          style={[
            styles.actionButtons,
            { backgroundColor: theme.colors.background },
          ]}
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
  keyboardView: {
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
  modalInventoryItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    marginBottom: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  modalItemContent: {
    flex: 1,
  },
  modalItemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  modalItemName: {
    fontSize: 16,
    fontWeight: "600",
    flex: 1,
    marginRight: 8,
  },
  selectedBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  selectedBadgeText: {
    color: "white",
    fontSize: 12,
    fontWeight: "bold",
  },
  modalItemCategory: {
    fontSize: 14,
    marginBottom: 8,
  },
  modalItemFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  modalItemPrice: {
    fontSize: 16,
    fontWeight: "bold",
  },
  stockInfo: {
    alignItems: "flex-end",
  },
  modalItemStock: {
    fontSize: 12,
    fontWeight: "500",
  },
  remainingStock: {
    fontSize: 10,
    fontWeight: "500",
    marginTop: 2,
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
  selectedItemStock: {
    fontSize: 10,
    fontStyle: "italic",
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
});

export default NewReceiptScreen;
