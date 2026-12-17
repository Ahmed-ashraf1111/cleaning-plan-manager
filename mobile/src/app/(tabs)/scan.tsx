import { useCallback, useEffect, useRef, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";
import { useTheme } from "../../lib/theme";
import { ChecklistItem, enqueueScan, syncPending } from "../../lib/queue";
import { Button } from "../../components/ui";

type Stage = "scanning" | "confirm" | "saving" | "done";

const DEFAULT_CHECKLIST = [
  "Floor cleaned",
  "Bathroom cleaned",
  "Trash emptied",
  "Linen changed",
];

const FRAME_SIZE = 240;

function newChecklist(): ChecklistItem[] {
  return DEFAULT_CHECKLIST.map((label) => ({ label, checked: false }));
}

// Corner marks with a line that moves up and down over the camera
function ScanFrame() {
  const theme = useTheme();
  const offset = useSharedValue(0);

  useEffect(() => {
    offset.value = withRepeat(withTiming(FRAME_SIZE - 32, { duration: 1800 }), -1, true);
  }, [offset]);

  const move = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }));
  const color = { borderColor: theme.primary };

  return (
    <View pointerEvents="none" style={styles.frame}>
      <View style={[styles.corner, styles.topLeft, color]} />
      <View style={[styles.corner, styles.topRight, color]} />
      <View style={[styles.corner, styles.bottomLeft, color]} />
      <View style={[styles.corner, styles.bottomRight, color]} />
      <Animated.View style={[styles.scanLine, { backgroundColor: theme.primary }, move]} />
    </View>
  );
}

