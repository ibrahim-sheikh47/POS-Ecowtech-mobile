"use client";

import { useState, useEffect, useContext } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "../contexts/ThemeContext";
import { AuthContext } from "../contexts/AuthContext";
import { collection, query, orderBy, onSnapshot } from "firebase/firestore";
import { firestoreDb } from "../config/firebase";
import { Card } from "../components/ui/Card";
import { Ionicons } from "@expo/vector-icons";
import { SearchBar } from "../components/ui/SearchBar";

const InventoryScreen = ({ navigation }) => {
  const { theme } = useTheme();
  const { user, userData } = useContext(AuthContext);

  const [inventory, setInventory] = useState([]);
  const [filteredInventory, setFilteredInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [assignedCategories, setAssignedCategories] = useState([]);

  useEffect(() => {
    if (!userData || !userData.assignedCategories) {
      setLoading(false);
      return;
    }

    // Get user's assigned categories
    const userCategories = userData.assignedCategories || [];
    setAssignedCategories(userCategories);

    if (userCategories.length === 0) {
      setLoading(false);
      return;
    }

    // Query all inventory items first, then filter by assigned categories
    const inventoryQuery = query(
      collection(firestoreDb, "POS-inventory"),
      orderBy("createdAt", "desc")
    );

    const unsubscribe = onSnapshot(inventoryQuery, (querySnapshot) => {
      const allInventoryData = [];

      querySnapshot.forEach((doc) => {
        allInventoryData.push({
          id: doc.id,
          ...doc.data(),
        });
      });

      // Filter inventory items that belong to user's assigned categories
      const filteredInventoryData = allInventoryData.filter((item) => {
        return userCategories.some((assignedCategory) => {
          // Normalize both strings for comparison
          const itemCategory = (item.category || "").trim().toLowerCase();
          const userCategory = assignedCategory.trim().toLowerCase();

          // Check for exact match, partial match, or if one contains the other
          return (
            itemCategory === userCategory ||
            itemCategory.includes(userCategory) ||
            userCategory.includes(itemCategory)
          );
        });
      });

      console.log("=== DETAILED CATEGORY MATCHING ===");
      userCategories.forEach((userCat) => {
        console.log(`User category: "${userCat}"`);
        allInventoryData.forEach((item) => {
          const itemCat = item.category || "";
          const userCatLower = userCat.trim().toLowerCase();
          const itemCatLower = itemCat.trim().toLowerCase();
          const matches =
            itemCatLower === userCatLower ||
            itemCatLower.includes(userCatLower) ||
            userCatLower.includes(itemCatLower);
          console.log(
            `  Item "${item.productName}" category: "${itemCat}" - Match: ${matches}`
          );
        });
      });
      console.log("=== END DETAILED MATCHING ===");

      console.log("All inventory items:", allInventoryData.length);
      console.log("User assigned categories:", userCategories);
      console.log("Filtered inventory items:", filteredInventoryData.length);
      console.log(
        "Sample items:",
        allInventoryData.slice(0, 3).map((item) => ({
          id: item.id,
          category: item.category,
          name: item.productName,
        }))
      );

      setInventory(filteredInventoryData);
      setFilteredInventory(filteredInventoryData);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [userData]);

  // Debug logging to help identify the issue
  useEffect(() => {
    console.log("=== INVENTORY SCREEN DEBUG ===");
    console.log("User Data:", userData);
    console.log("Assigned Categories:", assignedCategories);
    console.log("Inventory Items:", inventory.length);
    console.log("Filtered Inventory:", filteredInventory.length);

    if (inventory.length > 0) {
      console.log("Sample inventory items:");
      inventory.slice(0, 5).forEach((item, index) => {
        console.log(
          `${index + 1}. ${item.productName} - Category: "${item.category}"`
        );
      });
    }

    if (assignedCategories.length > 0) {
      console.log("User assigned categories:");
      assignedCategories.forEach((cat, index) => {
        console.log(`${index + 1}. "${cat}"`);
      });
    }
    console.log("=== END DEBUG ===");
  }, [userData, assignedCategories, inventory, filteredInventory]);

  useEffect(() => {
    if (searchQuery.trim() === "") {
      setFilteredInventory(inventory);
    } else {
      const filtered = inventory.filter(
        (item) =>
          item.productName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          item.category?.toLowerCase().includes(searchQuery.toLowerCase())
      );
      setFilteredInventory(filtered);
    }
  }, [searchQuery, inventory]);

  const getCategoryIcon = (category) => {
    switch (category) {
      case "Waste Collection":
        return "trash";
      case "Recycling Materials":
        return "leaf";
      case "Cleaning Supplies":
        return "water";
      case "Safety Equipment":
        return "shield-checkmark";
      default:
        return "cube";
    }
  };

  const getStockStatus = (quantity) => {
    if (quantity <= 0)
      return { status: "Out of Stock", color: theme.colors.error };
    if (quantity <= 10)
      return { status: "Low Stock", color: theme.colors.warning };
    return { status: "In Stock", color: theme.colors.primary };
  };

  const renderInventoryItem = ({ item }) => {
    const stockStatus = getStockStatus(item.quantity || 0);

    return (
      <TouchableOpacity
        onPress={() => navigation.navigate("InventoryDetails", { item })}
      >
        <Card
          style={[styles.inventoryCard, { backgroundColor: theme.colors.card }]}
        >
          <View style={styles.itemHeader}>
            <View style={styles.itemInfo}>
              <View style={styles.itemTitleRow}>
                <Ionicons
                  name={getCategoryIcon(item.category)}
                  size={20}
                  color={theme.colors.primary}
                  style={styles.categoryIcon}
                />
                <Text
                  style={[styles.itemName, { color: theme.colors.text }]}
                  numberOfLines={2}
                >
                  {item.productName || "Unknown Item"}
                </Text>
              </View>
              <Text style={[styles.itemCategory, { color: theme.colors.gray }]}>
                {item.category || "No Category"}
              </Text>
            </View>

            <View style={styles.itemPricing}>
              <Text style={[styles.itemPrice, { color: theme.colors.primary }]}>
                D {item.price || 0}
              </Text>
              <Text style={[styles.lastUpdated, { color: theme.colors.gray }]}>
                {item.lastSold ? "Recently sold" : "Never sold"}
              </Text>
            </View>
          </View>

          <View style={styles.itemFooter}>
            <View style={styles.stockInfo}>
              <Text style={[styles.stockLabel, { color: theme.colors.gray }]}>
                Stock:
              </Text>
              <Text
                style={[styles.stockQuantity, { color: stockStatus.color }]}
              >
                {item.quantity || 0} units
              </Text>
            </View>

            <View
              style={[
                styles.statusBadge,
                { backgroundColor: stockStatus.color + "20" },
              ]}
            >
              <Text style={[styles.statusText, { color: stockStatus.color }]}>
                {stockStatus.status}
              </Text>
            </View>
          </View>
        </Card>
      </TouchableOpacity>
    );
  };

  const renderEmptyState = () => {
    if (assignedCategories.length === 0) {
      return (
        <View style={styles.emptyState}>
          <Ionicons
            name="lock-closed-outline"
            size={64}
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
        <Ionicons name="cube-outline" size={64} color={theme.colors.gray} />
        <Text style={[styles.emptyStateTitle, { color: theme.colors.text }]}>
          No Inventory Items
        </Text>
        <Text style={[styles.emptyStateText, { color: theme.colors.gray }]}>
          No inventory items found in your assigned categories.
        </Text>
      </View>
    );
  };

  const renderStats = () => {
    const totalItems = inventory.length;
    const inStock = inventory.filter(
      (item) => (item.quantity || 0) > 10
    ).length;
    const lowStock = inventory.filter(
      (item) => (item.quantity || 0) <= 10 && (item.quantity || 0) > 0
    ).length;
    const outOfStock = inventory.filter(
      (item) => (item.quantity || 0) <= 0
    ).length;

    return (
      <View style={styles.statsContainer}>
        <View style={[styles.statCard, { backgroundColor: theme.colors.card }]}>
          <Text style={[styles.statValue, { color: theme.colors.text }]}>
            {totalItems}
          </Text>
          <Text style={[styles.statLabel, { color: theme.colors.gray }]}>
            Total Items
          </Text>
        </View>

        <View style={[styles.statCard, { backgroundColor: theme.colors.card }]}>
          <Text style={[styles.statValue, { color: theme.colors.primary }]}>
            {inStock}
          </Text>
          <Text style={[styles.statLabel, { color: theme.colors.gray }]}>
            In Stock
          </Text>
        </View>

        <View style={[styles.statCard, { backgroundColor: theme.colors.card }]}>
          <Text style={[styles.statValue, { color: theme.colors.warning }]}>
            {lowStock}
          </Text>
          <Text style={[styles.statLabel, { color: theme.colors.gray }]}>
            Low Stock
          </Text>
        </View>

        <View style={[styles.statCard, { backgroundColor: theme.colors.card }]}>
          <Text style={[styles.statValue, { color: theme.colors.error }]}>
            {outOfStock}
          </Text>
          <Text style={[styles.statLabel, { color: theme.colors.gray }]}>
            Out of Stock
          </Text>
        </View>
      </View>
    );
  };

  const renderAssignedCategories = () => {
    if (assignedCategories.length === 0) return null;

    return (
      <View style={styles.categoriesContainer}>
        <Text style={[styles.categoriesTitle, { color: theme.colors.text }]}>
          Your Assigned Categories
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
              <Ionicons
                name={getCategoryIcon(category)}
                size={16}
                color={theme.colors.primary}
                style={styles.categoryBadgeIcon}
              />
              <Text
                style={[
                  styles.categoryBadgeText,
                  { color: theme.colors.primary },
                ]}
              >
                {category}
              </Text>
            </View>
          ))}
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: theme.colors.background }]}
      >
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={[styles.loadingText, { color: theme.colors.text }]}>
            Loading inventory...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <View style={styles.header}>
        <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
          Inventory ({filteredInventory.length})
        </Text>
      </View>

      {assignedCategories.length > 0 && (
        <View style={styles.searchContainer}>
          <SearchBar
            placeholder="Search inventory..."
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>
      )}

      {renderAssignedCategories()}

      {assignedCategories.length > 0 && renderStats()}

      <FlatList
        data={filteredInventory}
        renderItem={renderInventoryItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContainer}
        ListEmptyComponent={renderEmptyState}
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "bold",
  },
  searchContainer: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  categoriesContainer: {
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  categoriesTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 8,
  },
  categoriesList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  categoryBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 16,
  },
  categoryBadgeIcon: {
    marginRight: 4,
  },
  categoryBadgeText: {
    fontSize: 16,
    fontWeight: "500",
  },
  statsContainer: {
    flexDirection: "row",
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    padding: 12,
    marginHorizontal: 4,
    borderRadius: 8,
    alignItems: "center",
  },
  statValue: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    textAlign: "center",
  },
  listContainer: {
    padding: 16,
  },
  inventoryCard: {
    marginBottom: 12,
    padding: 16,
  },
  itemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  itemInfo: {
    flex: 1,
  },
  itemTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },
  categoryIcon: {
    marginRight: 8,
  },
  itemName: {
    fontSize: 16,
    fontWeight: "bold",
    flex: 1,
  },
  itemCategory: {
    fontSize: 12,
  },
  itemPricing: {
    alignItems: "flex-end",
  },
  itemPrice: {
    fontSize: 18,
    fontWeight: "bold",
  },
  itemFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  stockInfo: {
    flexDirection: "row",
    alignItems: "center",
  },
  stockLabel: {
    fontSize: 14,
    marginRight: 8,
  },
  stockQuantity: {
    fontSize: 16,
    fontWeight: "bold",
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: "500",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 48,
  },
  emptyStateTitle: {
    fontSize: 20,
    fontWeight: "bold",
    marginTop: 16,
    marginBottom: 8,
  },
  emptyStateText: {
    fontSize: 14,
    textAlign: "center",
    paddingHorizontal: 32,
  },
  lastUpdated: {
    fontSize: 10,
    textAlign: "right",
    marginTop: 2,
  },
});

export default InventoryScreen;
