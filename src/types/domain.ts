export type Role = "ADMIN" | "RECEPTION" | "DOCTOR" | "CASHIER";
export type Gender = "M" | "F" | "OTHER";
export type AppointmentStatus = "SCHEDULED" | "CANCELLED" | "COMPLETED";
export type QueueStatus = "WAITING" | "IN_PROGRESS" | "DONE";
export type EncounterSource = "APPOINTMENT" | "TICKET";
export type EncounterStatus = "OPEN" | "CLOSED";
export type DiscountType = "NONE" | "PERCENT" | "FIXED";
export type InvoiceStatus = "OPEN" | "PAID" | "VOID";
export type PaymentMethod = "CASH" | "CARD";
export type FeatureModuleKey = "reception" | "clinical" | "cashier" | "audit";
export type DashboardWidgetKey =
  | "kpiTodayCheckIns"
  | "kpiEmergencyWaiting"
  | "kpiConsultationsToday"
  | "kpiRegisteredPatients"
  | "kpiOpenInvoices"
  | "kpiTodayNetCollections"
  | "kpiInvoicesCreatedToday"
  | "kpiAvgInvoiceValue"
  | "panelPriorityQueueWatch"
  | "panelQuickTools"
  | "panelQueueByDepartment"
  | "panelOpenBillsSnapshot"
  | "panelRecentCheckIns"
  | "panelRecentPayments";

export interface SessionUser {
  id: string;
  username: string;
  fullName: string;
  role: Role;
}

export interface Patient {
  id: string;
  mrn: string;
  firstName: string;
  lastName: string;
  dob: string;
  gender: Gender;
  phone: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  createdAt: string;
}

export interface Appointment {
  id: string;
  patientId: string;
  department: string;
  startAt: string;
  status: AppointmentStatus;
}

export interface QueueTicket {
  id: string;
  patientId: string;
  token: string;
  queueNumber: number;
  queueDate: string;
  isEmergency: boolean;
  departmentId: string;
  triageLevel: number;
  department: string;
  doctorId: string;
  doctorName: string;
  chiefComplaint: string;
  status: QueueStatus;
  createdAt: string;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
}

export interface DoctorDirectoryEntry {
  id: string;
  fullName: string;
  departmentId: string;
  userId?: string;
  isActive: boolean;
}

export interface ClinicalNote {
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
}

export interface Encounter {
  id: string;
  patientId: string;
  sourceType: EncounterSource;
  sourceId?: string;
  clinicianId: string;
  status: EncounterStatus;
  openedAt: string;
  closedAt?: string;
  note: ClinicalNote;
}

export interface Service {
  id: string;
  code: string;
  name: string;
  basePrice: number;
  isActive: boolean;
}

export interface ServicePackageItem {
  serviceId: string;
  qty: number;
}

export interface ServicePackage {
  id: string;
  code: string;
  name: string;
  description?: string;
  items: ServicePackageItem[];
  isActive: boolean;
}

export interface InvoiceLine {
  serviceId: string;
  serviceName: string;
  qty: number;
  baseUnitPrice: number;
  unitPrice: number;
  total: number;
}

export interface Invoice {
  id: string;
  patientId: string;
  encounterId?: string;
  subtotal: number;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  taxAmount: number;
  total: number;
  paidAmount: number;
  balance: number;
  status: InvoiceStatus;
  currencyCode: string;
  pricingProfileId: string;
  createdAt: string;
  items: InvoiceLine[];
}

export interface Payment {
  id: string;
  invoiceId: string;
  method: PaymentMethod;
  amount: number;
  refundedAmount: number;
  createdAt: string;
  receivedBy: string;
}

export interface Refund {
  id: string;
  paymentId: string;
  invoiceId: string;
  amount: number;
  createdAt: string;
  createdBy: string;
}

export interface CashClose {
  id: string;
  cashierId: string;
  businessDate: string;
  totalsByMethod: Record<PaymentMethod, number>;
  paymentsCount: number;
  refundsCount: number;
  netTotal: number;
  createdAt: string;
  isLocked: boolean;
}

export interface AuditEvent {
  id: string;
  actorUserId: string;
  actorRole: Role;
  action: string;
  entity: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface DailyPaymentSummary {
  businessDate: string;
  totalsByMethod: Record<PaymentMethod, number>;
  paymentsCount: number;
  refundsCount: number;
  netTotal: number;
}

export interface PricingProfile {
  id: string;
  name: string;
  description?: string;
  multiplier: number;
  isActive: boolean;
}

export interface PricingRules {
  allowManualDiscount: boolean;
  allowedDiscountTypes: DiscountType[];
  maxDiscountPercent: number;
  maxDiscountFixed: number;
  taxRatePercent: number;
  activePricingProfileId: string;
}

export interface BrandingSettings {
  applicationName: string;
  applicationTagline: string;
}

export interface LocalizationSettings {
  locale: string;
  currencyCode: string;
  currencySymbol: string;
}

export interface FeatureToggles {
  reception: boolean;
  clinical: boolean;
  cashier: boolean;
  audit: boolean;
}

export interface DashboardVisibilitySettings {
  ADMIN: Record<DashboardWidgetKey, boolean>;
  RECEPTION: Record<DashboardWidgetKey, boolean>;
  DOCTOR: Record<DashboardWidgetKey, boolean>;
  CASHIER: Record<DashboardWidgetKey, boolean>;
}

export interface SystemSettings {
  branding: BrandingSettings;
  localization: LocalizationSettings;
  pricing: PricingRules;
  features: FeatureToggles;
  dashboardVisibility: DashboardVisibilitySettings;
}
