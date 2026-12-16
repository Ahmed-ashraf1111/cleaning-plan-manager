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
import { api, ApiError } from "../../lib/api";
import { Theme, useTheme } from "../../lib/theme";
import { Room, RoomStatus } from "../../lib/types";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getPending, subscribeQueue } from "../../lib/queue";

const ROOMS_CACHE_KEY = "rooms_cache";

type StatusFilter = RoomStatus | "all";

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "due", label: "Due" },
  { key: "done", label: "Done" },
  { key: "overdue", label: "Overdue" },
];

function statusColor(theme: Theme, status: RoomStatus) {
  if (status === "done") return theme.success;
  if (status === "overdue") return theme.danger;
  return theme.warning;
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
      style={[
        styles.chip,
        {
          backgroundColor: active ? theme.primary : theme.card,
          borderColor: active ? theme.primary : theme.border,
        },
      ]}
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
    </Pressable>
  );
}

function RoomCard({ room }: { room: Room }) {
  const theme = useTheme();
  const color = statusColor(theme, room.status);
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.card, borderColor: theme.border },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text style={[styles.roomName, { color: theme.text }]}>{room.name}</Text>
        <Text style={{ color: theme.muted, marginTop: 4 }}>
          Floor {room.floor}  |  {room.windowStart} - {room.windowEnd}
        </Text>
      </View>
      <View style={[styles.badge, { borderColor: color }]}>
        <Text style={{ color, fontWeight: "700", fontSize: 12 }}>
          {room.status.toUpperCase()}
        </Text>
      </View>
    </View>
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
  title,
  body,
  actionLabel,
  onAction,
}: {
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.message}>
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

  const doneCount = (rooms ?? []).filter((r) => r.status === "done").length;
  const loading = rooms === null && !error;

  function renderBody() {
    if (loading) return <SkeletonList />;
    if (rooms === null) {
      return (
        <Message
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
        renderItem={({ item }) => <RoomCard room={item} />}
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
          <Text style={{ color: theme.muted, marginTop: 4 }}>
            {doneCount} of {rooms.length} cleaned
          </Text>
        ) : null}
      </View>

      {pendingCount > 0 ? (
        <View
          style={[
            styles.pending,
            { backgroundColor: theme.card, borderColor: theme.warning },
          ]}
        >
          <Text style={{ color: theme.warning, fontWeight: "700" }}>
            {pendingCount} pending sync
          </Text>
        </View>
      ) : null}

      <View style={{ paddingHorizontal: 20 }}>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search rooms"
          placeholderTextColor={theme.muted}
          style={[
            styles.search,
            { color: theme.text, backgroundColor: theme.card, borderColor: theme.border },
          ]}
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
  pending: {
    alignSelf: "flex-start",
    marginLeft: 20,
    marginBottom: 12,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  title: { fontSize: 28, fontWeight: "700" },
  search: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  chipRow: { flexGrow: 0, marginTop: 12 },
  chip: {
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
  },
  roomName: { fontSize: 17, fontWeight: "700" },
  badge: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  skeleton: { height: 74, borderWidth: 1, borderRadius: 14, marginBottom: 10 },
  message: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  retry: { marginTop: 16, borderRadius: 10, paddingHorizontal: 22, paddingVertical: 12 },
});