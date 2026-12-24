import { DRIVER_STATUS_LABEL, type DriverStatus, EMERGENCY_STATUS_LABEL, type EmergencyStatus, PAYMENT_STATUS_LABEL, type PaymentStatus, REVIEW_STATUS_LABEL, type ReviewStatus, RIDE_STATUS_LABEL, type RideStatus, TICKET_STATUS_LABEL, type TicketStatus } from '@carona/shared';
import { Badge, type Tone } from './ui/display';

const RIDE: Record<RideStatus, Tone> = { SEARCHING: 'warning', ACCEPTED: 'info', ARRIVED: 'info', IN_PROGRESS: 'info', COMPLETED: 'success', CANCELLED: 'danger', NO_DRIVERS: 'neutral' };
const DRIVER: Record<DriverStatus, Tone> = { PENDING_DOCUMENTS: 'neutral', IN_REVIEW: 'warning', APPROVED: 'success', REJECTED: 'danger', SUSPENDED: 'danger' };
const REVIEW: Record<ReviewStatus, Tone> = { PENDING: 'warning', APPROVED: 'success', REJECTED: 'danger' };
const TICKET: Record<TicketStatus, Tone> = { OPEN: 'warning', IN_PROGRESS: 'info', RESOLVED: 'success' };
const PAYMENT: Record<PaymentStatus, Tone> = { PENDING: 'warning', PAID: 'success', FAILED: 'danger', REFUNDED: 'neutral' };
export const RideBadge = ({ status }: { status: RideStatus }) => <Badge tone={RIDE[status]}>{RIDE_STATUS_LABEL[status]}</Badge>;
export const DriverBadge = ({ status }: { status: DriverStatus }) => <Badge tone={DRIVER[status]}>{DRIVER_STATUS_LABEL[status]}</Badge>;
export const ReviewBadge = ({ status }: { status: ReviewStatus }) => <Badge tone={REVIEW[status]}>{REVIEW_STATUS_LABEL[status]}</Badge>;
export const TicketBadge = ({ status }: { status: TicketStatus }) => <Badge tone={TICKET[status]}>{TICKET_STATUS_LABEL[status]}</Badge>;
export const PaymentBadge = ({ status }: { status: PaymentStatus }) => <Badge tone={PAYMENT[status]}>{PAYMENT_STATUS_LABEL[status]}</Badge>;
const EMERGENCY: Record<EmergencyStatus, Tone> = { OPEN: 'danger', CANCELLED: 'neutral', RESOLVED: 'success' };
export const EmergencyBadge = ({ status }: { status: EmergencyStatus }) => <Badge tone={EMERGENCY[status]}>{EMERGENCY_STATUS_LABEL[status]}</Badge>;
export const options = <T extends string>(labels: Record<T, string>) => (Object.entries(labels) as [T, string][]).map(([value, label]) => ({ value, label }));

export function Person({ name, detail, demo }: { name: string; detail?: string | null; demo?: boolean }) {
  return <div className="grid min-w-40"><span className="flex items-center gap-2 font-semibold">{name}{demo && <Badge>Fictício</Badge>}</span>{detail && <span className="text-muted">{detail}</span>}</div>;
}
