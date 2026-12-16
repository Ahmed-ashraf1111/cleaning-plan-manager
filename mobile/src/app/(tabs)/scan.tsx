import { useCallback, useRef, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Theme, useTheme } from "../../lib/theme";
import { ChecklistItem, enqueueScan, syncPending } from "../../lib/queue";

type Stage = "scanning" | "confirm" | "saving" | "done";

const DEFAULT_CHECKLIST = [
  "Floor cleaned",
  "Bathroom cleaned",
  "Trash emptied",
  "Linen changed",
];

function newChecklist(): ChecklistItem[] {
  return DEFAULT_CHECKLIST.map((label) => ({ label, checked: false }));
}

function PrimaryButton({
  title,
  onPress,
  theme,
  disabled,
}: {
  title: string;
  onPress: () => void;
  theme: Theme;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.button, { backgroundColor: theme.primary, opacity: disabled ? 0.6 : 1 }]}
    >
      <Text style={{ color: theme.onPrimary, fontWeight: "700", fontSize: 16 }}>{title}</Text>
    </Pressable>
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
        <Text style={{ color: theme.text, fontSize: 18, fontWeight: "700" }}>
          Camera access needed
        </Text>
        <Text style={{ color: theme.muted, marginTop: 6, textAlign: "center" }}>
          Allow the camera to scan the QR code on each room.
        </Text>
        <PrimaryButton title="Allow camera" onPress={requestPermission} theme={theme} />
      </View>
    );
  }

  if (stage === "done") {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Text style={{ color: synced ? theme.success : theme.warning, fontSize: 22, fontWeight: "700" }}>
          {synced ? "Cleaning recorded" : "Saved offline"}
        </Text>
        <Text style={{ color: theme.muted, marginTop: 8, textAlign: "center" }}>
          {synced
            ? "The scan was sent to the server."
            : "No connection. It will sync automatically when you are back online."}
        </Text>
        <PrimaryButton title="Back to rooms" onPress={() => router.navigate("/rooms")} theme={theme} />
        <Pressable onPress={reset} style={{ marginTop: 14 }}>
          <Text style={{ color: theme.primary, fontWeight: "600" }}>Scan another room</Text>
        </Pressable>
      </View>
    );
  }

  if (stage === "confirm" || stage === "saving") {
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.background }}
        contentContainerStyle={{ padding: 20, paddingTop: insets.top + 16 }}
      >
        <Text style={{ color: theme.text, fontSize: 26, fontWeight: "700" }}>Confirm cleaning</Text>
        <Text style={{ color: theme.muted, marginTop: 4 }}>
          Room code {qrToken.slice(0, 8)}...
        </Text>

        <Text style={[styles.section, { color: theme.text }]}>Checklist (optional)</Text>
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          {checklist.map((item, i) => (
            <Pressable key={item.label} onPress={() => toggleItem(i)} style={styles.row}>
              <View
                style={[
                  styles.box,
                  {
                    borderColor: item.checked ? theme.primary : theme.border,
                    backgroundColor: item.checked ? theme.primary : "transparent",
                  },
                ]}
              >
                {item.checked ? (
                  <Text style={{ color: theme.onPrimary, fontWeight: "700", fontSize: 12 }}>OK</Text>
                ) : null}
              </View>
              <Text style={{ color: theme.text, fontSize: 16 }}>{item.label}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.section, { color: theme.text }]}>Photo (optional)</Text>
        {photoUri ? (
          <Image source={{ uri: photoUri }} style={styles.photo} />
        ) : null}
        <Pressable
          onPress={takePhoto}
          style={[styles.outline, { borderColor: theme.border, backgroundColor: theme.card }]}
        >
          <Text style={{ color: theme.text, fontWeight: "600" }}>
            {photoUri ? "Retake photo" : "Take a photo"}
          </Text>
        </Pressable>

        <PrimaryButton
          title={stage === "saving" ? "Saving..." : "Confirm"}
          onPress={confirm}
          theme={theme}
          disabled={stage === "saving"}
        />
        <Pressable onPress={reset} style={{ marginTop: 14, alignItems: "center" }}>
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
        <Text style={styles.title}>Scan room QR</Text>
        <Text style={styles.hint}>Point the camera at the code on the door</Text>
      </View>

      <View pointerEvents="none" style={[styles.frame, { borderColor: theme.primary }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  button: {
    marginTop: 20,
    borderRadius: 12,
    paddingHorizontal: 22,
    paddingVertical: 14,
    alignItems: "center",
  },
  top: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingBottom: 14,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  title: { color: "#fff", fontSize: 22, fontWeight: "700" },
  hint: { color: "#D1D5DB", marginTop: 4 },
  frame: {
    position: "absolute",
    top: "50%",
    left: "50%",
    width: 240,
    height: 240,
    marginTop: -120,
    marginLeft: -120,
    borderWidth: 3,
    borderRadius: 20,
  },
  section: { fontSize: 16, fontWeight: "700", marginTop: 24, marginBottom: 10 },
  card: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 6 },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 12, gap: 12 },
  box: {
    width: 26,
    height: 26,
    borderWidth: 2,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  photo: { width: "100%", height: 200, borderRadius: 14, marginBottom: 10 },
  outline: { borderWidth: 1, borderRadius: 12, paddingVertical: 13, alignItems: "center" },
});