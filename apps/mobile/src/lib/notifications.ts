import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { api } from "./api";

/**
 * Asks for permission and saves this phone's Firebase token. Returns a message when it could
 * not be done. It needs a build made with the project's google-services.json: Expo Go cannot
 * receive Firebase notifications.
 */
export async function enableReminders(token: string): Promise<string | null> {
  try {
    if (!Device.isDevice) return "Reminders need a real phone.";
    const asked = await Notifications.requestPermissionsAsync();
    if (!asked.granted) return "Notifications are blocked. Allow them in the phone's settings.";
    const device = await Notifications.getDevicePushTokenAsync();
    await api.registerDevice(token, String(device.data));
    return null;
  } catch {
    return "Reminders are not available in this build of the app.";
  }
}
