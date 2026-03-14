import {
  mergeDashboardVisibility,
  type DashboardVisibilityPatch,
} from "../dashboard/visibility";
import type {
  Appointment,
  AuditEvent,
  BrandingSettings,
  CashClose,
  ClinicalNote,
  Department,
  DailyPaymentSummary,
  DiscountType,
  DoctorDirectoryEntry,
  Encounter,
  EncounterSource,
  FeatureToggles,
  Invoice,
  LocalizationSettings,
  Patient,
  Payment,
  PaymentMethod,
  PricingProfile,
  PricingRules,
  QueueStatus,
  QueueTicket,
  Refund,
  Role,
  Service,
  ServicePackage,
  SessionUser,
  SystemSettings,
} from "../types/domain";
import { defaultPricingProfiles, defaultSystemSettings } from "../settings/defaultSettings";
import { calculateInvoicePricing } from "../pricing/pricingEngine";

type InternalUser = SessionUser & { password: string; isActive: boolean };

interface MockDb {
  users: InternalUser[];
  systemSettings: SystemSettings;
  pricingProfiles: PricingProfile[];
  patients: Patient[];
  departments: Department[];
  doctors: DoctorDirectoryEntry[];
  appointments: Appointment[];
  queueTickets: QueueTicket[];
  encounters: Encounter[];
  services: Service[];
  servicePackages: ServicePackage[];
  invoices: Invoice[];
  payments: Payment[];
  refunds: Refund[];
  cashClosures: CashClose[];
  auditEvents: AuditEvent[];
}

type CounterKey =
  | "patient"
  | "appointment"
  | "ticket"
  | "encounter"
  | "invoice"
  | "payment"
  | "refund"
  | "cashClose"
  | "audit"
  | "pricingProfile";

interface Counters {
  patient: number;
  appointment: number;
  ticket: number;
  encounter: number;
  invoice: number;
  payment: number;
  refund: number;
  cashClose: number;
  audit: number;
  pricingProfile: number;
}

interface PatientCreateInput {
  firstName: string;
  lastName: string;
  dob: string;
  gender: Patient["gender"];
  phone: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
}

interface AppointmentCreateInput {
  patientId: string;
  department: string;
  startAt: string;
}

interface QueueTicketCreateInput {
  patientId: string;
  departmentId: string;
  doctorId: string;
  chiefComplaint: string;
  isEmergency: boolean;
  triageLevel?: number;
}

interface EncounterCreateInput {
  patientId: string;
  sourceType: EncounterSource;
  sourceId?: string;
  note: ClinicalNote;
}

interface ClinicalCompletionInput {
  ticketId: string;
  note: ClinicalNote;
  selectedServices?: Array<{ serviceId: string; qty: number }>;
}

interface ClinicalCompletionResult {
  encounter: Encounter;
  invoice: Invoice;
  completedTicket: QueueTicket;
  nextTicket: QueueTicket | null;
}

interface InvoiceCreateInput {
  patientId: string;
  encounterId?: string;
  items: Array<{ serviceId: string; qty: number }>;
  discountType: DiscountType;
  discountValue: number;
}

interface InvoiceAddLinesInput {
  invoiceId: string;
  items: Array<{ serviceId: string; qty: number }>;
}

interface InvoiceApplyPackageInput {
  invoiceId: string;
  packageId: string;
}

interface InvoiceApplyDiscountInput {
  invoiceId: string;
  discountType: DiscountType;
  discountValue: number;
}

interface PaymentCreateInput {
  invoiceId: string;
  amount: number;
  method: PaymentMethod;
}

interface RefundCreateInput {
  paymentId: string;
  amount: number;
}

interface CashCloseInput {
  businessDate: string;
}

interface SettingsUpdateInput {
  branding?: Partial<BrandingSettings>;
  localization?: Partial<LocalizationSettings>;
  pricing?: Partial<PricingRules>;
  features?: Partial<FeatureToggles>;
  dashboardVisibility?: DashboardVisibilityPatch;
}

interface PricingProfileCreateInput {
  name: string;
  description?: string;
  multiplier: number;
  isActive?: boolean;
}

interface PricingProfileUpdateInput {
  name?: string;
  description?: string;
  multiplier?: number;
  isActive?: boolean;
}

const latencyMs = 120;

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const withLatency = <T>(value: T, ms = latencyMs): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(clone(value)), ms));

const roundMoney = (amount: number): number =>
  Number(Math.max(0, amount).toFixed(2));

