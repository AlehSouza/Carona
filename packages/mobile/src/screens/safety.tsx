import { EMERGENCY_NUMBERS, type EmergencyView, firstName, formatPhone, formatPlate, type LatLng, MAX_TRUSTED_CONTACTS, type RideView, trustedContactSchema, type TrustedContactView, type UserView } from '@carona/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, MessageCircle, Phone, Share2, Siren, Trash2, UserPlus, UserRound } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, Pressable, Switch, View } from 'react-native';
import { api } from '../api/client';
import { keys, useConfig } from '../api/queries';
import { useSession } from '../auth/session';
import { callPhone, copyText, openWhatsApp, shareText } from '../lib/external';
import { errorMessage, useForm } from '../lib/form';
import { radius, useTheme } from '../theme';
import { Button, IconButton } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { SkeletonList } from '../ui/feedback';
import { Field } from '../ui/field';
import { Card, Row, RowGroup, Screen } from '../ui/layout';
import { Text } from '../ui/text';
import { toast } from '../ui/toast';

const useContacts = () => useQuery({ queryKey: keys.contacts, queryFn: () => api<TrustedContactView[]>('GET', '/me/contacts') });

/**
 * Um toque abre o telefone já com o 190. Só depois vem o resto: registrar para a central
 * e mostrar o que dizer na ligação. Nada aqui pode atrasar a chamada.
 */
export function EmergencyButton({ ride, at }: { ride: RideView | null; at: LatLng | null }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const [record, setRecord] = useState<EmergencyView | 'sending' | 'failed'>('sending');
  const raise = () => {
    setRecord('sending');
    api<EmergencyView>('POST', '/emergencies', { body: { ...(ride && { rideId: ride.id }), ...(at && { location: { lat: at.lat, lng: at.lng } }) } }).then(setRecord, () => setRecord('failed'));
  };
  const sent = typeof record === 'object' ? record : null;
  const undo = () => { if (sent) api('POST', `/emergencies/${sent.id}/cancel`).then(() => { setOpen(false); toast.success('Certo, avisamos que foi engano.'); }, (e) => toast.error(errorMessage(e))); };
  const place = ride?.status === 'IN_PROGRESS' ? `A caminho de ${ride.destination.label}` : ride ? `Perto de ${ride.origin.label}` : null;
  return (
    <>
      <Pressable
        accessibilityRole="button" accessibilityLabel="Emergência, ligar para o 190" hitSlop={6}
        onPress={() => { void callPhone('190'); setOpen(true); raise(); }}
        style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: t.dangerFill, boxShadow: t.shadow, opacity: pressed ? 0.8 : 1 })}
      >
        <Siren size={22} color={t.onDanger} />
      </Pressable>
      <Dialog visible={open} onClose={() => setOpen(false)} title="Emergência">
        <Button label="Ligar para o 190" kind="danger" icon={Phone} onPress={() => void callPhone('190')} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {EMERGENCY_NUMBERS.slice(1).map((n) => (
            <Pressable key={n.number} accessibilityRole="button" accessibilityLabel={`Ligar para o ${n.number}, ${n.label}`} onPress={() => void callPhone(n.number)} style={({ pressed }) => ({ flex: 1, backgroundColor: t.sunken, borderRadius: radius.medium, padding: 14, opacity: pressed ? 0.8 : 1 })}>
              <Text variant="heading">{n.number}</Text><Text variant="small" color="muted">{n.label}</Text>
            </Pressable>
          ))}
        </View>
        {ride && (
          <View style={{ gap: 4 }}>
            <Text variant="small" color="muted">Diga na ligação</Text>
            {place && <Text variant="strong">{place}</Text>}
            {ride.vehicle && <Text variant="strong">{ride.vehicle.make} {ride.vehicle.model} {ride.vehicle.color.toLowerCase()}, placa {formatPlate(ride.vehicle.plate)}</Text>}
          </View>
        )}
        <View accessibilityLiveRegion="polite">
          <Text variant="small" color={record === 'failed' ? 'danger' : 'muted'}>
            {record === 'sending' ? 'Avisando a central do Carona…' : record === 'failed' ? 'Não conseguimos avisar a central do Carona. Ligue para o 190.' : `A central do Carona recebeu seu aviso${sent!.contactsNotified ? ` e ${sent!.contactsNotified === 1 ? '1 contato foi avisado' : `${sent!.contactsNotified} contatos foram avisados`} por SMS` : ''}. A polícia só é avisada pela ligação.`}
          </Text>
        </View>
        {record === 'failed' && <Button label="Avisar a central de novo" kind="secondary" onPress={raise} />}
        {sent && <Button label="Foi engano" kind="ghost" size="medium" onPress={undo} />}
        <Button label="Fechar" kind="ghost" size="medium" onPress={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

export function ShareRideButton({ ride }: { ride: RideView }) {
  const [open, setOpen] = useState(false);
  return <><IconButton icon={Share2} label="Compartilhar a corrida" onPress={() => setOpen(true)} />{open && <ShareRideDialog ride={ride} onClose={() => setOpen(false)} />}</>;
}

function ShareRideDialog({ ride, onClose }: { ride: RideView; onClose: () => void }) {
  const t = useTheme();
  const { data: config } = useConfig();
  const contacts = useContacts();
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => { setError(null); api<{ token: string }>('POST', `/rides/${ride.id}/share`).then((r) => setToken(r.token), (e) => setError(errorMessage(e))); }, [ride.id, attempt]);
  const base = config?.webUrl ?? (Platform.OS === 'web' ? window.location.origin : null);
  const link = token && base ? `${base}/acompanhar/${token}` : null;
  const text = `Acompanhe minha corrida no Carona até ${ride.destination.label}: ${link ?? ''}`;
  return (
    <Dialog visible onClose={onClose} title="Compartilhar a corrida">
      <Text color="muted">Quem abrir o link vê o carro no mapa, a placa e a previsão de chegada, sem precisar de conta. O link para quando a corrida acaba.</Text>
      {error ? <><Text color="danger">{error}</Text><Button label="Tentar de novo" kind="secondary" onPress={() => setAttempt((n) => n + 1)} /></> : token && !base ? <Text color="danger">O endereço do link ainda não foi configurado neste app.</Text> : (
        <>
          <Button label="Enviar pelo WhatsApp" icon={MessageCircle} disabled={!link} onPress={() => void openWhatsApp(text)} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {Platform.OS === 'web' && <Button style={{ flex: 1 }} label={copied ? 'Link copiado' : 'Copiar link'} kind="secondary" icon={Copy} disabled={!link} onPress={() => void copyText(link!).then((ok) => { setCopied(ok); if (!ok) toast.error('Não foi possível copiar. Selecione o link e copie.'); })} />}
            {(Platform.OS !== 'web' || 'share' in navigator) && <Button style={{ flex: 1 }} label="Outro app" kind="secondary" icon={Share2} disabled={!link} onPress={() => void shareText(text)} />}
          </View>
          {link && Platform.OS === 'web' && <View style={{ backgroundColor: t.sunken, borderRadius: radius.medium, padding: 12 }}><Text variant="small" color="muted" numberOfLines={1} selectable>{link}</Text></View>}
          {!!contacts.data?.length && (
            <View style={{ gap: 6 }}>
              <Text variant="small" color="muted">Contatos de confiança</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {contacts.data.map((c) => <Button key={c.id} size="medium" kind="secondary" icon={UserRound} label={firstName(c.name)} disabled={!link} onPress={() => void openWhatsApp(text, c.phone)} />)}
              </View>
            </View>
          )}
        </>
      )}
      {token && <Button label="Parar de compartilhar" kind="danger" onPress={() => { api('DELETE', `/rides/${ride.id}/share`).then(() => { toast.success('O link foi desligado.'); onClose(); }, (e) => toast.error(errorMessage(e))); }} />}
      <Button label="Fechar" kind="ghost" size="medium" onPress={onClose} />
    </Dialog>
  );
}

