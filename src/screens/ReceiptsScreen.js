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
import { AuthContext } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";
import { collection, query, where, orderBy, getDocs } from "firebase/firestore";
import { firestoreDb } from "../config/firebase";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Ionicons } from "@expo/vector-icons";
import { SearchBar } from "../components/ui/SearchBar";

const ReceiptsScreen = ({ navigation }) => {
  const { user } = useContext(AuthContext);
  const { theme } = useTheme();

  const [receipts, setReceipts] = useState([]);
  const [filteredReceipts, setFilteredReceipts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const loadReceipts = async () => {
    if (!user) return;

    try {
      setLoading(true);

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

      setReceipts(receiptsData);
      setFilteredReceipts(receiptsData);
    } catch (error) {
      console.error("Error loading receipts:", error);

      // If the error is about missing index, try a simpler query
      if (
        error.code === "failed-precondition" &&
        error.message.includes("index")
      ) {
        console.log("Trying fallback query without orderBy...");
        try {
          const fallbackQuery = query(
            collection(firestoreDb, "POS-receipts"),
            where("userId", "==", user.uid)
          );

          const fallbackSnapshot = await getDocs(fallbackQuery);
          const receiptsData = [];

          fallbackSnapshot.forEach((doc) => {
            receiptsData.push({
              id: doc.id,
              ...doc.data(),
            });
          });

          // Sort in JavaScript instead
          receiptsData.sort((a, b) => {
            const dateA = a.createdAt?.toDate
              ? a.createdAt.toDate()
              : new Date(a.createdAt);
            const dateB = b.createdAt?.toDate
              ? b.createdAt.toDate()
              : new Date(b.createdAt);
            return dateB - dateA; // desc order
          });

          setReceipts(receiptsData);
          setFilteredReceipts(receiptsData);
        } catch (fallbackError) {
          console.error("Fallback query also failed:", fallbackError);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReceipts();
  }, [user]);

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
    await loadReceipts();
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

        {/* {item.customerName && (
          <Text style={[styles.customerName, { color: theme.colors.gray }]}>
            Customer: {item.customerName}
          </Text>
        )} */}

        <View style={styles.receiptFooter}>
          <View
            style={[
              styles.statusBadge,
              { backgroundColor: theme.colors.primary + "30" },
            ]}
          >
            <Text style={[styles.statusText, { color: theme.colors.primary }]}>
              Printed
            </Text>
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
        You haven't created any receipts yet
      </Text>
      <Button
        onPress={() => navigation.navigate("NewReceipt")}
        style={styles.createButton}
      >
        <Text style={{ color: "white", fontWeight: "600" }}>
          {" "}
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
            Loading receipts...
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
          My Receipts ({filteredReceipts.length})
        </Text>
        <TouchableOpacity
          style={[styles.addButton, { backgroundColor: theme.colors.primary }]}
          onPress={() => navigation.navigate("NewReceipt")}
        >
          <Ionicons name="add" size={24} color="white" />
        </TouchableOpacity>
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
        keyExtractor={(item) => item.id}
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
});

export default ReceiptsScreen;
