"use client";

import { useState, useContext, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PrinterContext } from "../contexts/PrinterContext";
import { useTheme } from "../contexts/ThemeContext";
import { useToast } from "../contexts/ToastContext";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Ionicons } from "@expo/vector-icons";

const PrinterSetupScreen = () => {
  const {
    selectedPrinter,
    printers,
    isBluetoothEnabled,
    isScanning,
    scanForPrinters,
    connectToPrinter,
    printReceipt,
  } = useContext(PrinterContext);
  const { theme } = useTheme();
  const { showToast } = useToast();

  const [connecting, setConnecting] = useState(false);
  const [testPrinting, setTestPrinting] = useState(false);

  useEffect(() => {
    // Auto-scan when screen loads if Bluetooth is enabled
    if (isBluetoothEnabled && printers.length === 0) {
      handleScanPrinters();
    }
  }, [isBluetoothEnabled]);

  const handleScanPrinters = async () => {
    const result = await scanForPrinters();

    if (result.success) {
      showToast({
        message: `Found ${result.printers.length} printer(s)`,
        type: "success",
      });
    } else {
      showToast({
        message: result.error || "Failed to scan for printers",
        type: "error",
      });
    }
  };

  const handleConnectPrinter = async (printer) => {
    setConnecting(true);

    try {
      const result = await connectToPrinter(printer);

      if (result.success) {
        showToast({
          message: `Connected to ${printer.name}`,
          type: "success",
        });
      } else {
        showToast({
          message: result.error || "Failed to connect to printer",
          type: "error",
        });
      }
    } catch (error) {
      console.error("Error connecting to printer:", error);
      showToast({
        message: "Error connecting to printer",
        type: "error",
      });
    } finally {
      setConnecting(false);
    }
  };

  const handleTestPrint = async () => {
    if (!selectedPrinter) {
      showToast({
        message: "Please connect a printer first",
        type: "error",
      });
      return;
    }

    setTestPrinting(true);

    try {
      const testReceipt = {
        serial: "#TEST-" + Date.now(),
        userName: "Test User",
        customerName: "Test Customer",
        amount: 100,
        items: [
          {
            productName: "Test Item",
            quantity: 1,
            price: 100,
          },
        ],
        location: "Test Location",
        createdAt: new Date(),
      };

      const result = await printReceipt(testReceipt);

      if (result.success) {
        showToast({
          message: "Test receipt printed successfully!",
          type: "success",
        });
      } else {
        showToast({
          message: "Failed to print test receipt",
          type: "error",
        });
      }
    } catch (error) {
      console.error("Error printing test receipt:", error);
      showToast({
        message: "Error printing test receipt",
        type: "error",
      });
    } finally {
      setTestPrinting(false);
    }
  };

  const showPrinterInfo = () => {
    if (!selectedPrinter) return;

    Alert.alert(
      "Printer Information",
      `Name: ${selectedPrinter.name}\nAddress: ${selectedPrinter.address}\nStatus: Connected`,
      [{ text: "OK" }]
    );
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Bluetooth Status */}
        <Card style={styles.section}>
          <View style={styles.statusHeader}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              Bluetooth Status
            </Text>
            <View
              style={[
                styles.statusIndicator,
                {
                  backgroundColor: isBluetoothEnabled
                    ? theme.colors.success
                    : theme.colors.error,
                },
              ]}
            >
              <Ionicons
                name={isBluetoothEnabled ? "bluetooth" : "bluetooth-outline"}
                size={16}
                color="white"
              />
            </View>
          </View>

          <Text style={[styles.statusText, { color: theme.colors.gray }]}>
            {isBluetoothEnabled
              ? "Bluetooth is enabled and ready"
              : "Bluetooth is disabled"}
          </Text>

          {!isBluetoothEnabled && (
            <Text style={[styles.helpText, { color: theme.colors.warning }]}>
              Please enable Bluetooth in your device settings to scan for
              printers.
            </Text>
          )}
        </Card>

        {/* Current Printer */}
        {selectedPrinter && (
          <Card style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              Connected Printer
            </Text>

            <TouchableOpacity
              style={styles.printerItem}
              onPress={showPrinterInfo}
            >
              <View style={styles.printerInfo}>
                <View
                  style={[
                    styles.printerIcon,
                    { backgroundColor: theme.colors.success + "20" },
                  ]}
                >
                  <Ionicons
                    name="print"
                    size={24}
                    color={theme.colors.success}
                  />
                </View>
                <View style={styles.printerDetails}>
                  <Text
                    style={[styles.printerName, { color: theme.colors.text }]}
                  >
                    {selectedPrinter.name}
                  </Text>
                  <Text
                    style={[
                      styles.printerAddress,
                      { color: theme.colors.gray },
                    ]}
                  >
                    {selectedPrinter.address}
                  </Text>
                </View>
              </View>
              <View
                style={[
                  styles.connectedBadge,
                  { backgroundColor: theme.colors.success },
                ]}
              >
                <Text style={styles.connectedText}>Connected</Text>
              </View>
            </TouchableOpacity>

            <Button
              onPress={handleTestPrint}
              loading={testPrinting}
              style={styles.testButton}
            >
              <Ionicons
                name="print"
                size={16}
                color="white"
                style={styles.buttonIcon}
              />
              Print Test Receipt
            </Button>
          </Card>
        )}

        {/* Available Printers */}
        <Card style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              Available Printers
            </Text>
            <Button
              onPress={handleScanPrinters}
              loading={isScanning}
              disabled={!isBluetoothEnabled}
              size="small"
              variant="outline"
            >
              {isScanning ? "Scanning..." : "Scan"}
            </Button>
          </View>

          {isScanning && (
            <View style={styles.scanningContainer}>
              <ActivityIndicator size="small" color={theme.colors.primary} />
              <Text style={[styles.scanningText, { color: theme.colors.gray }]}>
                Scanning for printers...
              </Text>
            </View>
          )}

          {printers.length > 0
            ? printers.map((printer) => (
                <TouchableOpacity
                  key={printer.id}
                  style={[
                    styles.printerItem,
                    {
                      borderColor:
                        selectedPrinter?.id === printer.id
                          ? theme.colors.primary
                          : theme.colors.border,
                      backgroundColor:
                        selectedPrinter?.id === printer.id
                          ? theme.colors.primary + "10"
                          : "transparent",
                    },
                  ]}
                  onPress={() => handleConnectPrinter(printer)}
                  disabled={connecting || selectedPrinter?.id === printer.id}
                >
                  <View style={styles.printerInfo}>
                    <View
                      style={[
                        styles.printerIcon,
                        {
                          backgroundColor:
                            selectedPrinter?.id === printer.id
                              ? theme.colors.primary + "20"
                              : theme.colors.gray + "20",
                        },
                      ]}
                    >
                      <Ionicons
                        name="print-outline"
                        size={24}
                        color={
                          selectedPrinter?.id === printer.id
                            ? theme.colors.primary
                            : theme.colors.gray
                        }
                      />
                    </View>
                    <View style={styles.printerDetails}>
                      <Text
                        style={[
                          styles.printerName,
                          { color: theme.colors.text },
                        ]}
                      >
                        {printer.name}
                      </Text>
                      <Text
                        style={[
                          styles.printerAddress,
                          { color: theme.colors.gray },
                        ]}
                      >
                        {printer.address}
                      </Text>
                    </View>
                  </View>

                  {connecting ? (
                    <ActivityIndicator
                      size="small"
                      color={theme.colors.primary}
                    />
                  ) : selectedPrinter?.id === printer.id ? (
                    <View
                      style={[
                        styles.connectedBadge,
                        { backgroundColor: theme.colors.success },
                      ]}
                    >
                      <Text style={styles.connectedText}>Connected</Text>
                    </View>
                  ) : (
                    <Ionicons
                      name="chevron-forward"
                      size={20}
                      color={theme.colors.gray}
                    />
                  )}
                </TouchableOpacity>
              ))
            : !isScanning && (
                <View style={styles.emptyState}>
                  <Ionicons
                    name="print-outline"
                    size={48}
                    color={theme.colors.gray}
                  />
                  <Text
                    style={[
                      styles.emptyStateText,
                      { color: theme.colors.gray },
                    ]}
                  >
                    {isBluetoothEnabled
                      ? "No printers found. Tap 'Scan' to search for printers."
                      : "Enable Bluetooth to scan for printers"}
                  </Text>
                </View>
              )}
        </Card>

        {/* Setup Instructions */}
        <Card style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            Setup Instructions
          </Text>

          <View style={styles.instructionsList}>
            <View style={styles.instructionItem}>
              <View
                style={[
                  styles.instructionNumber,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                <Text style={styles.instructionNumberText}>1</Text>
              </View>
              <Text
                style={[styles.instructionText, { color: theme.colors.text }]}
              >
                Make sure your thermal printer is turned on and in pairing mode
              </Text>
            </View>

            <View style={styles.instructionItem}>
              <View
                style={[
                  styles.instructionNumber,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                <Text style={styles.instructionNumberText}>2</Text>
              </View>
              <Text
                style={[styles.instructionText, { color: theme.colors.text }]}
              >
                Enable Bluetooth on your device if not already enabled
              </Text>
            </View>

            <View style={styles.instructionItem}>
              <View
                style={[
                  styles.instructionNumber,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                <Text style={styles.instructionNumberText}>3</Text>
              </View>
              <Text
                style={[styles.instructionText, { color: theme.colors.text }]}
              >
                Tap 'Scan' to search for available printers
              </Text>
            </View>

            <View style={styles.instructionItem}>
              <View
                style={[
                  styles.instructionNumber,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                <Text style={styles.instructionNumberText}>4</Text>
              </View>
              <Text
                style={[styles.instructionText, { color: theme.colors.text }]}
              >
                Select your printer from the list to connect
              </Text>
            </View>

            <View style={styles.instructionItem}>
              <View
                style={[
                  styles.instructionNumber,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                <Text style={styles.instructionNumberText}>5</Text>
              </View>
              <Text
                style={[styles.instructionText, { color: theme.colors.text }]}
              >
                Test the connection by printing a test receipt
              </Text>
            </View>
          </View>
        </Card>

        {/* Troubleshooting */}
        <Card style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            Troubleshooting
          </Text>

          <View style={styles.troubleshootingList}>
            <Text
              style={[styles.troubleshootingItem, { color: theme.colors.gray }]}
            >
              • If printer is not found, make sure it's in pairing mode
            </Text>
            <Text
              style={[styles.troubleshootingItem, { color: theme.colors.gray }]}
            >
              • Try turning Bluetooth off and on again
            </Text>
            <Text
              style={[styles.troubleshootingItem, { color: theme.colors.gray }]}
            >
              • Make sure the printer is within range (usually 10 meters)
            </Text>
            <Text
              style={[styles.troubleshootingItem, { color: theme.colors.gray }]}
            >
              • Check if the printer is already connected to another device
            </Text>
            <Text
              style={[styles.troubleshootingItem, { color: theme.colors.gray }]}
            >
              • Restart the app if connection issues persist
            </Text>
          </View>
        </Card>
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
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 12,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  statusHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  statusIndicator: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  statusText: {
    fontSize: 14,
    marginBottom: 8,
  },
  helpText: {
    fontSize: 12,
    fontStyle: "italic",
  },
  scanningContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
  },
  scanningText: {
    marginLeft: 8,
    fontSize: 14,
  },
  printerItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 8,
  },
  printerInfo: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  printerIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  printerDetails: {
    flex: 1,
  },
  printerName: {
    fontSize: 16,
    fontWeight: "500",
    marginBottom: 2,
  },
  printerAddress: {
    fontSize: 12,
  },
  connectedBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  connectedText: {
    color: "white",
    fontSize: 12,
    fontWeight: "500",
  },
  testButton: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  buttonIcon: {
    marginRight: 8,
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 32,
  },
  emptyStateText: {
    marginTop: 12,
    fontSize: 14,
    textAlign: "center",
  },
  instructionsList: {
    marginTop: 8,
  },
  instructionItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  instructionNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
    marginTop: 2,
  },
  instructionNumberText: {
    color: "white",
    fontSize: 12,
    fontWeight: "bold",
  },
  instructionText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  troubleshootingList: {
    marginTop: 8,
  },
  troubleshootingItem: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 8,
  },
});

export default PrinterSetupScreen;
