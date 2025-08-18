"use client";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createStackNavigator } from "@react-navigation/stack";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../contexts/ThemeContext";

// Screens
import HomeScreen from "../screens/HomeScreen";
import ReceiptsScreen from "../screens/ReceiptsScreen";
import NewReceiptScreen from "../screens/NewReceiptScreen";
import InventoryScreen from "../screens/InventoryScreen";
import ProfileScreen from "../screens/ProfileScreen";
import ReceiptDetailsScreen from "../screens/ReceiptDetailsScreen";
import InventoryDetailsScreen from "../screens/InventoryDetailsScreen";
import SettingsScreen from "../screens/SettingsScreen";
import PrinterSetupScreen from "../screens/PrinterSetupScreen";

const Tab = createBottomTabNavigator();
const HomeStack = createStackNavigator();
const ReceiptStack = createStackNavigator();
const InventoryStack = createStackNavigator();
const ProfileStack = createStackNavigator();

const HomeStackScreen = () => (
  <HomeStack.Navigator
    screenOptions={{ headerTitleAlign: "center", headerShown: false }}
  >
    <HomeStack.Screen name="Dashboard" component={HomeScreen} />
  </HomeStack.Navigator>
);

const ReceiptStackScreen = () => (
  <ReceiptStack.Navigator
    screenOptions={{ headerTitleAlign: "center", headerShown: false }}
  >
    <ReceiptStack.Screen name="Receipts" component={ReceiptsScreen} />
    <ReceiptStack.Screen
      name="NewReceipt"
      component={NewReceiptScreen}
      options={{ title: "New Receipt" }}
    />
    <ReceiptStack.Screen
      name="ReceiptDetails"
      component={ReceiptDetailsScreen}
      options={{ title: "Receipt Details" }}
    />
  </ReceiptStack.Navigator>
);

const InventoryStackScreen = () => (
  <InventoryStack.Navigator
    screenOptions={{ headerTitleAlign: "center", headerShown: false }}
  >
    <InventoryStack.Screen name="Inventory" component={InventoryScreen} />
    <InventoryStack.Screen
      name="InventoryDetails"
      component={InventoryDetailsScreen}
      options={{ title: "Item Details" }}
    />
  </InventoryStack.Navigator>
);

const ProfileStackScreen = () => (
  <ProfileStack.Navigator
    screenOptions={{ headerTitleAlign: "center", headerShown: false }}
  >
    <ProfileStack.Screen name="Profile" component={ProfileScreen} />
    <ProfileStack.Screen name="Settings" component={SettingsScreen} />
    <ProfileStack.Screen
      name="PrinterSetup"
      component={PrinterSetupScreen}
      options={{ title: "Printer Setup" }}
    />
  </ProfileStack.Navigator>
);

const MainStack = () => {
  const { theme } = useTheme();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color, size }) => {
          let iconName;

          if (route.name === "Home") {
            iconName = focused ? "home" : "home-outline";
          } else if (route.name === "ReceiptStack") {
            iconName = focused ? "receipt" : "receipt-outline";
          } else if (route.name === "InventoryStack") {
            iconName = focused ? "cube" : "cube-outline";
          } else if (route.name === "ProfileStack") {
            iconName = focused ? "person" : "person-outline";
          }

          return <Ionicons name={iconName} size={size} color={color} />;
        },
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: "gray",
        headerShown: false,
        tabBarStyle: {
          backgroundColor: theme.dark ? theme.colors.card : "#fff", // dark mode support
          borderTopColor: theme.dark ? "#333" : "#ccc", // optional
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeStackScreen} />
      <Tab.Screen
        name="ReceiptStack"
        component={ReceiptStackScreen}
        options={{ title: "Receipts" }}
      />
      <Tab.Screen
        name="InventoryStack"
        component={InventoryStackScreen}
        options={{ title: "Inventory" }}
      />
      <Tab.Screen
        name="ProfileStack"
        component={ProfileStackScreen}
        options={{ title: "Profile" }}
      />
    </Tab.Navigator>
  );
};

export default MainStack;
