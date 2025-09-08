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
import { Card } from "../components/ui/Card";
import { Ionicons } from "@expo/vector-icons";
import { SearchBar } from "../components/ui/SearchBar";
import { LocalStorage } from "../utils/local-storage";
import { OfflineSync } from "../utils/offline-sync";

const InventoryScreen = ({ navigation }) => {
  const { theme } = useTheme();
  const { user, userData } = useContext(AuthContext);

  const [inventory, setInventory] = useState([]);
  const [filteredInventory, setFilteredInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [assignedCategories, setAssignedCategories] = useState([]);
  const [isOnline, setIsOnline] = useState(false);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    OfflineSync.init();

    const unsubscribe = OfflineSync.addNetworkListener((online) => {
      setIsOnline(online);
      if (online && userData?.assignedCategories) {
        // Auto-sync when coming online
        handleAutoSync();
      }
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!userData || !userData.assignedCategories) {
      setLoading(false);
      return;
    }

    const userCategories = userData.assignedCategories || [];
    setAssignedCategories(userCategories);

    if (userCategories.length === 0) {
      setLoading(false);
      return;
    }

    loadInventoryData(userCategories);
  }, [userData]);

  const loadInventoryData = async (userCategories) => {
    try {
      setLoading(true);

      // Load from local storage first
      const localInventory = await LocalStorage.getInventory();
      console.log("[v0] Loaded local inventory:", localInventory.length);

      if (localInventory.length > 0) {
        const filteredLocalInventory = localInventory.filter((item) =>
          userCategories.includes(item.category)
        );
        console.log(
          "[v0] Filtered local inventory:",
          filteredLocalInventory.length
        );

        setInventory(filteredLocalInventory);
        setFilteredInventory(filteredLocalInventory);
        setLoading(false);
      }

      // Try to sync if online
      if (OfflineSync.isOnline) {
        await handleAutoSync(userCategories);
      } else {
        setLoading(false);
      }
    } catch (error) {
      console.error("[v0] Error loading inventory:", error);
      setLoading(false);
    }
  };

  const handleAutoSync = async (categories = assignedCategories) => {
    if (!user || !categories.length || syncing) return;

    try {
      setSyncing(true);
      const result = await OfflineSync.autoSyncIfNeeded(user.uid, categories);

      if (result.success && result.download?.inventory) {
        const filteredInventory = result.download.inventory.filter((item) =>
          categories.includes(item.category)
        );
        console.log(
          "[v0] Filtered synced inventory:",
          filteredInventory.length
        );

        setInventory(filteredInventory);
        setFilteredInventory(filteredInventory);
        console.log("[v0] Inventory updated from sync");
      }
    } catch (error) {
      console.error("[v0] Auto-sync error:", error);
    } finally {
      setSyncing(false);
    }
  };

  const handleManualSync = async () => {
    if (!user || !assignedCategories.length || !OfflineSync.isOnline) return;

    try {
      setSyncing(true);
      const result = await OfflineSync.syncAll(user.uid, assignedCategories);

      if (result.success && result.download?.inventory) {
        const filteredInventory = result.download.inventory.filter((item) =>
          assignedCategories.includes(item.category)
        );
        console.log(
          "[v0] Filtered manual sync inventory:",
          filteredInventory.length
        );

        setInventory(filteredInventory);
        setFilteredInventory(filteredInventory);
        console.log("[v0] Manual sync completed");
      }
    } catch (error) {
      console.error("[v0] Manual sync error:", error);
    } finally {
      setSyncing(false);
    }
  };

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

  const renderInventoryItem = ({ item }) => {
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
            </View>
          </View>

          <View style={styles.itemFooter}>
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: theme.colors.primary + "20" },
              ]}
            >
              <Text
                style={[styles.statusText, { color: theme.colors.primary }]}
              >
                Available
              </Text>
            </View>
          </View>
        </Card>
      </TouchableOpacity>
    );
  };

  const renderStats = () => {
    const totalItems = inventory.length;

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
            {totalItems}
          </Text>
          <Text style={[styles.statLabel, { color: theme.colors.gray }]}>
            Available
          </Text>
        </View>

        <View style={[styles.statCard, { backgroundColor: theme.colors.card }]}>
          <Ionicons
            name={isOnline ? "wifi" : "wifi-off"}
            size={20}
            color={isOnline ? theme.colors.primary : theme.colors.error}
          />
          <Text style={[styles.statLabel, { color: theme.colors.gray }]}>
            {isOnline ? "Online" : "Offline"}
          </Text>
        </View>

        {syncing && (
          <View
            style={[styles.statCard, { backgroundColor: theme.colors.card }]}
          >
            <ActivityIndicator size="small" color={theme.colors.primary} />
            <Text style={[styles.statLabel, { color: theme.colors.gray }]}>
              Syncing
            </Text>
          </View>
        )}
      </View>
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

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <View style={styles.header}>
        <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
          Inventory ({filteredInventory.length})
        </Text>

        {isOnline && (
          <TouchableOpacity
            style={[
              styles.syncButton,
              { backgroundColor: theme.colors.primary },
            ]}
            onPress={handleManualSync}
            disabled={syncing}
          >
            <Ionicons
              name={syncing ? "sync" : "refresh"}
              size={20}
              color="white"
            />
          </TouchableOpacity>
        )}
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
  syncButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    marginLeft: 8,
  },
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
