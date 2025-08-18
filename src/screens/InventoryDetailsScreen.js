"use client";

import { View, Text, StyleSheet, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "../contexts/ThemeContext";
import { Card } from "../components/ui/Card";
import { Ionicons } from "@expo/vector-icons";

const InventoryDetailsScreen = ({ route }) => {
  const { item } = route.params;
  const { theme } = useTheme();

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
    return { status: "In Stock", color: theme.colors.success };
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return "N/A";

    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleDateString() + " " + date.toLocaleTimeString();
  };

  const stockStatus = getStockStatus(item.quantity || 0);

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Item Header */}
        <Card style={styles.section}>
          <View style={styles.header}>
            <View
              style={[
                styles.iconContainer,
                { backgroundColor: theme.colors.primary + "20" },
              ]}
            >
              <Ionicons
                name={getCategoryIcon(item.category)}
                size={32}
                color={theme.colors.primary}
              />
            </View>
            <Text style={[styles.itemName, { color: theme.colors.text }]}>
              {item.productName || "Unknown Item"}
            </Text>
            <Text style={[styles.itemCategory, { color: theme.colors.gray }]}>
              {item.category || "No Category"}
            </Text>
          </View>
        </Card>

        {/* Pricing Information */}
        <Card style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            Pricing Information
          </Text>

          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: theme.colors.gray }]}>
              Unit Price:
            </Text>
            <Text style={[styles.priceValue, { color: theme.colors.success }]}>
              D {item.price || 0}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: theme.colors.gray }]}>
              Total Value:
            </Text>
            <Text style={[styles.infoValue, { color: theme.colors.text }]}>
              D {((item.price || 0) * (item.quantity || 0)).toLocaleString()}
            </Text>
          </View>
        </Card>

        {/* Stock Information */}
        <Card style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            Stock Information
          </Text>

          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: theme.colors.gray }]}>
              Current Stock:
            </Text>
            <Text style={[styles.infoValue, { color: theme.colors.text }]}>
              {item.quantity || 0} units
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: theme.colors.gray }]}>
              Status:
            </Text>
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

        {/* Category Information */}
        <Card style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            Category Information
          </Text>

          <View style={styles.categoryInfo}>
            <View
              style={[
                styles.categoryIconContainer,
                { backgroundColor: theme.colors.primary + "10" },
              ]}
            >
              <Ionicons
                name={getCategoryIcon(item.category)}
                size={24}
                color={theme.colors.primary}
              />
            </View>
            <View style={styles.categoryDetails}>
              <Text style={[styles.categoryName, { color: theme.colors.text }]}>
                {item.category || "No Category"}
              </Text>
              <Text
                style={[
                  styles.categoryDescription,
                  { color: theme.colors.gray },
                ]}
              >
                This item belongs to the {item.category} category
              </Text>
            </View>
          </View>
        </Card>

        {/* Additional Information */}
        {/* <Card style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            Additional Information
          </Text>

          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: theme.colors.gray }]}>
              Created:
            </Text>
            <Text style={[styles.infoValue, { color: theme.colors.text }]}>
              {formatDate(item.createdAt)}
            </Text>
          </View>

          {item.updatedAt && (
            <View style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: theme.colors.gray }]}>
                Last Updated:
              </Text>
              <Text style={[styles.infoValue, { color: theme.colors.text }]}>
                {formatDate(item.updatedAt)}
              </Text>
            </View>
          )}

          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: theme.colors.gray }]}>
              Item ID:
            </Text>
            <Text
              style={[styles.infoValue, { color: theme.colors.text }]}
              numberOfLines={1}
            >
              {item.id}
            </Text>
          </View>
        </Card> */}

        {/* Stock Alerts */}
        {(item.quantity || 0) <= 10 && (
          <Card
            style={[
              styles.section,
              { backgroundColor: theme.colors.warning + "10" },
            ]}
          >
            <View style={styles.alertContainer}>
              <Ionicons
                name="warning"
                size={24}
                color={
                  item.quantity <= 0 ? theme.colors.error : theme.colors.warning
                }
              />
              <View style={styles.alertContent}>
                <Text style={[styles.alertTitle, { color: theme.colors.text }]}>
                  {item.quantity <= 0
                    ? "Out of Stock Alert"
                    : "Low Stock Alert"}
                </Text>
                <Text
                  style={[styles.alertMessage, { color: theme.colors.gray }]}
                >
                  {item.quantity <= 0
                    ? "This item is currently out of stock. Contact your admin to restock."
                    : "This item is running low. Consider restocking soon."}
                </Text>
              </View>
            </View>
          </Card>
        )}

        {/* Usage Guidelines */}
        {/* <Card style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            Usage Guidelines
          </Text>
          <Text style={[styles.guidelinesText, { color: theme.colors.gray }]}>
            • This item can be added to receipts when creating new transactions
          </Text>
          <Text style={[styles.guidelinesText, { color: theme.colors.gray }]}>
            • Stock levels are automatically tracked with each transaction
          </Text>
          <Text style={[styles.guidelinesText, { color: theme.colors.gray }]}>
            • Contact your administrator for stock updates or pricing changes
          </Text>
          <Text style={[styles.guidelinesText, { color: theme.colors.gray }]}>
            • Low stock alerts help maintain adequate inventory levels
          </Text>
        </Card> */}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
  },
  section: {
    marginBottom: 16,
    padding: 16,
  },
  header: {
    alignItems: "center",
    marginBottom: 16,
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  itemName: {
    fontSize: 24,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 8,
  },
  itemCategory: {
    fontSize: 16,
    textAlign: "center",
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 12,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  infoLabel: {
    fontSize: 14,
    flex: 1,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: "500",
    flex: 1,
    textAlign: "right",
  },
  priceValue: {
    fontSize: 20,
    fontWeight: "bold",
    flex: 1,
    textAlign: "right",
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  statusText: {
    fontSize: 12,
    fontWeight: "500",
  },
  categoryInfo: {
    flexDirection: "row",
    alignItems: "center",
  },
  categoryIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  categoryDetails: {
    flex: 1,
  },
  categoryName: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 4,
  },
  categoryDescription: {
    fontSize: 14,
  },
  alertContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  alertContent: {
    flex: 1,
    marginLeft: 12,
  },
  alertTitle: {
    fontSize: 16,
    fontWeight: "bold",
    marginBottom: 4,
  },
  alertMessage: {
    fontSize: 14,
    lineHeight: 20,
  },
  guidelinesText: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 8,
  },
});

export default InventoryDetailsScreen;
