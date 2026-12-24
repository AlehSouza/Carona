import type {
  DocumentType, DriverStatus, EmergencyStatus, PaymentMethodType, PaymentStatus, ReviewStatus, RideStatus, RoadAlertType, TicketCategory, TicketStatus, TransactionType,
} from './enums.js';

export const RIDE_STATUS_LABEL: Record<RideStatus, string> = {
  SEARCHING: 'Procurando motorista', ACCEPTED: 'Motorista a caminho', ARRIVED: 'Motorista no local', IN_PROGRESS: 'Em viagem',
  COMPLETED: 'Finalizada', CANCELLED: 'Cancelada', NO_DRIVERS: 'Sem motoristas',
};
export const DRIVER_STATUS_LABEL: Record<DriverStatus, string> = {
  PENDING_DOCUMENTS: 'Cadastro incompleto', IN_REVIEW: 'Em análise', APPROVED: 'Aprovado', REJECTED: 'Reprovado', SUSPENDED: 'Suspenso',
};
export const REVIEW_STATUS_LABEL: Record<ReviewStatus, string> = { PENDING: 'Em análise', APPROVED: 'Aprovado', REJECTED: 'Reprovado' };
export const DOCUMENT_LABEL: Record<DocumentType, string> = {
  CNH: 'CNH (frente e verso)', CRLV: 'Documento do veículo (CRLV)', PROFILE_PHOTO: 'Foto de perfil', CRIMINAL_RECORD: 'Certidão de antecedentes',
};
export const REQUIRED_DOCUMENTS: readonly DocumentType[] = ['CNH', 'CRLV', 'PROFILE_PHOTO', 'CRIMINAL_RECORD'];
export const PAYMENT_TYPE_LABEL: Record<PaymentMethodType, string> = { CARD: 'Cartão', PIX: 'Pix', CASH: 'Dinheiro' };
export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = { PENDING: 'Pendente', PAID: 'Pago', FAILED: 'Recusado', REFUNDED: 'Estornado' };
export const TRANSACTION_LABEL: Record<TransactionType, string> = {
  CHARGE: 'Cobrança da corrida', COMMISSION: 'Comissão', DRIVER_EARNING: 'Repasse ao motorista', COUPON_SUBSIDY: 'Subsídio de cupom', CANCELLATION_FEE: 'Taxa de cancelamento', REFUND: 'Estorno',
};
export const TICKET_CATEGORY_LABEL: Record<TicketCategory, string> = {
  SAFETY: 'Segurança', PAYMENT: 'Pagamento', LOST_ITEM: 'Objeto perdido', BEHAVIOR: 'Denúncia de conduta', APP: 'Problema no app', OTHER: 'Outro assunto',
};
export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = { OPEN: 'Aberto', IN_PROGRESS: 'Em atendimento', RESOLVED: 'Resolvido' };
export const ROAD_ALERT_LABEL: Record<RoadAlertType, string> = {
  ACCIDENT: 'Acidente', TRAFFIC: 'Trânsito parado', HAZARD: 'Perigo na via', CLOSURE: 'Via interditada', WORKS: 'Obra na via', FLOOD: 'Alagamento',
};
export const EMERGENCY_STATUS_LABEL: Record<EmergencyStatus, string> = { OPEN: 'Aberta', CANCELLED: 'Engano', RESOLVED: 'Encerrada' };
/** Telefones públicos de emergência no Brasil. */
export const EMERGENCY_NUMBERS = [{ number: '190', label: 'Polícia Militar' }, { number: '192', label: 'SAMU, ambulância' }, { number: '193', label: 'Bombeiros' }] as const;
