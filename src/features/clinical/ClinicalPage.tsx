import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Chip,
  Divider,
  Grid,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import NotificationsActiveRoundedIcon from "@mui/icons-material/NotificationsActiveRounded";
import LocalHospitalRoundedIcon from "@mui/icons-material/LocalHospitalRounded";
import QueueRoundedIcon from "@mui/icons-material/QueueRounded";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { mockApi } from "../../api/mockApi";
import { queryKeys } from "../../api/queryKeys";
import { useAuth } from "../../auth/AuthContext";
import { PageTitle } from "../../components/layout/PageTitle";
import type { QueueTicket } from "../../types/domain";

const workbenchSchema = z.object({
  subjective: z.string().trim().min(3, "Subjective note is required."),
  objective: z.string().trim().min(3, "Objective note is required."),
  assessment: z.string().trim().min(3, "Assessment is required."),
  plan: z.string().trim().min(3, "Plan is required."),
  selectedServices: z.array(z.string()),
});

type WorkbenchValues = z.infer<typeof workbenchSchema>;

const compareQueuePriority = (a: QueueTicket, b: QueueTicket): number => {
  if (a.isEmergency !== b.isEmergency) {
    return a.isEmergency ? -1 : 1;
  }
  if (a.queueDate !== b.queueDate) {
    return b.queueDate.localeCompare(a.queueDate);
  }
  return a.queueNumber - b.queueNumber;
};

const calculateAge = (dob: string): number => {
  const dobDate = new Date(dob);
  const now = new Date();
  let age = now.getFullYear() - dobDate.getFullYear();
  const monthGap = now.getMonth() - dobDate.getMonth();
  if (monthGap < 0 || (monthGap === 0 && now.getDate() < dobDate.getDate())) {
    age -= 1;
  }
  return Math.max(age, 0);
};

function WorkbenchMetric({
  icon,
  label,
  value,
  helper,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  helper: string;
}) {
  return (
    <Paper variant="outlined" sx={{ p: 2, height: "100%" }}>
      <Stack direction="row" spacing={1.25} alignItems="center" mb={1.25}>
        {icon}
        <Typography variant="subtitle2" color="text.secondary">
          {label}
        </Typography>
      </Stack>
      <Typography variant="h5">{value}</Typography>
      <Typography variant="body2" color="text.secondary" mt={0.5}>
        {helper}
      </Typography>
    </Paper>
  );
}

