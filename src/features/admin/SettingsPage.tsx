import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  Grid,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { mockApi } from "../../api/mockApi";
import { queryKeys } from "../../api/queryKeys";
import { useAuth } from "../../auth/AuthContext";
import { PageTitle } from "../../components/layout/PageTitle";
import {
  dashboardRoleOrder,
  dashboardWidgetDefinitions,
} from "../../dashboard/visibility";
import { useSystemSettings } from "../../settings/useSystemSettings";
import type {
  DashboardVisibilitySettings,
  DashboardWidgetKey,
  Role,
} from "../../types/domain";

const brandingSchema = z.object({
  applicationName: z.string().trim().min(2, "Application name is required."),
  applicationTagline: z.string().trim().min(2, "Tagline is required."),
});

const localizationSchema = z.object({
  locale: z.string().trim().min(2, "Locale is required."),
  currencyCode: z.string().trim().min(3, "Currency code is required."),
  currencySymbol: z.string().trim().min(1, "Currency symbol is required."),
});

const pricingSchema = z.object({
  allowManualDiscount: z.boolean(),
  allowNone: z.boolean(),
  allowPercent: z.boolean(),
  allowFixed: z.boolean(),
  maxDiscountPercent: z.number().min(0).max(100),
  maxDiscountFixed: z.number().min(0),
  taxRatePercent: z.number().min(0).max(100),
  activePricingProfileId: z.string().min(1, "Select a pricing profile."),
});

const featuresSchema = z.object({
  reception: z.boolean(),
  clinical: z.boolean(),
  cashier: z.boolean(),
  audit: z.boolean(),
});

const profileSchema = z.object({
  name: z.string().trim().min(2, "Profile name is required."),
  description: z.string().trim().optional(),
  multiplier: z.number().min(0.01, "Multiplier must be greater than 0."),
});

type BrandingValues = z.infer<typeof brandingSchema>;
type LocalizationValues = z.infer<typeof localizationSchema>;
type PricingValues = z.infer<typeof pricingSchema>;
type FeaturesValues = z.infer<typeof featuresSchema>;
type ProfileValues = z.infer<typeof profileSchema>;