/** Contatos, código de embarque e telefones úteis. */
export function SafetyScreen({ side }: { side: 'passenger' | 'driver' }) {
  const t = useTheme();
  const client = useQueryClient();
  const { user, setUser } = useSession();
  const contacts = useContacts();
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const store = (list: TrustedContactView[]) => client.setQueryData(keys.contacts, list);
  const form = useForm(trustedContactSchema, { name: '', phone: '' }, async (body) => { store(await api<TrustedContactView[]>('POST', '/me/contacts', { body })); setAdding(false); toast.success('Contato salvo.'); });
  const toggle = (boardingCode: boolean) => { setSaving(true); api<UserView>('PUT', '/me/safety', { body: { boardingCode } }).then(setUser, (e) => toast.error(errorMessage(e))).finally(() => setSaving(false)); };
  const list = contacts.data ?? [];
  return (
    <Screen title="Segurança">
      {side === 'passenger' && (
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <View style={{ flex: 1, gap: 2 }}><Text variant="strong">Código de embarque</Text><Text variant="small" color="muted">A viagem só começa depois que você disser ao motorista os 4 números que aparecem na sua tela.</Text></View>
            <Switch accessibilityLabel="Código de embarque" disabled={saving} value={user?.boardingCode ?? false} onValueChange={toggle} trackColor={{ true: t.primary, false: t.line }} thumbColor="#FFFFFF" {...{ activeThumbColor: '#FFFFFF' }} />
          </View>
        </Card>
      )}
      <View style={{ gap: 4 }}><Text variant="heading">Contatos de confiança</Text><Text variant="small" color="muted">Ficam à mão para receber o link das suas corridas.</Text></View>
      {contacts.isPending ? <SkeletonList rows={2} /> : contacts.error ? <Button label="Tentar carregar de novo" kind="secondary" onPress={() => void contacts.refetch()} /> : (
        <RowGroup>
          {list.map((c, i) => (
            <Row key={c.id} first={i === 0} icon={UserRound} title={c.name} detail={formatPhone(c.phone)} right={<IconButton icon={Trash2} label={`Remover ${c.name}`} onPress={() => { api<TrustedContactView[]>('DELETE', `/me/contacts/${c.id}`).then(store, (e) => toast.error(errorMessage(e))); }} />} />
          ))}
          {list.length < MAX_TRUSTED_CONTACTS && <Row first={list.length === 0} icon={UserPlus} title="Adicionar contato" detail={`Até ${MAX_TRUSTED_CONTACTS} pessoas`} onPress={() => { form.set('name', ''); form.set('phone', ''); setAdding(true); }} />}
        </RowGroup>
      )}
      <Text variant="heading">Telefones de emergência</Text>
      <RowGroup>{EMERGENCY_NUMBERS.map((n, i) => <Row key={n.number} first={i === 0} icon={Phone} title={`Ligar para o ${n.number}`} detail={n.label} onPress={() => void callPhone(n.number)} />)}</RowGroup>
      <Dialog visible={adding} onClose={() => setAdding(false)} title="Novo contato">
        <Field label="Nome" autoComplete="off" {...form.field('name')} />
        <Field label="Celular com DDD" placeholder="(11) 91234-5678" keyboardType="phone-pad" onSubmitEditing={form.submit} {...form.field('phone')} />
        <Button label="Salvar contato" onPress={form.submit} loading={form.submitting} />
        <Button label="Voltar" kind="ghost" onPress={() => setAdding(false)} />
      </Dialog>
    </Screen>
  );
}