export function ClinicalPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [completionMessage, setCompletionMessage] = useState<string | null>(null);
  const [autoStartTicketId, setAutoStartTicketId] = useState<string | null>(null);

  const queueQuery = useQuery({
    queryKey: queryKeys.queueTickets(),
    queryFn: () => mockApi.queue.list(),
  });
  const patientsQuery = useQuery({
    queryKey: queryKeys.patients(""),
    queryFn: () => mockApi.patients.list(""),
  });
  const servicesQuery = useQuery({
    queryKey: queryKeys.services(),
    queryFn: () => mockApi.billing.listServices(),
  });
  const doctorProfileQuery = useQuery({
    queryKey: queryKeys.doctorProfile(user!.id),
    queryFn: () => mockApi.directory.getDoctorProfileForUser(user!.id),
    enabled: Boolean(user),
  });

  const patientMap = useMemo(
    () => new Map(patientsQuery.data?.map((patient) => [patient.id, patient]) ?? []),
    [patientsQuery.data],
  );

  const doctorQueueTickets = useMemo(() => {
    const doctorProfile = doctorProfileQuery.data;
    if (!doctorProfile) {
      return [];
    }
    return (queueQuery.data ?? [])
      .filter((ticket) => ticket.doctorId === doctorProfile.id && ticket.status !== "DONE")
      .sort(compareQueuePriority);
  }, [doctorProfileQuery.data, queueQuery.data]);

  const waitingForDoctor = useMemo(
    () => doctorQueueTickets.filter((ticket) => ticket.status === "WAITING"),
    [doctorQueueTickets],
  );
  const currentTicket = useMemo(
    () => doctorQueueTickets.find((ticket) => ticket.status === "IN_PROGRESS") ?? null,
    [doctorQueueTickets],
  );

  const emergencyInterruptions = useMemo(() => {
    const doctorProfile = doctorProfileQuery.data;
    if (!doctorProfile) {
      return [];
    }
    return (queueQuery.data ?? [])
      .filter(
        (ticket) =>
          ticket.status === "WAITING" &&
          ticket.isEmergency &&
          ticket.doctorId !== doctorProfile.id,
      )
      .sort(compareQueuePriority);
  }, [doctorProfileQuery.data, queueQuery.data]);

  const currentPatient = currentTicket ? patientMap.get(currentTicket.patientId) : undefined;

  const form = useForm<WorkbenchValues>({
    resolver: zodResolver(workbenchSchema),
    defaultValues: {
      subjective: "",
      objective: "",
      assessment: "",
      plan: "",
      selectedServices: [],
    },
  });

  const refreshWorkbench = (): void => {
    queryClient.invalidateQueries({ queryKey: queryKeys.queueTickets() });
    queryClient.invalidateQueries({ queryKey: queryKeys.encounters() });
    queryClient.invalidateQueries({ queryKey: queryKeys.invoices() });
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard() });
    queryClient.invalidateQueries({ queryKey: queryKeys.auditEvents() });
  };

  const updateQueueStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: QueueTicket["status"] }) =>
      mockApi.queue.updateStatus(id, status, user!),
    onSuccess: () => {
      setAutoStartTicketId(null);
      refreshWorkbench();
    },
    onError: () => {
      setAutoStartTicketId(null);
    },
  });

  const takeEmergencyMutation = useMutation({
    mutationFn: (ticketId: string) => mockApi.queue.takeEmergency(ticketId, user!),
    onSuccess: (ticket) => {
      setCompletionMessage(
        `Emergency ticket ${ticket.queueDate}-${ticket.token} moved into your active queue.`,
      );
      refreshWorkbench();
    },
  });

  const completeConsultationMutation = useMutation({
    mutationFn: (values: WorkbenchValues) => {
      if (!currentTicket) {
        throw new Error("No active patient in progress.");
      }
      return mockApi.clinical.completeConsultation(
        {
          ticketId: currentTicket.id,
          note: {
            subjective: values.subjective,
            objective: values.objective,
            assessment: values.assessment,
            plan: values.plan,
          },
          selectedServices: values.selectedServices.map((serviceId) => ({
            serviceId,
            qty: 1,
          })),
        },
        user!,
      );
    },
    onSuccess: (result) => {
      form.reset({
        subjective: "",
        objective: "",
        assessment: "",
        plan: "",
        selectedServices: [],
      });
      setCompletionMessage(
        result.nextTicket
          ? `Consultation completed. Invoice ${result.invoice.id} sent to cashier, and patient #${result.nextTicket.token} is now active.`
          : `Consultation completed. Invoice ${result.invoice.id} sent to cashier.`,
      );
      refreshWorkbench();
    },
  });

  useEffect(() => {
    if (currentTicket) {
      setAutoStartTicketId(null);
      return;
    }
    if (waitingForDoctor.length === 0) {
      return;
    }
    const nextTicket = waitingForDoctor[0];
    if (autoStartTicketId === nextTicket.id || updateQueueStatusMutation.isPending) {
      return;
    }
    setAutoStartTicketId(nextTicket.id);
    updateQueueStatusMutation.mutate({ id: nextTicket.id, status: "IN_PROGRESS" });
  }, [autoStartTicketId, currentTicket, updateQueueStatusMutation, waitingForDoctor]);

  useEffect(() => {
    form.reset({
      subjective: "",
      objective: "",
      assessment: "",
      plan: "",
      selectedServices: [],
    });
  }, [currentTicket?.id, form]);

  const workflowError = takeEmergencyMutation.error ?? completeConsultationMutation.error;
  const selectedServiceIds = form.watch("selectedServices");
  const selectedServices = (servicesQuery.data ?? []).filter((service) =>
    selectedServiceIds.includes(service.id),
  );

  const toggleService = (serviceId: string): void => {
    const currentValues = form.getValues("selectedServices");
    if (currentValues.includes(serviceId)) {
      form.setValue(
        "selectedServices",
        currentValues.filter((value) => value !== serviceId),
        { shouldDirty: true },
      );
      return;
    }
    form.setValue("selectedServices", [...currentValues, serviceId], { shouldDirty: true });
  };

  return (
    <>
      <PageTitle
        title="Clinical Workbench"
        subtitle="Designed for a doctor-first flow: active patient context on the left, SOAP capture and billable services on the right, with automatic handoff to cashier when consult is complete."
        actions={
          doctorProfileQuery.data ? (
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Chip color="primary" label={doctorProfileQuery.data.fullName} />
              <Chip label={doctorProfileQuery.data.departmentId} variant="outlined" />
            </Stack>
          ) : undefined
        }
      />

      {completionMessage && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setCompletionMessage(null)}>
          {completionMessage}
        </Alert>
      )}

      {(takeEmergencyMutation.isError || completeConsultationMutation.isError) && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {workflowError instanceof Error ? workflowError.message : "Unable to complete doctor workflow."}
        </Alert>
      )}

      {!doctorProfileQuery.data && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          No doctor profile is linked to this user. Ask admin to map this login to a doctor record.
        </Alert>
      )}

      {emergencyInterruptions.map((ticket) => (
        <Alert
          key={ticket.id}
          severity="error"
          icon={<NotificationsActiveRoundedIcon />}
          sx={{ mb: 1.5 }}
          action={
            <Button
              color="inherit"
              size="small"
              disabled={takeEmergencyMutation.isPending}
              onClick={() => takeEmergencyMutation.mutate(ticket.id)}
            >
              Take Emergency
            </Button>
          }
        >
          Emergency waiting in {ticket.department}: #{ticket.token} with {ticket.chiefComplaint}
        </Alert>
      ))}

      <Grid container spacing={2.5} mb={2.5}>
        <Grid size={{ xs: 12, md: 4 }}>
          <WorkbenchMetric
            icon={<LocalHospitalRoundedIcon color="primary" />}
            label="Active Patient"
            value={currentTicket ? `#${currentTicket.token}` : "None"}
            helper={currentPatient ? `${currentPatient.firstName} ${currentPatient.lastName}` : "Next patient auto-starts when available."}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <WorkbenchMetric
            icon={<QueueRoundedIcon color="primary" />}
            label="Waiting In Your Queue"
            value={waitingForDoctor.length}
            helper={waitingForDoctor.length > 0 ? `${waitingForDoctor[0].chiefComplaint} is next.` : "No patients waiting."}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <WorkbenchMetric
            icon={<ReceiptLongRoundedIcon color="primary" />}
            label="Additional Bill Items"
            value={selectedServices.length}
            helper="Consultation service is added automatically when the visit is completed."
          />
        </Grid>
      </Grid>

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Stack spacing={2.5}>
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Typography variant="h6" mb={1.5}>
                Current Patient
              </Typography>

              {currentTicket && currentPatient ? (
                <Stack spacing={1.25}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Typography variant="h4">#{currentTicket.token}</Typography>
                    {currentTicket.isEmergency && <Chip color="error" label="Emergency" />}
                  </Stack>
                  <Typography variant="h5">
                    {currentPatient.firstName} {currentPatient.lastName}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    MRN {currentPatient.mrn} | {calculateAge(currentPatient.dob)} years | {currentPatient.gender}
                  </Typography>
                  <Divider />
                  <Typography variant="body2" color="text.secondary">
                    Department: {currentTicket.department}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Phone: {currentPatient.phone}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Complaint: {currentTicket.chiefComplaint}
                  </Typography>
                </Stack>
              ) : (
                <Typography color="text.secondary">
                  No active patient. The next waiting patient is automatically moved into your consult queue.
                </Typography>
              )}
            </Paper>

            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Typography variant="h6" mb={1.5}>
                Queue Preview
              </Typography>
              <Stack spacing={1}>
                {waitingForDoctor.slice(0, 5).map((ticket, index) => (
                  <Paper key={ticket.id} variant="outlined" sx={{ p: 1.25 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                      <Stack spacing={0.25}>
                        <Typography fontWeight={600}>
                          {index === 0 ? "Next" : `Queue ${index + 1}`} · #{ticket.token}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {patientMap.get(ticket.patientId)?.firstName} {patientMap.get(ticket.patientId)?.lastName}
                        </Typography>
                      </Stack>
                      {ticket.isEmergency && <Chip size="small" color="error" label="Emergency" />}
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                      {ticket.chiefComplaint}
                    </Typography>
                  </Paper>
                ))}
                {waitingForDoctor.length === 0 && (
                  <Typography variant="body2" color="text.secondary">
                    No patients waiting in your queue.
                  </Typography>
                )}
              </Stack>
            </Paper>
          </Stack>
        </Grid>

        <Grid size={{ xs: 12, lg: 8 }}>
          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Stack spacing={2.5}>
              <BoxHeading
                title="Consultation Note"
                description="Document the visit in SOAP format. When you finish, the visit closes and billing is sent forward automatically."
              />

              <Grid container spacing={2}>
                <Grid size={{ xs: 12, md: 6 }}>
                  <TextField
                    label="Subjective"
                    multiline
                    minRows={4}
                    disabled={!currentTicket}
                    error={Boolean(form.formState.errors.subjective)}
                    helperText={form.formState.errors.subjective?.message}
                    {...form.register("subjective")}
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <TextField
                    label="Objective"
                    multiline
                    minRows={4}
                    disabled={!currentTicket}
                    error={Boolean(form.formState.errors.objective)}
                    helperText={form.formState.errors.objective?.message}
                    {...form.register("objective")}
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <TextField
                    label="Assessment"
                    multiline
                    minRows={4}
                    disabled={!currentTicket}
                    error={Boolean(form.formState.errors.assessment)}
                    helperText={form.formState.errors.assessment?.message}
                    {...form.register("assessment")}
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <TextField
                    label="Plan"
                    multiline
                    minRows={4}
                    disabled={!currentTicket}
                    error={Boolean(form.formState.errors.plan)}
                    helperText={form.formState.errors.plan?.message}
                    {...form.register("plan")}
                  />
                </Grid>
              </Grid>

              <Divider />

              <Stack spacing={1.5}>
                <BoxHeading
                  title="Additional Billable Items"
                  description="Tap the services used in this visit. These are added on top of the automatic consultation charge."
                />
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  {(servicesQuery.data ?? []).map((service) => {
                    const isSelected = selectedServiceIds.includes(service.id);
                    return (
                      <Button
                        key={service.id}
                        type="button"
                        variant={isSelected ? "contained" : "outlined"}
                        color={isSelected ? "secondary" : "primary"}
                        disabled={!currentTicket}
                        onClick={() => toggleService(service.id)}
                      >
                        {service.name}
                      </Button>
                    );
                  })}
                </Stack>
                <Paper variant="outlined" sx={{ p: 1.5 }}>
                  <Typography variant="subtitle2" gutterBottom>
                    Billing Preview
                  </Typography>
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    <Chip label="Consultation service auto-added" color="primary" variant="outlined" />
                    {selectedServices.map((service) => (
                      <Chip key={service.id} label={service.name} color="secondary" />
                    ))}
                    {selectedServices.length === 0 && (
                      <Typography variant="body2" color="text.secondary">
                        No extra services selected for this visit.
                      </Typography>
                    )}
                  </Stack>
                </Paper>
              </Stack>

              <Button
                type="button"
                variant="contained"
                size="large"
                disabled={!currentTicket || completeConsultationMutation.isPending}
                onClick={form.handleSubmit((values) => completeConsultationMutation.mutate(values))}
              >
                {completeConsultationMutation.isPending
                  ? "Completing..."
                  : "Complete Consultation and Send Bill"}
              </Button>
            </Stack>
          </Paper>
        </Grid>
      </Grid>
    </>
  );
}

function BoxHeading({ title, description }: { title: string; description: string }) {
  return (
    <Stack spacing={0.5}>
      <Typography variant="h6">{title}</Typography>
      <Typography variant="body2" color="text.secondary">
        {description}
      </Typography>
    </Stack>
  );
}
