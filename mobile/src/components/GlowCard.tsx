import { ReactNode, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "../lib/theme";

// Card with a light beam that rotates around its border, like the dashboard login
export function GlowCard({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const angle = useSharedValue(0);

  useEffect(() => {
    angle.value = withRepeat(withTiming(360, { duration: 2500, easing: Easing.linear }), -1);
  }, [angle]);

  const spin = useAnimatedStyle(() => ({
    transform: [{ rotate: `${angle.value}deg` }],
  }));

  return (
    <View style={[styles.shadow, { backgroundColor: theme.card }]}>
      <View style={[styles.frame, { backgroundColor: theme.border }]}>
        <Animated.View style={[styles.spinner, spin]}>
          <LinearGradient
            colors={["transparent", "#14B8A6", "#8B5CF6", "#22D3EE"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.beam}
          />
        </Animated.View>
        <View style={[styles.inner, { backgroundColor: theme.card }]}>{children}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: {
    borderRadius: 24,
    shadowColor: "#14B8A6",
    shadowOpacity: 0.45,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  frame: {
    borderRadius: 24,
    padding: 3,
    overflow: "hidden",
  },
  spinner: {
    position: "absolute",
    width: 900,
    height: 900,
    top: "50%",
    left: "50%",
    marginTop: -450,
    marginLeft: -450,
  },
  beam: {
    position: "absolute",
    top: 0,
    left: "50%",
    width: "50%",
    height: "50%",
  },
  inner: {
    borderRadius: 21,
    padding: 20,
  },
});