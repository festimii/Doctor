import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  Divider,
  Grid,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import EmergencyRoundedIcon from "@mui/icons-material/EmergencyRounded";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import { mockApi } from "../../api/mockApi";
import { queryKeys } from "../../api/queryKeys";
import { useAuth } from "../../auth/AuthContext";
import { PageTitle } from "../../components/layout/PageTitle";
import { useSystemSettings } from "../../settings/useSystemSettings";
import type { Invoice, QueueStatus } from "../../types/domain";
import { formatCurrency } from "../../utils/currency";

const today = new Date().toISOString().slice(0, 10);

const checkInSchema = z.object({
  patientId: z.string().min(1, "Select a patient."),
  departmentId: z.string().min(1, "Select a department."),
  doctorId: z.string().min(1, "Select a doctor."),
  chiefComplaint: z.string().trim().min(3, "Chief complaint is required."),
  symptomDuration: z.string().trim().optional(),
  isEmergency: z.boolean(),
  triageLevel: z.number().int().min(1).max(5),
});

const paymentSchema = z.object({
  amount: z.number().positive("Amount must be greater than zero."),
  method: z.enum(["CASH", "CARD"]),
});

type CheckInValues = z.infer<typeof checkInSchema>;
type PaymentValues = z.infer<typeof paymentSchema>;

const tabOptions = [
  { value: "checkin", label: "Check-in Desk" },
  { value: "flow", label: "Patient Flow" },
  { value: "payments", label: "Ready To Pay" },
] as const;

type WorkflowTab = (typeof tabOptions)[number]["value"];

const statusLabel: Record<QueueStatus, string> = {
  WAITING: "Waiting",
  IN_PROGRESS: "With Doctor",
  DONE: "Consult Finished",
};

const statusActionLabel: Record<QueueStatus, string> = {
  WAITING: "Call Patient",
  IN_PROGRESS: "Mark Done",
  DONE: "",
};

const nextStatus: Record<QueueStatus, QueueStatus> = {
  WAITING: "IN_PROGRESS",
  IN_PROGRESS: "DONE",
  DONE: "DONE",
};

const statusOrder: QueueStatus[] = ["WAITING", "IN_PROGRESS", "DONE"];

const formatDateTime = (value: string): string =>
  new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

function DeskMetric({
  label,
  value,
  helper,
}: {
  label: string;
  value: string | number;
  helper: string;
}) {
  return (
    <Paper variant="outlined" sx={{ p: 1.75, height: "100%" }}>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="h6" mt={0.4}>
        {value}
      </Typography>
      <Typography variant="body2" color="text.secondary" mt={0.35}>
        {helper}
      </Typography>
    </Paper>
  );
}

function SectionIntro({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <Stack
      direction={{ xs: "column", md: "row" }}
      justifyContent="space-between"
      alignItems={{ xs: "flex-start", md: "center" }}
      gap={1.5}
    >
      <Box>
        <Typography variant="h6">{title}</Typography>
        <Typography variant="body2" color="text.secondary">
          {description}
        </Typography>
      </Box>
      {actions}
    </Stack>
  );
}