const buildInitialDb = (): MockDb => ({
  users: [
    {
      id: "u-admin",
      username: "admin",
      fullName: "System Administrator",
      role: "ADMIN",
      password: "admin123",
      isActive: true,
    },
    {
      id: "u-reception",
      username: "reception",
      fullName: "Reception Desk",
      role: "RECEPTION",
      password: "reception123",
      isActive: true,
    },
    {
      id: "u-doctor",
      username: "doctor",
      fullName: "Dr. Taylor",
      role: "DOCTOR",
      password: "doctor123",
      isActive: true,
    },
    {
      id: "u-cashier",
      username: "cashier",
      fullName: "Main Cashier",
      role: "CASHIER",
      password: "cashier123",
      isActive: true,
    },
  ],
  systemSettings: clone(defaultSystemSettings),
  pricingProfiles: clone(defaultPricingProfiles),
  patients: [
    {
      id: "pat-1001",
      mrn: "MRN-1001",
      firstName: "Amina",
      lastName: "Khan",
      dob: "1990-06-12",
      gender: "F",
      phone: "+1 555-101-9001",
      address: "742 Lakeview Ave",
      emergencyContactName: "Samir Khan",
      emergencyContactPhone: "+1 555-101-9002",
      createdAt: "2026-03-01T08:00:00.000Z",
    },
    {
      id: "pat-1002",
      mrn: "MRN-1002",
      firstName: "Lucas",
      lastName: "Wright",
      dob: "1986-01-09",
      gender: "M",
      phone: "+1 555-202-4444",
      address: "18 Cedar Street",
      emergencyContactName: "Julia Wright",
      emergencyContactPhone: "+1 555-202-4445",
      createdAt: "2026-03-01T09:15:00.000Z",
    },
  ],
  departments: [
    { id: "dept-emergency", code: "ER", name: "Emergency", isActive: true },
    { id: "dept-general", code: "GM", name: "General Medicine", isActive: true },
    { id: "dept-pediatrics", code: "PD", name: "Pediatrics", isActive: true },
  ],
  doctors: [
    {
      id: "doc-1",
      fullName: "Dr. Hannah Cole",
      departmentId: "dept-emergency",
      userId: "u-doctor",
      isActive: true,
    },
    { id: "doc-2", fullName: "Dr. Victor Hall", departmentId: "dept-emergency", isActive: true },
    { id: "doc-3", fullName: "Dr. Amal Rahman", departmentId: "dept-general", isActive: true },
    { id: "doc-4", fullName: "Dr. Peter Long", departmentId: "dept-general", isActive: true },
    { id: "doc-5", fullName: "Dr. Sara Mendez", departmentId: "dept-pediatrics", isActive: true },
  ],
  appointments: [
    {
      id: "apt-1",
      patientId: "pat-1001",
      department: "General Medicine",
      startAt: "2026-03-03T09:30:00.000Z",
      status: "SCHEDULED",
    },
  ],
  queueTickets: [
    {
      id: "qt-1",
      patientId: "pat-1002",
      token: "001",
      queueNumber: 1,
      queueDate: "2026-03-03",
      isEmergency: false,
      departmentId: "dept-emergency",
      triageLevel: 2,
      department: "Emergency",
      doctorId: "doc-1",
      doctorName: "Dr. Hannah Cole",
      chiefComplaint: "Chest discomfort",
      status: "WAITING",
      createdAt: "2026-03-03T09:20:00.000Z",
    },
  ],
  encounters: [],
  services: [
    { id: "svc-consult", code: "CONS-01", name: "Consultation", basePrice: 40, isActive: true },
    { id: "svc-cbc", code: "LAB-CBC", name: "CBC Lab Test", basePrice: 25, isActive: true },
    { id: "svc-xray", code: "IMG-XRAY", name: "X-Ray Chest", basePrice: 55, isActive: true },
    { id: "svc-inj", code: "PROC-INJ", name: "Injection Procedure", basePrice: 15, isActive: true },
  ],
  servicePackages: [
    {
      id: "pack-basic-screening",
      code: "PACK-BASIC",
      name: "Basic Screening Package",
      description: "Consultation + CBC",
      items: [
        { serviceId: "svc-consult", qty: 1 },
        { serviceId: "svc-cbc", qty: 1 },
      ],
      isActive: true,
    },
    {
      id: "pack-respiratory",
      code: "PACK-RESP",
      name: "Respiratory Package",
      description: "Consultation + X-Ray Chest",
      items: [
        { serviceId: "svc-consult", qty: 1 },
        { serviceId: "svc-xray", qty: 1 },
      ],
      isActive: true,
    },
  ],
  invoices: [],
  payments: [],
  refunds: [],
  cashClosures: [],
  auditEvents: [],
});

const buildInitialCounters = (): Counters => ({
  patient: 1003,
  appointment: 2,
  ticket: 2,
  encounter: 1,
  invoice: 1,
  payment: 1,
  refund: 1,
  cashClose: 1,
  audit: 1,
  pricingProfile: 4,
});

let db = buildInitialDb();
let counters = buildInitialCounters();

const toSessionUser = (user: InternalUser): SessionUser => ({
  id: user.id,
  username: user.username,
  fullName: user.fullName,
  role: user.role,
});

const nextId = (prefix: string, key: CounterKey): string => {
  const value = counters[key];
  counters[key] += 1;
  return `${prefix}-${value}`;
};

const appendAudit = (
  actor: SessionUser,
  action: string,
  entity: string,
  entityId: string,
  details: string,
): void => {
  db.auditEvents.unshift({
    id: nextId("aud", "audit"),
    actorUserId: actor.id,
    actorRole: actor.role,
    action,
    entity,
    entityId,
    details,
    createdAt: new Date().toISOString(),
  });
};

const ensureActorRole = (role: Role, expected: Role[]): void => {
  if (!expected.includes(role)) {
    throw new Error("You do not have permission for this action.");
  }
};

const normalizePricingRules = (rules: PricingRules): PricingRules => {
  const allowedDiscountTypes = rules.allowedDiscountTypes
    .filter(
      (type): type is DiscountType =>
        type === "NONE" || type === "PERCENT" || type === "FIXED",
    )
    .filter((type, index, arr) => arr.indexOf(type) === index);
  const normalizedAllowedDiscountTypes: DiscountType[] =
    allowedDiscountTypes.length > 0 ? allowedDiscountTypes : ["NONE"];

  return {
    ...rules,
    allowedDiscountTypes: normalizedAllowedDiscountTypes,
    maxDiscountPercent: roundMoney(Math.min(Math.max(rules.maxDiscountPercent, 0), 100)),
    maxDiscountFixed: roundMoney(Math.max(rules.maxDiscountFixed, 0)),
    taxRatePercent: roundMoney(Math.min(Math.max(rules.taxRatePercent, 0), 100)),
  };
};

