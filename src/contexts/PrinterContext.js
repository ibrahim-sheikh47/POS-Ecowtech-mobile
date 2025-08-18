"use client";

import { createContext, useState, useEffect, useCallback, useRef } from "react";
import * as Print from "expo-print";
import { shareAsync } from "expo-sharing";
import * as FileSystem from "expo-file-system";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform, PermissionsAndroid, AppState } from "react-native";
import RNBluetoothClassic from "react-native-bluetooth-classic";

export const PrinterContext = createContext();

export const PrinterProvider = ({ children }) => {
  const [receiptSettings, setReceiptSettings] = useState({
    header: "EcowTech Waste Management",
    footer: "Thank you for choosing EcowTech!",
    showLogo: true,
  });

  const [bluetoothDevices, setBluetoothDevices] = useState([]);
  const [selectedPrinter, setSelectedPrinter] = useState(null);
  const [isBluetoothEnabled, setIsBluetoothEnabled] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [appStateSubscription, setAppStateSubscription] = useState(null);
  const [isCheckingBluetooth, setIsCheckingBluetooth] = useState(false);
  const [bluetoothPermissionsGranted, setBluetoothPermissionsGranted] =
    useState(false);
  const [isInitialized, setIsInitialized] = useState(false);

  // Use refs to prevent multiple simultaneous operations
  const initializingRef = useRef(false);
  const checkingBluetoothRef = useRef(false);
  const permissionsCheckedRef = useRef(false);

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const savedSettings = await AsyncStorage.getItem("receiptSettings");
        if (savedSettings) {
          setReceiptSettings(JSON.parse(savedSettings));
        }
        // Load saved printer
        const savedPrinter = await AsyncStorage.getItem("selectedPrinter");
        if (savedPrinter) {
          setSelectedPrinter(JSON.parse(savedPrinter));
        }
      } catch (error) {
        console.error("Error loading settings:", error);
      }
    };

    loadSettings();

    // Only initialize once
    if (!isInitialized && !initializingRef.current) {
      initializeBluetooth();
    }
  }, []);

  const requestBluetoothPermissions = useCallback(async () => {
    // Don't request permissions multiple times
    if (permissionsCheckedRef.current) {
      return bluetoothPermissionsGranted;
    }

    if (Platform.OS !== "android") {
      setBluetoothPermissionsGranted(true);
      permissionsCheckedRef.current = true;
      return true;
    }

    try {
      console.log("Requesting Bluetooth permissions...");

      const permissions = [
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
      ];

      // Add newer Android permissions if available
      if (Platform.Version >= 31) {
        permissions.push(
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_ADVERTISE
        );
      } else {
        permissions.push(
          PermissionsAndroid.PERMISSIONS.BLUETOOTH,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_ADMIN
        );
      }

      const results = await PermissionsAndroid.requestMultiple(permissions);
      console.log("Permission results:", results);

      const allGranted = Object.values(results).every(
        (result) => result === PermissionsAndroid.RESULTS.GRANTED
      );

      setBluetoothPermissionsGranted(allGranted);
      permissionsCheckedRef.current = true;
      console.log("Bluetooth permissions granted:", allGranted);

      return allGranted;
    } catch (error) {
      console.error("Error requesting Bluetooth permissions:", error);
      setBluetoothPermissionsGranted(false);
      permissionsCheckedRef.current = true;
      return false;
    }
  }, [bluetoothPermissionsGranted]);

  const checkBluetoothState = useCallback(async () => {
    // Prevent multiple simultaneous checks
    if (checkingBluetoothRef.current) {
      console.log("Bluetooth check already in progress - skipping");
      return isBluetoothEnabled;
    }

    checkingBluetoothRef.current = true;
    setIsCheckingBluetooth(true);

    try {
      console.log("Checking Bluetooth state...");

      // First check permissions
      const hasPermissions = await requestBluetoothPermissions();
      if (!hasPermissions) {
        console.log("Bluetooth permissions not granted");
        setIsBluetoothEnabled(false);
        return false;
      }

      // Check if Bluetooth is enabled using react-native-bluetooth-classic
      const isEnabled = await RNBluetoothClassic.isBluetoothEnabled();
      console.log("Bluetooth enabled:", isEnabled);

      setIsBluetoothEnabled(isEnabled);
      return isEnabled;
    } catch (error) {
      console.error("Error checking Bluetooth state:", error);
      setIsBluetoothEnabled(false);
      return false;
    } finally {
      setIsCheckingBluetooth(false);
      checkingBluetoothRef.current = false;
    }
  }, [isBluetoothEnabled, requestBluetoothPermissions]);

  const initializeBluetooth = useCallback(async () => {
    // Prevent multiple initializations
    if (initializingRef.current || isInitialized) {
      console.log("Bluetooth already initialized or initializing - skipping");
      return;
    }

    initializingRef.current = true;

    try {
      console.log("Initializing Bluetooth...");

      // Request permissions and check initial state
      await checkBluetoothState();

      // Set up app state listener to check when returning from settings
      if (!appStateSubscription) {
        const subscription = AppState.addEventListener(
          "change",
          async (nextAppState) => {
            console.log("App state changed to:", nextAppState);
            if (nextAppState === "active") {
              // Add delay when returning from background to ensure system state is updated
              setTimeout(async () => {
                console.log("App became active - checking Bluetooth state");
                // Reset the checking flag to allow new check
                checkingBluetoothRef.current = false;
                await checkBluetoothState();
              }, 1000);
            }
          }
        );
        setAppStateSubscription(subscription);
      }

      setIsInitialized(true);
      console.log("Bluetooth initialization completed");
    } catch (error) {
      console.error("Error initializing Bluetooth:", error);
      setIsBluetoothEnabled(false);
    } finally {
      initializingRef.current = false;
    }
  }, [checkBluetoothState, appStateSubscription, isInitialized]);

  // Cleanup effect
  useEffect(() => {
    return () => {
      if (appStateSubscription) {
        try {
          if (typeof appStateSubscription.remove === "function") {
            appStateSubscription.remove();
          }
        } catch (error) {
          console.log("Error removing app state listener:", error);
        }
      }
    };
  }, [appStateSubscription]);

  // Bluetooth device scanning
  const scanForPrinters = useCallback(async () => {
    try {
      setIsScanning(true);
      setBluetoothDevices([]);

      console.log("Starting Bluetooth device scan...");

      // Check Bluetooth state first
      const isEnabled = await checkBluetoothState();
      if (!isEnabled) {
        console.log("Bluetooth not enabled, cannot scan");
        return { success: false, error: "Bluetooth not enabled" };
      }

      // Start discovery using react-native-bluetooth-classic
      const devices = await RNBluetoothClassic.startDiscovery();
      console.log("Found devices:", devices);

      // You can filter for printers if needed
      const printers = devices.filter(
        (device) =>
          device.name &&
          (device.name.toLowerCase().includes("printer") ||
            device.name.toLowerCase().includes("pos") ||
            device.name.toLowerCase().includes("thermal") ||
            device.name.toLowerCase().includes("receipt") ||
            device.name.toLowerCase().includes("epson") ||
            device.name.toLowerCase().includes("canon") ||
            device.name.toLowerCase().includes("hp"))
      );

      // Set all devices or just printers
      setBluetoothDevices(devices); // Use 'printers' if you want to filter
      return { success: true, devices: devices };
    } catch (error) {
      console.error("Error scanning for devices:", error);
      return { success: false, error: error.message };
    } finally {
      setIsScanning(false);
    }
  }, [checkBluetoothState]);

  // Connect to Bluetooth printer
  const connectToPrinter = useCallback(async (device) => {
    try {
      setIsConnecting(true);
      console.log("Attempting to connect to device:", device);

      // Connect to the device using react-native-bluetooth-classic
      const connection = await RNBluetoothClassic.connectToDevice(
        device.address
      );

      if (connection) {
        setSelectedPrinter(device);
        await AsyncStorage.setItem("selectedPrinter", JSON.stringify(device));
        console.log("Successfully connected to device:", device.name);
        return { success: true };
      } else {
        throw new Error("Failed to establish connection");
      }
    } catch (error) {
      console.error("Error connecting to device:", error);
      return { success: false, error: error.message };
    } finally {
      setIsConnecting(false);
    }
  }, []);

  // Disconnect from Bluetooth printer
  const disconnectPrinter = useCallback(async () => {
    try {
      if (selectedPrinter) {
        console.log("Disconnecting from:", selectedPrinter.name);

        await RNBluetoothClassic.disconnectFromDevice(selectedPrinter.address);

        setSelectedPrinter(null);
        await AsyncStorage.removeItem("selectedPrinter");
      }
      return { success: true };
    } catch (error) {
      console.error("Error disconnecting device:", error);
      return { success: false, error: error.message };
    }
  }, [selectedPrinter]);

  // Manual refresh function
  const refreshBluetoothState = useCallback(async () => {
    console.log("Manually refreshing Bluetooth state");
    // Reset the checking flag to allow new check
    checkingBluetoothRef.current = false;
    const result = await checkBluetoothState();
    console.log("Manual refresh result:", result);
    return result;
  }, [checkBluetoothState]);

  // Force refresh function for when user returns from settings
  const forceRefreshBluetoothState = useCallback(async () => {
    console.log("Force refreshing Bluetooth state");
    checkingBluetoothRef.current = false;

    // Wait longer for system state to update
    await new Promise((resolve) => setTimeout(resolve, 2000));

    const result = await checkBluetoothState();
    console.log("Force refresh result:", result);
    return result;
  }, [checkBluetoothState]);

  // Helper function to generate ESC/POS commands for thermal printers
  const generateESCPOSCommands = useCallback(
    (receiptData) => {
      const { header, footer } = receiptSettings;
      const {
        serial,
        userName,
        amount,
        items,
        createdAt,
        customerName,
        description,
      } = receiptData;

      let commands = "";

      // Initialize printer
      commands += "\x1B\x40"; // ESC @ - Initialize printer

      // Set character set
      commands += "\x1B\x74\x00"; // ESC t 0 - Select character table

      // Center align
      commands += "\x1B\x61\x01"; // ESC a 1 - Center alignment

      // Double width and height for header
      commands += "\x1D\x21\x11"; // GS ! 17 - Double width and height
      commands += `${header}\n`;
      commands += "\x1D\x21\x00"; // GS ! 0 - Normal size

      // Print receipt title
      commands += "RECEIPT\n";
      commands += "--------------------------------\n";

      // Left align
      commands += "\x1B\x61\x00"; // ESC a 0 - Left alignment

      // Print receipt details
      const date = createdAt
        ? new Date(createdAt).toLocaleString()
        : new Date().toLocaleString();
      commands += `Receipt#: ${serial || "N/A"}\n`;
      commands += `Date: ${date}\n`;
      commands += `Staff: ${userName || "N/A"}\n`;

      if (customerName && customerName !== "Walk-in Customer") {
        commands += `Customer: ${customerName}\n`;
      }

      commands += "--------------------------------\n";

      // Print description if available
      if (description && description !== "Waste Collection Service") {
        commands += `${description}\n`;
        commands += "--------------------------------\n";
      }

      // Print items
      if (items && items.length > 0) {
        commands += "ITEMS:\n";
        items.forEach((item) => {
          const itemName = item.name || item.productName || "Unknown Item";
          const itemPrice = item.price || 0;
          const itemQuantity = item.quantity || 1;
          const itemTotal = itemPrice * itemQuantity;

          commands += `${itemName}\n`;
          commands += `  ${itemQuantity} x D${itemPrice.toFixed(
            2
          )} = D${itemTotal.toFixed(2)}\n`;
        });
      } else {
        commands += `Waste Collection Service\n`;
        commands += `  D${(amount || 0).toFixed(2)}\n`;
      }

      commands += "--------------------------------\n";

      // Bold text for total
      commands += "\x1B\x45\x01"; // ESC E 1 - Bold on
      commands += `TOTAL: D${(amount || 0).toFixed(2)}\n`;
      commands += "\x1B\x45\x00"; // ESC E 0 - Bold off

      commands += "--------------------------------\n";

      // Center align for footer
      commands += "\x1B\x61\x01"; // ESC a 1 - Center alignment
      commands += `${footer}\n`;

      // Add some spacing
      commands += "\n\n";

      // Cut paper (if supported)
      commands += "\x1D\x56\x42\x00"; // GS V B 0 - Cut paper

      return commands;
    },
    [receiptSettings]
  );

  // Print via Bluetooth
  const printViaBluetooth = useCallback(
    async (receiptData) => {
      try {
        if (!selectedPrinter) {
          throw new Error("No printer selected");
        }

        console.log("Printing via Bluetooth to:", selectedPrinter.name);

        // Generate ESC/POS commands for thermal printer
        const escPosCommands = generateESCPOSCommands(receiptData);

        // Send to printer using react-native-bluetooth-classic
        await RNBluetoothClassic.writeToDevice(
          selectedPrinter.address,
          escPosCommands
        );

        console.log("Successfully sent print data to printer");
        return { success: true };
      } catch (error) {
        console.error("Error printing via Bluetooth:", error);
        return { success: false, error: error.message };
      }
    },
    [selectedPrinter, generateESCPOSCommands]
  );

  const updateReceiptSettings = async (newSettings) => {
    try {
      const updatedSettings = { ...receiptSettings, ...newSettings };
      setReceiptSettings(updatedSettings);
      await AsyncStorage.setItem(
        "receiptSettings",
        JSON.stringify(updatedSettings)
      );
      return { success: true };
    } catch (error) {
      console.error("Error updating receipt settings:", error);
      return { success: false, error: error.message };
    }
  };

  const generateReceiptHTML = (receiptData) => {
    const { header, footer, showLogo } = receiptSettings;
    const {
      serial,
      userName,
      amount,
      items,
      createdAt,
      location,
      customerName,
      description,
    } = receiptData;

    const date = createdAt
      ? new Date(createdAt).toLocaleString()
      : new Date().toLocaleString();

    return `
      <html>
        <head>
          <style>
            body {
              font-family: 'Helvetica Neue', Arial, sans-serif;
              margin: 0;
              padding: 10px;
              max-width: 300px;
            }
            .receipt {
              border: 1px solid #ddd;
              padding: 10px;
            }
            .header {
              text-align: center;
              margin-bottom: 10px;
              border-bottom: 1px dashed #ddd;
              padding-bottom: 10px;
            }
            .logo {
              max-width: 150px;
              margin: 0 auto;
              display: block;
            }
            .title {
              font-size: 18px;
              font-weight: bold;
              margin: 5px 0;
            }
            .subtitle {
              font-size: 14px;
              color: #555;
              margin: 5px 0;
            }
            .info {
              margin: 10px 0;
              font-size: 12px;
            }
            .info-row {
              display: flex;
              justify-content: space-between;
              margin: 5px 0;
            }
            .items {
              margin: 10px 0;
              border-top: 1px dashed #ddd;
              border-bottom: 1px dashed #ddd;
              padding: 10px 0;
            }
            .item {
              display: flex;
              justify-content: space-between;
              margin: 5px 0;
              font-size: 12px;
            }
            .item-details {
              flex: 1;
            }
            .item-price {
              font-weight: bold;
            }
            .total {
              font-weight: bold;
              font-size: 14px;
              margin: 10px 0;
              text-align: right;
            }
            .footer {
              text-align: center;
              margin-top: 10px;
              font-size: 12px;
              color: #555;
            }
            .barcode {
              text-align: center;
              margin: 10px 0;
            }
            .description {
              margin: 10px 0;
              font-size: 12px;
              font-style: italic;
              color: #666;
            }
          </style>
        </head>
        <body>
          <div class="receipt">
            <div class="header">
              ${
                showLogo
                  ? `<img src="https://via.placeholder.com/150x50?text=Ecotec" class="logo" />`
                  : ""
              }
              <div class="title">${header}</div>
              <div class="subtitle">Receipt</div>
            </div>
            <div class="info">
              <div class="info-row">
                <span>Receipt #:</span>
                <span>${serial || "N/A"}</span>
              </div>
              <div class="info-row">
                <span>Date:</span>
                <span>${date}</span>
              </div>
              <div class="info-row">
                <span>Staff:</span>
                <span>${userName || "N/A"}</span>
              </div>
              ${
                customerName && customerName !== "Walk-in Customer"
                  ? `<div class="info-row"><span>Customer:</span><span>${customerName}</span></div>`
                  : ""
              }
            </div>
            ${
              description && description !== "Waste Collection Service"
                ? `<div class="description">${description}</div>`
                : ""
            }
          <div class="items">
  ${
    items && items.length > 0
      ? `
      <!-- Header - render once -->
      <div class="item-header" style="display: flex; font-weight: bold; padding: 8px 0; border-bottom: 1px solid #ccc;">
        <div style="flex: 2;">Item Name</div>
        <div style="flex: 1; text-align: center;">Qty</div>
        <div style="flex: 1; text-align: right;">Price</div>
      </div>
      ${items
        .map((item) => {
          const itemName = item.name || item.productName || "Unknown Item";
          const itemPrice = item.price || 0;
          const itemQuantity = item.quantity || 1;
          const itemTotal = itemPrice * itemQuantity;
          return `
            <div class="item" style="display: flex; align-items: center; padding: 6px 0; border-bottom: 1px solid #eee;">
              <div  style="    width: 120px;    overflow: hidden;    text-overflow: ellipsis;    white-space: nowrap;  ">  ${itemName}</div>
              <div style="flex: 1; text-align: center;">${itemQuantity}</div>
              <div style="flex: 1; text-align: right;">D ${itemTotal.toFixed(
                2
              )}</div>
            </div>
          `;
        })
        .join("")}
      `
      : `
      <div class="item">
        <div class="item-details">
          <div>Waste Collection Service</div>
        </div>
        <div class="item-price">D ${(amount || 0).toFixed(2)}</div>
      </div>
      `
  }
</div>
            <div class="total">Total: D ${(amount || 0).toFixed(2)}</div>
            <div class="barcode">${serial || "N/A"}</div>
            <div class="footer">${footer}</div>
          </div>
        </body>
      </html>
    `;
  };

  const printReceipt = async (receiptData) => {
    try {
      console.log("Printing receipt with data:", receiptData);

      // Try Bluetooth first if printer is connected
      if (selectedPrinter) {
        const bluetoothResult = await printViaBluetooth(receiptData);
        if (bluetoothResult.success) {
          return { success: true, method: "bluetooth" };
        }
        console.log(
          "Bluetooth print failed, falling back to PDF:",
          bluetoothResult.error
        );
      }

      // Fallback to PDF printing
      const html = generateReceiptHTML(receiptData);
      const { uri } = await Print.printToFileAsync({ html });
      await Print.printAsync({ uri });
      return { success: true, method: "pdf", uri };
    } catch (error) {
      console.error("Error printing receipt:", error);
      return { success: false, error: error.message };
    }
  };

  const saveReceiptAsPDF = async (receiptData) => {
    try {
      const html = generateReceiptHTML(receiptData);
      const { uri } = await Print.printToFileAsync({ html });
      const pdfName = `receipt-${receiptData.serial || Date.now()}.pdf`;
      const pdfUri = FileSystem.documentDirectory + pdfName;
      await FileSystem.moveAsync({ from: uri, to: pdfUri });
      return { success: true, uri: pdfUri };
    } catch (error) {
      console.error("Error saving receipt as PDF:", error);
      return { success: false, error: error.message };
    }
  };

  const shareReceipt = async (receiptData) => {
    try {
      const { success, uri, error } = await saveReceiptAsPDF(receiptData);
      if (!success) throw new Error(error);
      await shareAsync(uri, {
        mimeType: "application/pdf",
        dialogTitle: "Share Receipt",
        UTI: "com.adobe.pdf",
      });
      return { success: true };
    } catch (error) {
      console.error("Error sharing receipt:", error);
      return { success: false, error: error.message };
    }
  };

  return (
    <PrinterContext.Provider
      value={{
        receiptSettings,
        updateReceiptSettings,
        printReceipt,
        saveReceiptAsPDF,
        shareReceipt,
        generateReceiptHTML,
        // Bluetooth functionality with react-native-bluetooth-classic
        bluetoothDevices,
        selectedPrinter,
        isBluetoothEnabled,
        isScanning,
        isConnecting,
        isCheckingBluetooth,
        bluetoothPermissionsGranted,
        isInitialized,
        scanForPrinters,
        connectToPrinter,
        disconnectPrinter,
        printViaBluetooth,
        initializeBluetooth,
        refreshBluetoothState,
        forceRefreshBluetoothState,
        generateESCPOSCommands,
      }}
    >
      {children}
    </PrinterContext.Provider>
  );
};