export default function ScanScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();

  const [active, setActive] = useState(false);
  const [stage, setStage] = useState<Stage>("scanning");
  const [qrToken, setQrToken] = useState("");
  const [checklist, setChecklist] = useState<ChecklistItem[]>(newChecklist());
  const [photoUri, setPhotoUri] = useState<string | undefined>();
  const [synced, setSynced] = useState(false);
  const locked = useRef(false);

  function reset() {
    setStage("scanning");
    setQrToken("");
    setChecklist(newChecklist());
    setPhotoUri(undefined);
    setSynced(false);
    locked.current = false;
  }

  // Only keep the camera running while this tab is focused
  useFocusEffect(
    useCallback(() => {
      setActive(true);
      return () => {
        setActive(false);
        reset();
      };
    }, [])
  );

  function handleScan(data: string) {
    if (locked.current) return;
    locked.current = true;
    setQrToken(data.trim());
    setStage("confirm");
  }

  function toggleItem(index: number) {
    setChecklist((list) =>
      list.map((item, i) => (i === index ? { ...item, checked: !item.checked } : item))
    );
  }

  async function takePhoto() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchCameraAsync({ quality: 0.5 });
    if (!result.canceled) setPhotoUri(result.assets[0].uri);
  }

  async function confirm() {
    setStage("saving");
    // The scan is always stored locally first, so nothing is lost offline
    await enqueueScan(qrToken, checklist, photoUri);
    try {
      const sent = await syncPending();
      setSynced(sent > 0);
    } catch {
      setSynced(false);
    }
    setStage("done");
  }

  if (!permission) {
    return <View style={{ flex: 1, backgroundColor: theme.background }} />;
  }

  if (!permission.granted) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <View style={[styles.bigIcon, { backgroundColor: theme.glow }]}>
          <Ionicons name="camera-outline" size={40} color={theme.primary} />
        </View>
        <Text style={[styles.heading, { color: theme.text }]}>Camera access needed</Text>
        <Text style={[styles.body, { color: theme.muted }]}>
          Allow the camera to scan the QR code on each room.
        </Text>
        <View style={styles.fullWidth}>
          <Button title="Allow camera" onPress={requestPermission} />
        </View>
      </View>
    );
  }

  if (stage === "done") {
    const tone = synced ? theme.success : theme.warning;
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Animated.View
          entering={ZoomIn.duration(400)}
          style={[styles.bigIcon, { backgroundColor: `${tone}22` }]}
        >
          <Ionicons
            name={synced ? "checkmark-circle" : "cloud-offline"}
            size={48}
            color={tone}
          />
        </Animated.View>
        <Text style={[styles.heading, { color: tone }]}>
          {synced ? "Cleaning recorded" : "Saved offline"}
        </Text>
        <Text style={[styles.body, { color: theme.muted }]}>
          {synced
            ? "The scan was sent to the server."
            : "No connection. It will sync automatically when you are back online."}
        </Text>
        <View style={styles.fullWidth}>
          <Button title="Back to rooms" onPress={() => router.navigate("/rooms")} />
        </View>
        <Pressable onPress={reset} style={{ marginTop: 16 }}>
          <Text style={{ color: theme.primary, fontWeight: "600" }}>Scan another room</Text>
        </Pressable>
      </View>
    );
  }

  if (stage === "confirm" || stage === "saving") {
    const checkedCount = checklist.filter((item) => item.checked).length;
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.background }}
        contentContainerStyle={{ padding: 20, paddingTop: insets.top + 12, paddingBottom: 32 }}
      >
        <Text style={[styles.screenTitle, { color: theme.text }]}>Confirm cleaning</Text>
        <Text style={{ color: theme.muted, marginTop: 4 }}>
          Room code {qrToken.slice(0, 8)}...
        </Text>

        <Animated.View entering={FadeInDown.duration(400)}>
          <Text style={[styles.section, { color: theme.text }]}>
            Checklist (optional) · {checkedCount}/{checklist.length}
          </Text>
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            {checklist.map((item, i) => (
              <Pressable key={item.label} onPress={() => toggleItem(i)} style={styles.row}>
                <Ionicons
                  name={item.checked ? "checkmark-circle" : "ellipse-outline"}
                  size={26}
                  color={item.checked ? theme.primary : theme.muted}
                />
                <Text style={{ color: theme.text, fontSize: 16 }}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(100).duration(400)}>
          <Text style={[styles.section, { color: theme.text }]}>Photo (optional)</Text>
          {photoUri ? <Image source={{ uri: photoUri }} style={styles.photo} /> : null}
          <Pressable
            onPress={takePhoto}
            style={[styles.photoButton, { borderColor: theme.primary }]}
          >
            <Ionicons name="camera-outline" size={20} color={theme.primary} />
            <Text style={{ color: theme.primary, fontWeight: "700" }}>
              {photoUri ? "Retake photo" : "Take a photo"}
            </Text>
          </Pressable>
        </Animated.View>

        <View style={{ marginTop: 18 }}>
          <Button title="Confirm" onPress={confirm} loading={stage === "saving"} />
        </View>
        <Pressable onPress={reset} style={{ marginTop: 16, alignItems: "center" }}>
          <Text style={{ color: theme.muted, fontWeight: "600" }}>Cancel</Text>
        </Pressable>
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      {active ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={({ data }) => handleScan(data)}
        />
      ) : null}

      <View style={[styles.top, { paddingTop: insets.top + 12 }]}>
        <LinearGradient colors={theme.gradient} style={styles.topIcon}>
          <Ionicons name="qr-code-outline" size={22} color="#FFFFFF" />
        </LinearGradient>
        <View>
          <Text style={styles.title}>Scan room QR</Text>
          <Text style={styles.hint}>Point the camera at the code on the door</Text>
        </View>
      </View>

      <ScanFrame />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  fullWidth: { width: "100%", marginTop: 24 },
  bigIcon: {
    width: 92,
    height: 92,
    borderRadius: 46,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  heading: { fontSize: 22, fontWeight: "800", textAlign: "center" },
  body: { marginTop: 8, textAlign: "center" },
  screenTitle: { fontSize: 28, fontWeight: "800" },
  section: { fontSize: 16, fontWeight: "700", marginTop: 22, marginBottom: 10 },
  card: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 6 },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 12, gap: 12 },
  photo: { width: "100%", height: 200, borderRadius: 18, marginBottom: 10 },
  photoButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderRadius: 14,
    paddingVertical: 14,
  },
  top: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 14,
    backgroundColor: "rgba(2,6,23,0.7)",
  },
  topIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { color: "#FFFFFF", fontSize: 20, fontWeight: "800" },
  hint: { color: "#CBD5E1", marginTop: 2, fontSize: 13 },
  frame: {
    position: "absolute",
    top: "50%",
    left: "50%",
    width: FRAME_SIZE,
    height: FRAME_SIZE,
    marginTop: -FRAME_SIZE / 2,
    marginLeft: -FRAME_SIZE / 2,
  },
  corner: { position: "absolute", width: 44, height: 44 },
  topLeft: { top: 0, left: 0, borderTopWidth: 5, borderLeftWidth: 5, borderTopLeftRadius: 20 },
  topRight: { top: 0, right: 0, borderTopWidth: 5, borderRightWidth: 5, borderTopRightRadius: 20 },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 5,
    borderLeftWidth: 5,
    borderBottomLeftRadius: 20,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 5,
    borderRightWidth: 5,
    borderBottomRightRadius: 20,
  },
  scanLine: { position: "absolute", top: 16, left: 16, right: 16, height: 2, borderRadius: 1 },
});