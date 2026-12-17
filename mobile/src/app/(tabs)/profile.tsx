import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../context/auth";
import { useTheme } from "../../lib/theme";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

function InfoRow({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      <View style={[styles.rowIcon, { backgroundColor: theme.glow }]}>
        <Ionicons name={icon} size={18} color={theme.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: theme.muted, fontSize: 12 }}>{label}</Text>
        <Text style={[styles.rowValue, { color: theme.text }]}>{value}</Text>
      </View>
    </View>
  );
}

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  const initial = (user?.name || user?.email || "?").charAt(0).toUpperCase();
  const role = user?.role === "admin" ? "Admin" : "Staff";

  function confirmLogout() {
    Alert.alert("Log out", "Are you sure you want to log out?", [
      { text: "Cancel", style: "cancel" },
      { text: "Log out", style: "destructive", onPress: () => logout() },
    ]);
  }

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: theme.background, paddingTop: insets.top + 12 },
      ]}
    >
      <Text style={[styles.title, { color: theme.text }]}>Profile</Text>

      <Animated.View
        entering={FadeInDown.duration(400)}
        style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
      >
        <View style={styles.hero}>
          <LinearGradient colors={["#6366F1", "#8B5CF6"]} style={styles.avatar}>
            <Text style={styles.initial}>{initial}</Text>
          </LinearGradient>
          <Text style={[styles.name, { color: theme.text }]}>{user?.name}</Text>
          <View style={[styles.badge, { backgroundColor: theme.glow }]}>
            <Text style={{ color: theme.primary, fontWeight: "700", fontSize: 12 }}>
              {role.toUpperCase()}
            </Text>
          </View>
        </View>

        <View style={[styles.divider, { backgroundColor: theme.border }]} />

        <InfoRow icon="mail-outline" label="Email" value={user?.email ?? ""} />
        <InfoRow icon="shield-checkmark-outline" label="Role" value={role} />
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(100).duration(400)}>
        <Pressable
          onPress={confirmLogout}
          style={({ pressed }) => [
            styles.logout,
            {
              borderColor: theme.danger,
              backgroundColor: pressed ? `${theme.danger}22` : "transparent",
              transform: [{ scale: pressed ? 0.98 : 1 }],
            },
          ]}
        >
          <Ionicons name="log-out-outline" size={20} color={theme.danger} />
          <Text style={{ color: theme.danger, fontWeight: "700", fontSize: 16 }}>Log out</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 20 },
  title: { fontSize: 28, fontWeight: "800", marginBottom: 18 },
  card: { borderWidth: 1, borderRadius: 24, padding: 20 },
  hero: { alignItems: "center" },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  initial: { color: "#FFFFFF", fontSize: 36, fontWeight: "800" },
  name: { fontSize: 22, fontWeight: "800", marginTop: 14 },
  badge: { borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5, marginTop: 8 },
  divider: { height: 1, marginVertical: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  rowValue: { fontSize: 15, fontWeight: "600", marginTop: 2 },
  logout: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1.5,
    borderRadius: 14,
    paddingVertical: 14,
    marginTop: 18,
  },
});