import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { ColorValue } from "react-native";
import { useTheme } from "../../lib/theme";

// Make the Rooms tab the default one when the tabs open
export const unstable_settings = {
  anchor: "rooms",
};

type IconName = React.ComponentProps<typeof Ionicons>["name"];

function icon(name: IconName) {
  return ({ color, size }: { color: ColorValue; size: number }) => (
    <Ionicons name={name} size={size} color={color as string} />
  );
}

export default function TabsLayout() {
  const theme = useTheme();

  return (
    <Tabs
      backBehavior="initialRoute"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.muted,
        tabBarStyle: {
          backgroundColor: theme.card,
          borderTopColor: theme.border,
        },
      }}
    >
      <Tabs.Screen name="rooms" options={{ title: "Rooms", tabBarIcon: icon("bed-outline") }} />
      <Tabs.Screen name="scan" options={{ title: "Scan", tabBarIcon: icon("qr-code-outline") }} />
      <Tabs.Screen name="history" options={{ title: "History", tabBarIcon: icon("time-outline") }} />
      <Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: icon("person-outline") }} />
    </Tabs>
  );
}