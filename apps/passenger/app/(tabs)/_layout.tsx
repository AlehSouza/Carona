import { useTheme } from '@carona/mobile';
import { Tabs } from 'expo-router/js-tabs';
import { TabBar } from '@/tab-bar';

export default function TabsLayout() {
  const t = useTheme();
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: t.background } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="options" />
      <Tabs.Screen name="rides" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
