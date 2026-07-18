import React, { useEffect, useState } from 'react';
import {
  Text,
  View,
  Pressable,
  Platform,
  StyleSheet,
  KeyboardAvoidingView,
  ScrollView
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AuthForm from '@/components/auth-form';

export default function ProfileScreen() {
  const [user, setUser] = useState<any>(null);

  const checkSession = async () => {
    try {
      const profile = await AsyncStorage?.getItem('arcops_profile');
      setUser(profile ? JSON.parse(profile) : null);
    } catch (e) {
      console.log('[Profile] Error loading profile session:', e);
    }
  };

  useEffect(() => { checkSession(); }, []);

  const handleLogout = async () => {
    try {
      await AsyncStorage?.removeItem('arcops_token');
      await AsyncStorage?.removeItem('arcops_profile');
      setUser(null);
    } catch (e) {
      console.log('[Profile] Error logging out user:', e);
    }
  };

  return (
    <SafeAreaView style={styles.safe} className="bg-black">
      {user ? (
        <View style={styles.centered} className="px-6">
          <View className="w-full max-w-[340px] bg-transparent border-2 border-[#ea7a53] rounded-3xl p-6 items-center">
            {/* Avatar */}
            <View className="w-20 h-20 rounded-full bg-[#ea7a531a] border-2 border-[#ea7a5340] items-center justify-center mb-5">
              <MaterialIcons name="verified-user" size={40} color="#ea7a53" />
            </View>

            <Text className="text-[24px] font-extrabold text-white text-center mb-1 tracking-tight">
              Welcome Back
            </Text>
            <Text className="text-sm text-[#ea7a53] text-center font-semibold mb-8">
              {user.email}
            </Text>

            {/* Sign out */}
            <Pressable
              onPress={handleLogout}
              style={({ pressed }) => [{ opacity: pressed ? 0.75 : 1 }]}
              className="w-36 bg-[#18181b] border border-[#27272a] rounded-xl py-2.5 items-center justify-center"
            >
              <View className="flex-row items-center gap-2">
                <MaterialIcons name="logout" size={14} color="#ef4444" />
                <Text className="text-[#ef4444] font-bold text-[14px]">Sign Out</Text>
              </View>
            </Pressable>
          </View>
        </View>
      ) : (
        <KeyboardAvoidingView
          style={styles.kav}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View className="w-full max-w-[340px] self-center bg-transparent border-2 border-[#ea7a53] rounded-3xl p-6">
              {/* Render Unified Form */}
              <AuthForm onSuccess={checkSession} />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  kav: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 40,
  },
});