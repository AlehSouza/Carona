import { ProfileScreen, radius, Text, useTheme } from '@carona/mobile';
import { type Href, useRouter } from 'expo-router';
import { Headset, type LucideIcon, ShieldCheck, TicketPercent, Wallet } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

const SHORTCUTS: { label: string; icon: LucideIcon; to: Href }[] = [
  { label: 'Ajuda', icon: Headset, to: '/support' }, { label: 'Carteira', icon: Wallet, to: '/payments' }, { label: 'Segurança', icon: ShieldCheck, to: '/profile/safety' }, { label: 'Cupons', icon: TicketPercent, to: '/coupons' },
];

export default function Profile() {
  const t = useTheme();
  const router = useRouter();
  return (
    <ProfileScreen tab>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {SHORTCUTS.map(({ label, icon: Icon, to }) => (
          <Pressable key={label} accessibilityRole="button" onPress={() => router.push(to)} style={({ pressed }) => ({ flexGrow: 1, flexBasis: '46%', minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, borderRadius: radius.medium, backgroundColor: t.surface, opacity: pressed ? 0.75 : 1 })}>
            <Icon size={21} color={t.primary} /><Text variant="strong" numberOfLines={1} style={{ flexShrink: 1 }}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </ProfileScreen>
  );
}
