"use client";

import { useState, useContext, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AuthContext } from "../contexts/AuthContext";
import { PrinterContext } from "../contexts/PrinterContext";
import { useTheme } from "../contexts/ThemeContext";
import { useToast } from "../contexts/ToastContext";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { TextInput } from "../components/ui/TextInput";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";

const SettingsScreen = ({ navigation }) => {
  const { userData } = useContext(AuthContext);
  const { receiptSettings, updateReceiptSettings } = useContext(PrinterContext);
  const { theme, themeMode, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const [settings, setSettings] = useState({
    receiptHeader: "",
    receiptFooter: "",
    showLogo: true,
    autoBackup: true,
    notifications: true,
    soundEnabled: true,
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadSettings();
  }, [receiptSettings]);

  const loadSettings = async () => {
    try {
      // Load receipt settings
      setSettings((prev) => ({
        ...prev,
        receiptHeader: receiptSettings.header || "EcoWtech Waste Management",
        receiptFooter:
          receiptSettings.footer || "Thank you for choosing EcowTech!",
        showLogo: receiptSettings.showLogo !== false,
      }));

      // Load app settings from AsyncStorage
      const savedSettings = await AsyncStorage.getItem("appSettings");
      if (savedSettings) {
        const parsedSettings = JSON.parse(savedSettings);
        setSettings((prev) => ({
          ...prev,
          ...parsedSettings,
        }));
      }
    } catch (error) {
      console.error("Error loading settings:", error);
    }
  };

  const saveSettings = async () => {
    setLoading(true);

    try {
      // Update receipt settings
      const receiptResult = await updateReceiptSettings({
        header: settings.receiptHeader,
        footer: settings.receiptFooter,
        showLogo: settings.showLogo,
      });

      if (!receiptResult.success) {
        throw new Error("Failed to update receipt settings");
      }

      // Save app settings to AsyncStorage
      const appSettings = {
        autoBackup: settings.autoBackup,
        notifications: settings.notifications,
        soundEnabled: settings.soundEnabled,
      };

      await AsyncStorage.setItem("appSettings", JSON.stringify(appSettings));

      showToast({
        message: "Settings saved successfully!",
        type: "success",
      });
    } catch (error) {
      console.error("Error saving settings:", error);
      showToast({
        message: "Failed to save settings",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const resetToDefaults = () => {
    Alert.alert(
      "Reset Settings",
      "Are you sure you want to reset all settings to default values?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: () => {
            setSettings({
              receiptHeader: "Ecotec Waste Management",
              receiptFooter: "Thank you for choosing Ecotec!",
              showLogo: true,
              autoBackup: true,
              notifications: true,
              soundEnabled: true,
            });
            showToast({
              message: "Settings reset to defaults",
              type: "info",
            });
          },
        },
      ]
    );
  };

  const clearCache = async () => {
    Alert.alert(
      "Clear Cache",
      "This will clear all cached data. Are you sure?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear",
          style: "destructive",
          onPress: async () => {
            try {
              // Clear specific cache keys (keep important data like auth)
              const keysToRemove = [
                "receiptCache",
                "inventoryCache",
                "tempData",
              ];

              await Promise.all(
                keysToRemove.map((key) => AsyncStorage.removeItem(key))
              );

              showToast({
                message: "Cache cleared successfully",
                type: "success",
              });
            } catch (error) {
              console.error("Error clearing cache:", error);
              showToast({
                message: "Failed to clear cache",
                type: "error",
              });
            }
          },
        },
      ]
    );
  };

  const toggleSetting = (key) => {
    setSettings((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const ToggleRow = ({ title, subtitle, value, onToggle, icon }) => (
    <TouchableOpacity style={styles.toggleRow} onPress={onToggle}>
      <View style={styles.toggleLeft}>
        <View
          style={[
            styles.toggleIcon,
            { backgroundColor: theme.colors.primary + "20" },
          ]}
        >
          <Ionicons name={icon} size={20} color={theme.colors.primary} />
        </View>
        <View style={styles.toggleContent}>
          <Text style={[styles.toggleTitle, { color: theme.colors.text }]}>
            {title}
          </Text>
          <Text style={[styles.toggleSubtitle, { color: theme.colors.gray }]}>
            {subtitle}
          </Text>
        </View>
      </View>
      <View
        style={[
          styles.toggleSwitch,
          { backgroundColor: value ? theme.colors.success : theme.colors.gray },
        ]}
      >
        <View
          style={[
            styles.toggleThumb,
            {
              backgroundColor: "white",
              transform: [{ translateX: value ? 20 : 2 }],
            },
          ]}
        />
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Receipt Settings */}
        <Card style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            Receipt Settings
          </Text>

          <TextInput
            label="Receipt Header"
            value={settings.receiptHeader}
            onChangeText={(text) =>
              setSettings({ ...settings, receiptHeader: text })
            }
            placeholder="Enter receipt header text"
            multiline
            numberOfLines={2}
          />

          <TextInput
            label="Receipt Footer"
            value={settings.receiptFooter}
            onChangeText={(text) =>
              setSettings({ ...settings, receiptFooter: text })
            }
            placeholder="Enter receipt footer text"
            multiline
            numberOfLines={2}
          />

          <ToggleRow
            title="Show Company Logo"
            subtitle="Display logo on printed receipts"
            value={settings.showLogo}
            onToggle={() => toggleSetting("showLogo")}
            icon="image"
          />
        </Card>

        {/* App Settings */}
        <Card style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            App Settings
          </Text>

          <ToggleRow
            title="Auto Backup"
            subtitle="Automatically backup data to cloud"
            value={settings.autoBackup}
            onToggle={() => toggleSetting("autoBackup")}
            icon="cloud-upload"
          />

          <ToggleRow
            title="Notifications"
            subtitle="Receive app notifications"
            value={settings.notifications}
            onToggle={() => toggleSetting("notifications")}
            icon="notifications"
          />

          <ToggleRow
            title="Sound Effects"
            subtitle="Play sounds for actions"
            value={settings.soundEnabled}
            onToggle={() => toggleSetting("soundEnabled")}
            icon="volume-high"
          />
        </Card>

        {/* Display Settings */}
        <Card style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            Display Settings
          </Text>

          <TouchableOpacity style={styles.settingRow} onPress={toggleTheme}>
            <View style={styles.settingLeft}>
              <View
                style={[
                  styles.settingIcon,
                  { backgroundColor: theme.colors.primary + "20" },
                ]}
              >
                <Ionicons
                  name={themeMode === "dark" ? "moon" : "sunny"}
                  size={20}
                  color={theme.colors.primary}
                />
              </View>
              <View style={styles.settingContent}>
                <Text
                  style={[styles.settingTitle, { color: theme.colors.text }]}
                >
                  Theme
                </Text>
                <Text
                  style={[styles.settingSubtitle, { color: theme.colors.gray }]}
                >
                  Current: {themeMode === "dark" ? "Dark" : "Light"} mode
                </Text>
              </View>
            </View>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={theme.colors.gray}
            />
          </TouchableOpacity>
        </Card>

        {/* Account Settings */}
        <Card style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            Account Information
          </Text>

          <View style={styles.accountInfo}>
            <View style={styles.accountRow}>
              <Text style={[styles.accountLabel, { color: theme.colors.gray }]}>
                Name:
              </Text>
              <Text style={[styles.accountValue, { color: theme.colors.text }]}>
                {userData?.firstName} {userData?.lastName}
              </Text>
            </View>

            <View style={styles.accountRow}>
              <Text style={[styles.accountLabel, { color: theme.colors.gray }]}>
                Email:
              </Text>
              <Text style={[styles.accountValue, { color: theme.colors.text }]}>
                {userData?.email}
              </Text>
            </View>

            <View style={styles.accountRow}>
              <Text style={[styles.accountLabel, { color: theme.colors.gray }]}>
                Role:
              </Text>
              <Text style={[styles.accountValue, { color: theme.colors.text }]}>
                {userData?.role === "admin" ? "Administrator" : "Field Staff"}
              </Text>
            </View>
          </View>
        </Card>

        {/* Advanced Settings */}
        <Card style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            Advanced
          </Text>

          <TouchableOpacity
            style={styles.settingRow}
            onPress={() => navigation.navigate("PrinterSetup")}
          >
            <View style={styles.settingLeft}>
              <View
                style={[
                  styles.settingIcon,
                  { backgroundColor: theme.colors.info + "20" },
                ]}
              >
                <Ionicons name="print" size={20} color={theme.colors.info} />
              </View>
              <View style={styles.settingContent}>
                <Text
                  style={[styles.settingTitle, { color: theme.colors.text }]}
                >
                  Printer Setup
                </Text>
                <Text
                  style={[styles.settingSubtitle, { color: theme.colors.gray }]}
                >
                  Configure Bluetooth printer
                </Text>
              </View>
            </View>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={theme.colors.gray}
            />
          </TouchableOpacity>

          <TouchableOpacity style={styles.settingRow} onPress={clearCache}>
            <View style={styles.settingLeft}>
              <View
                style={[
                  styles.settingIcon,
                  { backgroundColor: theme.colors.warning + "20" },
                ]}
              >
                <Ionicons name="trash" size={20} color={theme.colors.warning} />
              </View>
              <View style={styles.settingContent}>
                <Text
                  style={[styles.settingTitle, { color: theme.colors.text }]}
                >
                  Clear Cache
                </Text>
                <Text
                  style={[styles.settingSubtitle, { color: theme.colors.gray }]}
                >
                  Free up storage space
                </Text>
              </View>
            </View>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={theme.colors.gray}
            />
          </TouchableOpacity>

          <TouchableOpacity style={styles.settingRow} onPress={resetToDefaults}>
            <View style={styles.settingLeft}>
              <View
                style={[
                  styles.settingIcon,
                  { backgroundColor: theme.colors.error + "20" },
                ]}
              >
                <Ionicons name="refresh" size={20} color={theme.colors.error} />
              </View>
              <View style={styles.settingContent}>
                <Text
                  style={[styles.settingTitle, { color: theme.colors.text }]}
                >
                  Reset to Defaults
                </Text>
                <Text
                  style={[styles.settingSubtitle, { color: theme.colors.gray }]}
                >
                  Restore default settings
                </Text>
              </View>
            </View>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={theme.colors.gray}
            />
          </TouchableOpacity>
        </Card>

        {/* Save Button */}
        <Button
          onPress={saveSettings}
          loading={loading}
          style={styles.saveButton}
        >
          <Ionicons
            name="save"
            size={20}
            color="white"
            style={styles.saveIcon}
          />
          Save Settings
        </Button>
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
    marginBottom: 16,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  toggleLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  toggleIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  toggleContent: {
    flex: 1,
  },
  toggleTitle: {
    fontSize: 16,
    fontWeight: "500",
    marginBottom: 2,
  },
  toggleSubtitle: {
    fontSize: 12,
  },
  toggleSwitch: {
    width: 44,
    height: 24,
    borderRadius: 12,
    justifyContent: "center",
    position: "relative",
  },
  toggleThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    position: "absolute",
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  settingLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  settingIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  settingContent: {
    flex: 1,
  },
  settingTitle: {
    fontSize: 16,
    fontWeight: "500",
    marginBottom: 2,
  },
  settingSubtitle: {
    fontSize: 12,
  },
  accountInfo: {
    marginTop: 8,
  },
  accountRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  accountLabel: {
    fontSize: 14,
    flex: 1,
  },
  accountValue: {
    fontSize: 14,
    fontWeight: "500",
    flex: 2,
    textAlign: "right",
  },
  saveButton: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  saveIcon: {
    marginRight: 8,
  },
});

export default SettingsScreen;
