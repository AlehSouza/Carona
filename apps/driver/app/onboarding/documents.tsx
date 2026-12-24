import { api, Badge, Button, Dialog, errorMessage, keys, Row, RowGroup, Screen, toast, useGoBack } from '@carona/mobile';
import { DOCUMENT_LABEL, type DocumentType, type DriverMeView, REQUIRED_DOCUMENTS, REVIEW_STATUS_LABEL } from '@carona/shared';
import { useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Camera, FileText, Images } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Platform } from 'react-native';
import { useDriver } from '@/queries';

interface Picked { uri: string; name: string; type: string; file?: Blob | undefined }
type Source = 'camera' | 'library' | 'file';

async function pick(source: Source): Promise<Picked | null> {
  if (source === 'file') {
    const r = await DocumentPicker.getDocumentAsync({ type: ['image/*', 'application/pdf'], copyToCacheDirectory: true });
    const a = r.assets?.[0];
    return a ? { uri: a.uri, name: a.name, type: a.mimeType ?? 'application/octet-stream', file: a.file } : null;
  }
  if (source === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Libere a câmera nas configurações do aparelho.');
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7 };
  const r = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const a = r.assets?.[0];
  return a ? { uri: a.uri, name: a.fileName ?? 'foto.jpg', type: a.mimeType ?? 'image/jpeg', file: a.file } : null;
}

export default function Documents() {
  const client = useQueryClient();
  const goBack = useGoBack();
  const { data } = useDriver();
  const [target, setTarget] = useState<DocumentType | null>(null);
  const [uploading, setUploading] = useState<DocumentType | null>(null);
  const driver = data?.driver;

  const upload = async (type: DocumentType, source: Source) => {
    setTarget(null);
    let picked: Picked | null;
    try {
      picked = await pick(source);
    } catch (e) {
      return toast.error((e as Error).message);
    }
    if (!picked) return;
    setUploading(type);
    try {
      const form = new FormData();
      form.append('type', type);
      // No navegador vai o File; no celular, o descritor que o React Native lê do disco.
      if (Platform.OS === 'web') form.append('file', picked.file ?? (await (await fetch(picked.uri)).blob()), picked.name);
      else form.append('file', { uri: picked.uri, name: picked.name, type: picked.type } as unknown as Blob);
      client.setQueryData(keys.driver, await api<{ driver: DriverMeView }>('POST', '/driver/documents', { form }));
      toast.success('Documento enviado.');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setUploading(null);
    }
  };
  return (
    <Screen title="Documentos" subtitle="Fotos nítidas, sem cortes. Até 8 MB cada." footer={<Button label={driver?.missingDocuments.length === 0 ? 'Concluir' : 'Continuar depois'} kind={driver?.missingDocuments.length === 0 ? 'primary' : 'secondary'} onPress={goBack} />}>
      <RowGroup>
        {REQUIRED_DOCUMENTS.map((type, i) => {
          const doc = driver?.documents.find((d) => d.type === type);
          const locked = doc?.status === 'APPROVED' || uploading !== null;
          return (
            <Row
              key={type} first={i === 0} title={DOCUMENT_LABEL[type]} detail={doc?.rejectionReason ?? (type === 'PROFILE_PHOTO' ? 'Rosto visível, sem óculos escuros' : undefined)} onPress={locked ? undefined : () => setTarget(type)}
              right={uploading === type ? <ActivityIndicator /> : doc ? <Badge label={REVIEW_STATUS_LABEL[doc.status]} tone={doc.status === 'APPROVED' ? 'success' : doc.status === 'REJECTED' ? 'danger' : 'warning'} /> : <Badge label="Enviar" tone="primary" />}
            />
          );
        })}
      </RowGroup>
      <Dialog visible={target !== null} onClose={() => setTarget(null)} title={target ? DOCUMENT_LABEL[target] : ''}>
        {Platform.OS !== 'web' && <Button label="Tirar foto" icon={Camera} onPress={() => void upload(target!, 'camera')} />}
        <Button label="Escolher foto" icon={Images} kind="secondary" onPress={() => void upload(target!, 'library')} />
        {target !== 'PROFILE_PHOTO' && <Button label="Escolher arquivo PDF" icon={FileText} kind="secondary" onPress={() => void upload(target!, 'file')} />}
      </Dialog>
    </Screen>
  );
}