export function SettingsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const settingsQuery = useSystemSettings();
  const pricingProfilesQuery = useQuery({
    queryKey: queryKeys.pricingProfiles(),
    queryFn: () => mockApi.settings.listPricingProfiles(),
  });

  const brandingForm = useForm<BrandingValues>({
    resolver: zodResolver(brandingSchema),
    defaultValues: {
      applicationName: "",
      applicationTagline: "",
    },
  });

  const localizationForm = useForm<LocalizationValues>({
    resolver: zodResolver(localizationSchema),
    defaultValues: {
      locale: "en-US",
      currencyCode: "USD",
      currencySymbol: "$",
    },
  });

  const pricingForm = useForm<PricingValues>({
    resolver: zodResolver(pricingSchema),
    defaultValues: {
      allowManualDiscount: true,
      allowNone: true,
      allowPercent: true,
      allowFixed: true,
      maxDiscountPercent: 20,
      maxDiscountFixed: 250,
      taxRatePercent: 0,
      activePricingProfileId: "",
    },
  });

  const featuresForm = useForm<FeaturesValues>({
    resolver: zodResolver(featuresSchema),
    defaultValues: {
      reception: true,
      clinical: true,
      cashier: true,
      audit: true,
    },
  });

  const profileForm = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: "",
      description: "",
      multiplier: 1,
    },
  });

  const [dashboardVisibilityDraft, setDashboardVisibilityDraft] =
    useState<DashboardVisibilitySettings>(settingsQuery.data.dashboardVisibility);

  useEffect(() => {
    if (!settingsQuery.data) {
      return;
    }
    const { branding, localization, pricing, features } = settingsQuery.data;

    brandingForm.reset({
      applicationName: branding.applicationName,
      applicationTagline: branding.applicationTagline,
    });
    localizationForm.reset(localization);
    pricingForm.reset({
      allowManualDiscount: pricing.allowManualDiscount,
      allowNone: pricing.allowedDiscountTypes.includes("NONE"),
      allowPercent: pricing.allowedDiscountTypes.includes("PERCENT"),
      allowFixed: pricing.allowedDiscountTypes.includes("FIXED"),
      maxDiscountPercent: pricing.maxDiscountPercent,
      maxDiscountFixed: pricing.maxDiscountFixed,
      taxRatePercent: pricing.taxRatePercent,
      activePricingProfileId: pricing.activePricingProfileId,
    });
    featuresForm.reset(features);
    setDashboardVisibilityDraft(settingsQuery.data.dashboardVisibility);
  }, [
    settingsQuery.data,
    brandingForm,
    localizationForm,
    pricingForm,
    featuresForm,
  ]);

  const updateSettingsMutation = useMutation({
    mutationFn: (payload: Parameters<typeof mockApi.settings.update>[0]) =>
      mockApi.settings.update(payload, user!),
    onSuccess: () => {
      invalidateSettings(queryClient);
    },
  });

  const createProfileMutation = useMutation({
    mutationFn: (values: ProfileValues) => mockApi.settings.createPricingProfile(values, user!),
    onSuccess: () => {
      profileForm.reset({ name: "", description: "", multiplier: 1 });
      invalidateSettings(queryClient);
    },
  });

  const toggleProfileMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      mockApi.settings.updatePricingProfile(id, { isActive }, user!),
    onSuccess: () => {
      invalidateSettings(queryClient);
    },
  });

  const setActiveProfileMutation = useMutation({
    mutationFn: (profileId: string) =>
      mockApi.settings.update(
        {
          pricing: {
            activePricingProfileId: profileId,
          },
        },
        user!,
      ),
    onSuccess: () => {
      invalidateSettings(queryClient);
    },
  });

  const mutationError =
    updateSettingsMutation.error ??
    createProfileMutation.error ??
    toggleProfileMutation.error ??
    setActiveProfileMutation.error;
  const mutationErrorMessage =
    mutationError instanceof Error ? mutationError.message : null;

  const setDashboardVisibilityCell = (
    role: Role,
    widgetKey: DashboardWidgetKey,
    enabled: boolean,
  ): void => {
    setDashboardVisibilityDraft((prev) => ({
      ...prev,
      [role]: {
        ...prev[role],
        [widgetKey]: enabled,
      },
    }));
  };

  const setRoleDashboardVisibility = (role: Role, enabled: boolean): void => {
    setDashboardVisibilityDraft((prev) => {
      const nextRole = { ...prev[role] };
      for (const widget of dashboardWidgetDefinitions) {
        nextRole[widget.key] = enabled;
      }
      return {
        ...prev,
        [role]: nextRole,
      };
    });
  };

  return (
    <>
      <PageTitle
        title="System Settings"
        subtitle="Customize branding, modules, and pricing behavior without changing code."
      />

      {mutationErrorMessage && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {mutationErrorMessage}
        </Alert>
      )}

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Typography variant="h6" mb={2}>
              Branding
            </Typography>
            <Stack
              component="form"
              spacing={2}
              onSubmit={brandingForm.handleSubmit((values) =>
                updateSettingsMutation.mutate({ branding: values }),
              )}
            >
              <TextField
                label="Application Name"
                error={Boolean(brandingForm.formState.errors.applicationName)}
                helperText={brandingForm.formState.errors.applicationName?.message}
                {...brandingForm.register("applicationName")}
              />
              <TextField
                label="Tagline"
                error={Boolean(brandingForm.formState.errors.applicationTagline)}
                helperText={brandingForm.formState.errors.applicationTagline?.message}
                {...brandingForm.register("applicationTagline")}
              />
              <Button type="submit" variant="contained" disabled={updateSettingsMutation.isPending}>
                Save Branding
              </Button>
            </Stack>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, lg: 6 }}>
          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Typography variant="h6" mb={2}>
              Localization
            </Typography>
            <Stack
              component="form"
              spacing={2}
              onSubmit={localizationForm.handleSubmit((values) =>
                updateSettingsMutation.mutate({ localization: values }),
              )}
            >
              <TextField
                label="Locale"
                helperText="Example: en-US, en-GB, fr-FR"
                error={Boolean(localizationForm.formState.errors.locale)}
                {...localizationForm.register("locale")}
              />
              <TextField
                label="Currency Code"
                helperText="ISO code, e.g. USD, EUR"
                error={Boolean(localizationForm.formState.errors.currencyCode)}
                {...localizationForm.register("currencyCode")}
              />
              <TextField
                label="Currency Symbol"
                error={Boolean(localizationForm.formState.errors.currencySymbol)}
                {...localizationForm.register("currencySymbol")}
              />
              <Button type="submit" variant="contained" disabled={updateSettingsMutation.isPending}>
                Save Localization
              </Button>
            </Stack>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12 }}>
          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Typography variant="h6" mb={2}>
              Pricing Rules
            </Typography>

            <Stack
              component="form"
              spacing={2}
              onSubmit={pricingForm.handleSubmit((values) => {
                const allowedDiscountTypes: Array<"NONE" | "PERCENT" | "FIXED"> = [];
                if (values.allowNone) {
                  allowedDiscountTypes.push("NONE");
                }
                if (values.allowPercent) {
                  allowedDiscountTypes.push("PERCENT");
                }
                if (values.allowFixed) {
                  allowedDiscountTypes.push("FIXED");
                }

                updateSettingsMutation.mutate({
                  pricing: {
                    allowManualDiscount: values.allowManualDiscount,
                    allowedDiscountTypes:
                      allowedDiscountTypes.length > 0 ? allowedDiscountTypes : ["NONE"],
                    maxDiscountPercent: values.maxDiscountPercent,
                    maxDiscountFixed: values.maxDiscountFixed,
                    taxRatePercent: values.taxRatePercent,
                    activePricingProfileId: values.activePricingProfileId,
                  },
                });
              })}
            >
              <FormControlLabel
                control={
                  <Controller
                    control={pricingForm.control}
                    name="allowManualDiscount"
                    render={({ field }) => (
                      <Switch
                        checked={Boolean(field.value)}
                        onChange={(_, checked) => field.onChange(checked)}
                      />
                    )}
                  />
                }
                label="Allow manual discounts on invoices"
              />

              <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                <FormControlLabel
                  control={
                    <Controller
                      control={pricingForm.control}
                      name="allowNone"
                      render={({ field }) => (
                        <Checkbox
                          checked={Boolean(field.value)}
                          onChange={(_, checked) => field.onChange(checked)}
                        />
                      )}
                    />
                  }
                  label="None"
                />
                <FormControlLabel
                  control={
                    <Controller
                      control={pricingForm.control}
                      name="allowPercent"
                      render={({ field }) => (
                        <Checkbox
                          checked={Boolean(field.value)}
                          onChange={(_, checked) => field.onChange(checked)}
                        />
                      )}
                    />
                  }
                  label="Percent"
                />
                <FormControlLabel
                  control={
                    <Controller
                      control={pricingForm.control}
                      name="allowFixed"
                      render={({ field }) => (
                        <Checkbox
                          checked={Boolean(field.value)}
                          onChange={(_, checked) => field.onChange(checked)}
                        />
                      )}
                    />
                  }
                  label="Fixed Amount"
                />
              </Stack>

              <Grid container spacing={2}>
                <Grid size={{ xs: 12, md: 4 }}>
                  <TextField
                    label="Max Percent Discount"
                    type="number"
                    inputProps={{ min: 0, max: 100 }}
                    {...pricingForm.register("maxDiscountPercent", { valueAsNumber: true })}
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 4 }}>
                  <TextField
                    label="Max Fixed Discount"
                    type="number"
                    inputProps={{ min: 0 }}
                    {...pricingForm.register("maxDiscountFixed", { valueAsNumber: true })}
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 4 }}>
                  <TextField
                    label="Tax Rate (%)"
                    type="number"
                    inputProps={{ min: 0, max: 100 }}
                    {...pricingForm.register("taxRatePercent", { valueAsNumber: true })}
                  />
                </Grid>
              </Grid>

              <TextField
                label="Active Pricing Profile"
                select
                {...pricingForm.register("activePricingProfileId")}
              >
                {pricingProfilesQuery.data?.map((profile) => (
                  <MenuItem key={profile.id} value={profile.id} disabled={!profile.isActive}>
                    {profile.name} (x{profile.multiplier.toFixed(2)})
                    {!profile.isActive ? " - inactive" : ""}
                  </MenuItem>
                ))}
              </TextField>

              <Button type="submit" variant="contained" disabled={updateSettingsMutation.isPending}>
                Save Pricing Rules
              </Button>
            </Stack>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12 }}>
          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Typography variant="h6" mb={2}>
              Feature Modules
            </Typography>
            <Stack
              component="form"
              spacing={1}
              onSubmit={featuresForm.handleSubmit((values) =>
                updateSettingsMutation.mutate({
                  features: values,
                }),
              )}
            >
              <FormControlLabel
                label="Reception"
                control={
                  <Controller
                    control={featuresForm.control}
                    name="reception"
                    render={({ field }) => (
                      <Switch
                        checked={Boolean(field.value)}
                        onChange={(_, checked) => field.onChange(checked)}
                      />
                    )}
                  />
                }
              />
              <FormControlLabel
                label="Clinical"
                control={
                  <Controller
                    control={featuresForm.control}
                    name="clinical"
                    render={({ field }) => (
                      <Switch
                        checked={Boolean(field.value)}
                        onChange={(_, checked) => field.onChange(checked)}
                      />
                    )}
                  />
                }
              />
              <FormControlLabel
                label="Cashier"
                control={
                  <Controller
                    control={featuresForm.control}
                    name="cashier"
                    render={({ field }) => (
                      <Switch
                        checked={Boolean(field.value)}
                        onChange={(_, checked) => field.onChange(checked)}
                      />
                    )}
                  />
                }
              />
              <FormControlLabel
                label="Audit"
                control={
                  <Controller
                    control={featuresForm.control}
                    name="audit"
                    render={({ field }) => (
                      <Switch
                        checked={Boolean(field.value)}
                        onChange={(_, checked) => field.onChange(checked)}
                      />
                    )}
                  />
                }
              />
              <Button type="submit" variant="contained" disabled={updateSettingsMutation.isPending}>
                Save Feature Toggles
              </Button>
            </Stack>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12 }}>
          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Stack
              direction={{ xs: "column", md: "row" }}
              justifyContent="space-between"
              alignItems={{ xs: "flex-start", md: "center" }}
              mb={2}
              gap={1}
            >
              <Box>
                <Typography variant="h6">Dashboard Visibility By Role</Typography>
                <Typography variant="body2" color="text.secondary">
                  Choose exactly which KPIs and dashboard panels each role can see.
                </Typography>
              </Box>
              <Button
                variant="contained"
                disabled={updateSettingsMutation.isPending}
                onClick={() =>
                  updateSettingsMutation.mutate({
                    dashboardVisibility: dashboardVisibilityDraft,
                  })
                }
              >
                Save Dashboard Visibility
              </Button>
            </Stack>

            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Dashboard Item</TableCell>
                  <TableCell>Type</TableCell>
                  {dashboardRoleOrder.map((role) => (
                    <TableCell key={role} align="center">
                      <Stack spacing={0.75} alignItems="center">
                        <Typography variant="caption" fontWeight={700}>
                          {role}
                        </Typography>
                        <Stack direction="row" spacing={0.5}>
                          <Button
                            size="small"
                            variant="text"
                            onClick={() => setRoleDashboardVisibility(role, true)}
                          >
                            All On
                          </Button>
                          <Button
                            size="small"
                            variant="text"
                            color="warning"
                            onClick={() => setRoleDashboardVisibility(role, false)}
                          >
                            All Off
                          </Button>
                        </Stack>
                      </Stack>
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {dashboardWidgetDefinitions.map((widget) => (
                  <TableRow key={widget.key} hover>
                    <TableCell>{widget.label}</TableCell>
                    <TableCell>{widget.category}</TableCell>
                    {dashboardRoleOrder.map((role) => (
                      <TableCell key={`${widget.key}-${role}`} align="center">
                        <Switch
                          checked={dashboardVisibilityDraft[role][widget.key]}
                          onChange={(_, checked) =>
                            setDashboardVisibilityCell(role, widget.key, checked)
                          }
                        />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, lg: 5 }}>
          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Typography variant="h6" mb={2}>
              New Pricing Profile
            </Typography>
            <Stack
              component="form"
              spacing={2}
              onSubmit={profileForm.handleSubmit((values) => createProfileMutation.mutate(values))}
            >
              <TextField
                label="Profile Name"
                error={Boolean(profileForm.formState.errors.name)}
                helperText={profileForm.formState.errors.name?.message}
                {...profileForm.register("name")}
              />
              <TextField
                label="Description"
                multiline
                minRows={2}
                {...profileForm.register("description")}
              />
              <TextField
                label="Price Multiplier"
                type="number"
                helperText="1.00 = base price, 0.90 = -10%, 1.20 = +20%"
                error={Boolean(profileForm.formState.errors.multiplier)}
                {...profileForm.register("multiplier", { valueAsNumber: true })}
              />
              <Button type="submit" variant="outlined" disabled={createProfileMutation.isPending}>
                Create Pricing Profile
              </Button>
            </Stack>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, lg: 7 }}>
          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Typography variant="h6" mb={2}>
              Pricing Profiles
            </Typography>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Multiplier</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Action</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pricingProfilesQuery.data?.map((profile) => (
                  <TableRow key={profile.id} hover>
                    <TableCell>
                      <Typography fontWeight={600}>{profile.name}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {profile.description}
                      </Typography>
                    </TableCell>
                    <TableCell>x{profile.multiplier.toFixed(2)}</TableCell>
                    <TableCell>{profile.isActive ? "Active" : "Inactive"}</TableCell>
                    <TableCell>
                      <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                        <Button
                          size="small"
                          variant="outlined"
                          disabled={
                            !profile.isActive ||
                            settingsQuery.data?.pricing.activePricingProfileId === profile.id
                          }
                          onClick={() => setActiveProfileMutation.mutate(profile.id)}
                        >
                          Set Active
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          color={profile.isActive ? "warning" : "success"}
                          onClick={() =>
                            toggleProfileMutation.mutate({
                              id: profile.id,
                              isActive: !profile.isActive,
                            })
                          }
                        >
                          {profile.isActive ? "Disable" : "Enable"}
                        </Button>
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Paper>
        </Grid>
      </Grid>
    </>
  );
}

function invalidateSettings(queryClient: ReturnType<typeof useQueryClient>): void {
  queryClient.invalidateQueries({ queryKey: queryKeys.settings() });
  queryClient.invalidateQueries({ queryKey: queryKeys.pricingProfiles() });
  queryClient.invalidateQueries({ queryKey: queryKeys.services() });
  queryClient.invalidateQueries({ queryKey: queryKeys.dashboard() });
  queryClient.invalidateQueries({ queryKey: queryKeys.auditEvents() });
}
