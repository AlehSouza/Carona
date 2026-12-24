import { AppProviders, useChatInbox, useSession, useTheme } from '@carona/mobile';
import { Stack } from 'expo-router';

export default function RootLayout() {
  return (
    <AppProviders sessionKey="carona.driver">
      <Navigation />
    </AppProviders>
  );
}

function Navigation() {
  const signedIn = useSession((s) => s.user !== null);
  const t = useTheme();
  useChatInbox();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.background } }}>
      <Stack.Protected guard={signedIn} redirectTo="/welcome">
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding/personal" />
        <Stack.Screen name="onboarding/vehicle" />
        <Stack.Screen name="onboarding/documents" />
        <Stack.Screen name="earnings" />
        <Stack.Screen name="ratings" />
        <Stack.Screen name="chat/[rideId]" />
        <Stack.Screen name="rides/index" />
        <Stack.Screen name="rides/[id]" />
        <Stack.Screen name="profile/index" />
        <Stack.Screen name="profile/appearance" />
        <Stack.Screen name="profile/safety" />
        <Stack.Screen name="profile/edit" />
        <Stack.Screen name="profile/phone" />
        <Stack.Screen name="profile/password" />
        <Stack.Screen name="support/index" />
        <Stack.Screen name="support/new" />
        <Stack.Screen name="support/[id]" />
      </Stack.Protected>
      <Stack.Screen name="acompanhar/[token]" />
      <Stack.Protected guard={!signedIn} redirectTo="/">
        <Stack.Screen name="welcome" />
        <Stack.Screen name="login" />
        <Stack.Screen name="register" />
        <Stack.Screen name="phone" />
        <Stack.Screen name="forgot" />
      </Stack.Protected>
    </Stack>
  );
}
