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
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import EmergencyRoundedIcon from "@mui/icons-material/EmergencyRounded";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { mockApi } from "../../api/mockApi";
import { queryKeys } from "../../api/queryKeys";
import { useAuth } from "../../auth/AuthContext";
import { PageTitle } from "../../components/layout/PageTitle";
import type { QueueStatus } from "../../types/domain";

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

type CheckInValues = z.infer<typeof checkInSchema>;

const statusLabel: Record<QueueStatus, string> = {
  WAITING: "Waiting",
  IN_PROGRESS: "In Progress",
  DONE: "Done",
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

const formatTime = (value: string): string =>
  new Date(value).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });

export function QueuePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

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

  const selectedDepartmentId = checkInForm.watch("departmentId");
  const isEmergency = checkInForm.watch("isEmergency");

  const doctorsQuery = useQuery({
    queryKey: queryKeys.doctors(selectedDepartmentId || undefined),
    queryFn: () =>
      mockApi.directory.listDoctors(selectedDepartmentId || undefined),
  });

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
      queryClient.invalidateQueries({ queryKey: queryKeys.queueTickets() });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard() });
      queryClient.invalidateQueries({ queryKey: queryKeys.auditEvents() });
      setLastIssuedToken({
        queueNumber: createdTicket.queueNumber,
        queueDate: createdTicket.queueDate,
        isEmergency: createdTicket.isEmergency,
      });
    },
  });

  const updateTicketMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: QueueStatus }) =>
      mockApi.queue.updateStatus(id, status, user!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.queueTickets() });
      queryClient.invalidateQueries({ queryKey: queryKeys.auditEvents() });
    },
  });

  const [lastIssuedToken, setLastIssuedToken] = useState<{
    queueNumber: number;
    queueDate: string;
    isEmergency: boolean;
  } | null>(null);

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
      map.set(
        patient.id,
        `${patient.firstName} ${patient.lastName} (${patient.mrn})`,
      );
    });
    return map;
  }, [patientOptions]);

  const todaysTickets = useMemo(
    () => (queueQuery.data ?? []).filter((ticket) => ticket.queueDate === today),
    [queueQuery.data],
  );

  const groupedTickets = useMemo(() => {
    return statusOrder.map((status) => ({
      status,
      items: todaysTickets.filter((ticket) => ticket.status === status),
    }));
  }, [todaysTickets]);

  return (
    <>
      <PageTitle
        title="Front Desk Check-in"
        subtitle="Register arrival, assign daily queue number, set emergency priority, and route to department/doctor."
      />

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, xl: 5 }}>
          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Typography variant="h6" mb={2}>
              New Check-in
            </Typography>

            {createTicketMutation.isError && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {createTicketMutation.error instanceof Error
                  ? createTicketMutation.error.message
                  : "Could not complete check-in."}
              </Alert>
            )}

            {lastIssuedToken && (
              <Alert
                severity={lastIssuedToken.isEmergency ? "warning" : "success"}
                icon={lastIssuedToken.isEmergency ? <EmergencyRoundedIcon /> : undefined}
                sx={{ mb: 2 }}
              >
                Check-in completed. Assigned number:{" "}
                <strong>
                  {lastIssuedToken.queueDate} - #{String(lastIssuedToken.queueNumber).padStart(3, "0")}
                </strong>
              </Alert>
            )}

            <Stack
              component="form"
              spacing={2}
              onSubmit={checkInForm.handleSubmit((values) =>
                createTicketMutation.mutate(values),
              )}
              noValidate
            >
              <Controller
                control={checkInForm.control}
                name="patientId"
                render={({ field }) => {
                  const selectedPatient =
                    patientOptions.find((patient) => patient.id === field.value) ?? null;
                  return (
                    <Autocomplete
                      options={patientOptions}
                      getOptionLabel={(option) =>
                        `${option.firstName} ${option.lastName} (${option.mrn})`
                      }
                      value={selectedPatient}
                      onChange={(_, nextValue) => field.onChange(nextValue?.id ?? "")}
                      renderInput={(params) => (
                        <TextField
                          {...params}
                          label="Patient"
                          error={Boolean(checkInForm.formState.errors.patientId)}
                          helperText={
                            checkInForm.formState.errors.patientId?.message ??
                            "Search by name or MRN."
                          }
                        />
                      )}
                    />
                  );
                }}
              />

              <TextField
                label="Chief Complaint"
                placeholder="e.g. Fever and sore throat"
                error={Boolean(checkInForm.formState.errors.chiefComplaint)}
                helperText={checkInForm.formState.errors.chiefComplaint?.message}
                {...checkInForm.register("chiefComplaint")}
              />

              <TextField
                label="Symptom Duration (optional)"
                placeholder="e.g. 2 days"
                {...checkInForm.register("symptomDuration")}
              />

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

              <TextField
                label="Doctor"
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

              <Controller
                control={checkInForm.control}
                name="isEmergency"
                render={({ field }) => (
                  <Stack
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                    sx={{
                      border: "1px solid",
                      borderColor: field.value ? "warning.main" : "divider",
                      borderRadius: 2,
                      px: 1.5,
                      py: 0.75,
                      bgcolor: field.value ? "warning.50" : "transparent",
                    }}
                  >
                    <Box>
                      <Typography fontWeight={600}>Emergency Case</Typography>
                      <Typography variant="caption" color="text.secondary">
                        Enable to prioritize patient to top of waiting queue.
                      </Typography>
                    </Box>
                    <Switch
                      checked={field.value}
                      onChange={(_, checked) => field.onChange(checked)}
                    />
                  </Stack>
                )}
              />

              <TextField
                label="Triage Level (1 = highest urgency)"
                type="number"
                inputProps={{ min: 1, max: 5 }}
                disabled={isEmergency}
                error={Boolean(checkInForm.formState.errors.triageLevel)}
                helperText={
                  isEmergency
                    ? "Emergency automatically sets triage to 1."
                    : checkInForm.formState.errors.triageLevel?.message
                }
                {...checkInForm.register("triageLevel", { valueAsNumber: true })}
              />

              <Button type="submit" variant="contained" disabled={createTicketMutation.isPending}>
                {createTicketMutation.isPending ? "Checking In..." : "Check In Patient"}
              </Button>
            </Stack>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, xl: 7 }}>
          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Stack
              direction={{ xs: "column", md: "row" }}
              justifyContent="space-between"
              alignItems={{ xs: "flex-start", md: "center" }}
              gap={1}
              mb={2}
            >
              <Typography variant="h6">Visual Queue Board ({today})</Typography>
              <Typography variant="body2" color="text.secondary">
                {todaysTickets.length} total check-ins today
              </Typography>
            </Stack>

            <Grid container spacing={2}>
              {groupedTickets.map((group) => (
                <Grid key={group.status} size={{ xs: 12, md: 4 }}>
                  <Paper
                    variant="outlined"
                    sx={{
                      p: 1.5,
                      minHeight: 420,
                      bgcolor:
                        group.status === "WAITING"
                          ? "warning.50"
                          : group.status === "IN_PROGRESS"
                            ? "info.50"
                            : "success.50",
                    }}
                  >
                    <Stack
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                      mb={1.5}
                    >
                      <Typography fontWeight={700}>{statusLabel[group.status]}</Typography>
                      <Chip size="small" label={group.items.length} />
                    </Stack>
                    <Divider sx={{ mb: 1.5 }} />

                    <Stack spacing={1.25}>
                      {group.items.map((ticket) => (
                        <Paper
                          key={ticket.id}
                          variant="outlined"
                          sx={{
                            p: 1.25,
                            borderLeft: "4px solid",
                            borderColor: ticket.isEmergency ? "error.main" : "primary.main",
                            bgcolor: "background.paper",
                          }}
                        >
                          <Stack direction="row" justifyContent="space-between" alignItems="center">
                            <Typography variant="h6" fontWeight={700}>
                              #{String(ticket.queueNumber).padStart(3, "0")}
                            </Typography>
                            {ticket.isEmergency && (
                              <Chip
                                icon={<EmergencyRoundedIcon />}
                                size="small"
                                color="error"
                                label="Emergency"
                              />
                            )}
                          </Stack>
                          <Typography variant="body2" fontWeight={600}>
                            {patientMap.get(ticket.patientId) ?? ticket.patientId}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" display="block">
                            {ticket.department} - {ticket.doctorName}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" display="block">
                            Complaint: {ticket.chiefComplaint}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" display="block">
                            Checked in: {formatTime(ticket.createdAt)}
                          </Typography>
                          {ticket.status !== "DONE" && (
                            <Button
                              size="small"
                              variant="outlined"
                              sx={{ mt: 1 }}
                              disabled={updateTicketMutation.isPending}
                              onClick={() =>
                                updateTicketMutation.mutate({
                                  id: ticket.id,
                                  status: nextStatus[ticket.status],
                                })
                              }
                            >
                              {statusActionLabel[ticket.status]}
                            </Button>
                          )}
                        </Paper>
                      ))}
                      {group.items.length === 0 && (
                        <Typography variant="body2" color="text.secondary">
                          No patients in {statusLabel[group.status].toLowerCase()}.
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
    </>
  );
}
