import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Reanimated, { FadeInDown } from "react-native-reanimated";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api, ApiError } from "../../lib/api";
import { Theme, useTheme } from "../../lib/theme";
import { Room, RoomStatus } from "../../lib/types";
import NetInfo from "@react-native-community/netinfo";
import { getPending, subscribeQueue } from "../../lib/queue";
import { notifyOverdue } from "../../lib/notify";

const ROOMS_CACHE_KEY = "rooms_cache";

type StatusFilter = RoomStatus | "all";
type IconName = React.ComponentProps<typeof Ionicons>["name"];

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "due", label: "Due" },
  { key: "done", label: "Done" },
  { key: "overdue", label: "Overdue" },
];

// Color, icon and gradient for each room status
function statusStyle(theme: Theme, status: RoomStatus) {
  if (status === "done") {
    return {
      color: theme.success,
      icon: "checkmark-circle" as IconName,
      gradient: ["#14B8A6", "#10B981"] as [string, string],
    };
  }
  if (status === "overdue") {
    return {
      color: theme.danger,
      icon: "alert-circle" as IconName,
      gradient: ["#EF4444", "#F97316"] as [string, string],
    };
  }
  return {
    color: theme.warning,
    icon: "time" as IconName,
    gradient: ["#F59E0B", "#FBBF24"] as [string, string],
  };
}

function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.95 : 1 }] })}
    >
      <LinearGradient
        colors={active ? theme.gradient : [theme.card, theme.card]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[styles.chip, { borderColor: active ? "transparent" : theme.border }]}
      >
        <Text
          style={{
            color: active ? theme.onPrimary : theme.text,
            fontWeight: "600",
            fontSize: 13,
          }}
        >
          {label}
        </Text>
      </LinearGradient>
    </Pressable>
  );
}

function RoomCard({ room, index }: { room: Room; index: number }) {
  const theme = useTheme();
  const look = statusStyle(theme, room.status);
  return (
    <Reanimated.View entering={FadeInDown.delay(Math.min(index, 6) * 60).duration(400)}>
      <Pressable
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: theme.card,
            borderColor: pressed ? theme.primary : theme.border,
            transform: [{ scale: pressed ? 0.98 : 1 }],
          },
        ]}
      >
        <LinearGradient
          colors={look.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.topLine}
        />
        <View style={styles.cardRow}>
          <LinearGradient colors={look.gradient} style={styles.iconBox}>
            <Ionicons name="bed-outline" size={22} color="#FFFFFF" />
          </LinearGradient>
          <View style={{ flex: 1 }}>
            <Text style={[styles.roomName, { color: theme.text }]}>{room.name}</Text>
            <Text style={{ color: theme.muted, marginTop: 4, fontSize: 13 }}>
              Floor {room.floor} · {room.windowStart} - {room.windowEnd}
            </Text>
          </View>
          <View style={[styles.badge, { backgroundColor: `${look.color}22` }]}>
            <Ionicons name={look.icon} size={14} color={look.color} />
            <Text style={{ color: look.color, fontWeight: "700", fontSize: 12 }}>
              {room.status.toUpperCase()}
            </Text>
          </View>
        </View>
      </Pressable>
    </Reanimated.View>
  );
}

function SkeletonList() {
  const theme = useTheme();
  const opacity = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.4, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <View style={{ paddingHorizontal: 20 }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Animated.View
          key={i}
          style={[
            styles.skeleton,
            { backgroundColor: theme.card, borderColor: theme.border, opacity },
          ]}
        />
      ))}
    </View>
  );
}

