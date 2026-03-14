import { describe, expect, it } from "vitest";
import { canAccessPath } from "./roleUtils";

describe("RBAC route gating", () => {
  it("allows reception routes for RECEPTION", () => {
    expect(canAccessPath("RECEPTION", "/reception/patients")).toBe(true);
    expect(canAccessPath("RECEPTION", "/ops/frontdesk-billing")).toBe(true);
    expect(canAccessPath("RECEPTION", "/reception/queue")).toBe(true);
  });

  it("blocks restricted modules for RECEPTION", () => {
    expect(canAccessPath("RECEPTION", "/admin/audit")).toBe(false);
  });

  it("allows merged billing route for CASHIER", () => {
    expect(canAccessPath("CASHIER", "/ops/frontdesk-billing")).toBe(true);
    expect(canAccessPath("CASHIER", "/cashier/billing")).toBe(true);
  });

  it("allows admin access to all protected routes", () => {
    expect(canAccessPath("ADMIN", "/reception/patients")).toBe(true);
    expect(canAccessPath("ADMIN", "/ops/frontdesk-billing")).toBe(true);
    expect(canAccessPath("ADMIN", "/doctor/clinical")).toBe(true);
    expect(canAccessPath("ADMIN", "/cashier/billing")).toBe(true);
    expect(canAccessPath("ADMIN", "/admin/settings")).toBe(true);
    expect(canAccessPath("ADMIN", "/admin/audit")).toBe(true);
  });
});