const getPricingProfileOrThrow = (id: string): PricingProfile => {
  const profile = db.pricingProfiles.find((item) => item.id === id);
  if (!profile) {
    throw new Error(`Pricing profile '${id}' not found.`);
  }
  return profile;
};

const getActivePricingProfile = (): PricingProfile => {
  const requestedProfile = db.pricingProfiles.find(
    (item) => item.id === db.systemSettings.pricing.activePricingProfileId && item.isActive,
  );

  if (requestedProfile) {
    return requestedProfile;
  }

  const fallbackProfile = db.pricingProfiles.find((item) => item.isActive);
  if (!fallbackProfile) {
    throw new Error("No active pricing profile configured.");
  }

  db.systemSettings.pricing.activePricingProfileId = fallbackProfile.id;
  return fallbackProfile;
};

const toBusinessDate = (value = new Date().toISOString()): string =>
  value.slice(0, 10);

const nextQueueNumberForDate = (date: string): number => {
  const numbers = db.queueTickets
    .filter((ticket) => ticket.queueDate === date)
    .map((ticket) => ticket.queueNumber);
  const maxValue = numbers.length > 0 ? Math.max(...numbers) : 0;
  return maxValue + 1;
};

const compareQueuePriority = (a: QueueTicket, b: QueueTicket): number => {
  if (a.isEmergency !== b.isEmergency) {
    return a.isEmergency ? -1 : 1;
  }
  if (a.queueDate !== b.queueDate) {
    return b.queueDate.localeCompare(a.queueDate);
  }
  return a.queueNumber - b.queueNumber;
};

const getDoctorProfileForUserOrThrow = (userId: string): DoctorDirectoryEntry => {
  const profile = db.doctors.find(
    (doctor) => doctor.isActive && doctor.userId === userId,
  );
  if (!profile) {
    throw new Error("No doctor profile linked to this user.");
  }
  return profile;
};

const getDefaultConsultationServiceOrThrow = (): Service => {
  const service =
    db.services.find((item) => item.id === "svc-consult" && item.isActive) ??
    db.services.find((item) => item.isActive);
  if (!service) {
    throw new Error("No active services configured for billing.");
  }
  return service;
};

const pickNextWaitingTicketForDoctor = (doctorId: string): QueueTicket | null => {
  const next = db.queueTickets
    .filter((ticket) => ticket.status === "WAITING" && ticket.doctorId === doctorId)
    .sort(compareQueuePriority)[0];
  return next ?? null;
};

const parseBusinessDate = (input: string): string => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    throw new Error("Business date must be in YYYY-MM-DD format.");
  }

  return input;
};

const computeDailySummary = (businessDate: string): DailyPaymentSummary => {
  const normalizedDate = parseBusinessDate(businessDate);
  const totalsByMethod: Record<PaymentMethod, number> = { CASH: 0, CARD: 0 };
  const paymentsForDay = db.payments.filter((payment) =>
    payment.createdAt.startsWith(normalizedDate),
  );
  const refundsForDay = db.refunds.filter((refund) => refund.createdAt.startsWith(normalizedDate));

  for (const payment of paymentsForDay) {
    totalsByMethod[payment.method] = roundMoney(totalsByMethod[payment.method] + payment.amount);
  }

  for (const refund of refundsForDay) {
    const relatedPayment = db.payments.find((payment) => payment.id === refund.paymentId);
    if (!relatedPayment) {
      continue;
    }
    totalsByMethod[relatedPayment.method] = roundMoney(
      totalsByMethod[relatedPayment.method] - refund.amount,
    );
  }

  const netTotal = roundMoney(totalsByMethod.CASH + totalsByMethod.CARD);

  return {
    businessDate: normalizedDate,
    totalsByMethod,
    paymentsCount: paymentsForDay.length,
    refundsCount: refundsForDay.length,
    netTotal,
  };
};

const upsertInvoiceStatus = (invoice: Invoice): void => {
  const paidAmount = roundMoney(invoice.paidAmount);
  const balance = roundMoney(invoice.total - paidAmount);
  invoice.paidAmount = paidAmount;
  invoice.balance = balance;
  invoice.status = balance <= 0 ? "PAID" : "OPEN";
};

const getInvoiceOrThrow = (invoiceId: string): Invoice => {
  const invoice = db.invoices.find((item) => item.id === invoiceId);
  if (!invoice) {
    throw new Error("Invoice not found.");
  }
  return invoice;
};

const ensureInvoiceEditable = (invoice: Invoice): void => {
  if (invoice.status === "VOID") {
    throw new Error("Void invoice cannot be edited.");
  }
  if (invoice.status === "PAID") {
    throw new Error("Paid invoice cannot be edited.");
  }
};

const getPricingProfileByIdOrFallback = (id: string): PricingProfile => {
  return (
    db.pricingProfiles.find((profile) => profile.id === id && profile.isActive) ??
    getActivePricingProfile()
  );
};