function Message({
  icon,
  title,
  body,
  actionLabel,
  onAction,
}: {
  icon: IconName;
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.message}>
      <View style={[styles.messageIcon, { backgroundColor: theme.glow }]}>
        <Ionicons name={icon} size={30} color={theme.primary} />
      </View>
      <Text style={{ color: theme.text, fontSize: 18, fontWeight: "700" }}>{title}</Text>
      <Text style={{ color: theme.muted, marginTop: 6, textAlign: "center" }}>{body}</Text>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          style={[styles.retry, { backgroundColor: theme.primary }]}
        >
          <Text style={{ color: theme.onPrimary, fontWeight: "700" }}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export default function RoomsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [floor, setFloor] = useState<number | "all">("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [pendingCount, setPendingCount] = useState(0);

  // Keep the pending-sync badge in step with the offline queue
  useEffect(() => {
    const update = () => {
      getPending().then((list) => setPendingCount(list.length));
    };
    update();
    return subscribeQueue(update);
  }, []);

  const load = useCallback(async () => {
    try {
      const data = await api<Room[]>("/rooms/my");
      setRooms(data);
      setError("");
      AsyncStorage.setItem(ROOMS_CACHE_KEY, JSON.stringify(data)).catch(() => {});
            notifyOverdue(data).catch(() => {});
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong");
      // Fall back to the last saved list so the screen still works offline
      const cached = await AsyncStorage.getItem(ROOMS_CACHE_KEY).catch(() => null);
      if (cached) setRooms((current) => current ?? JSON.parse(cached));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );
  // The focus event can be missed right after login, so also load on mount
  useEffect(() => {
    load();
  }, [load]);

  // Keep trying every 3 seconds while the error message is showing
  useEffect(() => {
    if (!error) return;
    const timer = setInterval(() => {
      load();
    }, 3000);
    return () => clearInterval(timer);
  }, [error, load]);

  // Reload the rooms when a queued scan finishes syncing
  useEffect(() => {
    return subscribeQueue(() => {
      load();
    });
  }, [load]);

  // Reload the rooms as soon as the connection comes back
  useEffect(() => {
    return NetInfo.addEventListener((state) => {
      if (state.isConnected && state.isInternetReachable !== false) {
        load();
      }
    });
  }, [load]);
  async function handleRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const floors = useMemo(
    () => Array.from(new Set((rooms ?? []).map((r) => r.floor))).sort((a, b) => a - b),
    [rooms]
  );

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (rooms ?? []).filter(
      (r) =>
        (floor === "all" || r.floor === floor) &&
        (status === "all" || r.status === status) &&
        (!term || r.name.toLowerCase().includes(term))
    );
  }, [rooms, search, floor, status]);

  const total = rooms?.length ?? 0;
  const doneCount = (rooms ?? []).filter((r) => r.status === "done").length;
  const percent = total ? Math.round((doneCount / total) * 100) : 0;
  const loading = rooms === null && !error;

  function renderBody() {
    if (loading) return <SkeletonList />;
    if (rooms === null) {
      return (
        <Message
          icon="cloud-offline-outline"
          title="Could not load rooms"
          body={error}
          actionLabel="Try again"
          onAction={load}
        />
      );
    }
    return (
      <FlatList
        data={visible}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => <RoomCard room={item} index={index} />}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, flexGrow: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={theme.primary}
          />
        }
        ListHeaderComponent={
          error ? (
            <Text style={{ color: theme.danger, marginBottom: 10 }}>
              Offline or server unreachable. Showing the last loaded rooms.
            </Text>
          ) : undefined
        }
        ListEmptyComponent={
          <Message
            icon="search-outline"
            title="No rooms found"
            body="Try changing the search or filters."
          />
        }
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.background, paddingTop: insets.top }}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.text }]}>Today's Rooms</Text>
        {rooms ? (
          <>
            <Text style={{ color: theme.muted, marginTop: 4 }}>
              {doneCount} of {total} cleaned
            </Text>
            <View style={[styles.progressTrack, { backgroundColor: theme.border }]}>
              <LinearGradient
                colors={theme.gradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={[styles.progressFill, { width: `${percent}%` }]}
              />
            </View>
          </>
        ) : null}
      </View>

      {pendingCount > 0 ? (
        <View
          style={[
            styles.pending,
            { backgroundColor: `${theme.warning}22`, borderColor: theme.warning },
          ]}
        >
          <Ionicons name="cloud-upload-outline" size={16} color={theme.warning} />
          <Text style={{ color: theme.warning, fontWeight: "700" }}>
            {pendingCount} pending sync
          </Text>
        </View>
      ) : null}

      <View
        style={[styles.search, { backgroundColor: theme.card, borderColor: theme.border }]}
      >
        <Ionicons name="search-outline" size={18} color={theme.muted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search rooms"
          placeholderTextColor={theme.muted}
          style={[styles.searchInput, { color: theme.text }]}
        />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipRow}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
      >
        <Chip label="All floors" active={floor === "all"} onPress={() => setFloor("all")} />
        {floors.map((f) => (
          <Chip key={f} label={`Floor ${f}`} active={floor === f} onPress={() => setFloor(f)} />
        ))}
      </ScrollView>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipRow}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
      >
        {STATUS_FILTERS.map((s) => (
          <Chip
            key={s.key}
            label={s.label}
            active={status === s.key}
            onPress={() => setStatus(s.key)}
          />
        ))}
      </ScrollView>

      <View style={{ flex: 1, marginTop: 14 }}>{renderBody()}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 14 },
  title: { fontSize: 28, fontWeight: "800" },
  progressTrack: { height: 6, borderRadius: 3, marginTop: 10, overflow: "hidden" },
  progressFill: { height: 6, borderRadius: 3 },
  pending: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    marginLeft: 20,
    marginBottom: 12,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 20,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
  },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 16 },
  chipRow: { flexGrow: 0, marginTop: 12 },
  chip: {
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    marginBottom: 12,
    overflow: "hidden",
  },
  topLine: { height: 4 },
  cardRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  roomName: { fontSize: 17, fontWeight: "700" },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  skeleton: { height: 76, borderWidth: 1, borderRadius: 18, marginBottom: 12 },
  message: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  messageIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  retry: { marginTop: 16, borderRadius: 12, paddingHorizontal: 22, paddingVertical: 12 },
});