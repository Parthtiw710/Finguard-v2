import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { saveMessageToDatabase } from './database';

// Configure notification behavior for foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function registerForPushNotificationsAsync() {
  let token;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#FF231F7C',
    });
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') {
    console.log('[Notifications] Permission not granted for push notifications!');
    return null;
  }

  try {
    if (Platform.OS === 'android') {
      token = (await Notifications.getDevicePushTokenAsync()).data;
      console.log('[Notifications] Native Android FCM Token:', token);
    } else {
      token = (await Notifications.getExpoPushTokenAsync({
        projectId: 'f0373989-98b8-4dd1-be95-e2c61680cd30'
      })).data;
      console.log('[Notifications] Expo Push Token:', token);
    }
  } catch (error) {
    console.error('[Notifications] Error getting push token:', error);
  }

  return token;
}

export function setupNotificationListeners(onMessageReceived: () => void) {
  // Listen for incoming notifications when the app is in the foreground
  const foregroundSubscription = Notifications.addNotificationReceivedListener(notification => {
    console.log('[Notifications] Foreground notification received:', notification);
    const data = notification.request.content.data;
    
    if (data && data.message) {
      try {
        saveMessageToDatabase({
          message: data.message as string,
          button: data.button === 'true' || data.button === true || data.button === 1,
          timestamp: (data.timestamp as string) || new Date().toISOString()
        });
        onMessageReceived();
      } catch (err) {
        console.error('[Notifications] Failed to save foreground notification to SQLite:', err);
      }
    }
  });

  // Listen for when a user interacts with a notification (taps it from background/killed state)
  const responseSubscription = Notifications.addNotificationResponseReceivedListener(response => {
    console.log('[Notifications] Notification response received (user tapped):', response);
    const data = response.notification.request.content.data;

    if (data && data.message) {
      try {
        saveMessageToDatabase({
          message: data.message as string,
          button: data.button === 'true' || data.button === true || data.button === 1,
          timestamp: (data.timestamp as string) || new Date().toISOString()
        });
        onMessageReceived();
      } catch (err) {
        console.error('[Notifications] Failed to save tapped notification to SQLite:', err);
      }
    }
  });

  return () => {
    foregroundSubscription.remove();
    responseSubscription.remove();
  };
}
