import { Text, View } from "react-native";
import { useAuth } from "../../context/auth";
import { useTheme } from "../../lib/theme";
import { Button } from "../../components/ui";

export default function HomeScreen() {
  const { user, logout } = useAuth();
  const theme = useTheme();

  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        backgroundColor: theme.background,
      }}
    >
      <Text style={{ color: theme.text, fontSize: 22, fontWeight: "700" }}>
        Welcome, {user?.name}
      </Text>
      <Text style={{ color: theme.muted, marginTop: 6, marginBottom: 24 }}>
        {user?.email}
      </Text>
      <View style={{ width: "100%" }}>
        <Button title="Log out" onPress={logout} />
      </View>
    </View>
  );
}