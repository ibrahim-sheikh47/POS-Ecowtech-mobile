"use client";

import { useContext, useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AuthContext } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";
import { LocationContext } from "../contexts/LocationContext";
import {
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  Timestamp,
} from "firebase/firestore";
import { firestoreDb } from "../config/firebase";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";

const HomeScreen = ({ navigation }) => {
  const { user, userData } = useContext(AuthContext);
  const { theme } = useTheme();
  const { isTracking } = useContext(LocationContext);

  const [stats, setStats] = useState({
    todayReceipts: 0,
    todayRevenue: 0,
    weeklyReceipts: 0,
    weeklyRevenue: 0,
    monthlyReceipts: 0,
    monthlyRevenue: 0,
  });
  const [recentReceipts, setRecentReceipts] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [dailyTarget, setDailyTarget] = useState(20); // Default daily target
  const [assignedCategories, setAssignedCategories] = useState([]);

  useEffect(() => {
    if (userData && userData.assignedCategories) {
      setAssignedCategories(userData.assignedCategories);
    }
  }, [userData]);

  const loadStats = async () => {
    if (!user) return;

    try {
      // Get today's date at midnight
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // Get start of week (Sunday)
      const startOfWeek = new Date(today);
      startOfWeek.setDate(today.getDate() - today.getDay());

      // Get start of month
      const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);

      // Query for today's receipts by this user
      const todayReceiptsQuery = query(
        collection(firestoreDb, "POS-receipts"),
        where("userId", "==", user.uid),
        where("createdAt", ">=", Timestamp.fromDate(today)),
        orderBy("createdAt", "desc")
      );

      // Query for this week's receipts by this user
      const weeklyReceiptsQuery = query(
        collection(firestoreDb, "POS-receipts"),
        where("userId", "==", user.uid),
        where("createdAt", ">=", Timestamp.fromDate(startOfWeek)),
        orderBy("createdAt", "desc")
      );

      // Query for this month's receipts by this user
      const monthlyReceiptsQuery = query(
        collection(firestoreDb, "POS-receipts"),
        where("userId", "==", user.uid),
        where("createdAt", ">=", Timestamp.fromDate(startOfMonth)),
        orderBy("createdAt", "desc")
      );

      // Query for recent receipts by this user
      const recentReceiptsQuery = query(
        collection(firestoreDb, "POS-receipts"),
        where("userId", "==", user.uid),
        orderBy("createdAt", "desc"),
        limit(5)
      );

      const [todaySnapshot, weeklySnapshot, monthlySnapshot, recentSnapshot] =
        await Promise.all([
          getDocs(todayReceiptsQuery),
          getDocs(weeklyReceiptsQuery),
          getDocs(monthlyReceiptsQuery),
          getDocs(recentReceiptsQuery),
        ]);

      // Calculate today's stats
      let todayReceipts = 0;
      let todayRevenue = 0;
      todaySnapshot.forEach((doc) => {
        todayReceipts++;
        todayRevenue += doc.data().amount || 0;
      });

      // Calculate weekly stats
      let weeklyReceipts = 0;
      let weeklyRevenue = 0;
      weeklySnapshot.forEach((doc) => {
        weeklyReceipts++;
        weeklyRevenue += doc.data().amount || 0;
      });

      // Calculate monthly stats
      let monthlyReceipts = 0;
      let monthlyRevenue = 0;
      monthlySnapshot.forEach((doc) => {
        monthlyReceipts++;
        monthlyRevenue += doc.data().amount || 0;
      });

      // Get recent receipts
      const receipts = [];
      recentSnapshot.forEach((doc) => {
        receipts.push({
          id: doc.id,
          ...doc.data(),
        });
      });

      setStats({
        todayReceipts,
        todayRevenue,
        weeklyReceipts,
        weeklyRevenue,
        monthlyReceipts,
        monthlyRevenue,
      });

      setRecentReceipts(receipts);
    } catch (error) {
      console.error("Error loading stats:", error);
    }
  };

  useEffect(() => {
    loadStats();
  }, [user]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadStats();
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

  const getTargetProgress = () => {
    return Math.min((stats.todayReceipts / dailyTarget) * 100, 100);
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good Morning";
    if (hour < 17) return "Good Afternoon";
    return "Good Evening";
  };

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

  const renderAssignedCategories = () => {
    if (!assignedCategories || assignedCategories.length === 0) {
      return (
        <Card style={styles.categoriesCard}>
          <View style={styles.categoriesHeader}>
            <Ionicons
              name="lock-closed"
              size={20}
              color={theme.colors.warning}
            />
            <Text
              style={[styles.categoriesTitle, { color: theme.colors.text }]}
            >
              No Categories Assigned
            </Text>
          </View>
          <Text style={[styles.categoriesText, { color: theme.colors.gray }]}>
            Contact your admin to assign inventory categories.
          </Text>
        </Card>
      );
    }
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View>
          <Text style={[styles.greeting, { color: theme.colors.gray }]}>
            {getGreeting()}
          </Text>
          <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
            {userData?.firstName || "User"}
          </Text>
        </View>
        {/* Status indicator only - no toggle */}
        <View style={styles.statusContainer}>
          <View
            style={[
              styles.statusDot,
              {
                backgroundColor: isTracking
                  ? theme.colors.success
                  : theme.colors.gray,
              },
            ]}
          />
          <Text style={[styles.statusText, { color: theme.colors.gray }]}>
            {isTracking ? "Active" : "Inactive"}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Daily Target Progress */}
        <Card style={styles.targetCard}>
          <View style={styles.targetHeader}>
            <Text style={[styles.targetTitle, { color: theme.colors.text }]}>
              Today's Target Progress
            </Text>
            <Text style={[styles.targetCount, { color: theme.colors.primary }]}>
              {stats.todayReceipts}/{dailyTarget}
            </Text>
          </View>

          <View
            style={[
              styles.progressBar,
              { backgroundColor: theme.colors.lightGray },
            ]}
          >
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: theme.colors.primary,
                  width: `${getTargetProgress()}%`,
                },
              ]}
            />
          </View>

          <Text style={[styles.progressText, { color: theme.colors.gray }]}>
            {getTargetProgress().toFixed(0)}% Complete •{" "}
            {Math.max(0, dailyTarget - stats.todayReceipts)} receipts to go
          </Text>
        </Card>

        {/* Assigned Categories */}
        {renderAssignedCategories()}

        {/* Quick Actions */}
        <Card style={styles.actionsCard}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            Quick Actions
          </Text>
          <View style={styles.actionsContainer}>
            <Button
              onPress={() =>
                navigation.navigate("ReceiptStack", { screen: "NewReceipt" })
              }
              style={styles.primaryAction}
              variant="primary"
            >
              <>
                <Ionicons
                  name="add-circle"
                  size={20}
                  color="white"
                  style={styles.actionIcon}
                />
                <Text style={{ color: "white", fontWeight: "600" }}>
                  New Receipt
                </Text>
              </>
            </Button>

            <Button
              onPress={() => navigation.navigate("InventoryStack")}
              style={styles.secondaryAction}
              variant="outline"
            >
              <>
                <Ionicons
                  name="cube"
                  size={16}
                  color={theme.colors.primary}
                  style={styles.actionIcon}
                />
                <Text
                  style={{ color: theme.colors.primary, fontWeight: "600" }}
                >
                  View Items
                </Text>
              </>
            </Button>
          </View>
        </Card>

        {/* Performance Stats */}
        <Card
          style={[
            styles.statsContainer,
            { backgroundColor: theme.colors.card, padding: 16 },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            Receipts Created
          </Text>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <Card
              style={[styles.statsCard, { backgroundColor: theme.colors.card }]}
            >
              <Text style={[styles.statsValue, { color: theme.colors.text }]}>
                {stats.todayReceipts}{" "}
              </Text>

              <Text
                style={[styles.statsLabel, { color: theme.colors.primary }]}
              >
                Today
              </Text>
              <Text style={[styles.statsRevenue, { color: theme.colors.text }]}>
                D {stats.todayRevenue.toLocaleString()}
              </Text>
            </Card>

            <Card
              style={[styles.statsCard, { backgroundColor: theme.colors.card }]}
            >
              <Text style={[styles.statsValue, { color: theme.colors.text }]}>
                {stats.weeklyReceipts}
              </Text>
              <Text
                style={[styles.statsLabel, { color: theme.colors.primary }]}
              >
                This Week
              </Text>
              <Text style={[styles.statsRevenue, { color: theme.colors.text }]}>
                D {stats.weeklyRevenue.toLocaleString()}
              </Text>
            </Card>

            <Card
              style={[styles.statsCard, { backgroundColor: theme.colors.card }]}
            >
              <Text style={[styles.statsValue, { color: theme.colors.text }]}>
                {stats.monthlyReceipts}
              </Text>

              <Text
                style={[styles.statsLabel, { color: theme.colors.primary }]}
              >
                This Month
              </Text>
              <Text style={[styles.statsRevenue, { color: theme.colors.text }]}>
                D {stats.monthlyRevenue.toLocaleString()}
              </Text>
            </Card>
          </View>
        </Card>

        {/* Recent Activity */}
        <Card style={styles.receiptsCard}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              Recent Receipts
            </Text>
            <TouchableOpacity
              onPress={() => navigation.navigate("ReceiptStack")}
            >
              <Text
                style={[styles.seeAllText, { color: theme.colors.primary }]}
              >
                View All
              </Text>
            </TouchableOpacity>
          </View>

          {recentReceipts.length > 0 ? (
            recentReceipts.map((receipt) => (
              <TouchableOpacity
                key={receipt.id}
                style={[
                  styles.receiptItem,
                  { borderBottomColor: theme.colors.border },
                ]}
                onPress={() =>
                  navigation.navigate("ReceiptStack", {
                    screen: "ReceiptDetails",
                    params: { receipt },
                  })
                }
              >
                <View style={styles.receiptInfo}>
                  <Text
                    style={[styles.receiptSerial, { color: theme.colors.text }]}
                  >
                    {receipt.serial || "No Serial"}
                  </Text>
                  <Text
                    style={[styles.receiptDate, { color: theme.colors.gray }]}
                  >
                    {formatDate(receipt.createdAt)}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.receiptAmount,
                    { color: theme.colors.primary },
                  ]}
                >
                  D {receipt.amount || 0}
                </Text>
              </TouchableOpacity>
            ))
          ) : (
            <View style={styles.emptyState}>
              <Ionicons
                name="receipt-outline"
                size={48}
                color={theme.colors.gray}
              />
              <Text
                style={[styles.emptyStateText, { color: theme.colors.gray }]}
              >
                No recent receipts
              </Text>
              <Text
                style={[styles.emptyStateSubtext, { color: theme.colors.gray }]}
              >
                Start creating receipts to see them here
              </Text>
            </View>
          )}
        </Card>
      </ScrollView>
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
    paddingVertical: 8,
  },
  greeting: {
    fontSize: 14,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "bold",
  },
  statusContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  statusText: {
    fontSize: 12,
    fontWeight: "500",
  },
  scrollContent: {
    padding: 16,
  },
  targetCard: {
    marginBottom: 16,
    padding: 16,
  },
  targetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  targetTitle: {
    fontSize: 16,
    fontWeight: "600",
  },
  targetCount: {
    fontSize: 18,
    fontWeight: "bold",
  },
  progressBar: {
    height: 8,
    borderRadius: 4,
    marginBottom: 8,
  },
  progressFill: {
    height: "100%",
    borderRadius: 4,
  },
  progressText: {
    fontSize: 12,
    textAlign: "center",
  },
  categoriesCard: {
    marginBottom: 16,
    padding: 16,
  },
  categoriesHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  categoriesTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginLeft: 8,
  },
  categoriesText: {
    fontSize: 14,
  },
  categoriesList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  categoryBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  categoryIcon: {
    marginRight: 4,
  },
  categoryText: {
    fontSize: 12,
    fontWeight: "500",
  },
  actionsCard: {
    marginBottom: 16,
    padding: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 12,
  },
  actionsContainer: {
    flexDirection: "row",
    gap: 12,
  },
  primaryAction: {
    flex: 1,
    alignItems: "center",
  },
  secondaryAction: {
    flex: 1,
  },
  actionIcon: {
    marginRight: 6,
  },
  statsContainer: {
    marginBottom: 16,
    gap: 8,
    padding: 10,
  },
  statsCard: {
    flex: 1,
    padding: 12,
    alignItems: "center",
  },
  statsIconContainer: {
    marginBottom: 8,
  },
  statsValue: {
    fontSize: 20,
    fontWeight: "bold",
  },
  statsLabel: {
    fontSize: 12,
    marginVertical: 3,
  },
  statsRevenue: {
    fontSize: 12,
    fontWeight: "600",
  },
  receiptsCard: {
    padding: 16,
    paddingBottom: 2,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  seeAllText: {
    fontSize: 14,
    fontWeight: "500",
  },
  receiptItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  receiptInfo: {
    flex: 1,
  },
  receiptSerial: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 2,
  },
  receiptCustomer: {
    fontSize: 12,
    marginBottom: 2,
  },
  receiptDate: {
    fontSize: 11,
  },
  receiptAmount: {
    fontSize: 16,
    fontWeight: "bold",
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 32,
  },
  emptyStateText: {
    marginTop: 12,
    fontSize: 16,
    fontWeight: "500",
  },
  emptyStateSubtext: {
    marginTop: 4,
    fontSize: 14,
  },
});

export default HomeScreen;
