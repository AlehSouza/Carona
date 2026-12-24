import type {
  CategoryCode, CouponType, DocumentType, DriverStatus, EmergencyStatus, PaymentMethodType, PaymentStatus, ReviewStatus,
  ReservationStatus, RideStatus, RoadAlertType, Role, TicketCategory, TicketStatus, UserStatus, VehicleType,
} from './enums.js';
import type { LatLng } from './geo.js';

/** Contratos de resposta da API. Datas trafegam como ISO 8601. */
export interface PlaceView extends LatLng { label: string; address: string }

export interface UserView {
  id: string; name: string; email: string | null; phone: string | null; roles: Role[];
  status: UserStatus; ratingAvg: number | null; ratingCount: number; hasPassword: boolean;
  hasGoogle: boolean; isDemo: boolean; /** Pede um código ao motorista para começar a viagem. */ boardingCode: boolean; createdAt: string;
}
export interface SessionView { accessToken: string; refreshToken: string; user: UserView }
export interface CodeSentView {
  sent: true; expiresInS: number;
  /** Só existe no modo de demonstração, quando nenhum SMS/e-mail real está configurado. */
  devCode?: string;
}
export interface PublicConfigView {
  /** Endereço do app do passageiro na web, onde abre o link de acompanhar a corrida. */
  webUrl: string | null;
  demoMode: boolean; paymentsSimulated: boolean; googleClientIds: { ios?: string; android?: string; web?: string } | null;
  map: { provider: 'mapbox' | 'openfreemap'; styleUrl: string | null; mapboxToken: string | null };
}

export interface VehicleView {
  id: string; type: VehicleType; make: string; model: string; year: number; color: string; plate: string;
  status: ReviewStatus; rejectionReason: string | null; categories: CategoryCode[];
}
export interface DocumentView {
  id: string; type: DocumentType; vehicleId: string | null; status: ReviewStatus; rejectionReason: string | null; createdAt: string; mimeType: string;
}
export interface DriverMeView {
  status: DriverStatus; statusReason: string | null; online: boolean; cpfMasked: string; birthDate: string;
  cnhMasked: string; cnhCategory: string; cnhExpiresAt: string; vehicle: VehicleView | null;
  documents: DocumentView[]; missingDocuments: DocumentType[]; ratingAvg: number | null; ratingCount: number; completedRides: number;
}

export interface CategoryView {
  code: CategoryCode; name: string; description: string; seats: number; vehicleType: VehicleType;
}
export interface QuoteOptionView extends CategoryView {
  fareCents: number;
  /** Tempo até o motorista disponível mais próximo; null quando não há nenhum por perto. */
  pickupEtaS: number | null;
}
export interface QuoteView {
  id: string; expiresAt: string; origin: PlaceView; destination: PlaceView; distanceM: number; durationS: number;
  polyline: string; routeSource: RouteSource; options: QuoteOptionView[];
}
/** `estimate`: linha reta com fator de correção, usada quando o serviço de rotas não responde. */
export type RouteSource = 'mapbox' | 'osrm' | 'estimate';

