import { clsx } from 'clsx';
import { Tabs } from 'expo-router';
import { Image, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const TABS = [
  {
    name: 'index',
    icon: require('@/assets/images/home.png'),
  },
  {
    name: 'chat',
    icon: require('@/assets/images/chat.png'),
  },
  {
    name: 'profile',
    icon: require('@/assets/images/user.png'),
  },
];

const TabIcon = ({ focused, icon }: { focused: boolean; icon: any }) => {
  return (
    <View className="tabs-icon">
      <View className={clsx('tabs-pill', focused && 'tabs-active')}>
        <Image
          source={icon}
          resizeMode="contain"
          className="tabs-glyph"
          style={{ tintColor: focused ? '#ea7a53' : '#9CA3AF' }}
        />
      </View>
    </View>
  );
};

export const unstable_settings = {
  anchor: '(tabs)',
};

export default function TabsLayout() {
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarStyle: {
          position: 'absolute',
          bottom: Math.max(insets.bottom, 16),
          height: 65,
          marginHorizontal: '1%',
          left: 0,
          right: 0,
          borderTopLeftRadius: 8,
          borderTopRightRadius: 8,
          borderBottomLeftRadius: 28,
          borderBottomRightRadius: 28,
          backgroundColor: 'rgba(0, 0, 0, 0)',
          borderWidth: 2,
          borderColor: '#ea7a53',
          backdropFilter: 'blur(10px)',
          elevation: 10,
          paddingHorizontal: 10,
          justifyContent: 'center',
          alignItems: 'center',
        },
        tabBarItemStyle: {
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
        },
        tabBarIconStyle: {
          width: 55,
          height: 55,
          alignItems: 'center',
        },
      }}>
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            tabBarIcon: ({ focused }) => <TabIcon focused={focused} icon={tab.icon} />,
          }}
        />
      ))}
    </Tabs>
  );
}
