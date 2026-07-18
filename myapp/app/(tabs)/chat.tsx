import React, { useState, useRef, useEffect } from 'react';
import {
  Text,
  View,
  TextInput,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  ActivityIndicator,
  StyleSheet
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from '../../utils/api';

interface Message {
  id: string;
  text: string;
  sender: 'user' | 'bot';
  timestamp: Date;
  isTyping?: boolean;
}

export default function ChatScreen() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollViewRef = useRef<ScrollView>(null);
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showSubscription = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setKeyboardVisible(true)
    );
    const hideSubscription = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardVisible(false)
    );
    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  const tabBarHeightContext = React.useContext(BottomTabBarHeightContext);
  const tabBarHeight = tabBarHeightContext ?? (65 + Math.max(insets.bottom, 16));

  const bottomPadding = keyboardVisible ? 20 : tabBarHeight + 16;

  const scrollToBottom = () => {
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const parseMessage = (text: string, isUser: boolean) => {
    if (!text) return null;
    const parts = text.split(/(`[^`]+`)/);
    return parts.map((part, index) => {
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <Text
            key={index}
            style={{
              color: isUser ? '#ffffff' : '#ea7a53',
              fontWeight: 'bold',
              textDecorationLine: isUser ? 'underline' : 'none'
            }}
          >
            {part.slice(1, -1)}
          </Text>
        );
      }
      return (
        <Text key={index} style={{ color: isUser ? '#ffffff' : '#e4e4e7' }}>
          {part}
        </Text>
      );
    });
  };

  const handleSendMessage = async () => {
    if (!inputText.trim()) return;

    const userMsgText = inputText.trim();
    setInputText('');
    setLoading(true);

    const userMessage: Message = {
      id: Math.random().toString(),
      text: userMsgText,
      sender: 'user',
      timestamp: new Date()
    };

    setMessages(prev => [
      ...prev,
      userMessage,
      {
        id: 'typing',
        text: '',
        sender: 'bot',
        timestamp: new Date(),
        isTyping: true
      }
    ]);

    try {
      let profile = null;
      try {
        const profileStr = await AsyncStorage.getItem('arcops_profile');
        if (profileStr) {
          profile = JSON.parse(profileStr);
        }
      } catch (err) {
        console.log('[Chat] Failed to load user profile from AsyncStorage:', err);
      }

      const response = await fetch(`${API_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMsgText,
          userId: profile?.user_id || null,
          email: profile?.email || null
        })
      });

      const data = await response.json();
      const botReply = data?.bot_message || 'bot is talking';

      // Typewriter streaming effect
      let typedText = '';
      let charIndex = 0;
      
      // Convert 'typing' placeholder into an active typewriter target
      setMessages(prev =>
        prev.map(msg =>
          msg.id === 'typing'
            ? {
              id: 'typing_stream',
              text: '',
              sender: 'bot',
              timestamp: new Date()
            }
            : msg
        )
      );

      const timer = setInterval(() => {
        if (charIndex < botReply.length) {
          typedText += botReply[charIndex];
          setMessages(prev =>
            prev.map(msg =>
              msg.id === 'typing_stream'
                ? { ...msg, text: typedText }
                : msg
            )
          );
          charIndex++;
        } else {
          clearInterval(timer);
          // Finalize ID to mark typing as complete
          setMessages(prev =>
            prev.map(msg =>
              msg.id === 'typing_stream'
                ? { ...msg, id: Math.random().toString() }
                : msg
            )
          );
        }
      }, 15); // 15ms per character delay for smooth flow

    } catch (error) {
      console.log('[Chat] Error communicating with bot server:', error);
      setMessages(prev =>
        prev.map(msg =>
          msg.id === 'typing'
            ? {
              id: Math.random().toString(),
              text: 'Could not connect to service. Please make sure the `simulation server` is running.',
              sender: 'bot',
              timestamp: new Date()
            }
            : msg
        )
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <View className="flex-row items-center border-b border-[#18181b] px-5 py-4 bg-[#09090b] gap-3">
        <View className="w-10 h-10 rounded-full bg-[#ea7a531a] items-center justify-center border border-[#ea7a5340]">
          <Image
            source={require('@/assets/images/bot.svg')}
            style={{ width: 22, height: 22 }}
            contentFit="contain"
          />
        </View>
        <View>
          <Text className="text-white font-extrabold text-base tracking-tight">
            Finguard Bot
          </Text>
          <Text className="text-[#ea7a53] text-[11px] font-semibold">Online & Secure</Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.kav}
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onContentSizeChange={scrollToBottom}
        >
          {messages.map(item => {
            const isUser = item.sender === 'user';

            if (isUser) {
              return (
                <View
                  key={item.id}
                  className="max-w-[80%] self-end my-2.5 rounded-2xl px-4 py-3 bg-[#ea7a53] border border-[#ea7a53]"
                  style={styles.userBubble}
                >
                  <Text className="text-white text-[15px] leading-[22px]">
                    {parseMessage(item.text, true)}
                  </Text>
                </View>
              );
            }

            return (
              <View
                key={item.id}
                className="flex-row items-start gap-2.5 my-2.5 max-w-[85%] self-start"
              >
                <View className="w-8 h-8 rounded-full bg-[#18181b] border border-[#27272a] items-center justify-center mt-1">
                  <Image
                    source={require('@/assets/images/bot.svg')}
                    style={{ width: 16, height: 16 }}
                    contentFit="contain"
                  />
                </View>

                <View
                  className="flex-1 rounded-2xl px-4 py-3 bg-[#09090b] border border-[#27272a]"
                  style={styles.botBubble}
                >
                  {item.isTyping ? (
                    <View className="flex-row items-center gap-1.5 py-1 px-2">
                      <ActivityIndicator size="small" color="#ea7a53" />
                      <Text className="text-[#a1a1aa] text-[13px]">bot is thinking...</Text>
                    </View>
                  ) : (
                    <Text className="text-white text-[15px] leading-[22px]">
                      {parseMessage(item.text, false)}
                    </Text>
                  )}
                </View>
              </View>
            );
          })}
        </ScrollView>

        <View
          className="flex-row items-center border-t border-[#18181b] px-4 pt-3 bg-black gap-3"
          style={{ paddingBottom: bottomPadding }}
        >
          <View className="flex-1 flex-row items-center bg-[#09090b] border border-[#ea7a53] rounded-2xl px-4 py-[11px] gap-2.5">
            <TextInput
              style={[styles.input, { caretColor: '#ea7a53' } as any]}
              placeholder="Type your message..."
              placeholderTextColor="#ea7a5380"
              selectionColor="#ea7a53"
              value={inputText}
              onChangeText={setInputText}
              multiline={false}
              onSubmitEditing={handleSendMessage}
              editable={!loading}
            />
          </View>

          <Pressable
            onPress={handleSendMessage}
            disabled={!inputText.trim() || loading}
            style={({ pressed }) => [
              {
                opacity: pressed || !inputText.trim() || loading ? 0.65 : 1
              }
            ]}
            className="w-11 h-11 rounded-full items-center justify-center tabs-active"
          >
            <Image
              source={require('@/assets/images/arrow.png')}
              style={{ width: 39, height: 39, tintColor: '#ea7a53' }}
              contentFit="contain"
            />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#000000'
  },
  kav: {
    flex: 1
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingVertical: 16,
    paddingBottom: 32
  },
  input: {
    flex: 1,
    color: '#ffffff',
    fontSize: 15,
    paddingVertical: 0
  },
  botBubble: {
    transform: [{ rotate: '-1deg' }]
  },
  userBubble: {
    transform: [{ rotate: '1deg' }]
  }
});