const recalculateInvoice = (
  invoice: Invoice,
  options?: {
    discountType?: DiscountType;
    discountValue?: number;
  },
): void => {
  const pricingProfile = getPricingProfileByIdOrFallback(invoice.pricingProfileId);

  const calculation = calculateInvoicePricing({
    lines: invoice.items.map((line) => {
      const service = db.services.find(
        (candidate) => candidate.id === line.serviceId && candidate.isActive,
      );
      if (!service) {
        throw new Error("Service on invoice is no longer active.");
      }
      return {
        service,
        qty: line.qty,
      };
    }),
    discountType: options?.discountType ?? invoice.discountType,
    discountValue: options?.discountValue ?? invoice.discountValue,
    pricingProfile,
    pricingRules: db.systemSettings.pricing,
  });

  invoice.pricingProfileId = pricingProfile.id;
  invoice.currencyCode = db.systemSettings.localization.currencyCode;
  invoice.items = calculation.lines;
  invoice.subtotal = calculation.subtotal;
  invoice.discountType = calculation.appliedDiscountType;
  invoice.discountValue = calculation.appliedDiscountValue;
  invoice.discountAmount = calculation.discountAmount;
  invoice.taxAmount = calculation.taxAmount;
  invoice.total = calculation.total;
  upsertInvoiceStatus(invoice);
};

