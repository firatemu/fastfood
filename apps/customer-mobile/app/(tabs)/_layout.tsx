import { Tabs } from 'expo-router';
import { View } from 'react-native';

import { AiWaiterFab } from '../../components/ai-waiter-fab';
import { BurgerTabBar } from '../../components/tab-bar';
import { colors } from '../../theme';

export default function TabsLayout() {
  return (
    <View style={{ flex: 1 }}>
      <Tabs
        tabBar={(props) => <BurgerTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: colors.canvas },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Menü' }} />
        <Tabs.Screen name="deals" options={{ title: 'Fırsatlar' }} />
        <Tabs.Screen name="orders" options={{ title: 'Siparişler' }} />
        <Tabs.Screen name="account" options={{ title: 'Hesabım' }} />
      </Tabs>
      <AiWaiterFab />
    </View>
  );
}
