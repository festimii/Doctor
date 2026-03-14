import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Grid,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import PeopleRoundedIcon from "@mui/icons-material/PeopleRounded";
import QueryStatsRoundedIcon from "@mui/icons-material/QueryStatsRounded";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import PaidRoundedIcon from "@mui/icons-material/PaidRounded";
import PriorityHighRoundedIcon from "@mui/icons-material/PriorityHighRounded";
import LocalHospitalRoundedIcon from "@mui/icons-material/LocalHospitalRounded";
import AccountBalanceWalletRoundedIcon from "@mui/icons-material/AccountBalanceWalletRounded";
import PointOfSaleRoundedIcon from "@mui/icons-material/PointOfSaleRounded";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import { Link } from "react-router-dom";
import { mockApi } from "../../api/mockApi";
import { queryKeys } from "../../api/queryKeys";
import { useAuth } from "../../auth/AuthContext";
import { roleLabels } from "../../auth/roleUtils";
import { StatCard } from "../../components/common/StatCard";
import { PageTitle } from "../../components/layout/PageTitle";
import { useSystemSettings } from "../../settings/useSystemSettings";
import type { DashboardWidgetKey, Role } from "../../types/domain";
import { formatCurrency } from "../../utils/currency";

const today = new Date().toISOString().slice(0, 10);

const formatTime = (value: string): string =>
  new Date(value).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });

const roleFocusCopy: Record<Role, { heading: string; description: string }> = {
  ADMIN: {
    heading: "Run the whole clinic from one command view.",
    description: "Monitor queue pressure, billing leakage, and module status before issues cascade into patient delays.",
  },
  RECEPTION: {
    heading: "Keep registration and check-in moving.",
    description: "Prioritize new arrivals, emergency tickets, and bottlenecks that stop patients from reaching the doctor quickly.",
  },
  DOCTOR: {
    heading: "Move from waiting room to documented visit with less friction.",
    description: "Focus on current patient, interruptions, and who is next so consultation time stays clinical instead of administrative.",
  },
  CASHIER: {
    heading: "Clear ready bills and close the day accurately.",
    description: "Watch unpaid invoices, process collections fast, and keep the cashier close status visible at all times.",
  },
};

function MetricNotice({
  label,
  value,
  helper,
  tone = "default",
}: {
  label: string;
  value: string;
  helper: string;
  tone?: "default" | "warning" | "error" | "success";
}) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: 1.5,
        height: "100%",
        borderColor:
          tone === "error"
            ? "error.light"
            : tone === "warning"
              ? "warning.light"
              : tone === "success"
                ? "success.light"
                : "divider",
      }}
    >
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="h6" mt={0.4}>
        {value}
      </Typography>
      <Typography variant="body2" color="text.secondary" mt={0.25}>
        {helper}
      </Typography>
    </Paper>
  );
}

