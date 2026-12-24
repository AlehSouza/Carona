import { firstName, formatTime, type MessageView } from '@carona/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { ArrowLeft, MessageCircle, Phone, SendHorizontal } from 'lucide-react-native';
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { api } from '../api/client';
import { keys, useMessages, useRide } from '../api/queries';
import { useSocketEvent } from '../api/realtime';
import { useSession } from '../auth/session';
import { callPhone } from '../lib/external';
import { errorMessage } from '../lib/form';
import { uuid } from '../lib/ids';
import { fonts, radius, useFontSize, useTheme } from '../theme';
import { IconButton } from '../ui/button';
import { EmptyState, ErrorState, Skeleton } from '../ui/feedback';
import { useGoBack } from '../ui/layout';
import { Text } from '../ui/text';

const useUnread = create<{ open: string | null; counts: Record<string, number> }>(() => ({ open: null, counts: {} }));
export const useUnreadCount = (rideId: string) => useUnread((s) => s.counts[rideId] ?? 0);

/** Fica ativo na tela do mapa: guarda as mensagens que chegam e conta as não lidas. */
export function useChatInbox() {
  const client = useQueryClient();
  const me = useSession((s) => s.user?.id);
  useSocketEvent('ride:message', (m) => {
    client.setQueryData<MessageView[]>(keys.messages(m.rideId), (old) => (old ? [...old.filter((x) => x.clientId !== m.clientId), m] : old));
    if (m.senderId !== me && useUnread.getState().open !== m.rideId) useUnread.setState((s) => ({ counts: { ...s.counts, [m.rideId]: (s.counts[m.rideId] ?? 0) + 1 } }));
  });
}

const QUICK = { passenger: ['Estou no local', 'Já estou descendo', 'Pode esperar 1 minuto?'], driver: ['Estou a caminho', 'Cheguei', 'Onde você está exatamente?'] };

export function ChatScreen({ side }: { side: 'passenger' | 'driver' }) {
  const { rideId } = useLocalSearchParams<{ rideId: string }>();
  const t = useTheme();
  const fontSize = useFontSize(16);
  const insets = useSafeAreaInsets();
  const goBack = useGoBack();
  const client = useQueryClient();
  const me = useSession((s) => s.user!.id);
  const ride = useRide(rideId, side).data;
  const { data, isPending, error, refetch } = useMessages(rideId);
  const [text, setText] = useState('');
  const [failed, setFailed] = useState<Record<string, string>>({});
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const messages = useMemo(() => [...(data ?? [])].sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [data]);

  useEffect(() => {
    useUnread.setState((s) => ({ open: rideId, counts: { ...s.counts, [rideId]: 0 } }));
    return () => useUnread.setState({ open: null });
  }, [rideId]);

  const other = side === 'passenger' ? ride?.driver : ride?.passenger;
  const closed = ride && !['ACCEPTED', 'ARRIVED', 'IN_PROGRESS'].includes(ride.status);

  const send = async (body: string, clientId = uuid()) => {
    const clean = body.trim();
    if (!clean) return;
    setText('');
    setFailed(({ [clientId]: _, ...rest }) => rest);
    const put = (m: MessageView) => client.setQueryData<MessageView[]>(keys.messages(rideId), (old) => [...(old ?? []).filter((x) => x.clientId !== m.clientId), m]);
    put({ id: clientId, clientId, rideId, senderId: me, body: clean, createdAt: new Date().toISOString() });
    try {
      put(await api<MessageView>('POST', `/rides/${rideId}/messages`, { body: { body: clean, clientId } }));
    } catch (e) {
      setFailed((f) => ({ ...f, [clientId]: errorMessage(e) }));
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: t.background }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 12 }}>
          <IconButton icon={ArrowLeft} label="Voltar" onPress={goBack} floating />
          <View style={{ flex: 1 }}>
            <Text variant="heading" accessibilityRole="header">{other ? firstName(other.name) : 'Chat'}</Text>
            {ride?.vehicle && side === 'passenger' && <Text variant="small" color="muted">{ride.vehicle.model}, {ride.vehicle.plate}</Text>}
          </View>
          {ride?.contactPhone && <IconButton icon={Phone} label="Ligar" onPress={() => void callPhone(ride.contactPhone!)} floating />}
        </View>
        <ScrollView ref={list} style={{ flex: 1 }} contentContainerStyle={{ padding: 20, gap: 8, flexGrow: 1, justifyContent: 'flex-end' }} onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}>
          {isPending ? <View style={{ gap: 10 }}><Skeleton width="55%" height={42} /><View style={{ alignItems: 'flex-end' }}><Skeleton width="45%" height={42} /></View></View>
            : error ? <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
            : messages.length === 0 ? <EmptyState icon={MessageCircle} title="Combine o embarque" detail="As mensagens ficam disponíveis só durante a corrida." /> : null}
          {messages.map((m) => {
            const mine = m.senderId === me;
            const problem = failed[m.clientId];
            return (
              <Pressable key={m.clientId} disabled={!problem} onPress={() => void send(m.body, m.clientId)} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%', gap: 3 }}>
                <View style={{ backgroundColor: mine ? t.primary : t.surface, borderRadius: 18, borderBottomRightRadius: mine ? 5 : 18, borderBottomLeftRadius: mine ? 18 : 5, paddingHorizontal: 14, paddingVertical: 10, opacity: problem ? 0.6 : 1 }}>
                  <Text style={{ color: mine ? t.onPrimary : t.ink }}>{m.body}</Text>
                </View>
                <Text variant="small" color={problem ? 'danger' : 'muted'} style={{ fontSize: 12, textAlign: mine ? 'right' : 'left' }}>{problem ? 'Não enviada. Toque para tentar de novo.' : formatTime(m.createdAt)}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {closed ? <Text color="muted" style={{ textAlign: 'center', padding: 24 }}>Esta conversa foi encerrada com a corrida.</Text> : (
          <View style={{ paddingHorizontal: 20, paddingBottom: Math.max(insets.bottom, 12) + 4, gap: 10 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0 }}>
              {QUICK[side].map((q) => (
                <Pressable key={q} accessibilityRole="button" onPress={() => void send(q)} style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: t.primarySoft }}><Text variant="smallStrong" color="primary">{q}</Text></Pressable>
              ))}
            </ScrollView>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TextInput
                accessibilityLabel="Mensagem" placeholder="Escreva uma mensagem" placeholderTextColor={t.muted} value={text} onChangeText={setText} maxLength={500} onSubmitEditing={() => void send(text)} submitBehavior="submit"
                style={[{ flex: 1, minWidth: 0, minHeight: 50, borderRadius: 25, paddingHorizontal: 18, backgroundColor: t.surface, color: t.ink, fontSize, fontFamily: fonts.regular }, Platform.OS === 'web' && ({ outlineColor: t.primary } as object)]}
              />
              <IconButton icon={SendHorizontal} label="Enviar" onPress={() => void send(text)} disabled={!text.trim()} floating />
            </View>
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
