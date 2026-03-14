import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Chip,
  CircularProgress,
  Grid,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import PeopleAltRoundedIcon from "@mui/icons-material/PeopleAltRounded";
import PersonAddAltRoundedIcon from "@mui/icons-material/PersonAddAltRounded";
import ContactPhoneRoundedIcon from "@mui/icons-material/ContactPhoneRounded";
import BadgeRoundedIcon from "@mui/icons-material/BadgeRounded";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { mockApi } from "../../api/mockApi";
import { queryKeys } from "../../api/queryKeys";
import { useAuth } from "../../auth/AuthContext";
import { PageTitle } from "../../components/layout/PageTitle";

const patientSchema = z.object({
  firstName: z.string().trim().min(2, "First name is required."),
  lastName: z.string().trim().min(2, "Last name is required."),
  dob: z.string().min(1, "Date of birth is required."),
  gender: z.enum(["M", "F", "OTHER"]),
  phone: z.string().trim().min(7, "Phone is required."),
  address: z.string().trim().optional(),
  emergencyContactName: z.string().trim().optional(),
  emergencyContactPhone: z.string().trim().optional(),
});

type PatientFormValues = z.infer<typeof patientSchema>;

const formatDate = (value: string): string =>
  new Date(value).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

const calculateAge = (dob: string): number => {
  const dobDate = new Date(dob);
  const today = new Date();
  let age = today.getFullYear() - dobDate.getFullYear();
  const monthGap = today.getMonth() - dobDate.getMonth();
  if (monthGap < 0 || (monthGap === 0 && today.getDate() < dobDate.getDate())) {
    age -= 1;
  }
  return Math.max(age, 0);
};

