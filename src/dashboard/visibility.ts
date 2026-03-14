import type {
  DashboardVisibilitySettings,
  DashboardWidgetKey,
  Role,
} from "../types/domain";

export type DashboardWidgetCategory = "KPI" | "PANEL";

export interface DashboardWidgetDefinition {
  key: DashboardWidgetKey;
  label: string;
  category: DashboardWidgetCategory;
}

export const dashboardWidgetDefinitions: DashboardWidgetDefinition[] = [
  { key: "kpiTodayCheckIns", label: "KPI: Today's Check-ins", category: "KPI" },
  { key: "kpiEmergencyWaiting", label: "KPI: Emergency Waiting", category: "KPI" },
  { key: "kpiConsultationsToday", label: "KPI: Consultations Today", category: "KPI" },
  { key: "kpiRegisteredPatients", label: "KPI: Registered Patients", category: "KPI" },
  { key: "kpiOpenInvoices", label: "KPI: Open Invoices", category: "KPI" },
  { key: "kpiTodayNetCollections", label: "KPI: Today's Net Collections", category: "KPI" },
  { key: "kpiInvoicesCreatedToday", label: "KPI: Invoices Created Today", category: "KPI" },
  { key: "kpiAvgInvoiceValue", label: "KPI: Avg Invoice Value", category: "KPI" },
  { key: "panelPriorityQueueWatch", label: "Panel: Priority Queue Watch", category: "PANEL" },
  { key: "panelQuickTools", label: "Panel: Quick Tools", category: "PANEL" },
  { key: "panelQueueByDepartment", label: "Panel: Queue By Department", category: "PANEL" },
  { key: "panelOpenBillsSnapshot", label: "Panel: Open Bills Snapshot", category: "PANEL" },
  { key: "panelRecentCheckIns", label: "Panel: Recent Check-ins", category: "PANEL" },
  { key: "panelRecentPayments", label: "Panel: Recent Payments", category: "PANEL" },
];

export const dashboardWidgetKeys: DashboardWidgetKey[] = dashboardWidgetDefinitions.map(
  (item) => item.key,
);

export const dashboardRoleOrder: Role[] = ["ADMIN", "RECEPTION", "DOCTOR", "CASHIER"];

export type DashboardVisibilityPatch = Partial<
  Record<Role, Partial<Record<DashboardWidgetKey, boolean>>>
>;

const buildAllEnabledWidgetMap = (): Record<DashboardWidgetKey, boolean> => {
  const map = {} as Record<DashboardWidgetKey, boolean>;
  for (const key of dashboardWidgetKeys) {
    map[key] = true;
  }
  return map;
};

export const buildDefaultDashboardVisibility = (): DashboardVisibilitySettings => ({
  ADMIN: buildAllEnabledWidgetMap(),
  RECEPTION: buildAllEnabledWidgetMap(),
  DOCTOR: buildAllEnabledWidgetMap(),
  CASHIER: buildAllEnabledWidgetMap(),
});

export const mergeDashboardVisibility = (
  base: DashboardVisibilitySettings,
  patch?: DashboardVisibilityPatch,
): DashboardVisibilitySettings => {
  const merged = {} as DashboardVisibilitySettings;

  for (const role of dashboardRoleOrder) {
    const rolePatch = patch?.[role] ?? {};
    const baseRole = base[role] ?? buildAllEnabledWidgetMap();
    const nextRole = {} as Record<DashboardWidgetKey, boolean>;
    for (const key of dashboardWidgetKeys) {
      nextRole[key] = rolePatch[key] ?? baseRole[key] ?? true;
    }
    merged[role] = nextRole;
  }

  return merged;
};
