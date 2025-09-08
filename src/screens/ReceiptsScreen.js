"use client";

import { useState, useEffect, useContext, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AuthContext } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";
import { collection, query, where, getDocs } from "firebase/firestore";
import { firestoreDb } from "../config/firebase";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Ionicons } from "@expo/vector-icons";
import { SearchBar } from "../components/ui/SearchBar";
import {
  getStoredReceipts,
  storeReceipts,
  isOnline,
  addNetworkListener,
  removeNetworkListener,
} from "../utils/local-storage";
import { OfflineSync } from "../utils/offline-sync";

const ReceiptsScreen = ({ navigation }) => {
  const { user, userData } = useContext(AuthContext);
  const { theme } = useTheme();

  const [receipts, setReceipts] = useState([]);
  const [filteredReceipts, setFilteredReceipts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [networkStatus, setNetworkStatus] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState(null);

  // Helper function to deduplicate receipts
  const deduplicateReceipts = (receiptsArray) => {
    const seen = new Set();
    return receiptsArray.filter((receipt) => {
      // Use serial number OR firebase id as unique key
      const identifier = receipt.serial || receipt.id;
      if (!identifier) return true; // keep if nothing to compare

      if (seen.has(identifier)) {
        console.log("[v0] Removing duplicate receipt:", identifier);
        return false;
      }
      seen.add(identifier);
      return true;
    });
  };

  const loadReceipts = useCallback(async () => {
    if (!user) return;

    try {
      setLoading(true);
      const online = await isOnline();
      setNetworkStatus(online);

      if (online) {
        console.log("[v0] Loading receipts from Firebase (online)");

        const receiptsQuery = query(
          collection(firestoreDb, "POS-receipts"),
          where("userId", "==", user.uid)
        );

        const querySnapshot = await getDocs(receiptsQuery);
        const receiptsData = [];

        querySnapshot.forEach((doc) => {
          receiptsData.push({
            id: doc.id,
            ...doc.data(),
          });
        });

        // Deduplicate before sorting
        const uniqueReceipts = deduplicateReceipts(receiptsData);

        uniqueReceipts.sort((a, b) => {
          const dateA = a.createdAt?.toDate
            ? a.createdAt.toDate()
            : new Date(a.createdAt);
          const dateB = b.createdAt?.toDate
            ? b.createdAt.toDate()
            : new Date(b.createdAt);
          return dateB - dateA;
        });

        // Use the new merge function which handles deduplication properly
        const mergedReceipts = await storeReceipts(uniqueReceipts);
        console.log(
          "[v0] Merged and saved",
          mergedReceipts.length,
          "unique receipts to local storage"
        );

        setReceipts(mergedReceipts);
        setFilteredReceipts(mergedReceipts);
      } else {
        console.log("[v0] Loading receipts from local storage (offline)");
        const localReceipts = await getStoredReceipts();

        // Deduplicate local receipts too
        const uniqueLocalReceipts = deduplicateReceipts(localReceipts);

        console.log(
          "[v0] Found",
          uniqueLocalReceipts.length,
          "unique receipts in local storage"
        );

        setReceipts(uniqueLocalReceipts);
        setFilteredReceipts(uniqueLocalReceipts);
      }
    } catch (error) {
      console.error("Error loading receipts:", error);

      console.log("[v0] Error occurred, trying local storage fallback");
      try {
        const localReceipts = await getStoredReceipts();
        const uniqueLocalReceipts = deduplicateReceipts(localReceipts);

        console.log(
          "[v0] Fallback: Found",
          uniqueLocalReceipts.length,
          "unique receipts in local storage"
        );
        setReceipts(uniqueLocalReceipts);
        setFilteredReceipts(uniqueLocalReceipts);
      } catch (localError) {
        console.error("Local storage fallback failed:", localError);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  const performSync = async () => {
    if (!networkStatus || syncing) return;

    try {
      setSyncing(true);
      console.log("[v0] Starting sync process...");

      const uploadResult = await OfflineSync.uploadPendingReceipts();

      if (uploadResult.success && uploadResult.syncedCount > 0) {
        setSyncStatus(`Synced ${uploadResult.syncedCount} receipts to server`);
        console.log(
          `[v0] Successfully synced ${uploadResult.syncedCount} receipts`
        );
      }

      // Reload receipts after sync to get the latest data
      await loadReceipts();

      if (uploadResult.errors && uploadResult.errors.length > 0) {
        console.warn("[v0] Some receipts failed to sync:", uploadResult.errors);
        setSyncStatus(
          `Synced ${uploadResult.syncedCount} receipts, ${uploadResult.errors.length} failed`
        );
      } else if (uploadResult.syncedCount === 0) {
        setSyncStatus("All receipts are up to date");
      }
    } catch (error) {
      console.error("[v0] Sync failed:", error);
      setSyncStatus("Sync failed - will retry later");
    } finally {
      setSyncing(false);
      setTimeout(() => setSyncStatus(null), 3000);
    }
  };

  useEffect(() => {
    const handleNetworkChange = async (status) => {
      console.log("[v0] Network status changed:", status);
      setNetworkStatus(status);

      if (status) {
        console.log("[v0] Back online, starting sync process");
        await performSync();
      }
    };

    const networkListener = addNetworkListener(handleNetworkChange);

    // Load receipts only once when component mounts or user changes
    loadReceipts();

    return () => {
      removeNetworkListener(handleNetworkChange);
    };
  }, [user?.uid, loadReceipts]); // Only depend on user.uid, not the entire user object

  useEffect(() => {
    if (searchQuery.trim() === "") {
      setFilteredReceipts(receipts);
    } else {
      const filtered = receipts.filter(
        (receipt) =>
          receipt.serial?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          receipt.customerName
            ?.toLowerCase()
            .includes(searchQuery.toLowerCase())
      );
      setFilteredReceipts(filtered);
    }
  }, [searchQuery, receipts]);

  const onRefresh = async () => {
    setRefreshing(true);
    if (networkStatus) {
      await performSync();
    } else {
      await loadReceipts();
    }
    setRefreshing(false);
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return "N/A";

    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return (
      date.toLocaleDateString() +
      " " +
      date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    );
  };

  const renderReceiptItem = ({ item }) => (
    <TouchableOpacity
      onPress={() => navigation.navigate("ReceiptDetails", { receipt: item })}
    >
      <Card
        style={[styles.receiptCard, { backgroundColor: theme.colors.card }]}
      >
        <View style={styles.receiptHeader}>
          <View style={styles.receiptInfo}>
            <Text style={[styles.receiptSerial, { color: theme.colors.text }]}>
              {item.serial || "No Serial"}
            </Text>
            <Text style={[styles.receiptDate, { color: theme.colors.gray }]}>
              {formatDate(item.createdAt)}
            </Text>
          </View>
          <View style={styles.receiptAmount}>
            <Text style={[styles.amountText, { color: theme.colors.primary }]}>
              D {item.amount || 0}
            </Text>
          </View>
        </View>

        <View style={styles.receiptFooter}>
          <View style={styles.statusContainer}>
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: theme.colors.primary + "30" },
              ]}
            >
              <Text
                style={[styles.statusText, { color: theme.colors.primary }]}
              >
                Printed
              </Text>
            </View>
            {item.isOffline && !item.synced && (
              <View
                style={[
                  styles.statusBadge,
                  { backgroundColor: "#FF9800" + "30", marginLeft: 8 },
                ]}
              >
                <Text style={[styles.statusText, { color: "#FF9800" }]}>
                  Pending Sync
                </Text>
              </View>
            )}
          </View>

          <TouchableOpacity
            style={styles.viewButton}
            onPress={() =>
              navigation.navigate("ReceiptDetails", { receipt: item })
            }
          >
            <Ionicons name="eye" size={16} color={theme.colors.primary} />
            <Text
              style={[styles.viewButtonText, { color: theme.colors.primary }]}
            >
              View
            </Text>
          </TouchableOpacity>
        </View>
      </Card>
    </TouchableOpacity>
  );

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <Ionicons name="receipt-outline" size={64} color={theme.colors.gray} />
      <Text style={[styles.emptyStateTitle, { color: theme.colors.text }]}>
        No Receipts Found
      </Text>
      <Text style={[styles.emptyStateText, { color: theme.colors.gray }]}>
        {networkStatus
          ? "You haven't created any receipts yet"
          : "No receipts available offline. Create receipts while offline or connect to internet to sync."}
      </Text>
      <Button
        onPress={() => navigation.navigate("NewReceipt")}
        style={styles.createButton}
      >
        <Text style={{ color: "white", fontWeight: "600" }}>
          Create Your First Receipt
        </Text>
      </Button>
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: theme.colors.background }]}
      >
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={[styles.loadingText, { color: theme.colors.text }]}>
            {networkStatus
              ? "Loading receipts..."
              : "Loading offline receipts..."}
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
        <View style={styles.headerLeft}>
          <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
            My Receipts ({filteredReceipts.length})
          </Text>
          <View style={styles.statusRow}>
            <View
              style={[
                styles.networkStatus,
                { backgroundColor: networkStatus ? "#4CAF50" : "#FF9800" },
              ]}
            >
              <Ionicons
                name={networkStatus ? "wifi" : "wifi-off"}
                size={12}
                color="white"
              />
              <Text style={styles.networkStatusText}>
                {networkStatus ? "Online" : "Offline"}
              </Text>
            </View>
            {syncing && (
              <View
                style={[
                  styles.networkStatus,
                  { backgroundColor: "#2196F3", marginLeft: 8 },
                ]}
              >
                <ActivityIndicator size={10} color="white" />
                <Text style={styles.networkStatusText}>Syncing...</Text>
              </View>
            )}
          </View>
          {syncStatus && (
            <Text style={[styles.syncStatusText, { color: theme.colors.gray }]}>
              {syncStatus}
            </Text>
          )}
        </View>
        <View style={styles.headerButtons}>
          {networkStatus && !syncing && (
            <TouchableOpacity
              style={[
                styles.syncButton,
                { backgroundColor: theme.colors.secondary },
              ]}
              onPress={performSync}
            >
              <Ionicons name="sync" size={20} color="white" />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[
              styles.addButton,
              { backgroundColor: theme.colors.primary },
            ]}
            onPress={() => navigation.navigate("NewReceipt")}
          >
            <Ionicons name="add" size={24} color="white" />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.searchContainer}>
        <SearchBar
          placeholder="Search receipts..."
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      <FlatList
        data={filteredReceipts}
        renderItem={renderReceiptItem}
        keyExtractor={(item) => `${item.id}_${item.serial || ""}`}
        contentContainerStyle={styles.listContainer}
        refreshing={refreshing}
        onRefresh={onRefresh}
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
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "bold",
  },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  searchContainer: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  listContainer: {
    padding: 16,
  },
  receiptCard: {
    marginBottom: 12,
    padding: 16,
  },
  receiptHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  receiptInfo: {
    flex: 1,
  },
  receiptSerial: {
    fontSize: 16,
    fontWeight: "bold",
    marginBottom: 4,
  },
  receiptDate: {
    fontSize: 12,
  },
  receiptAmount: {
    alignItems: "flex-end",
  },
  amountText: {
    fontSize: 18,
    fontWeight: "bold",
  },
  customerName: {
    fontSize: 14,
    marginBottom: 12,
  },
  receiptFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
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
  viewButton: {
    flexDirection: "row",
    alignItems: "center",
  },
  viewButtonText: {
    fontSize: 14,
    marginLeft: 4,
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
    marginBottom: 24,
  },
  createButton: {
    marginTop: 16,
  },
  headerLeft: {
    flex: 1,
  },
  networkStatus: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: "flex-start",
  },
  networkStatusText: {
    color: "white",
    fontSize: 10,
    fontWeight: "500",
    marginLeft: 4,
  },
  headerButtons: {
    flexDirection: "row",
    alignItems: "center",
  },
  syncButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 8,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
  },
  statusContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  syncStatusText: {
    fontSize: 11,
    marginTop: 2,
  },
});

export default ReceiptsScreen;
