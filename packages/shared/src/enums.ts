export const ROLES = ['PASSENGER', 'DRIVER', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const RIDE_STATUSES = [
  'SEARCHING',
  'ACCEPTED',
  'ARRIVED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
  'NO_DRIVERS',
] as const;
export type RideStatus = (typeof RIDE_STATUSES)[number];

export const CATEGORY_CODES = ['ECONOMICO', 'COMFORT', 'EXECUTIVO', 'MOTO'] as const;
export type CategoryCode = (typeof CATEGORY_CODES)[number];

export const VEHICLE_TYPES = ['CAR', 'MOTO'] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

export const DRIVER_STATUSES = [
  'PENDING_DOCUMENTS',
  'IN_REVIEW',
  'APPROVED',
  'REJECTED',
  'SUSPENDED',
] as const;
export type DriverStatus = (typeof DRIVER_STATUSES)[number];

export const REVIEW_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const DOCUMENT_TYPES = ['CNH', 'CRLV', 'PROFILE_PHOTO', 'CRIMINAL_RECORD'] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const PAYMENT_METHOD_TYPES = ['CARD', 'PIX', 'CASH'] as const;
export type PaymentMethodType = (typeof PAYMENT_METHOD_TYPES)[number];

export const PAYMENT_STATUSES = ['PENDING', 'PAID', 'FAILED', 'REFUNDED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const TRANSACTION_TYPES = [
  'CHARGE',
  'COMMISSION',
  'DRIVER_EARNING',
  'COUPON_SUBSIDY',
  'CANCELLATION_FEE',
  'REFUND',
] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const COUPON_TYPES = ['PERCENT', 'FIXED'] as const;
export type CouponType = (typeof COUPON_TYPES)[number];

export const TICKET_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_CATEGORIES = ['SAFETY', 'PAYMENT', 'LOST_ITEM', 'BEHAVIOR', 'APP', 'OTHER'] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export const USER_STATUSES = ['ACTIVE', 'BLOCKED'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const RESERVATION_STATUSES = ['SCHEDULED', 'STARTED', 'CANCELLED', 'FAILED'] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];
export const ROAD_ALERT_TYPES = ['ACCIDENT', 'TRAFFIC', 'HAZARD', 'CLOSURE', 'WORKS', 'FLOOD'] as const;
export type RoadAlertType = (typeof ROAD_ALERT_TYPES)[number];

export const EMERGENCY_STATUSES = ['OPEN', 'CANCELLED', 'RESOLVED'] as const;
export type EmergencyStatus = (typeof EMERGENCY_STATUSES)[number];
