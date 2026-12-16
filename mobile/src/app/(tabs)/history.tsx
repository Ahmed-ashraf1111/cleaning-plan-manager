import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, ApiError } from "../../lib/api";
import { useTheme } from "../../lib/theme";
import { ScanPage, ScanRecord } from "../../lib/types";

const PAGE_SIZE = 15;

function formatDate(iso: string) {
  const d = new Date(iso);
  const date = d.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const time = d.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${date}  |  ${time}`;
}

function ScanCard({ scan }: { scan: ScanRecord }) {
  const theme = useTheme();
  const done = scan.checklist.filter((c) => c.checked).length;
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.card, borderColor: theme.border },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text style={[styles.roomName, { color: theme.text }]}>
          {scan.rooms?.name ?? "Unknown room"}
        </Text>
        <Text style={{ color: theme.muted, marginTop: 4 }}>
          {formatDate(scan.scanned_at)}
        </Text>
        <Text style={{ color: theme.muted, marginTop: 2 }}>
          Checklist {done}/{scan.checklist.length}
          {scan.photo_url ? "  |  Photo attached" : ""}
        </Text>
      </View>
      <View style={[styles.badge, { borderColor: theme.success }]}>
        <Text style={{ color: theme.success, fontWeight: "700", fontSize: 12 }}>
          SYNCED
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

export default function HistoryScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  const [items, setItems] = useState<ScanRecord[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const fetchPage = useCallback(async (target: number) => {
    const data = await api<ScanPage>(`/scans/my?page=${target}&limit=${PAGE_SIZE}`);
    return data;
  }, []);

  const loadFirst = useCallback(async () => {
    try {
      const data = await fetchPage(1);
      setItems(data.items);
      setTotal(data.total);
      setPage(1);
      setError("");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong");
    }
  }, [fetchPage]);

  useFocusEffect(
    useCallback(() => {
      loadFirst();
    }, [loadFirst])
  );

  async function handleRefresh() {
    setRefreshing(true);
    await loadFirst();
    setRefreshing(false);
  }

  async function loadMore() {
    if (loadingMore || !items || items.length >= total) return;
    setLoadingMore(true);
    try {
      const data = await fetchPage(page + 1);
      setItems((current) => [...(current ?? []), ...data.items]);
      setTotal(data.total);
      setPage(page + 1);
    } catch {
      // Keep what is already shown, the next scroll will retry
    }
    setLoadingMore(false);
  }

  function renderBody() {
    if (items === null && !error) return <SkeletonList />;
    if (items === null) {
      return (
        <Message
          title="Could not load history"
          body={error}
          actionLabel="Try again"
          onAction={loadFirst}
        />
      );
    }
    return (
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <ScanCard scan={item} />}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, flexGrow: 1 }}
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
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
              Could not refresh. Showing the last loaded history.
            </Text>
          ) : undefined
        }
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator color={theme.primary} style={{ marginVertical: 16 }} />
          ) : undefined
        }
        ListEmptyComponent={
          <Message
            title="No cleanings yet"
            body="Scan a room QR code and your cleanings will show up here."
          />
        }
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.background, paddingTop: insets.top }}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.text }]}>History</Text>
        {items ? (
          <Text style={{ color: theme.muted, marginTop: 4 }}>
            {total} cleanings recorded
          </Text>
        ) : null}
      </View>
      <View style={{ flex: 1 }}>{renderBody()}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 14 },
  title: { fontSize: 28, fontWeight: "700" },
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
  skeleton: { height: 90, borderWidth: 1, borderRadius: 14, marginBottom: 10 },
  message: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  retry: { marginTop: 16, borderRadius: 10, paddingHorizontal: 22, paddingVertical: 12 },
});