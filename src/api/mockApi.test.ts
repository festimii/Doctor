import { beforeEach, describe, expect, it } from "vitest";
import { mockApi } from "./mockApi";

describe("mockApi patient flows", () => {
  beforeEach(() => {
    mockApi.__dangerousReset();
  });

  it("creates, lists, and searches patients", async () => {
    const actor = await mockApi.auth.login("reception", "reception123");

    const created = await mockApi.patients.create(
      {
        firstName: "Nora",
        lastName: "Valentine",
        dob: "1992-04-10",
        gender: "F",
        phone: "+1 555-777-0100",
      },
      actor,
    );

    expect(created.mrn.startsWith("MRN-")).toBe(true);

    const allPatients = await mockApi.patients.list("");
    expect(allPatients.some((patient) => patient.id === created.id)).toBe(true);

    const filtered = await mockApi.patients.list("nora");
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe(created.id);
  });
});

describe("mockApi billing flow", () => {
  beforeEach(() => {
    mockApi.__dangerousReset();
  });

  it("creates invoice and moves OPEN to PAID only after full payment", async () => {
    const cashier = await mockApi.auth.login("cashier", "cashier123");
    const patient = (await mockApi.patients.list(""))[0];
    const services = await mockApi.billing.listServices();

    const invoice = await mockApi.billing.createInvoice(
      {
        patientId: patient.id,
        items: [
          { serviceId: services[0].id, qty: 2 },
          { serviceId: services[1].id, qty: 1 },
        ],
        discountType: "PERCENT",
        discountValue: 10,
      },
      cashier,
    );

    expect(invoice.subtotal).toBe(105);
    expect(invoice.total).toBe(94.5);
    expect(invoice.status).toBe("OPEN");

    await mockApi.billing.addPayment(
      {
        invoiceId: invoice.id,
        amount: 60,
        method: "CASH",
      },
      cashier,
    );

    let latestInvoice = (await mockApi.billing.listInvoices()).find((item) => item.id === invoice.id)!;
    expect(latestInvoice.status).toBe("OPEN");
    expect(latestInvoice.balance).toBe(34.5);

    await mockApi.billing.addPayment(
      {
        invoiceId: invoice.id,
        amount: 34.5,
        method: "CARD",
      },
      cashier,
    );

    latestInvoice = (await mockApi.billing.listInvoices()).find((item) => item.id === invoice.id)!;
    expect(latestInvoice.status).toBe("PAID");
    expect(latestInvoice.balance).toBe(0);
  });

  it("supports refund and reopens invoice when net paid drops below total", async () => {
    const cashier = await mockApi.auth.login("cashier", "cashier123");
    const patient = (await mockApi.patients.list(""))[0];
    const service = (await mockApi.billing.listServices())[0];

    const invoice = await mockApi.billing.createInvoice(
      {
        patientId: patient.id,
        items: [{ serviceId: service.id, qty: 1 }],
        discountType: "NONE",
        discountValue: 0,
      },
      cashier,
    );

    const payment = await mockApi.billing.addPayment(
      {
        invoiceId: invoice.id,
        amount: invoice.total,
        method: "CASH",
      },
      cashier,
    );

    await mockApi.billing.addRefund(
      {
        paymentId: payment.id,
        amount: 10,
      },
      cashier,
    );

    const latestInvoice = (await mockApi.billing.listInvoices()).find((item) => item.id === invoice.id)!;
    expect(latestInvoice.status).toBe("OPEN");
    expect(latestInvoice.balance).toBe(10);
  });
});

