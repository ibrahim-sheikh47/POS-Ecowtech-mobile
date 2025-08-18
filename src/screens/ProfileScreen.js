"use client";

import { useContext } from "react";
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
import { LocationContext } from "../contexts/LocationContext";
import { PrinterContext } from "../contexts/PrinterContext";
import { useTheme } from "../contexts/ThemeContext";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Ionicons } from "@expo/vector-icons";

const ProfileScreen = ({ navigation }) => {
  const { user, userData, signOut } = useContext(AuthContext);
  const { address, trackingEnabled, toggleTracking } =
    useContext(LocationContext);
  const { selectedPrinter } = useContext(PrinterContext);
  const { theme, themeMode, toggleTheme } = useTheme();

  const handleSignOut = async () => {
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: async () => {
          const result = await signOut();
          if (!result.success) {
            console.error("Error signing out:", result.error);
          }
        },
      },
    ]);
  };

  const menuItems = [
    // {
    //   title: "App Settings",
    //   subtitle: "Notifications, theme, and preferences",
    //   icon: "settings",
    //   onPress: () => navigation.navigate("Settings"),
    // },
    // {
    //   title: "Printer Setup",
    //   subtitle: selectedPrinter
    //     ? `Connected: ${selectedPrinter.name}`
    //     : "No printer connected",
    //   icon: "print",
    //   onPress: () => navigation.navigate("PrinterSetup"),
    //   status: selectedPrinter ? "connected" : "disconnected",
    // },

    {
      title: "Theme",
      subtitle: `Current: ${themeMode === "dark" ? "Dark" : "Light"} mode`,
      icon: themeMode === "dark" ? "moon" : "sunny",
      onPress: toggleTheme,
    },
  ];

  const getWorkingHours = () => {
    // Calculate working hours based on first and last receipt of the day
    // This is a simplified version - you could make it more sophisticated
    const now = new Date();
    const startOfDay = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      8,
      0
    ); // Assume 8 AM start
    const hoursWorked = Math.max(0, (now - startOfDay) / (1000 * 60 * 60));
    return hoursWorked.toFixed(1);
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Profile Header */}
        <Card style={styles.profileCard}>
          <View style={styles.profileHeader}>
            <View
              style={[styles.avatar, { backgroundColor: theme.colors.primary }]}
            >
              <Text style={styles.avatarText}>
                {userData?.firstName?.[0] || ""}
                {userData?.lastName?.[0] || ""}
              </Text>
            </View>

            <View style={styles.profileInfo}>
              <Text style={[styles.userName, { color: theme.colors.text }]}>
                {userData?.firstName} {userData?.lastName}
              </Text>
              <Text style={[styles.userEmail, { color: theme.colors.gray }]}>
                {userData?.email}
              </Text>
              <Text style={[styles.userRole, { color: theme.colors.primary }]}>
                Field Staff Member
              </Text>
            </View>
          </View>

          {/* Work Status */}
          <View
            style={[styles.workStatus, { borderTopColor: theme.colors.border }]}
          >
            <View style={styles.statusRow}>
              <View style={styles.statusItem}>
                <Ionicons name="time" size={16} color={theme.colors.info} />
                <Text
                  style={[styles.statusLabel, { color: theme.colors.gray }]}
                >
                  Working Hours
                </Text>
                <Text
                  style={[styles.statusValue, { color: theme.colors.text }]}
                >
                  {getWorkingHours()}h
                </Text>
              </View>

              {/* <View style={styles.statusItem}>
                <Ionicons
                  name={trackingEnabled ? "location" : "location-outline"}
                  size={16}
                  color={
                    trackingEnabled ? theme.colors.success : theme.colors.error
                  }
                />
                <Text
                  style={[styles.statusLabel, { color: theme.colors.gray }]}
                >
                  Location
                </Text>
                <Text
                  style={[
                    styles.statusValue,
                    {
                      color: trackingEnabled
                        ? theme.colors.success
                        : theme.colors.error,
                    },
                  ]}
                >
                  {trackingEnabled ? "Active" : "Inactive"}
                </Text>
              </View> */}

              <View style={styles.statusItem}>
                <Ionicons
                  name={selectedPrinter ? "print" : "print-outline"}
                  size={16}
                  color={
                    selectedPrinter ? theme.colors.success : theme.colors.error
                  }
                />
                <Text
                  style={[styles.statusLabel, { color: theme.colors.gray }]}
                >
                  Printer
                </Text>
                <Text
                  style={[
                    styles.statusValue,
                    {
                      color: selectedPrinter
                        ? theme.colors.success
                        : theme.colors.error,
                    },
                  ]}
                >
                  {selectedPrinter ? "Ready" : "Not Set"}
                </Text>
              </View>
            </View>
          </View>
        </Card>

        {/* Current Location */}
        {/* <Card style={styles.locationCard}>
          <View style={styles.locationHeader}>
            <Ionicons name="location" size={20} color={theme.colors.primary} />
            <Text style={[styles.locationTitle, { color: theme.colors.text }]}>
              Current Location
            </Text>
          </View>
          <Text
            style={[styles.locationText, { color: theme.colors.gray }]}
            numberOfLines={2}
          >
            {address || "Location not available"}
          </Text>
          {!trackingEnabled && (
            <TouchableOpacity
              style={styles.enableLocationButton}
              onPress={toggleTracking}
            >
              <Text
                style={[
                  styles.enableLocationText,
                  { color: theme.colors.primary },
                ]}
              >
                Enable location tracking
              </Text>
            </TouchableOpacity>
          )}
        </Card> */}

        {/* Settings Menu */}
        <Card style={styles.workInfoCard}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            Work Information
          </Text>

          <View style={styles.workInfoGrid}>
            <View style={styles.workInfoItem}>
              <Text
                style={[styles.workInfoLabel, { color: theme.colors.gray }]}
              >
                Employee ID
              </Text>
              <Text
                style={[styles.workInfoValue, { color: theme.colors.text }]}
                numberOfLines={1}
              >
                {user?.uid?.slice(-8)?.toUpperCase() || "N/A"}
              </Text>
            </View>

            <View style={styles.workInfoItem}>
              <Text
                style={[styles.workInfoLabel, { color: theme.colors.gray }]}
              >
                Phone
              </Text>
              <Text
                style={[styles.workInfoValue, { color: theme.colors.text }]}
              >
                {userData?.phoneNumber || "Not provided"}
              </Text>
            </View>

            <View style={styles.workInfoItem}>
              <Text
                style={[styles.workInfoLabel, { color: theme.colors.gray }]}
              >
                Status
              </Text>
              <Text
                style={[styles.workInfoValue, { color: theme.colors.success }]}
              >
                {userData?.status || "Active"}
              </Text>
            </View>

            <View style={styles.workInfoItem}>
              <Text
                style={[styles.workInfoLabel, { color: theme.colors.gray }]}
              >
                Department
              </Text>
              <Text
                style={[styles.workInfoValue, { color: theme.colors.text }]}
              >
                Waste Collection
              </Text>
            </View>
          </View>
        </Card>
        <Card style={styles.menuCard}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            Settings & Tools
          </Text>

          {menuItems.map((item, index) => (
            <TouchableOpacity
              key={index}
              style={[
                styles.menuItem,
                {
                  borderBottomColor: theme.colors.border,
                  borderBottomWidth: index < menuItems.length - 1 ? 1 : 0,
                },
              ]}
              onPress={item.onPress}
            >
              <View style={styles.menuItemLeft}>
                <View
                  style={[
                    styles.menuIcon,
                    { backgroundColor: theme.colors.primary + "20" },
                  ]}
                >
                  <Ionicons
                    name={item.icon}
                    size={20}
                    color={theme.colors.primary}
                  />
                </View>

                <View style={styles.menuItemContent}>
                  <Text
                    style={[styles.menuItemTitle, { color: theme.colors.text }]}
                  >
                    {item.title}
                  </Text>
                  <Text
                    style={[
                      styles.menuItemSubtitle,
                      { color: theme.colors.gray },
                    ]}
                  >
                    {item.subtitle}
                  </Text>
                </View>
              </View>

              <View style={styles.menuItemRight}>
                {item.status && (
                  <View
                    style={[
                      styles.statusDot,
                      {
                        backgroundColor:
                          item.status === "connected"
                            ? theme.colors.success
                            : theme.colors.error,
                      },
                    ]}
                  />
                )}
                {item.rightElement || (
                  <Ionicons
                    name="chevron-forward"
                    size={20}
                    color={theme.colors.gray}
                  />
                )}
              </View>
            </TouchableOpacity>
          ))}
        </Card>

        {/* Work Information */}

        {/* Sign Out Button */}
        <Button
          onPress={handleSignOut}
          variant="danger"
          style={styles.signOutButton}
        >
          <Ionicons
            name="log-out"
            size={20}
            color="white"
            style={styles.signOutIcon}
          />
          <Text style={{ color: "white" }}>Sign Out</Text>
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
  profileCard: {
    marginBottom: 16,
    padding: 20,
  },
  profileHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16,
  },
  avatarText: {
    color: "white",
    fontSize: 20,
    fontWeight: "bold",
  },
  profileInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 4,
  },
  userEmail: {
    fontSize: 14,
    marginBottom: 4,
  },
  userRole: {
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
  },
  workStatus: {
    paddingTop: 16,
    borderTopWidth: 1,
  },
  statusRow: {
    flexDirection: "row",
    justifyContent: "space-around",
  },
  statusItem: {
    alignItems: "center",
    flex: 1,
  },
  statusLabel: {
    fontSize: 12,
    marginTop: 4,
    marginBottom: 2,
  },
  statusValue: {
    fontSize: 14,
    fontWeight: "600",
  },
  locationCard: {
    marginBottom: 16,
    padding: 16,
  },
  locationHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  locationTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginLeft: 8,
  },
  locationText: {
    fontSize: 14,
    marginBottom: 8,
  },
  enableLocationButton: {
    alignSelf: "flex-start",
  },
  enableLocationText: {
    fontSize: 14,
    fontWeight: "500",
  },
  menuCard: {
    marginBottom: 16,
    padding: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 16,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 16,
  },
  menuItemLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  menuIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  menuItemContent: {
    flex: 1,
  },
  menuItemTitle: {
    fontSize: 16,
    fontWeight: "500",
    marginBottom: 2,
  },
  menuItemSubtitle: {
    fontSize: 12,
  },
  menuItemRight: {
    flexDirection: "row",
    alignItems: "center",
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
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
  workInfoCard: {
    marginBottom: 16,
    padding: 16,
  },
  workInfoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  workInfoItem: {
    width: "50%",
    marginBottom: 16,
  },
  workInfoLabel: {
    fontSize: 12,
    marginBottom: 4,
  },
  workInfoValue: {
    fontSize: 14,
    fontWeight: "500",
  },
  helpCard: {
    marginBottom: 16,
    padding: 16,
  },
  helpItems: {
    gap: 4,
  },
  helpItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
  },
  helpText: {
    flex: 1,
    fontSize: 14,
    marginLeft: 12,
  },
  signOutButton: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  signOutIcon: {
    marginRight: 8,
  },
});

export default ProfileScreen;