export const mockApi = {
  auth: {
    async login(username: string, password: string): Promise<SessionUser> {
      const normalizedUsername = username.trim().toLowerCase();
      const user = db.users.find(
        (candidate) =>
          candidate.username.toLowerCase() === normalizedUsername &&
          candidate.password === password &&
          candidate.isActive,
      );

      if (!user) {
        throw new Error("Invalid username or password.");
      }

      return withLatency(toSessionUser(user));
    },
  },

  settings: {
    async get(): Promise<SystemSettings> {
      return withLatency(db.systemSettings);
    },

    async update(input: SettingsUpdateInput, actor: SessionUser): Promise<SystemSettings> {
      ensureActorRole(actor.role, ["ADMIN"]);

      const mergedSettings: SystemSettings = {
        branding: { ...db.systemSettings.branding, ...input.branding },
        localization: { ...db.systemSettings.localization, ...input.localization },
        pricing: normalizePricingRules({
          ...db.systemSettings.pricing,
          ...input.pricing,
        }),
        features: { ...db.systemSettings.features, ...input.features },
        dashboardVisibility: mergeDashboardVisibility(
          db.systemSettings.dashboardVisibility,
          input.dashboardVisibility,
        ),
      };

      const activeProfile = getPricingProfileOrThrow(
        mergedSettings.pricing.activePricingProfileId,
      );
      if (!activeProfile.isActive) {
        throw new Error("Active pricing profile must be enabled.");
      }
      db.systemSettings = mergedSettings;

      appendAudit(
        actor,
        "UPDATE_SETTINGS",
        "SystemSettings",
        "global",
        "Updated branding/localization/pricing/features/dashboard settings",
      );

      return withLatency(db.systemSettings);
    },

    async listPricingProfiles(): Promise<PricingProfile[]> {
      return withLatency(db.pricingProfiles);
    },

    async createPricingProfile(
      input: PricingProfileCreateInput,
      actor: SessionUser,
    ): Promise<PricingProfile> {
      ensureActorRole(actor.role, ["ADMIN"]);
      const normalizedName = input.name.trim();
      if (!normalizedName) {
        throw new Error("Pricing profile name is required.");
      }

      const profile: PricingProfile = {
        id: nextId("pp", "pricingProfile"),
        name: normalizedName,
        description: input.description?.trim() || "",
        multiplier: roundMoney(Math.max(0.01, input.multiplier)),
        isActive: input.isActive ?? true,
      };

      db.pricingProfiles.push(profile);
      appendAudit(
        actor,
        "CREATE_PRICING_PROFILE",
        "PricingProfile",
        profile.id,
        `Created pricing profile ${profile.name} (x${profile.multiplier})`,
      );
      return withLatency(profile);
    },

    async updatePricingProfile(
      id: string,
      input: PricingProfileUpdateInput,
      actor: SessionUser,
    ): Promise<PricingProfile> {
      ensureActorRole(actor.role, ["ADMIN"]);
      const profile = getPricingProfileOrThrow(id);

      if (typeof input.name === "string") {
        profile.name = input.name.trim() || profile.name;
      }
      if (typeof input.description === "string") {
        profile.description = input.description.trim();
      }
      if (typeof input.multiplier === "number") {
        profile.multiplier = roundMoney(Math.max(0.01, input.multiplier));
      }
      if (typeof input.isActive === "boolean") {
        if (
          !input.isActive &&
          db.systemSettings.pricing.activePricingProfileId === profile.id
        ) {
          throw new Error("Cannot disable the currently active pricing profile.");
        }
        profile.isActive = input.isActive;
      }

      appendAudit(
        actor,
        "UPDATE_PRICING_PROFILE",
        "PricingProfile",
        profile.id,
        `Updated pricing profile ${profile.name}`,
      );

      return withLatency(profile);
    },
  },

  patients: {
    async list(search = ""): Promise<Patient[]> {
      const query = search.trim().toLowerCase();
      const patients = db.patients
        .filter((patient) => {
          if (!query) {
            return true;
          }
          const fullName = `${patient.firstName} ${patient.lastName}`.toLowerCase();
          return (
            patient.mrn.toLowerCase().includes(query) ||
            fullName.includes(query) ||
            patient.phone.toLowerCase().includes(query)
          );
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      return withLatency(patients);
    },

    async create(input: PatientCreateInput, actor: SessionUser): Promise<Patient> {
      ensureActorRole(actor.role, ["ADMIN", "RECEPTION"]);

      const patient: Patient = {
        id: nextId("pat", "patient"),
        mrn: `MRN-${counters.patient - 1}`,
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        dob: input.dob,
        gender: input.gender,
        phone: input.phone.trim(),
        address: input.address?.trim() || "",
        emergencyContactName: input.emergencyContactName?.trim() || "",
        emergencyContactPhone: input.emergencyContactPhone?.trim() || "",
        createdAt: new Date().toISOString(),
      };

      db.patients.push(patient);
      appendAudit(actor, "CREATE_PATIENT", "Patient", patient.id, `Created patient ${patient.mrn}`);
      return withLatency(patient);
    },
  },

  directory: {
    async listDepartments(): Promise<Department[]> {
      return withLatency(db.departments.filter((department) => department.isActive));
    },

    async listDoctors(departmentId?: string): Promise<DoctorDirectoryEntry[]> {
      const doctors = db.doctors.filter((doctor) => {
        if (!doctor.isActive) {
          return false;
        }
        if (!departmentId) {
          return true;
        }
        return doctor.departmentId === departmentId;
      });
      return withLatency(doctors);
    },

    async getDoctorProfileForUser(userId: string): Promise<DoctorDirectoryEntry | null> {
      const doctor =
        db.doctors.find((item) => item.isActive && item.userId === userId) ?? null;
      return withLatency(doctor);
    },
  },

  appointments: {
    async list(): Promise<Appointment[]> {
      const appointments = [...db.appointments].sort((a, b) => b.startAt.localeCompare(a.startAt));
      return withLatency(appointments);
    },

    async create(input: AppointmentCreateInput, actor: SessionUser): Promise<Appointment> {
      ensureActorRole(actor.role, ["ADMIN", "RECEPTION"]);

      const patient = db.patients.find((candidate) => candidate.id === input.patientId);
      if (!patient) {
        throw new Error("Patient not found.");
      }

      const appointment: Appointment = {
        id: nextId("apt", "appointment"),
        patientId: input.patientId,
        department: input.department.trim(),
        startAt: input.startAt,
        status: "SCHEDULED",
      };

      db.appointments.push(appointment);
      appendAudit(
        actor,
        "CREATE_APPOINTMENT",
        "Appointment",
        appointment.id,
        `Scheduled for ${patient.mrn} at ${appointment.startAt}`,
      );
      return withLatency(appointment);
    },
  },

  queue: {
    async list(): Promise<QueueTicket[]> {
      const statusRank: Record<QueueStatus, number> = {
        WAITING: 1,
        IN_PROGRESS: 2,
        DONE: 3,
      };
      const tickets = [...db.queueTickets].sort((a, b) => {
        if (a.queueDate !== b.queueDate) {
          return b.queueDate.localeCompare(a.queueDate);
        }
        if (statusRank[a.status] !== statusRank[b.status]) {
          return statusRank[a.status] - statusRank[b.status];
        }
        if (a.status === "WAITING" && b.status === "WAITING" && a.isEmergency !== b.isEmergency) {
          return a.isEmergency ? -1 : 1;
        }
        return a.queueNumber - b.queueNumber;
      });
      return withLatency(tickets);
    },

    async create(input: QueueTicketCreateInput, actor: SessionUser): Promise<QueueTicket> {
      ensureActorRole(actor.role, ["ADMIN", "RECEPTION"]);

      const patient = db.patients.find((candidate) => candidate.id === input.patientId);
      if (!patient) {
        throw new Error("Patient not found.");
      }
      const department = db.departments.find(
        (candidate) => candidate.id === input.departmentId && candidate.isActive,
      );
      if (!department) {
        throw new Error("Department not found.");
      }
      const doctor = db.doctors.find(
        (candidate) =>
          candidate.id === input.doctorId &&
          candidate.departmentId === department.id &&
          candidate.isActive,
      );
      if (!doctor) {
        throw new Error("Doctor not found in selected department.");
      }
      const complaint = input.chiefComplaint.trim();
      if (!complaint) {
        throw new Error("Chief complaint is required.");
      }

      const queueDate = toBusinessDate();
      const queueNumber = nextQueueNumberForDate(queueDate);
      const isEmergency = Boolean(input.isEmergency);
      const triageLevel = isEmergency
        ? 1
        : Math.min(Math.max(input.triageLevel ?? 3, 1), 5);
      const ticket: QueueTicket = {
        id: nextId("qt", "ticket"),
        patientId: input.patientId,
        token: `${queueNumber}`.padStart(3, "0"),
        queueNumber,
        queueDate,
        isEmergency,
        departmentId: department.id,
        triageLevel,
        department: department.name,
        doctorId: doctor.id,
        doctorName: doctor.fullName,
        chiefComplaint: complaint,
        status: "WAITING",
        createdAt: new Date().toISOString(),
      };

      db.queueTickets.push(ticket);
      appendAudit(
        actor,
        "CREATE_TICKET",
        "QueueTicket",
        ticket.id,
        `Issued ${ticket.queueDate}-${ticket.token} (${department.name} / ${doctor.fullName})`,
      );
      return withLatency(ticket);
    },

    async updateStatus(id: string, status: QueueStatus, actor: SessionUser): Promise<QueueTicket> {
      ensureActorRole(actor.role, ["ADMIN", "RECEPTION", "DOCTOR"]);

      const ticket = db.queueTickets.find((candidate) => candidate.id === id);
      if (!ticket) {
        throw new Error("Queue ticket not found.");
      }

      ticket.status = status;
      appendAudit(
        actor,
        "UPDATE_TICKET_STATUS",
        "QueueTicket",
        ticket.id,
        `Status changed to ${status}`,
      );

      return withLatency(ticket);
    },

    async takeEmergency(id: string, actor: SessionUser): Promise<QueueTicket> {
      ensureActorRole(actor.role, ["ADMIN", "DOCTOR"]);

      const ticket = db.queueTickets.find((candidate) => candidate.id === id);
      if (!ticket) {
        throw new Error("Queue ticket not found.");
      }
      if (!ticket.isEmergency) {
        throw new Error("Selected ticket is not marked as emergency.");
      }
      if (ticket.status === "DONE") {
        throw new Error("Emergency ticket is already completed.");
      }

      const doctorProfile = getDoctorProfileForUserOrThrow(actor.id);
      ticket.doctorId = doctorProfile.id;
      ticket.doctorName = doctorProfile.fullName;
      ticket.status = "IN_PROGRESS";

      appendAudit(
        actor,
        "TAKE_EMERGENCY_TICKET",
        "QueueTicket",
        ticket.id,
        `Emergency reassigned to ${doctorProfile.fullName}`,
      );

      return withLatency(ticket);
    },
  },

  clinical: {
    async listEncounters(): Promise<Encounter[]> {
      const encounters = [...db.encounters].sort((a, b) => b.openedAt.localeCompare(a.openedAt));
      return withLatency(encounters);
    },

    async createEncounter(input: EncounterCreateInput, actor: SessionUser): Promise<Encounter> {
      ensureActorRole(actor.role, ["ADMIN", "DOCTOR"]);

      const patient = db.patients.find((candidate) => candidate.id === input.patientId);
      if (!patient) {
        throw new Error("Patient not found.");
      }

      const encounter: Encounter = {
        id: nextId("enc", "encounter"),
        patientId: input.patientId,
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        clinicianId: actor.id,
        status: "OPEN",
        openedAt: new Date().toISOString(),
        note: input.note,
      };

      db.encounters.unshift(encounter);
      appendAudit(
        actor,
        "CREATE_ENCOUNTER",
        "Encounter",
        encounter.id,
        `Opened encounter for ${patient.mrn}`,
      );

      return withLatency(encounter);
    },

    async completeConsultation(
      input: ClinicalCompletionInput,
      actor: SessionUser,
    ): Promise<ClinicalCompletionResult> {
      ensureActorRole(actor.role, ["ADMIN", "DOCTOR"]);

      const ticket = db.queueTickets.find((item) => item.id === input.ticketId);
      if (!ticket) {
        throw new Error("Queue ticket not found.");
      }
      if (ticket.status === "DONE") {
        throw new Error("Queue ticket is already completed.");
      }

      let doctorProfile: DoctorDirectoryEntry | null = null;
      if (actor.role === "DOCTOR") {
        doctorProfile = getDoctorProfileForUserOrThrow(actor.id);
        const canHandleTicket =
          ticket.doctorId === doctorProfile.id || ticket.isEmergency;
        if (!canHandleTicket) {
          throw new Error("This patient is assigned to another doctor.");
        }
        if (ticket.doctorId !== doctorProfile.id) {
          ticket.doctorId = doctorProfile.id;
          ticket.doctorName = doctorProfile.fullName;
        }
      }

      ticket.status = "IN_PROGRESS";

      const patient = db.patients.find((item) => item.id === ticket.patientId);
      if (!patient) {
        throw new Error("Patient not found.");
      }

      const encounter: Encounter = {
        id: nextId("enc", "encounter"),
        patientId: patient.id,
        sourceType: "TICKET",
        sourceId: ticket.id,
        clinicianId: actor.id,
        status: "CLOSED",
        openedAt: new Date().toISOString(),
        closedAt: new Date().toISOString(),
        note: input.note,
      };

      db.encounters.unshift(encounter);
      appendAudit(
        actor,
        "COMPLETE_CONSULTATION",
        "Encounter",
        encounter.id,
        `Completed consultation for ${patient.mrn}`,
      );

      const defaultService = getDefaultConsultationServiceOrThrow();
      const invoiceItems =
        input.selectedServices && input.selectedServices.length > 0
          ? input.selectedServices
          : [{ serviceId: defaultService.id, qty: 1 }];

      const invoice = await mockApi.billing.createInvoice(
        {
          patientId: patient.id,
          encounterId: encounter.id,
          items: invoiceItems,
          discountType: "NONE",
          discountValue: 0,
        },
        actor,
      );

      ticket.status = "DONE";
      appendAudit(
        actor,
        "COMPLETE_TICKET",
        "QueueTicket",
        ticket.id,
        `Completed ticket ${ticket.queueDate}-${ticket.token}`,
      );

      let nextTicket: QueueTicket | null = null;
      if (doctorProfile) {
        const candidate = pickNextWaitingTicketForDoctor(doctorProfile.id);
        if (candidate) {
          candidate.status = "IN_PROGRESS";
          nextTicket = candidate;
          appendAudit(
            actor,
            "AUTO_NEXT_PATIENT",
            "QueueTicket",
            candidate.id,
            `Auto-assigned next patient ${candidate.queueDate}-${candidate.token}`,
          );
        }
      }

      return withLatency({
        encounter,
        invoice,
        completedTicket: ticket,
        nextTicket,
      });
    },
  },

  billing: {
    async listServices(): Promise<Service[]> {
      const services = db.services.filter((service) => service.isActive);
      return withLatency(services);
    },

    async listPackages(): Promise<ServicePackage[]> {
      return withLatency(db.servicePackages.filter((pack) => pack.isActive));
    },

    async listInvoices(): Promise<Invoice[]> {
      const invoices = [...db.invoices].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return withLatency(invoices);
    },

    async listPayments(): Promise<Payment[]> {
      const payments = [...db.payments].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return withLatency(payments);
    },

    async listRefunds(): Promise<Refund[]> {
      const refunds = [...db.refunds].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return withLatency(refunds);
    },

    async listCashClosures(): Promise<CashClose[]> {
      const closures = [...db.cashClosures].sort((a, b) => b.businessDate.localeCompare(a.businessDate));
      return withLatency(closures);
    },

    async getDailySummary(businessDate: string): Promise<DailyPaymentSummary> {
      return withLatency(computeDailySummary(businessDate));
    },

    async createInvoice(input: InvoiceCreateInput, actor: SessionUser): Promise<Invoice> {
      ensureActorRole(actor.role, ["ADMIN", "RECEPTION", "CASHIER", "DOCTOR"]);

      const patient = db.patients.find((candidate) => candidate.id === input.patientId);
      if (!patient) {
        throw new Error("Patient not found.");
      }
      if (input.items.length < 1) {
        throw new Error("At least one service line is required.");
      }
      const pricingProfile = getActivePricingProfile();
      const lineInputs = input.items.map((line) => {
        const service = db.services.find(
          (candidate) => candidate.id === line.serviceId && candidate.isActive,
        );
        if (!service) {
          throw new Error("Invalid service selected.");
        }
        return { service, qty: line.qty };
      });

      const calculation = calculateInvoicePricing({
        lines: lineInputs,
        discountType: input.discountType,
        discountValue: input.discountValue,
        pricingProfile,
        pricingRules: db.systemSettings.pricing,
      });

      const invoice: Invoice = {
        id: nextId("inv", "invoice"),
        patientId: input.patientId,
        encounterId: input.encounterId,
        subtotal: calculation.subtotal,
        discountType: calculation.appliedDiscountType,
        discountValue: roundMoney(calculation.appliedDiscountValue),
        discountAmount: calculation.discountAmount,
        taxAmount: calculation.taxAmount,
        total: calculation.total,
        paidAmount: 0,
        balance: calculation.total,
        status: calculation.total === 0 ? "PAID" : "OPEN",
        currencyCode: db.systemSettings.localization.currencyCode,
        pricingProfileId: pricingProfile.id,
        createdAt: new Date().toISOString(),
        items: calculation.lines,
      };

      db.invoices.unshift(invoice);
      appendAudit(
        actor,
        "CREATE_INVOICE",
        "Invoice",
        invoice.id,
        `Created invoice ${invoice.id} for ${patient.mrn}, total ${invoice.total} (${pricingProfile.name})`,
      );

      return withLatency(invoice);
    },

    async addInvoiceLines(input: InvoiceAddLinesInput, actor: SessionUser): Promise<Invoice> {
      ensureActorRole(actor.role, ["ADMIN", "RECEPTION", "CASHIER"]);
      if (input.items.length < 1) {
        throw new Error("At least one service line is required.");
      }

      const invoice = getInvoiceOrThrow(input.invoiceId);
      ensureInvoiceEditable(invoice);

      const mergedQtyByService = new Map<string, number>();
      for (const existingLine of invoice.items) {
        mergedQtyByService.set(existingLine.serviceId, existingLine.qty);
      }

      for (const line of input.items) {
        const service = db.services.find(
          (candidate) => candidate.id === line.serviceId && candidate.isActive,
        );
        if (!service) {
          throw new Error("Invalid service selected.");
        }
        const qty = Math.max(1, Math.trunc(line.qty));
        mergedQtyByService.set(
          line.serviceId,
          (mergedQtyByService.get(line.serviceId) ?? 0) + qty,
        );
      }

      invoice.items = Array.from(mergedQtyByService.entries()).map(([serviceId, qty]) => {
        const service = db.services.find((item) => item.id === serviceId)!;
        return {
          serviceId: service.id,
          serviceName: service.name,
          qty,
          baseUnitPrice: service.basePrice,
          unitPrice: service.basePrice,
          total: roundMoney(service.basePrice * qty),
        };
      });

      recalculateInvoice(invoice);
      appendAudit(
        actor,
        "ADD_INVOICE_LINES",
        "Invoice",
        invoice.id,
        `Added ${input.items.length} additional line item(s)`,
      );
      return withLatency(invoice);
    },

    async applyPackage(input: InvoiceApplyPackageInput, actor: SessionUser): Promise<Invoice> {
      ensureActorRole(actor.role, ["ADMIN", "RECEPTION", "CASHIER"]);
      const invoice = getInvoiceOrThrow(input.invoiceId);
      ensureInvoiceEditable(invoice);

      const pack = db.servicePackages.find(
        (candidate) => candidate.id === input.packageId && candidate.isActive,
      );
      if (!pack) {
        throw new Error("Package not found.");
      }

      return mockApi.billing.addInvoiceLines(
        {
          invoiceId: input.invoiceId,
          items: pack.items,
        },
        actor,
      );
    },

    async applyInvoiceDiscount(
      input: InvoiceApplyDiscountInput,
      actor: SessionUser,
    ): Promise<Invoice> {
      ensureActorRole(actor.role, ["ADMIN", "RECEPTION", "CASHIER"]);
      const invoice = getInvoiceOrThrow(input.invoiceId);
      ensureInvoiceEditable(invoice);

      recalculateInvoice(invoice, {
        discountType: input.discountType,
        discountValue: input.discountValue,
      });

      appendAudit(
        actor,
        "APPLY_INVOICE_DISCOUNT",
        "Invoice",
        invoice.id,
        `Applied ${input.discountType} discount (${input.discountValue})`,
      );
      return withLatency(invoice);
    },

    async addPayment(input: PaymentCreateInput, actor: SessionUser): Promise<Payment> {
      ensureActorRole(actor.role, ["ADMIN", "RECEPTION", "CASHIER"]);

      const invoice = db.invoices.find((candidate) => candidate.id === input.invoiceId);
      if (!invoice) {
        throw new Error("Invoice not found.");
      }
      if (invoice.status === "VOID") {
        throw new Error("Cannot pay a void invoice.");
      }

      const amount = roundMoney(input.amount);
      if (amount <= 0) {
        throw new Error("Payment amount must be greater than 0.");
      }
      if (amount > invoice.balance) {
        throw new Error("Payment exceeds invoice balance.");
      }

      const payment: Payment = {
        id: nextId("pay", "payment"),
        invoiceId: invoice.id,
        method: input.method,
        amount,
        refundedAmount: 0,
        createdAt: new Date().toISOString(),
        receivedBy: actor.id,
      };

      db.payments.unshift(payment);
      invoice.paidAmount = roundMoney(invoice.paidAmount + amount);
      upsertInvoiceStatus(invoice);

      appendAudit(
        actor,
        "ADD_PAYMENT",
        "Payment",
        payment.id,
        `Payment ${payment.amount} via ${payment.method} for invoice ${invoice.id}`,
      );

      return withLatency(payment);
    },

    async addRefund(input: RefundCreateInput, actor: SessionUser): Promise<Refund> {
      ensureActorRole(actor.role, ["ADMIN", "RECEPTION", "CASHIER"]);

      const payment = db.payments.find((candidate) => candidate.id === input.paymentId);
      if (!payment) {
        throw new Error("Payment not found.");
      }
      const invoice = db.invoices.find((candidate) => candidate.id === payment.invoiceId);
      if (!invoice) {
        throw new Error("Invoice not found.");
      }

      const available = roundMoney(payment.amount - payment.refundedAmount);
      const amount = roundMoney(input.amount);

      if (amount <= 0) {
        throw new Error("Refund amount must be greater than 0.");
      }
      if (amount > available) {
        throw new Error("Refund exceeds refundable amount.");
      }

      const refund: Refund = {
        id: nextId("ref", "refund"),
        paymentId: payment.id,
        invoiceId: payment.invoiceId,
        amount,
        createdAt: new Date().toISOString(),
        createdBy: actor.id,
      };

      db.refunds.unshift(refund);
      payment.refundedAmount = roundMoney(payment.refundedAmount + amount);
      invoice.paidAmount = roundMoney(invoice.paidAmount - amount);
      upsertInvoiceStatus(invoice);

      appendAudit(
        actor,
        "ADD_REFUND",
        "Refund",
        refund.id,
        `Refunded ${refund.amount} from payment ${payment.id}`,
      );

      return withLatency(refund);
    },

    async closeDay(input: CashCloseInput, actor: SessionUser): Promise<CashClose> {
      ensureActorRole(actor.role, ["ADMIN", "CASHIER"]);
      const businessDate = parseBusinessDate(input.businessDate);

      const existing = db.cashClosures.find((record) => record.businessDate === businessDate);
      if (existing?.isLocked) {
        throw new Error(`Day ${businessDate} is already closed.`);
      }

      const summary = computeDailySummary(businessDate);
      const closeRecord: CashClose = {
        id: nextId("close", "cashClose"),
        cashierId: actor.id,
        businessDate,
        totalsByMethod: summary.totalsByMethod,
        paymentsCount: summary.paymentsCount,
        refundsCount: summary.refundsCount,
        netTotal: summary.netTotal,
        createdAt: new Date().toISOString(),
        isLocked: true,
      };

      db.cashClosures.unshift(closeRecord);
      appendAudit(
        actor,
        "CLOSE_CASH_DAY",
        "CashClose",
        closeRecord.id,
        `Closed day ${businessDate} with total ${closeRecord.netTotal}`,
      );

      return withLatency(closeRecord);
    },
  },

  audit: {
    async list(): Promise<AuditEvent[]> {
      return withLatency(db.auditEvents);
    },
  },

  __dangerousReset(): void {
    db = buildInitialDb();
    counters = buildInitialCounters();
  },
};

export type {
  AppointmentCreateInput,
  CashCloseInput,
  ClinicalCompletionInput,
  ClinicalCompletionResult,
  EncounterCreateInput,
  InvoiceAddLinesInput,
  InvoiceApplyDiscountInput,
  InvoiceApplyPackageInput,
  InvoiceCreateInput,
  PatientCreateInput,
  PaymentCreateInput,
  PricingProfileCreateInput,
  PricingProfileUpdateInput,
  QueueTicketCreateInput,
  RefundCreateInput,
  SettingsUpdateInput,
};