describe("mockApi settings and modular pricing", () => {
  beforeEach(() => {
    mockApi.__dangerousReset();
  });

  it("updates system settings and feature toggles", async () => {
    const admin = await mockApi.auth.login("admin", "admin123");
    const updated = await mockApi.settings.update(
      {
        branding: {
          applicationName: "CityCare HIS",
        },
        features: {
          audit: false,
          cashier: true,
        },
      },
      admin,
    );

    expect(updated.branding.applicationName).toBe("CityCare HIS");
    expect(updated.features.audit).toBe(false);
    expect(updated.features.cashier).toBe(true);
  });

  it("updates dashboard visibility per role without overwriting untouched widgets", async () => {
    const admin = await mockApi.auth.login("admin", "admin123");

    const updated = await mockApi.settings.update(
      {
        dashboardVisibility: {
          DOCTOR: {
            kpiOpenInvoices: false,
            panelRecentPayments: false,
          },
        },
      },
      admin,
    );

    expect(updated.dashboardVisibility.DOCTOR.kpiOpenInvoices).toBe(false);
    expect(updated.dashboardVisibility.DOCTOR.panelRecentPayments).toBe(false);
    expect(updated.dashboardVisibility.DOCTOR.kpiTodayCheckIns).toBe(true);
    expect(updated.dashboardVisibility.RECEPTION.kpiOpenInvoices).toBe(true);
  });

  it("applies pricing profile, discount caps, and tax from settings", async () => {
    const admin = await mockApi.auth.login("admin", "admin123");
    const cashier = await mockApi.auth.login("cashier", "cashier123");
    const patient = (await mockApi.patients.list(""))[0];
    const service = (await mockApi.billing.listServices())[0];

    await mockApi.settings.update(
      {
        pricing: {
          activePricingProfileId: "price-private",
          maxDiscountPercent: 5,
          taxRatePercent: 10,
        },
      },
      admin,
    );

    const invoice = await mockApi.billing.createInvoice(
      {
        patientId: patient.id,
        items: [{ serviceId: service.id, qty: 1 }],
        discountType: "PERCENT",
        discountValue: 30,
      },
      cashier,
    );

    expect(invoice.pricingProfileId).toBe("price-private");
    expect(invoice.subtotal).toBe(48);
    expect(invoice.discountValue).toBe(5);
    expect(invoice.discountAmount).toBe(2.4);
    expect(invoice.taxAmount).toBe(4.56);
    expect(invoice.total).toBe(50.16);
  });
});

describe("mockApi front desk check-in", () => {
  beforeEach(() => {
    mockApi.__dangerousReset();
  });

  it("assigns daily queue number and supports emergency priority metadata", async () => {
    const reception = await mockApi.auth.login("reception", "reception123");
    const patient = (await mockApi.patients.list(""))[0];
    const department = (await mockApi.directory.listDepartments())[0];
    const doctor = (await mockApi.directory.listDoctors(department.id))[0];

    const regularTicket = await mockApi.queue.create(
      {
        patientId: patient.id,
        departmentId: department.id,
        doctorId: doctor.id,
        chiefComplaint: "Headache",
        isEmergency: false,
      },
      reception,
    );

    const emergencyTicket = await mockApi.queue.create(
      {
        patientId: patient.id,
        departmentId: department.id,
        doctorId: doctor.id,
        chiefComplaint: "Shortness of breath",
        isEmergency: true,
      },
      reception,
    );

    expect(regularTicket.queueDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(emergencyTicket.queueNumber).toBe(regularTicket.queueNumber + 1);
    expect(emergencyTicket.isEmergency).toBe(true);
    expect(emergencyTicket.triageLevel).toBe(1);
    expect(emergencyTicket.doctorName).toBe(doctor.fullName);
  });
});

describe("mockApi doctor automation workflow", () => {
  beforeEach(() => {
    mockApi.__dangerousReset();
  });

  it("completes consultation, auto-creates invoice, and auto-loads next patient", async () => {
    const reception = await mockApi.auth.login("reception", "reception123");
    const doctor = await mockApi.auth.login("doctor", "doctor123");
    const patients = await mockApi.patients.list("");
    const emergencyDept = (await mockApi.directory.listDepartments()).find(
      (department) => department.id === "dept-emergency",
    )!;
    const assignedDoctor = (await mockApi.directory.listDoctors(emergencyDept.id)).find(
      (entry) => entry.userId === doctor.id,
    )!;

    await mockApi.queue.create(
      {
        patientId: patients[0].id,
        departmentId: emergencyDept.id,
        doctorId: assignedDoctor.id,
        chiefComplaint: "Fever",
        isEmergency: false,
      },
      reception,
    );

    await mockApi.queue.create(
      {
        patientId: patients[1].id,
        departmentId: emergencyDept.id,
        doctorId: assignedDoctor.id,
        chiefComplaint: "Back pain",
        isEmergency: false,
      },
      reception,
    );

    const waitingQueue = (await mockApi.queue.list()).filter(
      (ticket) => ticket.status === "WAITING" && ticket.doctorId === assignedDoctor.id,
    );
    const firstTicket = waitingQueue[0];
    await mockApi.queue.updateStatus(firstTicket.id, "IN_PROGRESS", doctor);

    const result = await mockApi.clinical.completeConsultation(
      {
        ticketId: firstTicket.id,
        note: {
          subjective: "Patient reports high fever.",
          objective: "Temp 39C.",
          assessment: "Acute viral syndrome.",
          plan: "Hydration and medication.",
        },
      },
      doctor,
    );

    expect(result.invoice.status).toBe("OPEN");
    expect(result.invoice.items.length).toBeGreaterThan(0);
    expect(result.completedTicket.status).toBe("DONE");
    expect(result.nextTicket?.status).toBe("IN_PROGRESS");
  });
});