export function FrontDeskBillingPage() {
  const { user } = useAuth();
  const settingsQuery = useSystemSettings();
  const queryClient = useQueryClient();
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>("");
  const [notice, setNotice] = useState<{
    severity: "success" | "info" | "warning";
    message: string;
  } | null>(null);
  const [lastIssuedToken, setLastIssuedToken] = useState<{
    queueNumber: number;
    queueDate: string;
    isEmergency: boolean;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<WorkflowTab>(user?.role === "CASHIER" ? "payments" : "checkin");

  const formatMoney = (amount: number): string =>
    formatCurrency(amount, settingsQuery.data.localization);
  const currencySymbol = settingsQuery.data.localization.currencySymbol;

  const patientsQuery = useQuery({
    queryKey: queryKeys.patients(""),
    queryFn: () => mockApi.patients.list(""),
  });
  const departmentsQuery = useQuery({
    queryKey: queryKeys.departments(),
    queryFn: () => mockApi.directory.listDepartments(),
  });
  const queueQuery = useQuery({
    queryKey: queryKeys.queueTickets(),
    queryFn: () => mockApi.queue.list(),
    refetchInterval: 5000,
  });
  const invoicesQuery = useQuery({
    queryKey: queryKeys.invoices(),
    queryFn: () => mockApi.billing.listInvoices(),
    refetchInterval: 5000,
  });
  const encountersQuery = useQuery({
    queryKey: queryKeys.encounters(),
    queryFn: () => mockApi.clinical.listEncounters(),
    refetchInterval: 5000,
  });

  const checkInForm = useForm<CheckInValues>({
    resolver: zodResolver(checkInSchema),
    defaultValues: {
      patientId: "",
      departmentId: "",
      doctorId: "",
      chiefComplaint: "",
      symptomDuration: "",
      isEmergency: false,
      triageLevel: 3,
    },
  });

  const paymentForm = useForm<PaymentValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      amount: 0,
      method: "CASH",
    },
  });

  const selectedDepartmentId = checkInForm.watch("departmentId");
  const isEmergency = checkInForm.watch("isEmergency");

  const doctorsQuery = useQuery({
    queryKey: queryKeys.doctors(selectedDepartmentId || undefined),
    queryFn: () => mockApi.directory.listDoctors(selectedDepartmentId || undefined),
  });

  const refreshDeskQueries = (): void => {
    queryClient.invalidateQueries({ queryKey: queryKeys.queueTickets() });
    queryClient.invalidateQueries({ queryKey: queryKeys.encounters() });
    queryClient.invalidateQueries({ queryKey: queryKeys.invoices() });
    queryClient.invalidateQueries({ queryKey: queryKeys.payments() });
    queryClient.invalidateQueries({ queryKey: queryKeys.cashSummary(today) });
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard() });
    queryClient.invalidateQueries({ queryKey: queryKeys.auditEvents() });
  };

  const createTicketMutation = useMutation({
    mutationFn: (values: CheckInValues) =>
      mockApi.queue.create(
        {
          patientId: values.patientId,
          departmentId: values.departmentId,
          doctorId: values.doctorId,
          chiefComplaint:
            values.symptomDuration?.trim()
              ? `${values.chiefComplaint.trim()} (Duration: ${values.symptomDuration.trim()})`
              : values.chiefComplaint.trim(),
          isEmergency: values.isEmergency,
          triageLevel: values.triageLevel,
        },
        user!,
      ),
    onSuccess: (createdTicket) => {
      checkInForm.reset({
        patientId: "",
        departmentId: selectedDepartmentId,
        doctorId: "",
        chiefComplaint: "",
        symptomDuration: "",
        isEmergency: false,
        triageLevel: 3,
      });
      refreshDeskQueries();
      setLastIssuedToken({
        queueNumber: createdTicket.queueNumber,
        queueDate: createdTicket.queueDate,
        isEmergency: createdTicket.isEmergency,
      });
      setNotice({
        severity: "success",
        message: "Patient checked in and added to today's queue.",
      });
      setActiveTab("flow");
    },
  });

  const updateTicketMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: QueueStatus }) =>
      mockApi.queue.updateStatus(id, status, user!),
    onSuccess: () => {
      refreshDeskQueries();
    },
  });

  const takePaymentMutation = useMutation({
    mutationFn: (values: PaymentValues) => {
      if (!selectedInvoiceId) {
        throw new Error("Select an invoice first.");
      }
      return mockApi.billing.addPayment(
        {
          invoiceId: selectedInvoiceId,
          amount: values.amount,
          method: values.method,
        },
        user!,
      );
    },
    onSuccess: () => {
      refreshDeskQueries();
      setNotice({ severity: "success", message: "Payment captured successfully." });
    },
  });

  useEffect(() => {
    if (!departmentsQuery.data?.length) {
      return;
    }
    if (!checkInForm.getValues("departmentId")) {
      checkInForm.setValue("departmentId", departmentsQuery.data[0].id);
    }
  }, [departmentsQuery.data, checkInForm]);

  useEffect(() => {
    const activeDoctors = doctorsQuery.data ?? [];
    if (activeDoctors.length === 0) {
      checkInForm.setValue("doctorId", "");
      return;
    }

    const selectedDoctor = checkInForm.getValues("doctorId");
    const exists = activeDoctors.some((doctor) => doctor.id === selectedDoctor);
    if (!exists) {
      checkInForm.setValue("doctorId", activeDoctors[0].id);
    }
  }, [doctorsQuery.data, checkInForm]);

  useEffect(() => {
    if (isEmergency) {
      checkInForm.setValue("triageLevel", 1);
    } else if (checkInForm.getValues("triageLevel") === 1) {
      checkInForm.setValue("triageLevel", 3);
    }
  }, [isEmergency, checkInForm]);

  const patientOptions = patientsQuery.data ?? [];
  const patientMap = useMemo(() => {
    const map = new Map<string, string>();
    patientOptions.forEach((patient) => {
      map.set(patient.id, `${patient.firstName} ${patient.lastName} (${patient.mrn})`);
    });
    return map;
  }, [patientOptions]);

  const todaysTickets = useMemo(
    () => (queueQuery.data ?? []).filter((ticket) => ticket.queueDate === today),
    [queueQuery.data],
  );

  const encounterByTicketId = useMemo(() => {
    const map = new Map<string, string>();
    (encountersQuery.data ?? []).forEach((encounter) => {
      if (encounter.sourceType === "TICKET" && encounter.sourceId) {
        map.set(encounter.sourceId, encounter.id);
      }
    });
    return map;
  }, [encountersQuery.data]);

  const invoiceByEncounterId = useMemo(() => {
    const map = new Map<string, Invoice>();
    (invoicesQuery.data ?? []).forEach((invoice) => {
      if (invoice.encounterId) {
        map.set(invoice.encounterId, invoice);
      }
    });
    return map;
  }, [invoicesQuery.data]);

  const workflowRows = useMemo(
    () =>
      [...todaysTickets]
        .sort((a, b) => a.queueNumber - b.queueNumber)
        .map((ticket) => {
          const encounterId = encounterByTicketId.get(ticket.id);
          const relatedInvoice = encounterId ? invoiceByEncounterId.get(encounterId) : undefined;

          if (ticket.status === "WAITING") {
            return {
              ticket,
              invoice: relatedInvoice,
              stage: "Waiting for doctor",
              color: "warning" as const,
            };
          }
          if (ticket.status === "IN_PROGRESS") {
            return {
              ticket,
              invoice: relatedInvoice,
              stage: "With doctor",
              color: "info" as const,
            };
          }
          if (!relatedInvoice) {
            return {
              ticket,
              invoice: undefined,
              stage: "Consult done, invoice pending",
              color: "default" as const,
            };
          }
          if (relatedInvoice.balance > 0) {
            return {
              ticket,
              invoice: relatedInvoice,
              stage: "Ready for payment",
              color: "warning" as const,
            };
          }
          return {
            ticket,
            invoice: relatedInvoice,
            stage: "Paid",
            color: "success" as const,
          };
        }),
    [encounterByTicketId, invoiceByEncounterId, todaysTickets],
  );

  const openInvoices = useMemo(
    () =>
      (invoicesQuery.data ?? [])
        .filter((invoice) => invoice.status !== "VOID" && invoice.balance > 0)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [invoicesQuery.data],
  );

  useEffect(() => {
    if (openInvoices.length === 0) {
      setSelectedInvoiceId("");
      return;
    }
    if (!openInvoices.some((invoice) => invoice.id === selectedInvoiceId)) {
      setSelectedInvoiceId(openInvoices[0].id);
    }
  }, [openInvoices, selectedInvoiceId]);

  const selectedInvoice = useMemo(
    () => openInvoices.find((invoice) => invoice.id === selectedInvoiceId) ?? null,
    [openInvoices, selectedInvoiceId],
  );

  useEffect(() => {
    if (!selectedInvoice) {
      return;
    }
    paymentForm.setValue("amount", selectedInvoice.balance);
  }, [paymentForm, selectedInvoice]);

  const groupedTickets = useMemo(
    () =>
      statusOrder.map((status) => ({
        status,
        items: todaysTickets.filter((ticket) => ticket.status === status),
      })),
    [todaysTickets],
  );

  const queueError = createTicketMutation.error ?? updateTicketMutation.error;
  const paymentError = takePaymentMutation.error;

  const handleQuickPayment = (method: "CASH" | "CARD"): void => {
    if (!selectedInvoice) {
      return;
    }
    takePaymentMutation.mutate({
      amount: selectedInvoice.balance,
      method,
    });
  };

  const waitingCount = todaysTickets.filter((ticket) => ticket.status === "WAITING").length;
  const inProgressCount = todaysTickets.filter((ticket) => ticket.status === "IN_PROGRESS").length;
  const readyForPaymentCount = workflowRows.filter((row) => row.stage === "Ready for payment").length;
  const emergencyWaitingCount = todaysTickets.filter(
    (ticket) => ticket.status === "WAITING" && ticket.isEmergency,
  ).length;

  return (
    <>
      <PageTitle
        title="Front Desk Hub"
        subtitle="One workspace for arrivals, queue movement, and quick payment capture. Advanced refunds, discounts, and day close stay in the cashier desk."
        actions={
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Chip color="primary" label={`${waitingCount} waiting`} />
            <Chip label={`${readyForPaymentCount} ready to pay`} variant="outlined" />
            {["ADMIN", "CASHIER"].includes(user?.role ?? "") && (
              <Button component={Link} to="/cashier/billing" variant="outlined" size="small">
                Open Cashier Desk
              </Button>
            )}
          </Stack>
        }
      />

      {notice && (
        <Alert severity={notice.severity} sx={{ mb: 2 }} onClose={() => setNotice(null)}>
          {notice.message}
        </Alert>
      )}

      {(createTicketMutation.isError || updateTicketMutation.isError) && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {queueError instanceof Error ? queueError.message : "Unable to update front desk workflow."}
        </Alert>
      )}

      <Grid container spacing={2.5} mb={2.5}>
        <Grid size={{ xs: 12, md: 3 }}>
          <DeskMetric
            label="Today's Check-ins"
            value={todaysTickets.length}
            helper="All tickets created for the current business date."
          />
        </Grid>
        <Grid size={{ xs: 12, md: 3 }}>
          <DeskMetric
            label="Waiting For Doctor"
            value={waitingCount}
            helper={`${emergencyWaitingCount} emergency ticket${emergencyWaitingCount === 1 ? "" : "s"} still waiting.`}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 3 }}>
          <DeskMetric
            label="In Consultation"
            value={inProgressCount}
            helper="Patients currently being seen by a clinician."
          />
        </Grid>
        <Grid size={{ xs: 12, md: 3 }}>
          <DeskMetric
            label="Ready To Collect"
            value={readyForPaymentCount}
            helper={`${openInvoices.length} open invoice${openInvoices.length === 1 ? "" : "s"} need payment follow-up.`}
          />
        </Grid>
      </Grid>

      <Paper variant="outlined" sx={{ p: 1.25, mb: 2.5 }}>
        <Tabs
          value={activeTab}
          onChange={(_, value: WorkflowTab) => setActiveTab(value)}
          variant="scrollable"
          allowScrollButtonsMobile
        >
          {tabOptions.map((tab) => (
            <Tab key={tab.value} value={tab.value} label={tab.label} />
          ))}
        </Tabs>
      </Paper>

      {activeTab === "checkin" && (
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, lg: 7 }}>
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Stack spacing={2}>
                <SectionIntro
                  title="New Arrival Check-in"
                  description="Choose the patient, assign department and doctor, then create a queue ticket in one pass."
                />

                <Stack
                  spacing={2}
                  component="form"
                  onSubmit={checkInForm.handleSubmit((values) => createTicketMutation.mutate(values))}
                >
                  <Controller
                    control={checkInForm.control}
                    name="patientId"
                    render={({ field }) => (
                      <Autocomplete
                        options={patientOptions}
                        value={patientOptions.find((patient) => patient.id === field.value) ?? null}
                        onChange={(_, patient) => field.onChange(patient?.id ?? "")}
                        getOptionLabel={(patient) =>
                          `${patient.firstName} ${patient.lastName} (${patient.mrn})`
                        }
                        renderInput={(params) => (
                          <TextField
                            {...params}
                            label="Patient"
                            error={Boolean(checkInForm.formState.errors.patientId)}
                            helperText={checkInForm.formState.errors.patientId?.message}
                          />
                        )}
                      />
                    )}
                  />

                  <Grid container spacing={1.5}>
                    <Grid size={{ xs: 12, md: 6 }}>
                      <TextField
                        label="Department"
                        select
                        error={Boolean(checkInForm.formState.errors.departmentId)}
                        helperText={checkInForm.formState.errors.departmentId?.message}
                        {...checkInForm.register("departmentId")}
                      >
                        {departmentsQuery.data?.map((department) => (
                          <MenuItem key={department.id} value={department.id}>
                            {department.name}
                          </MenuItem>
                        ))}
                      </TextField>
                    </Grid>
                    <Grid size={{ xs: 12, md: 6 }}>
                      <TextField
                        label="Assigned Doctor"
                        select
                        error={Boolean(checkInForm.formState.errors.doctorId)}
                        helperText={checkInForm.formState.errors.doctorId?.message}
                        {...checkInForm.register("doctorId")}
                      >
                        {doctorsQuery.data?.map((doctor) => (
                          <MenuItem key={doctor.id} value={doctor.id}>
                            {doctor.fullName}
                          </MenuItem>
                        ))}
                      </TextField>
                    </Grid>
                  </Grid>

                  <TextField
                    label="Chief Complaint"
                    error={Boolean(checkInForm.formState.errors.chiefComplaint)}
                    helperText={checkInForm.formState.errors.chiefComplaint?.message}
                    {...checkInForm.register("chiefComplaint")}
                  />

                  <Grid container spacing={1.5}>
                    <Grid size={{ xs: 12, md: 7 }}>
                      <TextField
                        label="Symptom Duration"
                        placeholder="e.g. 3 days"
                        {...checkInForm.register("symptomDuration")}
                      />
                    </Grid>
                    <Grid size={{ xs: 12, md: 5 }}>
                      <TextField
                        label="Triage Level"
                        select
                        disabled={isEmergency}
                        error={Boolean(checkInForm.formState.errors.triageLevel)}
                        helperText={
                          isEmergency
                            ? "Emergency defaults to highest priority."
                            : checkInForm.formState.errors.triageLevel?.message
                        }
                        {...checkInForm.register("triageLevel", { valueAsNumber: true })}
                      >
                        {[1, 2, 3, 4, 5].map((level) => (
                          <MenuItem key={level} value={level}>
                            Level {level}
                          </MenuItem>
                        ))}
                      </TextField>
                    </Grid>
                  </Grid>

                  <Paper variant="outlined" sx={{ p: 1.5 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" gap={2}>
                      <Box>
                        <Typography fontWeight={600}>Emergency Routing</Typography>
                        <Typography variant="body2" color="text.secondary">
                          Flag immediately to push the patient higher in doctor priority.
                        </Typography>
                      </Box>
                      <Controller
                        control={checkInForm.control}
                        name="isEmergency"
                        render={({ field }) => (
                          <Switch checked={field.value} onChange={(_, checked) => field.onChange(checked)} />
                        )}
                      />
                    </Stack>
                  </Paper>

                  <Button type="submit" variant="contained" disabled={createTicketMutation.isPending}>
                    {createTicketMutation.isPending ? "Checking in..." : "Create Queue Ticket"}
                  </Button>
                </Stack>
              </Stack>
            </Paper>
          </Grid>

          <Grid size={{ xs: 12, lg: 5 }}>
            <Stack spacing={2.5}>
              <Paper variant="outlined" sx={{ p: 2.5 }}>
                <SectionIntro
                  title="Desk Snapshot"
                  description="Know what will happen if another patient arrives right now."
                />
                <Stack spacing={1.25} mt={2}>
                  <DeskMetric
                    label="Emergency Waiting"
                    value={emergencyWaitingCount}
                    helper="Patients flagged for urgent handling and still waiting."
                  />
                  <DeskMetric
                    label="Next Queue Number"
                    value={`#${String((todaysTickets.at(-1)?.queueNumber ?? 0) + 1).padStart(3, "0")}`}
                    helper="The next token that will be issued."
                  />
                </Stack>
              </Paper>

              {lastIssuedToken && (
                <Paper variant="outlined" sx={{ p: 2.5 }}>
                  <Typography variant="h6" mb={1}>
                    Last Issued Token
                  </Typography>
                  <Stack direction="row" spacing={1} alignItems="center" mb={1}>
                    <Typography variant="h3">
                      #{String(lastIssuedToken.queueNumber).padStart(3, "0")}
                    </Typography>
                    {lastIssuedToken.isEmergency && (
                      <Chip icon={<EmergencyRoundedIcon />} color="error" label="Emergency" />
                    )}
                  </Stack>
                  <Typography variant="body2" color="text.secondary">
                    Created for {lastIssuedToken.queueDate}. Move to Patient Flow to track progress.
                  </Typography>
                </Paper>
              )}

              <Paper variant="outlined" sx={{ p: 2.5 }}>
                <SectionIntro
                  title="Recent Arrivals"
                  description="Keep the front desk aware of who just entered the workflow."
                />
                <Stack spacing={1} mt={2}>
                  {workflowRows.slice(0, 5).map((row) => (
                    <Paper key={row.ticket.id} variant="outlined" sx={{ p: 1.25 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center">
                        <Typography fontWeight={600}>
                          #{String(row.ticket.queueNumber).padStart(3, "0")} · {patientMap.get(row.ticket.patientId)}
                        </Typography>
                        <Chip size="small" label={row.stage} color={row.color} />
                      </Stack>
                      <Typography variant="caption" color="text.secondary">
                        {row.ticket.department} · {row.ticket.doctorName}
                      </Typography>
                    </Paper>
                  ))}
                  {workflowRows.length === 0 && (
                    <Typography variant="body2" color="text.secondary">
                      No check-ins yet today.
                    </Typography>
                  )}
                </Stack>
              </Paper>
            </Stack>
          </Grid>
        </Grid>
      )}

      {activeTab === "flow" && (
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, xl: 7 }}>
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <SectionIntro
                title="Today's Patient Journey"
                description="Follow each arrival from waiting room to consultation and payment."
              />

              <Table size="small" sx={{ mt: 2 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>Token</TableCell>
                    <TableCell>Patient</TableCell>
                    <TableCell>Stage</TableCell>
                    <TableCell>Invoice</TableCell>
                    <TableCell align="right">Balance</TableCell>
                    <TableCell align="right">Action</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {workflowRows.map((row) => (
                    <TableRow key={row.ticket.id} hover>
                      <TableCell>#{String(row.ticket.queueNumber).padStart(3, "0")}</TableCell>
                      <TableCell>
                        <Stack spacing={0.25}>
                          <Typography fontWeight={600}>
                            {patientMap.get(row.ticket.patientId) ?? row.ticket.patientId}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {row.ticket.department} · {row.ticket.doctorName}
                          </Typography>
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          color={row.color}
                          label={row.ticket.isEmergency ? `${row.stage} · Emergency` : row.stage}
                        />
                      </TableCell>
                      <TableCell>{row.invoice?.id ?? "-"}</TableCell>
                      <TableCell align="right">
                        {row.invoice ? formatMoney(row.invoice.balance) : "-"}
                      </TableCell>
                      <TableCell align="right">
                        {row.ticket.status !== "DONE" ? (
                          <Button
                            size="small"
                            variant="outlined"
                            disabled={updateTicketMutation.isPending}
                            onClick={() =>
                              updateTicketMutation.mutate({
                                id: row.ticket.id,
                                status: nextStatus[row.ticket.status],
                              })
                            }
                          >
                            {statusActionLabel[row.ticket.status]}
                          </Button>
                        ) : row.invoice?.balance ? (
                          <Button
                            size="small"
                            variant="text"
                            onClick={() => {
                              setSelectedInvoiceId(row.invoice!.id);
                              setActiveTab("payments");
                            }}
                          >
                            Collect
                          </Button>
                        ) : (
                          <Chip size="small" color="success" label="Closed" />
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {workflowRows.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6}>
                        <Typography variant="body2" color="text.secondary">
                          No activity yet for today.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </Paper>
          </Grid>

          <Grid size={{ xs: 12, xl: 5 }}>
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <SectionIntro
                title="Queue Board"
                description="See each status column at a glance without leaving the desk."
              />
              <Grid container spacing={1.5} mt={0.5}>
                {groupedTickets.map((group) => (
                  <Grid key={group.status} size={{ xs: 12 }}>
                    <Paper variant="outlined" sx={{ p: 1.5 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
                        <Typography fontWeight={700}>{statusLabel[group.status]}</Typography>
                        <Chip size="small" label={group.items.length} />
                      </Stack>
                      <Stack spacing={1}>
                        {group.items.map((ticket) => (
                          <Paper key={ticket.id} variant="outlined" sx={{ p: 1.1 }}>
                            <Stack direction="row" justifyContent="space-between" alignItems="center">
                              <Typography fontWeight={600}>
                                #{String(ticket.queueNumber).padStart(3, "0")}
                              </Typography>
                              {ticket.isEmergency && <Chip size="small" color="error" label="Emergency" />}
                            </Stack>
                            <Typography variant="body2">
                              {patientMap.get(ticket.patientId) ?? ticket.patientId}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {ticket.doctorName} · {ticket.department}
                            </Typography>
                          </Paper>
                        ))}
                        {group.items.length === 0 && (
                          <Typography variant="body2" color="text.secondary">
                            No patients in this stage.
                          </Typography>
                        )}
                      </Stack>
                    </Paper>
                  </Grid>
                ))}
              </Grid>
            </Paper>
          </Grid>
        </Grid>
      )}

      {activeTab === "payments" && (
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, lg: 4 }}>
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <SectionIntro
                title="Open Bills"
                description="Select a bill to take payment quickly from the desk."
              />

              <Stack spacing={1.25} mt={2}>
                {openInvoices.map((invoice) => (
                  <Paper
                    key={invoice.id}
                    variant="outlined"
                    sx={{
                      p: 1.25,
                      cursor: "pointer",
                      borderColor: invoice.id === selectedInvoiceId ? "primary.main" : "divider",
                    }}
                    onClick={() => setSelectedInvoiceId(invoice.id)}
                  >
                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                      <Stack spacing={0.25}>
                        <Typography fontWeight={600}>{invoice.id}</Typography>
                        <Typography variant="body2" color="text.secondary">
                          {patientMap.get(invoice.patientId) ?? invoice.patientId}
                        </Typography>
                      </Stack>
                      <Chip color="warning" label={formatMoney(invoice.balance)} />
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                      Created {formatDateTime(invoice.createdAt)}
                    </Typography>
                  </Paper>
                ))}
                {openInvoices.length === 0 && (
                  <Typography variant="body2" color="text.secondary">
                    No open bills waiting for payment.
                  </Typography>
                )}
              </Stack>
            </Paper>
          </Grid>

          <Grid size={{ xs: 12, lg: 8 }}>
            {!selectedInvoice ? (
              <Paper variant="outlined" sx={{ p: 2.5 }}>
                <Typography color="text.secondary">
                  Select an invoice to review charges and capture payment.
                </Typography>
              </Paper>
            ) : (
              <Stack spacing={2.5}>
                <Paper variant="outlined" sx={{ p: 2.5 }}>
                  <Stack
                    direction={{ xs: "column", md: "row" }}
                    justifyContent="space-between"
                    gap={2}
                  >
                    <Box>
                      <Typography variant="h5">{selectedInvoice.id}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {patientMap.get(selectedInvoice.patientId) ?? selectedInvoice.patientId}
                      </Typography>
                    </Box>
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                      <Chip label={`Subtotal ${formatMoney(selectedInvoice.subtotal)}`} />
                      <Chip label={`Total ${formatMoney(selectedInvoice.total)}`} />
                      <Chip color="warning" label={`Balance ${formatMoney(selectedInvoice.balance)}`} />
                    </Stack>
                  </Stack>

                  <Table size="small" sx={{ mt: 2 }}>
                    <TableHead>
                      <TableRow>
                        <TableCell>Service</TableCell>
                        <TableCell align="right">Qty</TableCell>
                        <TableCell align="right">Unit</TableCell>
                        <TableCell align="right">Total</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {selectedInvoice.items.map((line, index) => (
                        <TableRow key={`${line.serviceId}-${index}`}>
                          <TableCell>{line.serviceName}</TableCell>
                          <TableCell align="right">{line.qty}</TableCell>
                          <TableCell align="right">{formatMoney(line.unitPrice)}</TableCell>
                          <TableCell align="right">{formatMoney(line.total)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Paper>

                <Paper variant="outlined" sx={{ p: 2.5 }}>
                  <SectionIntro
                    title="Quick Collection"
                    description="Use full cash/card buttons for fast checkout, or enter a custom partial payment."
                  />

                  {paymentError && (
                    <Alert severity="error" sx={{ mt: 2 }}>
                      {paymentError instanceof Error ? paymentError.message : "Unable to process payment."}
                    </Alert>
                  )}

                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1} mt={2}>
                    <Button
                      variant="contained"
                      onClick={() => handleQuickPayment("CASH")}
                      disabled={takePaymentMutation.isPending || selectedInvoice.balance <= 0}
                    >
                      Pay Full Cash
                    </Button>
                    <Button
                      variant="contained"
                      color="secondary"
                      onClick={() => handleQuickPayment("CARD")}
                      disabled={takePaymentMutation.isPending || selectedInvoice.balance <= 0}
                    >
                      Pay Full Card
                    </Button>
                  </Stack>

                  <Divider sx={{ my: 2 }} />

                  <Stack
                    component="form"
                    spacing={1.5}
                    onSubmit={paymentForm.handleSubmit((values) => takePaymentMutation.mutate(values))}
                  >
                    <Grid container spacing={1.5}>
                      <Grid size={{ xs: 12, md: 5 }}>
                        <TextField
                          label="Amount"
                          type="number"
                          error={Boolean(paymentForm.formState.errors.amount)}
                          helperText={paymentForm.formState.errors.amount?.message}
                          slotProps={{
                            input: {
                              startAdornment: (
                                <InputAdornment position="start">{currencySymbol}</InputAdornment>
                              ),
                            },
                          }}
                          {...paymentForm.register("amount", { valueAsNumber: true })}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, md: 4 }}>
                        <TextField
                          label="Method"
                          select
                          error={Boolean(paymentForm.formState.errors.method)}
                          helperText={paymentForm.formState.errors.method?.message}
                          {...paymentForm.register("method")}
                        >
                          <MenuItem value="CASH">Cash</MenuItem>
                          <MenuItem value="CARD">Card</MenuItem>
                        </TextField>
                      </Grid>
                      <Grid size={{ xs: 12, md: 3 }}>
                        <Button
                          type="submit"
                          variant="outlined"
                          disabled={takePaymentMutation.isPending}
                          sx={{ height: "100%" }}
                        >
                          {takePaymentMutation.isPending ? "Processing..." : "Take Payment"}
                        </Button>
                      </Grid>
                    </Grid>
                  </Stack>
                </Paper>

                <Alert severity="info">
                  Need discounts, refunds, or day close? Use the dedicated cashier desk for the full billing workflow.
                </Alert>
              </Stack>
            )}
          </Grid>
        </Grid>
      )}
    </>
  );
}
