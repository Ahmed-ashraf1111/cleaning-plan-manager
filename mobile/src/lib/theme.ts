import { useColorScheme } from "react-native";

// Same colors as the web dashboard
const light = {
  background: "#F1F5F9",
  card: "#FFFFFF",
  text: "#0F172A",
  muted: "#64748B",
  border: "#E2E8F0",
  primary: "#0D9488",
  onPrimary: "#FFFFFF",
  danger: "#DC2626",
  warning: "#D97706",
  success: "#16A34A",
  input: "#F8FAFC",
  glow: "rgba(20, 184, 166, 0.14)",
  gradient: ["#14B8A6", "#10B981"] as [string, string],
};

const dark: typeof light = {
  background: "#020617",
  card: "#0F172A",
  text: "#F1F5F9",
  muted: "#94A3B8",
  border: "#1E293B",
  primary: "#2DD4BF",
  onPrimary: "#042F2E",
  danger: "#F87171",
  warning: "#FBBF24",
  success: "#4ADE80",
  input: "#020617",
  glow: "rgba(45, 212, 191, 0.12)",
  gradient: ["#2DD4BF", "#34D399"],
};

export type Theme = typeof light;

export function useTheme(): Theme {
  const scheme = useColorScheme();
  return scheme === "dark" ? dark : light;
}