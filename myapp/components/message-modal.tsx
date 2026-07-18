import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

interface MessageModalProps {
  message: string;
  buttons?: boolean;
  onClicked?: (button: string) => void;
  clicked?: boolean;
  clickedButton?: 'Fix Now' | 'Leave' | string | null;
}

export default function MessageModal({
  message,
  buttons = false,
  onClicked,
  clicked = false,
  clickedButton = null
}: MessageModalProps) {
  const [selectedButton, setSelectedButton] = useState<string>(
    clicked ? (clickedButton || '') : ''
  );

  useEffect(() => {
    if (clicked) {
      setSelectedButton(clickedButton || '');
    } else {
      setSelectedButton('');
    }
  }, [clicked, clickedButton]);

  const handleButtonPress = (choice: boolean) => {
    const btn = choice ? 'Fix Now' : 'Leave';
    setSelectedButton(btn);
    onClicked?.(btn);
  };

  // Parse message for backtick-enclosed text
  const parseMessage = (text: string) => {
    if (!text) return null;
    const parts = text.split(/(`[^`]+`)/);
    return parts.map((part, index) => {
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <Text key={index} style={{ color: '#ea7a53', fontWeight: 'bold' }}>
            {part.slice(1, -1)}
          </Text>
        );
      }
      return <Text key={index}>{part}</Text>;
    });
  };

  return (
    <View style={{ backgroundColor: '#000000', borderRadius: 12, padding: 20, marginTop: 20, borderWidth: 1, borderColor: '#ea7a53' }}>
      <Text style={{ fontSize: 16, color: '#fff', marginBottom: 20, lineHeight: 24 }}>
        {parseMessage(message)}
      </Text>
      {buttons && (
        <View style={{ flexDirection: 'row', gap: 20, justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap' }}>
          {selectedButton === '' ? (
            <>
              <Pressable
                onPress={() => handleButtonPress(true)}
                style={{ backgroundColor: '#ea7a53', paddingHorizontal: 24, paddingVertical: 10, borderRadius: 8 }}
              >
                <Text style={{ fontSize: 16, color: '#fff', fontWeight: 'bold' }}>Fix Now</Text>
              </Pressable>
              <Pressable
                onPress={() => handleButtonPress(false)}
                style={{ backgroundColor: '#ea7a53', paddingHorizontal: 24, paddingVertical: 10, borderRadius: 8 }}
              >
                <Text style={{ fontSize: 16, color: '#fff', fontWeight: 'bold' }}>Leave</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={{ fontSize: 16, color: selectedButton === 'Fix Now' ? '#ea7a53' : '#9CA3AF', fontWeight: selectedButton === 'Fix Now' ? 'bold' : 'normal' }}>Fix Now</Text>
              <Text style={{ fontSize: 16, color: selectedButton === 'Leave' ? '#ea7a53' : '#9CA3AF', fontWeight: selectedButton === 'Leave' ? 'bold' : 'normal' }}>Leave</Text>
            </>
          )}
        </View>
      )}
    </View>
  );
}