function RegistryMetric({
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
      <Stack direction="row" spacing={1.25} alignItems="center" mb={1.5}>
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

export function PatientsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [selectedPatientId, setSelectedPatientId] = useState<string>("");

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PatientFormValues>({
    resolver: zodResolver(patientSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      dob: "",
      gender: "F",
      phone: "",
      address: "",
      emergencyContactName: "",
      emergencyContactPhone: "",
    },
  });

  const patientsQuery = useQuery({
    queryKey: queryKeys.patients(search),
    queryFn: () => mockApi.patients.list(search),
  });

  const createPatientMutation = useMutation({
    mutationFn: (values: PatientFormValues) => mockApi.patients.create(values, user!),
    onSuccess: (createdPatient) => {
      reset();
      setSelectedPatientId(createdPatient.id);
      queryClient.invalidateQueries({ queryKey: queryKeys.patients("") });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard() });
      queryClient.invalidateQueries({ queryKey: queryKeys.auditEvents() });
    },
  });

  const allPatientsQuery = useQuery({
    queryKey: queryKeys.patients(""),
    queryFn: () => mockApi.patients.list(""),
  });

  const allPatients = allPatientsQuery.data ?? [];
  const visiblePatients = patientsQuery.data ?? [];

  useEffect(() => {
    if (!visiblePatients.length) {
      setSelectedPatientId("");
      return;
    }
    if (!visiblePatients.some((patient) => patient.id === selectedPatientId)) {
      setSelectedPatientId(visiblePatients[0].id);
    }
  }, [selectedPatientId, visiblePatients]);

  const selectedPatient = useMemo(
    () => visiblePatients.find((patient) => patient.id === selectedPatientId) ?? null,
    [selectedPatientId, visiblePatients],
  );

  const registrationsThisWeek = useMemo(() => {
    const now = new Date();
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 7);
    return allPatients.filter((patient) => new Date(patient.createdAt) >= weekAgo).length;
  }, [allPatients]);

  const patientsWithEmergencyContacts = useMemo(
    () =>
      allPatients.filter(
        (patient) => patient.emergencyContactName?.trim() || patient.emergencyContactPhone?.trim(),
      ).length,
    [allPatients],
  );

  const onSubmit = (values: PatientFormValues): void => {
    createPatientMutation.mutate(values);
  };

  return (
    <>
      <PageTitle
        title="Patient Registry"
        subtitle="Register new patients quickly, search the registry without losing context, and keep the selected record visible while you work."
        actions={
          <Stack direction={{ xs: "row", sm: "row" }} spacing={1} flexWrap="wrap" useFlexGap>
            <Chip label={`${allPatients.length} patients on file`} color="primary" variant="outlined" />
            <Chip label={`${visiblePatients.length} search result${visiblePatients.length === 1 ? "" : "s"}`} />
          </Stack>
        }
      />

      <Grid container spacing={2.5} mb={2.5}>
        <Grid size={{ xs: 12, md: 4 }}>
          <RegistryMetric
            icon={<PeopleAltRoundedIcon color="primary" />}
            label="Registry Size"
            value={allPatients.length}
            helper="Every active patient record currently available to reception."
          />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <RegistryMetric
            icon={<PersonAddAltRoundedIcon color="primary" />}
            label="Registered This Week"
            value={registrationsThisWeek}
            helper="Useful for monitoring intake volume and sudden spikes in front desk work."
          />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <RegistryMetric
            icon={<ContactPhoneRoundedIcon color="primary" />}
            label="Emergency Contacts Captured"
            value={patientsWithEmergencyContacts}
            helper="Patients with at least one emergency contact recorded."
          />
        </Grid>
      </Grid>

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, xl: 4 }}>
          <Paper variant="outlined" sx={{ p: 2.5, position: { xl: "sticky" }, top: { xl: 92 } }}>
            <Stack spacing={1.5} mb={2}>
              <Typography variant="h6">New Registration</Typography>
              <Typography variant="body2" color="text.secondary">
                Capture the minimum details needed to identify, contact, and safely route the patient.
              </Typography>
            </Stack>

            {createPatientMutation.isError && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {createPatientMutation.error instanceof Error
                  ? createPatientMutation.error.message
                  : "Could not create patient."}
              </Alert>
            )}

            <Stack spacing={2} component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                <TextField
                  label="First Name"
                  error={Boolean(errors.firstName)}
                  helperText={errors.firstName?.message}
                  {...register("firstName")}
                />
                <TextField
                  label="Last Name"
                  error={Boolean(errors.lastName)}
                  helperText={errors.lastName?.message}
                  {...register("lastName")}
                />
              </Stack>

              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                <TextField
                  label="Date of Birth"
                  type="date"
                  slotProps={{ inputLabel: { shrink: true } }}
                  error={Boolean(errors.dob)}
                  helperText={errors.dob?.message}
                  {...register("dob")}
                />
                <TextField
                  label="Sex"
                  select
                  error={Boolean(errors.gender)}
                  helperText={errors.gender?.message}
                  {...register("gender")}
                >
                  <MenuItem value="F">Female</MenuItem>
                  <MenuItem value="M">Male</MenuItem>
                  <MenuItem value="OTHER">Other</MenuItem>
                </TextField>
              </Stack>

              <TextField
                label="Phone"
                error={Boolean(errors.phone)}
                helperText={errors.phone?.message}
                {...register("phone")}
              />
              <TextField label="Address" helperText="Optional but helpful for follow-up." {...register("address")} />

              <Typography variant="subtitle2" mt={0.5}>
                Safety Contact
              </Typography>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                <TextField label="Emergency Contact Name" {...register("emergencyContactName")} />
                <TextField label="Emergency Contact Phone" {...register("emergencyContactPhone")} />
              </Stack>

              <Alert severity="info">
                MRN is created automatically after save, so staff only need to enter patient-facing information here.
              </Alert>

              <TextField
                label="Registration Checklist"
                value="Identity confirmed, contact number checked, and emergency details captured if available."
                multiline
                minRows={2}
                disabled
              />

              <Chip
                icon={<BadgeRoundedIcon />}
                label="MRN auto-generated on save"
                color="primary"
                variant="outlined"
                sx={{ alignSelf: "flex-start" }}
              />

              <Button type="submit" variant="contained" disabled={createPatientMutation.isPending}>
                {createPatientMutation.isPending ? "Saving..." : "Create Patient"}
              </Button>
            </Stack>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, xl: 8 }}>
          <Stack spacing={2.5}>
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Stack
                direction={{ xs: "column", lg: "row" }}
                justifyContent="space-between"
                gap={2}
                alignItems={{ xs: "flex-start", lg: "center" }}
              >
                <Stack spacing={0.5}>
                  <Typography variant="h6">Search and Select</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Use name, MRN, or phone. The selected patient stays in view above the table.
                  </Typography>
                </Stack>
                <TextField
                  label="Search by MRN, name, phone"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  size="small"
                  sx={{ minWidth: { xs: "100%", lg: 340 } }}
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchRoundedIcon fontSize="small" />
                        </InputAdornment>
                      ),
                    },
                  }}
                />
              </Stack>
            </Paper>

            {selectedPatient && (
              <Paper variant="outlined" sx={{ p: 2.5 }}>
                <Stack
                  direction={{ xs: "column", lg: "row" }}
                  justifyContent="space-between"
                  gap={2}
                  alignItems={{ xs: "flex-start", lg: "center" }}
                >
                  <Stack spacing={0.75}>
                    <Typography variant="overline" color="primary.main" fontWeight={700}>
                      Selected Patient
                    </Typography>
                    <Typography variant="h5">
                      {selectedPatient.firstName} {selectedPatient.lastName}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      MRN {selectedPatient.mrn} | {calculateAge(selectedPatient.dob)} years | {selectedPatient.gender}
                    </Typography>
                  </Stack>

                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    <Chip label={`DOB ${formatDate(selectedPatient.dob)}`} />
                    <Chip label={selectedPatient.phone} variant="outlined" />
                    <Chip label={`Registered ${formatDate(selectedPatient.createdAt)}`} variant="outlined" />
                  </Stack>
                </Stack>

                <Grid container spacing={2} mt={0.5}>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Paper variant="outlined" sx={{ p: 1.5, height: "100%" }}>
                      <Typography variant="subtitle2" gutterBottom>
                        Contact Details
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Phone: {selectedPatient.phone}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Address: {selectedPatient.address || "Not recorded"}
                      </Typography>
                    </Paper>
                  </Grid>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Paper variant="outlined" sx={{ p: 1.5, height: "100%" }}>
                      <Typography variant="subtitle2" gutterBottom>
                        Emergency Contact
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Name: {selectedPatient.emergencyContactName || "Not recorded"}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Phone: {selectedPatient.emergencyContactPhone || "Not recorded"}
                      </Typography>
                    </Paper>
                  </Grid>
                </Grid>
              </Paper>
            )}

            <Paper variant="outlined" sx={{ p: 2.5 }}>
              {patientsQuery.isLoading ? (
                <Stack alignItems="center" py={6}>
                  <CircularProgress />
                </Stack>
              ) : patientsQuery.isError ? (
                <Alert severity="error">Failed to load patient records.</Alert>
              ) : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>MRN</TableCell>
                        <TableCell>Name</TableCell>
                        <TableCell>DOB</TableCell>
                        <TableCell>Phone</TableCell>
                        <TableCell>Emergency Contact</TableCell>
                        <TableCell>Registered</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {visiblePatients.map((patient) => (
                        <TableRow
                          key={patient.id}
                          hover
                          selected={selectedPatientId === patient.id}
                          onClick={() => setSelectedPatientId(patient.id)}
                          sx={{ cursor: "pointer" }}
                        >
                          <TableCell>{patient.mrn}</TableCell>
                          <TableCell>
                            <Stack spacing={0.25}>
                              <Typography fontWeight={600}>
                                {patient.firstName} {patient.lastName}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                {calculateAge(patient.dob)} yrs | {patient.gender}
                              </Typography>
                            </Stack>
                          </TableCell>
                          <TableCell>{formatDate(patient.dob)}</TableCell>
                          <TableCell>{patient.phone}</TableCell>
                          <TableCell>
                            {patient.emergencyContactName || "Not recorded"}
                            {patient.emergencyContactPhone ? ` (${patient.emergencyContactPhone})` : ""}
                          </TableCell>
                          <TableCell>{formatDate(patient.createdAt)}</TableCell>
                        </TableRow>
                      ))}
                      {visiblePatients.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={6}>
                            <Typography variant="body2" color="text.secondary">
                              No patients matched your search. Try MRN, name, or phone.
                            </Typography>
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Paper>
          </Stack>
        </Grid>
      </Grid>
    </>
  );
}
