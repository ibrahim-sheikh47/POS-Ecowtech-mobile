"use client";

import { useState, useContext } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Share,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PrinterContext } from "../contexts/PrinterContext";
import { useTheme } from "../contexts/ThemeContext";
import { useToast } from "../contexts/ToastContext";
import { Card } from "../components/ui/Card";
import { Ionicons } from "@expo/vector-icons";

const ReceiptDetailsScreen = ({ route, navigation }) => {
  const { receipt, isPreview = false } = route.params;
  const { printReceipt, shareReceipt } = useContext(PrinterContext);
  const { theme } = useTheme();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(false);

  const formatDate = (timestamp) => {
    if (!timestamp) return "N/A";

    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleDateString() + " " + date.toLocaleTimeString();
  };

  const handlePrint = async () => {
    setLoading(true);

    try {
      const result = await printReceipt(receipt);

      if (result.success) {
        showToast({
          message: "Receipt printed successfully!",
          type: "success",
        });
      } else {
        showToast({
          message: "Failed to print receipt",
          type: "error",
        });
      }
    } catch (error) {
      console.error("Error printing receipt:", error);
      showToast({
        message: "Error printing receipt",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleShare = async () => {
    try {
      const result = await shareReceipt(receipt);

      if (!result.success) {
        showToast({
          message: "Failed to share receipt",
          type: "error",
        });
      }
    } catch (error) {
      console.error("Error sharing receipt:", error);
      showToast({
        message: "Error sharing receipt",
        type: "error",
      });
    }
  };

  const handleShareText = async () => {
    try {
      const receiptText = `
ECOWTECH WASTE MANAGEMENT
Receipt: ${receipt.serial || "N/A"}
Date: ${formatDate(receipt.createdAt)}
Staff: ${receipt.userName || "N/A"}

${
  receipt.items && receipt.items.length > 0
    ? "ITEMS:\n" +
      receipt.items
        .map(
          (item) =>
            `${item.productName} x${item.quantity} - D${(
              item.price * item.quantity
            ).toFixed(2)}`
        )
        .join("\n") +
      "\n"
    : ""
}
${receipt.description ? `Service: ${receipt.description}\n` : ""}
TOTAL: D${receipt.amount || "0.00"}

Location: ${receipt.location || "N/A"}

Thank you for choosing EcowTech!
Keep your city clean.
      `;

      await Share.share({
        message: receiptText,
        title: "Receipt Details",
      });
    } catch (error) {
      console.error("Error sharing text:", error);
    }
  };

  const calculateItemsTotal = () => {
    if (!receipt.items || receipt.items.length === 0) return 0;
    return receipt.items.reduce(
      (total, item) => total + item.price * item.quantity,
      0
    );
  };

  const getAdditionalAmount = () => {
    const itemsTotal = calculateItemsTotal();
    const totalAmount = receipt.amount || 0;
    return totalAmount - itemsTotal;
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Preview Banner */}
        {isPreview && (
          <View
            style={[
              styles.previewBanner,
              { backgroundColor: theme.colors.warning },
            ]}
          >
            <Ionicons name="eye" size={20} color="white" />
            <Text style={styles.previewText}>PREVIEW MODE</Text>
          </View>
        )}

        {/* Receipt Header */}
        <Card style={styles.section}>
          <View style={styles.header}>
            <Text style={[styles.companyName, { color: theme.colors.text }]}>
              ECOWTECH WASTE MANAGEMENT
            </Text>
            <Text style={[styles.receiptTitle, { color: theme.colors.gray }]}>
              RECEIPT
            </Text>
          </View>
        </Card>

        {/* Receipt Info */}
        <Card style={styles.section}>
          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: theme.colors.gray }]}>
              Receipt #:
            </Text>
            <Text style={[styles.infoValue, { color: theme.colors.text }]}>
              {receipt.serial || "N/A"}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: theme.colors.gray }]}>
              Date:
            </Text>
            <Text style={[styles.infoValue, { color: theme.colors.text }]}>
              {formatDate(receipt.createdAt)}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: theme.colors.gray }]}>
              Staff:
            </Text>
            <Text style={[styles.infoValue, { color: theme.colors.text }]}>
              {receipt.userName || "N/A"}
            </Text>
          </View>

          {receipt.customerPhone && (
            <View style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: theme.colors.gray }]}>
                Phone:
              </Text>
              <Text style={[styles.infoValue, { color: theme.colors.text }]}>
                {receipt.customerPhone}
              </Text>
            </View>
          )}
        </Card>

        {/* Items */}
        <Card style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            ITEMS & SERVICES
          </Text>

          {receipt.items && receipt.items.length > 0 ? (
            receipt.items.map((item, index) => (
              <View key={index} style={[styles.itemRow]}>
                <View style={styles.itemInfo}>
                  <Text style={[styles.itemName, { color: theme.colors.text }]}>
                    {item.productName}
                  </Text>
                  <Text
                    style={[styles.itemDetails, { color: theme.colors.gray }]}
                  >
                    D{item.price} x {item.quantity}
                  </Text>
                </View>
                <Text style={[styles.itemTotal, { color: theme.colors.text }]}>
                  D{(item.price * item.quantity).toFixed(2)}
                </Text>
              </View>
            ))
          ) : (
            <View style={styles.itemRow}>
              <View style={styles.itemInfo}>
                <Text style={[styles.itemName, { color: theme.colors.text }]}>
                  {receipt.description || "Waste Collection Service"}
                </Text>
              </View>
              <Text style={[styles.itemTotal, { color: theme.colors.text }]}>
                D{receipt.amount || "0.00"}
              </Text>
            </View>
          )}

          {/* Additional Amount */}
          {receipt.items &&
            receipt.items.length > 0 &&
            getAdditionalAmount() > 0 && (
              <View
                style={[
                  styles.itemRow,
                  { borderBottomColor: theme.colors.border },
                ]}
              >
                <View style={styles.itemInfo}>
                  <Text style={[styles.itemName, { color: theme.colors.text }]}>
                    {receipt.description || "Additional Service"}
                  </Text>
                </View>
                <Text style={[styles.itemTotal, { color: theme.colors.text }]}>
                  D{getAdditionalAmount().toFixed(2)}
                </Text>
              </View>
            )}

          {/* Total */}
          <View
            style={[styles.totalRow, { borderTopColor: theme.colors.border }]}
          >
            <Text style={[styles.totalLabel, { color: theme.colors.text }]}>
              TOTAL
            </Text>
            <Text style={[styles.totalAmount, { color: theme.colors.success }]}>
              D{receipt.amount || "0.00"}
            </Text>
          </View>
        </Card>

        {/* Footer */}
        <Card style={styles.section}>
          <Text style={[styles.footerText, { color: theme.colors.gray }]}>
            Thank you for choosing EcowTech!
          </Text>
          <Text style={[styles.footerText, { color: theme.colors.gray }]}>
            Keep your city clean.
          </Text>
          <Text style={[styles.footerText, { color: theme.colors.gray }]}>
            Visit us at www.ecowtech.com
          </Text>
        </Card>
      </ScrollView>

      {/* Action Buttons */}
      <View
        style={[
          styles.actionButtons,
          { backgroundColor: theme.colors.background },
        ]}
      >
        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: theme.colors.info }]}
          onPress={handleShareText}
        >
          <Ionicons name="share-social" size={20} color="white" />
          <Text style={styles.actionButtonText}>Share Text</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.actionButton,
            { backgroundColor: theme.colors.warning },
          ]}
          onPress={handleShare}
        >
          <Ionicons name="document" size={20} color="white" />
          <Text style={styles.actionButtonText}>Share PDF</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.actionButton,
            { backgroundColor: theme.colors.primary },
          ]}
          onPress={handlePrint}
          disabled={loading}
        >
          <Ionicons name="print" size={20} color="white" />
          <Text style={styles.actionButtonText}>
            {loading ? "Printing..." : "Print"}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 100,
  },
  previewBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
    marginBottom: 16,
    borderRadius: 8,
  },
  previewText: {
    color: "white",
    fontWeight: "bold",
    marginLeft: 8,
  },
  section: {
    marginBottom: 16,
    padding: 16,
  },
  header: {
    alignItems: "center",
    marginBottom: 16,
  },
  companyName: {
    fontSize: 20,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 4,
  },
  receiptTitle: {
    fontSize: 16,
    textAlign: "center",
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  infoLabel: {
    fontSize: 14,
    flex: 1,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: "500",
    flex: 2,
    textAlign: "right",
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "bold",
    marginBottom: 12,
    textAlign: "center",
  },
  itemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingVertical: 8,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 14,
    fontWeight: "500",
    marginBottom: 2,
  },
  itemDetails: {
    fontSize: 12,
  },
  itemTotal: {
    fontSize: 14,
    fontWeight: "500",
    marginLeft: 16,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 12,
    marginTop: 8,
    borderTopWidth: 2,
  },
  totalLabel: {
    fontSize: 18,
    fontWeight: "bold",
  },
  totalAmount: {
    fontSize: 20,
    fontWeight: "bold",
  },
  footerText: {
    fontSize: 12,
    textAlign: "center",
    marginBottom: 4,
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
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    marginHorizontal: 4,
    borderRadius: 8,
  },
  actionButtonText: {
    color: "white",
    fontWeight: "600",
    marginLeft: 6,
    fontSize: 12,
  },
});

export default ReceiptDetailsScreen;
