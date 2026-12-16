import { Text, View } from "react-native";
import { useTheme } from "../lib/theme";

export function Placeholder({ title }: { title: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: theme.background,
      }}
    >
      <Text style={{ color: theme.text, fontSize: 20, fontWeight: "700" }}>
        {title}
      </Text>
      <Text style={{ color: theme.muted, marginTop: 6 }}>Coming soon</Text>
    </View>
  );
}