export interface PersonView {
  id: string; name: string;
  /** Caminho assinado e temporário da foto aprovada. */
  photoUrl?: string | null;
  /** Corridas concluídas. Só vem no motorista. */
  completedRides?: number;
  ratingAvg: number | null; ratingCount: number;
}
export interface TrackingView {
  position: LatLng; heading: number | null; updatedAt: string;
  /** Rota até o embarque (a caminho) ou até o destino (em viagem). */
  polyline: string | null; remainingM: number | null; etaS: number | null;
}
export interface PaymentView {
  status: PaymentStatus; amountCents: number; methodType: PaymentMethodType; methodLabel: string; simulated: boolean; failureReason: string | null;
}
export interface RideView {
  id: string; code: string; status: RideStatus; category: { code: CategoryCode; name: string };
  origin: PlaceView; destination: PlaceView; distanceM: number; durationS: number; polyline: string;
  fareCents: number; discountCents: number; cancellationFeeCents: number; totalCents: number;
  /** Só enviado ao motorista e à administração. */
  driverEarningCents?: number; commissionCents?: number;
  paymentMethod: { type: PaymentMethodType; label: string };
  payment: PaymentView | null; passenger: PersonView; driver: PersonView | null; vehicle: Omit<VehicleView, 'status' | 'rejectionReason' | 'categories'> | null;
  tracking: TrackingView | null; myRating: number | null; cancelReason: string | null; cancelledBy: string | null;
  /** Telefone da outra parte, disponível só enquanto a corrida está ativa. */
  contactPhone: string | null;
  freeCancelUntil: string | null;
  /** Só o passageiro vê o código. O motorista sabe apenas que precisa pedir. */
  boardingCode: string | null; needsBoardingCode: boolean;
  /** Horário combinado, quando a corrida veio de uma reserva. */
  scheduledFor: string | null;
  requestedAt: string; acceptedAt: string | null; arrivedAt: string | null; startedAt: string | null; completedAt: string | null; cancelledAt: string | null;
}
/** O que vê quem abre o link de acompanhar: sem telefone, sobrenome nem valor. */
export interface SharedRideView {
  status: RideStatus; sharedBy: string; driver: { name: string; photoUrl: string | null; ratingAvg: number | null } | null;
  vehicle: Pick<VehicleView, 'type' | 'make' | 'model' | 'color' | 'plate'> | null;
  origin: PlaceView | null; destination: PlaceView | null; polyline: string | null; tracking: TrackingView | null; endedAt: string | null;
}
export interface TrustedContactView { id: string; name: string; phone: string }
export interface EmergencyView {
  id: string; status: EmergencyStatus; createdAt: string;
  /** Contatos de confiança avisados por SMS. Fica em zero sem um serviço de SMS ligado. */
  contactsNotified: number;
}
export interface OfferView {
  id: string; rideId: string; expiresAt: string; category: { code: CategoryCode; name: string };
  origin: PlaceView; destination: PlaceView; distanceM: number; durationS: number; polyline: string;
  pickupDistanceM: number; pickupEtaS: number; fareCents: number; earningCents: number;
  paymentType: PaymentMethodType; passenger: PersonView; scheduledFor: string | null;
}
export interface ReservationView {
  id: string; status: ReservationStatus; scheduledFor: string; category: { code: CategoryCode; name: string };
  origin: PlaceView; destination: PlaceView; distanceM: number; durationS: number; fareCents: number; paymentMethod: { type: PaymentMethodType; label: string };
  /** Corrida criada quando chegou a hora. */
  rideId: string | null; failureReason: string | null;
}
export interface MessageView { id: string; rideId: string; senderId: string; body: string; clientId: string; createdAt: string }
export interface PaymentMethodView { id: string; type: PaymentMethodType; label: string; brand: string | null; last4: string | null; /** País emissor do cartão, em código ISO. */ country: string | null; isDefault: boolean }
export interface CouponView {
  id: string; code: string; description: string; type: CouponType; value: number; maxDiscountCents: number | null; minFareCents: number; expiresAt: string;
}
export interface CouponCheckView { coupon: CouponView; discountCents: number | null }
export interface EarningsBucket { label: string; date: string; earningCents: number; rides: number }
export interface EarningsView {
  period: 'day' | 'week' | 'month'; from: string; to: string; earningCents: number; grossCents: number; commissionCents: number; cashReceivedCents: number;
  rides: number; distanceM: number; buckets: EarningsBucket[];
}
export interface RatingView { id: string; stars: number; tags: string[]; comment: string | null; createdAt: string }
export interface TicketMessageView { id: string; body: string; fromSupport: boolean; createdAt: string }
export interface TicketView {
  id: string; category: TicketCategory; subject: string; status: TicketStatus; rideId: string | null; rideCode: string | null; createdAt: string; updatedAt: string; messages: TicketMessageView[];
  user?: { id: string; name: string; email: string | null };
}
export interface Page<T> { items: T[]; total: number; page: number; pageSize: number }

// ---------- Administração ----------
export interface AdminOverviewView {
  passengers: number; drivers: number; driversOnline: number; driversPending: number; ridesActive: number; ridesCompleted: number; ridesCompletedToday: number;
  ridesCancelled: number; grossCents: number; commissionCents: number; openTickets: number; daily: AdminDailyPoint[]; byCategory: { code: CategoryCode; name: string; rides: number; grossCents: number }[];
}
export interface AdminEmergencyView extends EmergencyView {
  person: { id: string; name: string; phone: string | null }; side: 'PASSENGER' | 'DRIVER'; location: LatLng | null; ride: { id: string; code: string } | null; note: string | null; closedAt: string | null;
}
export interface AdminDailyPoint { date: string; rides: number; cancelled: number; grossCents: number; commissionCents: number }
export interface AdminFinanceView {
  from: string; to: string; rides: number; grossCents: number; discountCents: number; commissionCents: number; driverCents: number; cancellationFeeCents: number; netCents: number; failedPayments: number;
  daily: AdminDailyPoint[]; byMethod: { type: PaymentMethodType; rides: number; amountCents: number }[]; byCategory: { code: CategoryCode; name: string; rides: number; grossCents: number }[];
}
export interface RoadAlertBase extends LatLng {
  id: string; type: RoadAlertType;
  /** Motoristas diferentes que avisaram ou confirmaram. */
  reports: number; createdAt: string; expiresAt: string;
}
export interface RoadAlertView extends RoadAlertBase {
  /** Resposta de quem está vendo: ainda está lá ou não. */
  myVote: boolean | null;
}
/** Resposta a quem avisa: `published` fica falso até juntar motoristas suficientes. */
export interface RoadAlertReportView { alert: RoadAlertView; published: boolean; needed: number }
export interface AdminLiveView {
  alerts: (RoadAlertBase & { reporter: string; published: boolean })[]; alertReportsNeeded: number; rides: RideView[]; drivers: { id: string; name: string; position: LatLng; heading: number | null; busy: boolean }[] }
export interface ApiErrorBody { error: { code: string; message: string; fields?: Record<string, string>; requestId?: string } }