export function HomePage() {
  const { user } = useAuth();
  const settingsQuery = useSystemSettings();

  const dashboardQuery = useQuery({
    queryKey: queryKeys.dashboard(),
    queryFn: async () => {
      const [patients, queueTickets, invoices, payments, encounters, dailySummary, cashClosures] =
        await Promise.all([
          mockApi.patients.list(""),
          mockApi.queue.list(),
          mockApi.billing.listInvoices(),
          mockApi.billing.listPayments(),
          mockApi.clinical.listEncounters(),
          mockApi.billing.getDailySummary(today),
          mockApi.billing.listCashClosures(),
        ]);
      return {
        patients,
        queueTickets,
        invoices,
        payments,
        encounters,
        dailySummary,
        cashClosures,
      };
    },
  });

  if (dashboardQuery.isLoading) {
    return (
      <Stack justifyContent="center" alignItems="center" minHeight={320}>
        <CircularProgress />
      </Stack>
    );
  }

  if (dashboardQuery.isError || !dashboardQuery.data) {
    return <Alert severity="error">Unable to load dashboard data.</Alert>;
  }

  const { patients, queueTickets, invoices, payments, encounters, dailySummary, cashClosures } =
    dashboardQuery.data;
  const patientLookup = new Map(
    patients.map((patient) => [patient.id, `${patient.firstName} ${patient.lastName} (${patient.mrn})`]),
  );

  const todayTickets = queueTickets
    .filter((ticket) => ticket.queueDate === today)
    .sort((a, b) => a.queueNumber - b.queueNumber);
  const waitingQueue = todayTickets.filter((ticket) => ticket.status === "WAITING");
  const inProgressQueue = todayTickets.filter((ticket) => ticket.status === "IN_PROGRESS");
  const doneQueue = todayTickets.filter((ticket) => ticket.status === "DONE");
  const emergencyWaiting = waitingQueue.filter((ticket) => ticket.isEmergency);

  const openInvoices = invoices.filter((invoice) => invoice.balance > 0);
  const outstandingBalance = openInvoices.reduce((sum, invoice) => sum + invoice.balance, 0);
  const todayInvoices = invoices.filter((invoice) => invoice.createdAt.startsWith(today));
  const todayPaidInvoices = todayInvoices.filter((invoice) => invoice.balance <= 0);
  const avgInvoiceValue =
    todayInvoices.length > 0
      ? todayInvoices.reduce((sum, invoice) => sum + invoice.total, 0) / todayInvoices.length
      : 0;

  const todayEncounters = encounters.filter((encounter) => encounter.openedAt.startsWith(today));
  const todayPayments = payments.filter((payment) => payment.createdAt.startsWith(today));
  const recentPayments = [...todayPayments].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6);
  const recentCheckIns = [...todayTickets]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 6);

  const queueByDepartmentMap: Record<
    string,
    { department: string; waiting: number; inProgress: number; done: number; emergencies: number }
  > = {};
  for (const ticket of todayTickets) {
    if (!queueByDepartmentMap[ticket.department]) {
      queueByDepartmentMap[ticket.department] = {
        department: ticket.department,
        waiting: 0,
        inProgress: 0,
        done: 0,
        emergencies: 0,
      };
    }
    const bucket = queueByDepartmentMap[ticket.department];
    if (ticket.status === "WAITING") {
      bucket.waiting += 1;
    } else if (ticket.status === "IN_PROGRESS") {
      bucket.inProgress += 1;
    } else {
      bucket.done += 1;
    }
    if (ticket.isEmergency) {
      bucket.emergencies += 1;
    }
  }
  const queueByDepartment = Object.values(queueByDepartmentMap).sort((a, b) =>
    a.department.localeCompare(b.department),
  );

  const latestCashClosure = cashClosures.find((close) => close.businessDate === today && close.isLocked);
  const currentRole = user?.role ?? "ADMIN";
  const roleDashboardVisibility = settingsQuery.data.dashboardVisibility[currentRole];
  const canSee = (key: DashboardWidgetKey): boolean => roleDashboardVisibility[key] ?? true;
  const kpiKeys: DashboardWidgetKey[] = [
    "kpiTodayCheckIns",
    "kpiEmergencyWaiting",
    "kpiConsultationsToday",
    "kpiRegisteredPatients",
    "kpiOpenInvoices",
    "kpiTodayNetCollections",
    "kpiInvoicesCreatedToday",
    "kpiAvgInvoiceValue",
  ];
  const bottomPanelKeys: DashboardWidgetKey[] = [
    "panelQueueByDepartment",
    "panelOpenBillsSnapshot",
    "panelRecentCheckIns",
    "panelRecentPayments",
  ];
  const hasAnyVisibleKpi = kpiKeys.some((key) => canSee(key));
  const hasAnyVisibleBottomPanels = bottomPanelKeys.some((key) => canSee(key));

  const quickActions = [
    settingsQuery.data.features.reception && ["ADMIN", "RECEPTION"].includes(currentRole)
      ? { label: "Register Patient", to: "/reception/patients", variant: "contained" as const }
      : null,
    settingsQuery.data.features.reception && currentRole !== "DOCTOR"
      ? { label: "Front Desk Hub", to: "/ops/frontdesk-billing", variant: "outlined" as const }
      : null,
    settingsQuery.data.features.clinical && ["ADMIN", "DOCTOR"].includes(currentRole)
      ? { label: "Clinical Workbench", to: "/doctor/clinical", variant: "contained" as const }
      : null,
    settingsQuery.data.features.cashier && ["ADMIN", "CASHIER"].includes(currentRole)
      ? { label: "Cashier Desk", to: "/cashier/billing", variant: "outlined" as const }
      : null,
    currentRole === "ADMIN"
      ? { label: "System Settings", to: "/admin/settings", variant: "outlined" as const }
      : null,
  ].filter(Boolean) as Array<{ label: string; to: string; variant: "contained" | "outlined" }>;

  const topFocusItems = [
    {
      label: "Waiting Patients",
      value: String(waitingQueue.length),
      helper:
        waitingQueue.length > 0
          ? `${inProgressQueue.length} already with doctor, ${doneQueue.length} completed.`
          : "No patients currently waiting in queue.",
      tone: waitingQueue.length > 6 ? "warning" : "default",
    },
    {
      label: "Emergency Queue",
      value: String(emergencyWaiting.length),
      helper:
        emergencyWaiting.length > 0
          ? `${emergencyWaiting[0].department} has the oldest flagged patient.`
          : "No emergency tickets are waiting right now.",
      tone: emergencyWaiting.length > 0 ? "error" : "success",
    },
    {
      label: "Ready To Collect",
      value: formatCurrency(outstandingBalance, settingsQuery.data.localization),
      helper:
        openInvoices.length > 0
          ? `${openInvoices.length} invoice${openInvoices.length === 1 ? "" : "s"} still unpaid.`
          : "No open balances currently outstanding.",
      tone: openInvoices.length > 0 ? "warning" : "success",
    },
  ] as const;

  return (
    <>
      <PageTitle
        title="Clinic Command Center"
        subtitle={`${roleLabels[currentRole]} workspace with live patient flow, billing risk, and the next most important actions for today.`}
        actions={
          quickActions.length > 0 ? (
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1} width={{ xs: "100%", lg: "auto" }}>
              {quickActions.map((action) => (
                <Button
                  key={action.to}
                  component={Link}
                  to={action.to}
                  variant={action.variant}
                  endIcon={<ArrowForwardRoundedIcon />}
                >
                  {action.label}
                </Button>
              ))}
            </Stack>
          ) : undefined
        }
      />

      {latestCashClosure && (
        <Alert severity="info" sx={{ mb: 2.5 }}>
          Cashier day is already locked for {latestCashClosure.businessDate}. Net collected:{" "}
          {formatCurrency(latestCashClosure.netTotal, settingsQuery.data.localization)}.
        </Alert>
      )}

      <Grid container spacing={2.5} mb={2.5}>
        <Grid size={{ xs: 12, xl: 8 }}>
          <Paper variant="outlined" sx={{ p: 2.5, height: "100%" }}>
            <Stack spacing={2}>
              <Box>
                <Typography variant="overline" color="primary.main" fontWeight={700}>
                  Shift Focus
                </Typography>
                <Typography variant="h5" mt={0.35}>
                  {roleFocusCopy[currentRole].heading}
                </Typography>
                <Typography variant="body1" color="text.secondary" mt={0.75}>
                  {roleFocusCopy[currentRole].description}
                </Typography>
              </Box>

              <Grid container spacing={1.5}>
                {topFocusItems.map((item) => (
                  <Grid key={item.label} size={{ xs: 12, md: 4 }}>
                    <MetricNotice
                      label={item.label}
                      value={item.value}
                      helper={item.helper}
                      tone={item.tone}
                    />
                  </Grid>
                ))}
              </Grid>
            </Stack>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, xl: 4 }}>
          <Paper variant="outlined" sx={{ p: 2.5, height: "100%" }}>
            <Typography variant="h6" gutterBottom>
              Today At A Glance
            </Typography>
            <Stack spacing={1.25}>
              <MetricNotice
                label="Encounters Opened"
                value={String(todayEncounters.length)}
                helper={`${doneQueue.length} queue tickets already completed.`}
              />
              <MetricNotice
                label="Payments Recorded"
                value={String(todayPayments.length)}
                helper={`${formatCurrency(dailySummary.netTotal, settingsQuery.data.localization)} net today.`}
                tone={dailySummary.netTotal > 0 ? "success" : "default"}
              />
              <MetricNotice
                label="Module Status"
                value={`${Object.values(settingsQuery.data.features).filter(Boolean).length}/4 enabled`}
                helper="Reception, clinical, cashier, and audit can be toggled in settings."
              />
            </Stack>
          </Paper>
        </Grid>
      </Grid>

      {hasAnyVisibleKpi ? (
        <Grid container spacing={2.5} mb={2.5}>
          {canSee("kpiTodayCheckIns") && (
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                title="Today's Check-ins"
                value={todayTickets.length}
                helper={`${waitingQueue.length} waiting, ${inProgressQueue.length} in consult`}
                icon={<QueryStatsRoundedIcon color="primary" />}
              />
            </Grid>
          )}
          {canSee("kpiEmergencyWaiting") && (
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                title="Emergency Waiting"
                value={emergencyWaiting.length}
                helper="Patients flagged as emergency and not yet called"
                icon={<PriorityHighRoundedIcon color="error" />}
              />
            </Grid>
          )}
          {canSee("kpiConsultationsToday") && (
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                title="Consultations Today"
                value={todayEncounters.length}
                helper={`${doneQueue.length} completed queue tickets`}
                icon={<LocalHospitalRoundedIcon color="primary" />}
              />
            </Grid>
          )}
          {canSee("kpiRegisteredPatients") && (
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                title="Registered Patients"
                value={patients.length}
                helper="Total patient records on file"
                icon={<PeopleRoundedIcon color="primary" />}
              />
            </Grid>
          )}
          {canSee("kpiOpenInvoices") && (
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                title="Open Invoices"
                value={openInvoices.length}
                helper={formatCurrency(outstandingBalance, settingsQuery.data.localization)}
                icon={<ReceiptLongRoundedIcon color="primary" />}
              />
            </Grid>
          )}
          {canSee("kpiTodayNetCollections") && (
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                title="Today's Net Collections"
                value={formatCurrency(dailySummary.netTotal, settingsQuery.data.localization)}
                helper={`${dailySummary.paymentsCount} payments, ${dailySummary.refundsCount} refunds`}
                icon={<PaidRoundedIcon color="primary" />}
              />
            </Grid>
          )}
          {canSee("kpiInvoicesCreatedToday") && (
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                title="Invoices Created Today"
                value={todayInvoices.length}
                helper={`${todayPaidInvoices.length} already settled`}
                icon={<PointOfSaleRoundedIcon color="primary" />}
              />
            </Grid>
          )}
          {canSee("kpiAvgInvoiceValue") && (
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <StatCard
                title="Avg Invoice Value"
                value={formatCurrency(avgInvoiceValue, settingsQuery.data.localization)}
                helper={`${todayPayments.length} payments logged today`}
                icon={<AccountBalanceWalletRoundedIcon color="primary" />}
              />
            </Grid>
          )}
        </Grid>
      ) : (
        <Alert severity="info" sx={{ mb: 2.5 }}>
          No KPI cards are enabled for your role.
        </Alert>
      )}

      {hasAnyVisibleBottomPanels ? (
        <Grid container spacing={2.5}>
          {canSee("panelQueueByDepartment") && (
            <Grid size={{ xs: 12, xl: 5 }}>
              <Paper variant="outlined" sx={{ p: 2.5, height: "100%" }}>
                <Typography variant="h6" mb={1.25}>
                  Queue By Department
                </Typography>
                <Typography variant="body2" color="text.secondary" mb={1.5}>
                  A quick way to spot where patient flow is building up before it becomes a delay.
                </Typography>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Department</TableCell>
                      <TableCell align="right">Waiting</TableCell>
                      <TableCell align="right">In Progress</TableCell>
                      <TableCell align="right">Done</TableCell>
                      <TableCell align="right">Emergency</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {queueByDepartment.map((row) => (
                      <TableRow key={row.department} hover>
                        <TableCell>{row.department}</TableCell>
                        <TableCell align="right">{row.waiting}</TableCell>
                        <TableCell align="right">{row.inProgress}</TableCell>
                        <TableCell align="right">{row.done}</TableCell>
                        <TableCell align="right">{row.emergencies}</TableCell>
                      </TableRow>
                    ))}
                    {queueByDepartment.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5}>
                          <Typography variant="body2" color="text.secondary">
                            No queue activity yet for today.
                          </Typography>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </Paper>
            </Grid>
          )}

          {canSee("panelOpenBillsSnapshot") && (
            <Grid size={{ xs: 12, xl: 7 }}>
              <Paper variant="outlined" sx={{ p: 2.5, height: "100%" }}>
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  justifyContent="space-between"
                  alignItems={{ xs: "flex-start", sm: "center" }}
                  mb={1.25}
                  gap={1}
                >
                  <Box>
                    <Typography variant="h6">Open Bills Snapshot</Typography>
                    <Typography variant="body2" color="text.secondary">
                      Who is still waiting to pay and how much remains outstanding.
                    </Typography>
                  </Box>
                  <Chip
                    label={`Outstanding ${formatCurrency(outstandingBalance, settingsQuery.data.localization)}`}
                    color="warning"
                    variant="outlined"
                  />
                </Stack>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Invoice</TableCell>
                      <TableCell>Patient</TableCell>
                      <TableCell align="right">Total</TableCell>
                      <TableCell align="right">Balance</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {openInvoices.slice(0, 8).map((invoice) => (
                      <TableRow key={invoice.id} hover>
                        <TableCell>{invoice.id}</TableCell>
                        <TableCell>{patientLookup.get(invoice.patientId) ?? invoice.patientId}</TableCell>
                        <TableCell align="right">
                          {formatCurrency(invoice.total, settingsQuery.data.localization)}
                        </TableCell>
                        <TableCell align="right">
                          {formatCurrency(invoice.balance, settingsQuery.data.localization)}
                        </TableCell>
                      </TableRow>
                    ))}
                    {openInvoices.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4}>
                          <Typography variant="body2" color="text.secondary">
                            No open invoices at the moment.
                          </Typography>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </Paper>
            </Grid>
          )}

          {canSee("panelRecentCheckIns") && (
            <Grid size={{ xs: 12, xl: 6 }}>
              <Paper variant="outlined" sx={{ p: 2.5, height: "100%" }}>
                <Typography variant="h6" mb={1.25}>
                  Recent Check-ins
                </Typography>
                <Stack spacing={1}>
                  {recentCheckIns.map((ticket) => (
                    <Paper key={ticket.id} variant="outlined" sx={{ p: 1.25 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center">
                        <Typography fontWeight={600}>
                          #{String(ticket.queueNumber).padStart(3, "0")} -{" "}
                          {patientLookup.get(ticket.patientId) ?? ticket.patientId}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {formatTime(ticket.createdAt)}
                        </Typography>
                      </Stack>
                      <Divider sx={{ my: 1 }} />
                      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                        <Chip size="small" label={ticket.department} />
                        <Chip size="small" variant="outlined" label={ticket.doctorName} />
                        {ticket.isEmergency && <Chip size="small" color="error" label="Emergency" />}
                      </Stack>
                    </Paper>
                  ))}
                  {recentCheckIns.length === 0 && (
                    <Typography variant="body2" color="text.secondary">
                      No check-ins yet today.
                    </Typography>
                  )}
                </Stack>
              </Paper>
            </Grid>
          )}

          {canSee("panelRecentPayments") && (
            <Grid size={{ xs: 12, xl: 6 }}>
              <Paper variant="outlined" sx={{ p: 2.5, height: "100%" }}>
                <Typography variant="h6" mb={1.25}>
                  Recent Payments
                </Typography>
                <Stack spacing={1}>
                  {recentPayments.map((payment) => (
                    <Paper key={payment.id} variant="outlined" sx={{ p: 1.25 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center">
                        <Typography fontWeight={600}>{payment.id}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {formatTime(payment.createdAt)}
                        </Typography>
                      </Stack>
                      <Typography variant="body2" mt={0.5}>
                        {formatCurrency(payment.amount, settingsQuery.data.localization)} via {payment.method}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Invoice: {payment.invoiceId}
                      </Typography>
                    </Paper>
                  ))}
                  {recentPayments.length === 0 && (
                    <Typography variant="body2" color="text.secondary">
                      No payments recorded yet today.
                    </Typography>
                  )}
                </Stack>
              </Paper>
            </Grid>
          )}
        </Grid>
      ) : (
        <Alert severity="info">No dashboard panels are enabled for your role.</Alert>
      )}
    </>
  );
}
