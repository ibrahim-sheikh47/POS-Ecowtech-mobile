"use client";

import { Linking, Platform } from "react-native";
import { useContext, useEffect, useState, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Alert,
  RefreshControl,
  AppState,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { PrinterContext } from "../contexts/PrinterContext";
import { useTheme } from "../contexts/ThemeContext";
import { useToast } from "../contexts/ToastContext";
import { Button } from "./ui/Button";

const BluetoothPrinterModal = ({ visible, onClose }) => {
  const {
    bluetoothDevices,
    selectedPrinter,
    isScanning,
    isConnecting,
    isCheckingBluetooth,
    bluetoothPermissionsGranted,
    isInitialized,
    scanForPrinters,
    connectToPrinter,
    disconnectPrinter,
    isBluetoothEnabled,
    refreshBluetoothState,
    forceRefreshBluetoothState,
  } = useContext(PrinterContext);

  const { theme } = useTheme();
  const { showToast } = useToast();
  const [refreshing, setRefreshing] = useState(false);
  const appStateRef = useRef(AppState.currentState);
  const modalInitializedRef = useRef(false);

  // Only initialize once when modal becomes visible
  useEffect(() => {
    if (visible && !modalInitializedRef.current) {
      console.log(
        "Modal opened for the first time - waiting for initialization"
      );
      modalInitializedRef.current = true;

      // Only do initial check if context is already initialized
      if (isInitialized) {
        const timer = setTimeout(async () => {
          console.log("Initial Bluetooth check on modal open");
          await refreshBluetoothState();
        }, 500);

        return () => clearTimeout(timer);
      }
    } else if (!visible) {
      // Reset when modal is closed
      modalInitializedRef.current = false;
    }
  }, [visible, isInitialized, refreshBluetoothState]);

  // Enhanced focus listener with app state tracking (only if modal is visible)
  useEffect(() => {
    if (!visible || !isInitialized) return;

    const handleAppStateChange = async (nextAppState) => {
      console.log(
        "App state change in modal:",
        appStateRef.current,
        "->",
        nextAppState
      );

      if (
        appStateRef.current.match(/inactive|background/) &&
        nextAppState === "active"
      ) {
        console.log(
          "App returned to foreground - force refreshing Bluetooth state"
        );

        // Use the force refresh function with longer delay
        setTimeout(async () => {
          const result = await forceRefreshBluetoothState();
          console.log("Force refresh completed:", result);

          if (result) {
            showToast({
              message: "Bluetooth state updated",
              type: "success",
            });
          }
        }, 1000);
      }

      appStateRef.current = nextAppState;
    };

    const subscription = AppState.addEventListener(
      "change",
      handleAppStateChange
    );

    return () => {
      subscription?.remove();
    };
  }, [visible, isInitialized, forceRefreshBluetoothState, showToast]);

  const handleScan = async () => {
    console.log(
      "Handle scan called - current Bluetooth state:",
      isBluetoothEnabled
    );

    if (!isBluetoothEnabled) {
      console.log("Bluetooth not enabled, refreshing state first");

      // Try to refresh the Bluetooth state first
      const refreshResult = await refreshBluetoothState();
      console.log("Refresh result:", refreshResult);

      // If still not enabled after refresh, show the alert
      if (!refreshResult) {
        Alert.alert("Bluetooth Disabled", "Please enable Bluetooth first.", [
          { text: "Cancel", style: "cancel" },
          {
            text: "Enable",
            onPress: () => handleBluetoothEnable(),
          },
        ]);
        return;
      }
    }

    console.log("Starting scan...");
    const result = await scanForPrinters();
    if (result.success) {
      showToast({
        message: `Found ${result.devices.length} device(s)`,
        type: "success",
      });
    } else {
      showToast({
        message: `Scan failed: ${result.error}`,
        type: "error",
      });
    }
  };

  const handleConnect = async (device) => {
    if (isConnecting) return;

    console.log("Connecting to device:", device);
    const result = await connectToPrinter(device);
    if (result.success) {
      showToast({
        message: `Connected to ${device.name}`,
        type: "success",
      });
    } else {
      showToast({
        message: `Connection failed: ${result.error}`,
        type: "error",
      });
    }
  };

  const handleDisconnect = async () => {
    Alert.alert(
      "Disconnect Device",
      `Are you sure you want to disconnect from ${selectedPrinter?.name}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Disconnect",
          style: "destructive",
          onPress: async () => {
            const result = await disconnectPrinter();
            if (result.success) {
              showToast({
                message: "Device disconnected",
                type: "success",
              });
            } else {
              showToast({
                message: `Disconnect failed: ${result.error}`,
                type: "error",
              });
            }
          },
        },
      ]
    );
  };

  const handleRefresh = async () => {
    console.log("Manual refresh triggered");
    setRefreshing(true);

    // First refresh Bluetooth state
    await refreshBluetoothState();

    // Then scan if Bluetooth is enabled
    if (isBluetoothEnabled) {
      await handleScan();
    }

    setRefreshing(false);
  };

  const handleBluetoothEnable = () => {
    Alert.alert(
      "Enable Bluetooth",
      "Bluetooth is required for device connectivity. After enabling Bluetooth, please return to this screen and pull down to refresh.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Open Bluetooth Settings",
          onPress: () => {
            if (Platform.OS === "android") {
              // Android deep link to Bluetooth settings
              Linking.sendIntent("android.settings.BLUETOOTH_SETTINGS").catch(
                () => {
                  // Fallback if the intent fails
                  Linking.openSettings();
                }
              );
            } else {
              // iOS can't open Bluetooth settings directly
              Alert.alert(
                "Enable Bluetooth",
                "Please go to:\nSettings > Bluetooth\nand enable it, then return to this app and pull down to refresh.",
                [{ text: "OK" }]
              );
            }
          },
        },
      ]
    );
  };

  const renderDeviceItem = ({ item }) => {
    const isSelected = selectedPrinter?.address === item.address;
    const isCurrentlyConnecting =
      isConnecting && selectedPrinter?.address !== item.address;

    return (
      <TouchableOpacity
        style={[
          styles.deviceItem,
          {
            backgroundColor: isSelected
              ? theme.colors.primary + "20"
              : theme.colors.card,
            borderColor: isSelected
              ? theme.colors.primary
              : theme.colors.border,
            opacity: isCurrentlyConnecting ? 0.5 : 1,
          },
        ]}
        onPress={() => handleConnect(item)}
        disabled={isConnecting}
        activeOpacity={0.7}
      >
        <View style={styles.deviceInfo}>
          <View style={styles.deviceHeader}>
            <Ionicons
              name="bluetooth"
              size={20}
              color={isSelected ? theme.colors.primary : theme.colors.gray}
            />
            <Text
              style={[
                styles.deviceName,
                {
                  color: isSelected ? theme.colors.primary : theme.colors.text,
                  fontWeight: isSelected ? "600" : "normal",
                },
              ]}
              numberOfLines={1}
            >
              {item.name || "Unknown Device"}
            </Text>
          </View>
          <Text
            style={[styles.deviceAddress, { color: theme.colors.gray }]}
            numberOfLines={1}
          >
            {item.address}
          </Text>
          {isSelected && (
            <Text
              style={[styles.connectedText, { color: theme.colors.success }]}
            >
              Connected
            </Text>
          )}
        </View>
        {isConnecting && selectedPrinter?.address === item.address ? (
          <ActivityIndicator size="small" color={theme.colors.primary} />
        ) : (
          <Ionicons
            name={isSelected ? "checkmark-circle" : "chevron-forward"}
            size={20}
            color={isSelected ? theme.colors.success : theme.colors.gray}
          />
        )}
      </TouchableOpacity>
    );
  };

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <Ionicons
        name={
          !isInitialized
            ? "hourglass-outline"
            : !isBluetoothEnabled
            ? "bluetooth-outline"
            : "search-outline"
        }
        size={48}
        color={theme.colors.gray}
      />
      <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>
        {!isInitialized
          ? "Initializing..."
          : !isBluetoothEnabled
          ? "Bluetooth Disabled"
          : "No Devices Found"}
      </Text>
      <Text style={[styles.emptyText, { color: theme.colors.gray }]}>
        {!isInitialized
          ? "Setting up Bluetooth functionality..."
          : !isBluetoothEnabled
          ? "Enable Bluetooth to scan for devices. After enabling, pull down to refresh."
          : "Pull to refresh or tap 'Scan for Devices' to find nearby Bluetooth devices"}
      </Text>
      {isInitialized && !isBluetoothEnabled && (
        <Button
          onPress={handleBluetoothEnable}
          style={styles.emptyButton}
          size="small"
        >
          <Text style={{ color: "white", fontWeight: "600" }}>
            Enable Bluetooth
          </Text>
        </Button>
      )}
    </View>
  );

  const renderBluetoothStatus = () => (
    <View
      style={[styles.statusContainer, { backgroundColor: theme.colors.card }]}
    >
      <View style={styles.statusRow}>
        <Ionicons
          name={
            isInitialized
              ? isBluetoothEnabled
                ? "bluetooth"
                : "bluetooth-outline"
              : "hourglass-outline"
          }
          size={20}
          color={
            !isInitialized
              ? theme.colors.gray
              : isBluetoothEnabled
              ? theme.colors.success
              : theme.colors.error
          }
        />
        <Text style={[styles.statusText, { color: theme.colors.text }]}>
          Bluetooth:{" "}
          {!isInitialized
            ? "Initializing..."
            : isCheckingBluetooth
            ? "Checking..."
            : isBluetoothEnabled
            ? "Enabled"
            : "Disabled"}
        </Text>
        {(isCheckingBluetooth || !isInitialized) && (
          <ActivityIndicator size="small" color={theme.colors.primary} />
        )}
        {isInitialized && !isBluetoothEnabled && !isCheckingBluetooth && (
          <TouchableOpacity
            onPress={handleBluetoothEnable}
            style={styles.enableButton}
          >
            <Text
              style={[styles.enableButtonText, { color: theme.colors.primary }]}
            >
              Enable
            </Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.statusRow}>
        <Ionicons
          name={
            bluetoothPermissionsGranted ? "checkmark-circle" : "close-circle"
          }
          size={20}
          color={
            bluetoothPermissionsGranted
              ? theme.colors.success
              : theme.colors.error
          }
        />
        <Text style={[styles.statusText, { color: theme.colors.text }]}>
          Permissions: {bluetoothPermissionsGranted ? "Granted" : "Not Granted"}
        </Text>
      </View>

      {selectedPrinter && (
        <View style={styles.statusRow}>
          <Ionicons name="bluetooth" size={20} color={theme.colors.success} />
          <Text
            style={[styles.statusText, { color: theme.colors.text }]}
            numberOfLines={1}
          >
            Connected: {selectedPrinter.name}
          </Text>
          <TouchableOpacity
            onPress={handleDisconnect}
            style={styles.disconnectButton}
          >
            <Text
              style={[
                styles.disconnectButtonText,
                { color: theme.colors.error },
              ]}
            >
              Disconnect
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView
        style={[styles.container, { backgroundColor: theme.colors.background }]}
      >
        <View
          style={[styles.header, { borderBottomColor: theme.colors.border }]}
        >
          <Text style={[styles.title, { color: theme.colors.text }]}>
            Bluetooth Devices
          </Text>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Ionicons name="close" size={24} color={theme.colors.text} />
          </TouchableOpacity>
        </View>

        {/* Bluetooth Status */}
        {renderBluetoothStatus()}

        {/* Action Buttons */}
        <View style={styles.actionButtons}>
          <Button
            onPress={handleScan}
            loading={isScanning || isCheckingBluetooth}
            disabled={
              !isInitialized ||
              !isBluetoothEnabled ||
              !bluetoothPermissionsGranted
            }
            style={[
              styles.actionButton,
              {
                opacity:
                  !isInitialized ||
                  !isBluetoothEnabled ||
                  !bluetoothPermissionsGranted
                    ? 0.5
                    : 1,
              },
            ]}
          >
            <Text style={{ color: "white", fontWeight: "600" }}>
              {isScanning ? "Scanning..." : "Scan for Devices"}
            </Text>
          </Button>
          {selectedPrinter && (
            <Button
              variant="outline"
              onPress={handleDisconnect}
              style={[styles.actionButton, { borderColor: theme.colors.error }]}
            >
              <Text style={{ color: theme.colors.error, fontWeight: "600" }}>
                Disconnect
              </Text>
            </Button>
          )}
        </View>

        {/* Devices List */}
        <View style={styles.listContainer}>
          {bluetoothDevices.length > 0 ? (
            <FlatList
              data={bluetoothDevices}
              renderItem={renderDeviceItem}
              keyExtractor={(item) => item.address}
              contentContainerStyle={styles.list}
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={handleRefresh}
                  colors={[theme.colors.primary]}
                  tintColor={theme.colors.primary}
                />
              }
            />
          ) : (
            <FlatList
              data={[]}
              renderItem={() => null}
              ListEmptyComponent={renderEmptyState}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={handleRefresh}
                  colors={[theme.colors.primary]}
                  tintColor={theme.colors.primary}
                />
              }
            />
          )}
        </View>

        {/* Footer Info */}
        <View style={[styles.footer, { borderTopColor: theme.colors.border }]}>
          <Text style={[styles.footerText, { color: theme.colors.gray }]}>
            Real Bluetooth implementation - requires printer library for device
            scanning
          </Text>
          <Text
            style={[
              styles.footerText,
              { color: theme.colors.gray, fontSize: 10, marginTop: 4 },
            ]}
          >
            After enabling Bluetooth in settings, return here and pull down to
            refresh
          </Text>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 20,
    fontWeight: "bold",
  },
  closeButton: {
    padding: 4,
  },
  statusContainer: {
    margin: 16,
    padding: 16,
    borderRadius: 12,
    gap: 12,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  statusText: {
    fontSize: 14,
    fontWeight: "500",
    flex: 1,
  },
  enableButton: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 6,
  },
  enableButtonText: {
    fontSize: 12,
    fontWeight: "600",
  },
  disconnectButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  disconnectButtonText: {
    fontSize: 12,
    fontWeight: "600",
  },
  actionButtons: {
    flexDirection: "row",
    paddingHorizontal: 16,
    gap: 12,
    marginBottom: 16,
  },
  actionButton: {
    flex: 1,
  },
  listContainer: {
    flex: 1,
    paddingHorizontal: 16,
  },
  list: {
    gap: 12,
    paddingBottom: 16,
  },
  deviceItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  deviceInfo: {
    flex: 1,
    marginRight: 12,
  },
  deviceHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  deviceName: {
    fontSize: 16,
    fontWeight: "500",
    flex: 1,
  },
  deviceAddress: {
    fontSize: 12,
    marginBottom: 4,
  },
  connectedText: {
    fontSize: 12,
    fontWeight: "600",
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "bold",
    marginTop: 16,
    marginBottom: 8,
    textAlign: "center",
  },
  emptyText: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 16,
  },
  emptyButton: {
    marginTop: 8,
  },
  footer: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  footerText: {
    fontSize: 12,
    textAlign: "center",
  },
});

export default BluetoothPrinterModal;
