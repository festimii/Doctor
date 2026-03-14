import { Navigate, Route, Routes } from "react-router-dom";
import { RequireAuth } from "../auth/RequireAuth";
import { RequireFeature } from "../auth/RequireFeature";
import { RequireRole } from "../auth/RequireRole";
import { AppShell } from "../components/layout/AppShell";
import { AuditPage } from "../features/admin/AuditPage";
import { SettingsPage } from "../features/admin/SettingsPage";
import { ClinicalPage } from "../features/clinical/ClinicalPage";
import { LoginPage } from "../features/auth/LoginPage";
import { CashierPage } from "../features/cashier/CashierPage";
import { HomePage } from "../features/dashboard/HomePage";
import { UnauthorizedPage } from "../features/common/UnauthorizedPage";
import { FrontDeskBillingPage } from "../features/ops/FrontDeskBillingPage";
import { PatientsPage } from "../features/reception/PatientsPage";

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />

          <Route
            path="/reception/patients"
            element={
              <RequireRole allowedRoles={["ADMIN", "RECEPTION"]}>
                <RequireFeature feature="reception">
                  <PatientsPage />
                </RequireFeature>
              </RequireRole>
            }
          />
          <Route
            path="/ops/frontdesk-billing"
            element={
              <RequireRole allowedRoles={["ADMIN", "RECEPTION", "CASHIER"]}>
                <FrontDeskBillingPage />
              </RequireRole>
            }
          />
          <Route
            path="/doctor/clinical"
            element={
              <RequireRole allowedRoles={["ADMIN", "DOCTOR"]}>
                <RequireFeature feature="clinical">
                  <ClinicalPage />
                </RequireFeature>
              </RequireRole>
            }
          />
          <Route
            path="/reception/queue"
            element={<Navigate to="/ops/frontdesk-billing" replace />}
          />
          <Route
            path="/cashier/billing"
            element={
              <RequireRole allowedRoles={["ADMIN", "CASHIER"]}>
                <RequireFeature feature="cashier">
                  <CashierPage />
                </RequireFeature>
              </RequireRole>
            }
          />
          <Route
            path="/admin/settings"
            element={
              <RequireRole allowedRoles={["ADMIN"]}>
                <SettingsPage />
              </RequireRole>
            }
          />
          <Route
            path="/admin/audit"
            element={
              <RequireRole allowedRoles={["ADMIN"]}>
                <RequireFeature feature="audit">
                  <AuditPage />
                </RequireFeature>
              </RequireRole>
            }
          />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

