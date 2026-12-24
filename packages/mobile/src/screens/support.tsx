import { createTicketSchema, formatDateTime, TICKET_CATEGORIES, TICKET_CATEGORY_LABEL, TICKET_STATUS_LABEL, type TicketCategory, type TicketStatus, type TicketView } from '@carona/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Headset, LifeBuoy, ShieldAlert } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { api } from '../api/client';
import { keys, useTicket, useTickets } from '../api/queries';
import { useSocketEvent } from '../api/realtime';
import { errorMessage, useForm } from '../lib/form';
import { useTheme } from '../theme';
import { Button } from '../ui/button';
import { Badge, EmptyState, ErrorState, SkeletonList } from '../ui/feedback';
import { Choice, Field } from '../ui/field';
import { Card, Row, RowGroup, Screen } from '../ui/layout';
import { Text } from '../ui/text';
import { toast } from '../ui/toast';

const tone = (s: TicketStatus) => (s === 'RESOLVED' ? 'success' : s === 'IN_PROGRESS' ? 'primary' : 'warning');

export function SupportListScreen() {
  const router = useRouter();
  const client = useQueryClient();
  const { data, isPending, error, refetch } = useTickets();
  useSocketEvent('ticket:updated', () => void client.invalidateQueries({ queryKey: keys.tickets }));
  return (
    <Screen title="Ajuda e segurança" footer={<Button label="Falar com o suporte" icon={Headset} onPress={() => router.push('/support/new')} />}>
      <RowGroup><Row first icon={ShieldAlert} title="Emergência: ligue 190" detail="Risco imediato é com a Polícia Militar" onPress={() => void Linking.openURL('tel:190').catch(() => toast.error('Disque 190 no seu telefone.'))} /></RowGroup>
      {isPending ? <SkeletonList rows={3} /> : error ? <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
        : data.length === 0 ? <EmptyState icon={LifeBuoy} title="Nenhum atendimento" detail="Precisou de ajuda ou quer denunciar uma conduta? Abra um atendimento e acompanhe aqui." />
        : <RowGroup>{data.map((x, i) => <Row key={x.id} first={i === 0} title={x.subject} detail={`${TICKET_CATEGORY_LABEL[x.category]}, ${formatDateTime(x.updatedAt)}`} right={<Badge label={TICKET_STATUS_LABEL[x.status]} tone={tone(x.status)} />} onPress={() => router.push(`/support/${x.id}`)} />)}</RowGroup>}
    </Screen>
  );
}

export function NewTicketScreen() {
  const router = useRouter();
  const client = useQueryClient();
  const { rideId, rideCode } = useLocalSearchParams<{ rideId?: string; rideCode?: string }>();
  const form = useForm(createTicketSchema, { category: 'OTHER' as TicketCategory, subject: '', body: '', rideId }, async (body) => {
    const ticket = await api<TicketView>('POST', '/support/tickets', { body });
    void client.invalidateQueries({ queryKey: keys.tickets });
    toast.success('Recebemos sua mensagem.');
    router.replace(`/support/${ticket.id}`);
  });
  return (
    <Screen title="Falar com o suporte" subtitle={rideCode ? `Sobre a corrida ${rideCode}` : undefined} footer={<Button label="Enviar" onPress={form.submit} loading={form.submitting} />}>
      <Choice label="Assunto" options={TICKET_CATEGORIES.map((value) => ({ value, label: TICKET_CATEGORY_LABEL[value] }))} value={form.values.category} onChange={(v) => form.set('category', v)} />
      <Field label="Resumo" maxLength={100} {...form.field('subject')} />
      <Field label="O que aconteceu?" multiline maxLength={2000} {...form.field('body')} />
    </Screen>
  );
}

export function TicketScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const client = useQueryClient();
  const { data, isPending, error, refetch } = useTicket(id);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  useSocketEvent('ticket:updated', (e) => { if (e.ticketId === id) void refetch(); });
  const send = () => {
    setSending(true);
    api<TicketView>('POST', `/support/tickets/${id}/messages`, { body: { body: text } }).then((x) => { client.setQueryData(keys.ticket(id), x); setText(''); }, (e) => toast.error(errorMessage(e))).finally(() => setSending(false));
  };
  return (
    <Screen title={data?.subject ?? 'Atendimento'} footer={data && (
      <>
        <Field label={data.status === 'RESOLVED' ? 'Responder reabre o atendimento' : 'Sua resposta'} value={text} onChangeText={setText} maxLength={2000} onSubmitEditing={() => text.trim() && send()} />
        <Button label="Enviar resposta" onPress={send} loading={sending} disabled={!text.trim()} />
      </>
    )}>
      {isPending ? <SkeletonList rows={2} /> : error ? <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} /> : (
        <>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Badge label={TICKET_STATUS_LABEL[data.status]} tone={tone(data.status)} /><Badge label={TICKET_CATEGORY_LABEL[data.category]} />{data.rideCode && <Badge label={`Corrida ${data.rideCode}`} />}
          </View>
          {data.messages.map((m) => (
            <Card key={m.id} style={{ gap: 4, ...(m.fromSupport && { backgroundColor: t.primarySoft }) }}>
              <Text variant="smallStrong" color={m.fromSupport ? 'primary' : 'muted'}>{m.fromSupport ? 'Suporte Carona' : 'Você'}, {formatDateTime(m.createdAt)}</Text>
              <Text>{m.body}</Text>
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}
