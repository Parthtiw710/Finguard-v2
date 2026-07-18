import MessageModal from '@/components/message-modal';
import { useEffect, useState, useCallback } from 'react';
import { Pressable, ScrollView, Text, View, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { 
  initDatabase, 
  getAllMessagesFromDatabase, 
  clearAllMessagesFromDatabase,
  DBMessage
} from '@/utils/database';
import { fetchLatestMessage, sendUserAction, API_URL } from '@/utils/api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { registerForPushNotificationsAsync, setupNotificationListeners } from '@/utils/notifications';

export default function HomeScreen() {
  const [allMessages, setAllMessages] = useState<DBMessage[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  // Load saved alerts from the SQLite database
  const loadMessagesFromDB = useCallback(() => {
    try {
      const stored = getAllMessagesFromDatabase();
      console.log('[Home] Loaded messages from SQLite:', stored.length);
      setAllMessages(stored);
    } catch (error) {
      console.log('[Home] Failed to load from SQLite:', error);
    }
  }, []);

  // Check the backend server for any new alerts
  const triggerFetch = useCallback(async () => {
    console.log('[Home] Fetching latest message from server...');
    await fetchLatestMessage();
    loadMessagesFromDB();
  }, [loadMessagesFromDB]);

  // Pull-to-refresh handler
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await triggerFetch();
    setRefreshing(false);
  }, [triggerFetch]);

  // Initialize DB, notifications and fetch once on mount
  useEffect(() => {
    initDatabase();
    loadMessagesFromDB();
    triggerFetch();

    // Register push notification permissions & retrieve/save token
    const registerPushToken = async () => {
      try {
        const token = await registerForPushNotificationsAsync();
        if (token) {
          const profileStr = await AsyncStorage.getItem('arcops_profile');
          if (profileStr) {
            const profile = JSON.parse(profileStr);
            console.log('[Home] Registering push token on backend...', token, profile);
            await fetch(`${API_URL}/api/auth/save-push-token`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                email: profile.email,
                userId: profile.user_id,
                pushToken: token
              })
            });
          } else {
            console.log('[Home] Registering push token globally (no user)...', token);
            await fetch(`${API_URL}/api/auth/save-push-token`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                pushToken: token
              })
            });
          }
        }
      } catch (err) {
        console.error('[Home] Failed to register push token:', err);
      }
    };

    registerPushToken();

    // Set up listeners for incoming notifications
    const removeListeners = setupNotificationListeners(() => {
      console.log('[Home] Notification received, reloading messages from SQLite...');
      loadMessagesFromDB();
    });

    return () => {
      removeListeners();
    };
  }, [loadMessagesFromDB, triggerFetch]);

  // Handle user clicks on the MessageModal card buttons
  const handleButtonClick = async (choice: boolean, messageId: number) => {
    console.log(`[Home] Button clicked: ${choice ? 'Fix Now' : 'Leave'} for message ID ${messageId}`);
    
    // 1. Update SQLite state and POST choice to the server
    await sendUserAction(messageId, choice);
    
    // 2. Refresh the UI from SQLite
    loadMessagesFromDB();
  };

  // Clear SQLite history
  const handleClearMessages = () => {
    clearAllMessagesFromDatabase();
    setAllMessages([]);
  };

  return (
    <SafeAreaView className='bg-black flex-1'>
      <ScrollView 
        style={{ paddingHorizontal: 16, paddingTop: 16 }}
        refreshControl={
          <RefreshControl 
            refreshing={refreshing} 
            onRefresh={handleRefresh} 
            tintColor="#ea7a53" 
            colors={["#ea7a53"]}
          />
        }
      >
        {/* Header Section */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <Text className='text-3xl font-bold text-white'>Finguard Alerts</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              onPress={triggerFetch}
              style={{
                backgroundColor: '#374151',
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 8
              }}
            >
              <Text style={{ color: '#fff', fontSize: 12, fontWeight: 'bold' }}>Refresh</Text>
            </Pressable>
            <Pressable
              onPress={handleClearMessages}
              style={{
                backgroundColor: '#dc2626',
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 8
              }}
            >
              <Text style={{ color: '#fff', fontSize: 12, fontWeight: 'bold' }}>Clear</Text>
            </Pressable>
          </View>
        </View>

        <Text style={{ color: '#9CA3AF', fontSize: 13, marginBottom: 16 }}>
          Local Stored Alerts: {allMessages.length}
        </Text>
        
        {/* Alerts List */}
        {allMessages.length > 0 ? (
          <View style={{ marginTop: 8, marginBottom: 40 }}>
            {allMessages.map((item) => (
              <View key={item.id} style={{ marginBottom: 16 }}>
                <MessageModal 
                  message={item.message} 
                  buttons={item.button}
                  clicked={item.userclicked !== null}
                  clickedButton={item.userclicked === 1 ? 'Fix Now' : (item.userclicked === 0 ? 'Leave' : null)}
                  onClicked={(btn: string) => handleButtonClick(btn === 'Fix Now', item.id)}
                />
                <Text style={{ color: '#6B7280', fontSize: 11, marginTop: 8, paddingHorizontal: 4 }}>
                  Received: {new Date(item.timestamp).toLocaleString()}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: 80 }}>
            <Text style={{ color: '#4B5563', fontSize: 16, textAlign: 'center' }}>
              No alerts found locally.
            </Text>
            <Text style={{ color: '#6B7280', fontSize: 12, textAlign: 'center', marginTop: 8 }}>
              Pull down to refresh or click &quot;Refresh&quot; to check the server.
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
