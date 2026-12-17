import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Room } from "./types";

// Local notifications only, they are created by the app on the phone
const NOTIFIED_KEY = "overdue_notified";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Stops two loads at the same time from sending the same alert twice
let busy = false;

export async function notifyOverdue(rooms: Room[]) {
  const overdue = rooms.filter((r) => r.status === "overdue");
  if (busy || overdue.length === 0) return;
  busy = true;

  try {
    // Each room is announced once per day
    const today = new Date().toDateString();
    const saved = await AsyncStorage.getItem(NOTIFIED_KEY);
    const parsed = saved ? JSON.parse(saved) : null;
    const notified: string[] = parsed?.date === today ? parsed.ids : [];

    const fresh = overdue.filter((r) => !notified.includes(r.id));
    if (fresh.length === 0) return;

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "Overdue rooms",
        importance: Notifications.AndroidImportance.HIGH,
      });
    }

    const permission = await Notifications.requestPermissionsAsync();
    if (!permission.granted) return;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: fresh.length === 1 ? "Room overdue" : `${fresh.length} rooms overdue`,
        body: fresh.map((r) => r.name).join(", ") + (fresh.length === 1 ? " is" : " are") + " past the cleaning window",
        sound: true,
      },
      trigger: null,
    });

    await AsyncStorage.setItem(
      NOTIFIED_KEY,
      JSON.stringify({ date: today, ids: [...notified, ...fresh.map((r) => r.id)] })
    );
  } finally {
    busy = false;
  }
}