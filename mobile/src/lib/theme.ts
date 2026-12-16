import { useColorScheme } from "react-native";

const light = {
  background: "#F5F7FA",
  card: "#FFFFFF",
  text: "#111827",
  muted: "#6B7280",
  border: "#E5E7EB",
  primary: "#0F766E",
  onPrimary: "#FFFFFF",
  danger: "#DC2626",
  warning: "#D97706",
  success: "#16A34A",
};

const dark = {
  background: "#0B1220",
  card: "#151E2E",
  text: "#F3F4F6",
  muted: "#9CA3AF",
  border: "#263246",
  primary: "#2DD4BF",
  onPrimary: "#062B27",
  danger: "#F87171",
  warning: "#FBBF24",
  success: "#4ADE80",
};

export type Theme = typeof light;

export function useTheme(): Theme {
  const scheme = useColorScheme();
  return scheme === "dark" ? dark : light;
}