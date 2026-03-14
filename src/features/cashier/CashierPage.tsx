import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Box,
  Button,
  Chip,
  Grid,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import RemoveRoundedIcon from "@mui/icons-material/RemoveRounded";
import { useEffect, useMemo } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { mockApi } from "../../api/mockApi";
import { queryKeys } from "../../api/queryKeys";
import { useAuth } from "../../auth/AuthContext";
import { PageTitle } from "../../components/layout/PageTitle";
import { useSystemSettings } from "../../settings/useSystemSettings";
import type { Invoice } from "../../types/domain";
import { formatCurrency } from "../../utils/currency";

const today = new Date().toISOString().slice(0, 10);

const invoiceSchema = z
  .object({
    patientId: z.string().min(1, "Patient is required."),
    encounterId: z.string().optional(),
    discountType: z.enum(["NONE", "PERCENT", "FIXED"]),
    discountValue: z.number().min(0),
    items: z
      .array(
        z.object({
          serviceId: z.string().min(1, "Service is required."),
          qty: z.number().int().min(1, "Quantity must be at least 1."),
        }),
      )
      .min(1, "At least one service line is required."),
  })
  .superRefine((value, context) => {
    if (value.discountType === "PERCENT" && value.discountValue > 100) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["discountValue"],
        message: "Percent discount cannot exceed 100.",
      });
    }
  });

const paymentSchema = z.object({
  invoiceId: z.string().min(1, "Invoice is required."),
  amount: z.number().positive("Amount must be greater than 0."),
  method: z.enum(["CASH", "CARD"]),
});

const refundSchema = z.object({
  paymentId: z.string().min(1, "Payment is required."),
  amount: z.number().positive("Amount must be greater than 0."),
});

type InvoiceValues = z.infer<typeof invoiceSchema>;
type PaymentValues = z.infer<typeof paymentSchema>;
type RefundValues = z.infer<typeof refundSchema>;

const formatDateTime = (value: string): string =>
  new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const statusChipColor = (status: Invoice["status"]): "warning" | "success" | "default" => {
  if (status === "OPEN") {
    return "warning";
  }
  if (status === "PAID") {
    return "success";
  }
  return "default";
};

export function CashierPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const settingsQuery = useSystemSettings();

  const patientsQuery = useQuery({
    queryKey: queryKeys.patients(""),
    queryFn: () => mockApi.patients.list(""),
  });
  const servicesQuery = useQuery({
    queryKey: queryKeys.services(),
    queryFn: () => mockApi.billing.listServices(),
  });
  const pricingProfilesQuery = useQuery({
    queryKey: queryKeys.pricingProfiles(),
    queryFn: () => mockApi.settings.listPricingProfiles(),
  });
  const invoicesQuery = useQuery({
    queryKey: queryKeys.invoices(),
    queryFn: () => mockApi.billing.listInvoices(),
  });
  const paymentsQuery = useQuery({
    queryKey: queryKeys.payments(),
    queryFn: () => mockApi.billing.listPayments(),
  });
  const dailySummaryQuery = useQuery({
    queryKey: queryKeys.cashSummary(today),
    queryFn: () => mockApi.billing.getDailySummary(today),
  });
  const cashClosuresQuery = useQuery({
    queryKey: queryKeys.cashClosures(),
    queryFn: () => mockApi.billing.listCashClosures(),
  });

  const patientLookup = useMemo(() => {
    const map = new Map<string, string>();
    patientsQuery.data?.forEach((patient) => {
      map.set(patient.id, `${patient.firstName} ${patient.lastName} (${patient.mrn})`);
    });
    return map;
  }, [patientsQuery.data]);

  const paymentLookup = useMemo(() => {
    const map = new Map<string, string>();
    invoicesQuery.data?.forEach((invoice) => {
      map.set(invoice.id, invoice.id);
    });
    return map;
  }, [invoicesQuery.data]);

  const activePricingProfile = useMemo(() => {
    const activeId = settingsQuery.data.pricing.activePricingProfileId;
    return (
      pricingProfilesQuery.data?.find((profile) => profile.id === activeId) ??
      pricingProfilesQuery.data?.find((profile) => profile.isActive)
    );
  }, [pricingProfilesQuery.data, settingsQuery.data.pricing.activePricingProfileId]);

  const currencySymbol = settingsQuery.data.localization.currencySymbol;
  const formatMoney = (amount: number) =>
    formatCurrency(amount, settingsQuery.data.localization);
  const resolveServicePrice = (basePrice: number): number =>
    Number((basePrice * (activePricingProfile?.multiplier ?? 1)).toFixed(2));
  const allowedDiscountTypes = settingsQuery.data.pricing.allowedDiscountTypes;

  const invoiceForm = useForm<InvoiceValues>({
    resolver: zodResolver(invoiceSchema),
    defaultValues: {
      patientId: "",
      encounterId: "",
      discountType: "NONE",
      discountValue: 0,
      items: [{ serviceId: "", qty: 1 }],
    },
  });

  const paymentForm = useForm<PaymentValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      invoiceId: "",
      amount: 0,
      method: "CASH",
    },
  });

  const refundForm = useForm<RefundValues>({
    resolver: zodResolver(refundSchema),
    defaultValues: {
      paymentId: "",
      amount: 0,
    },
  });

  const invoiceLines = useFieldArray({
    control: invoiceForm.control,
    name: "items",
  });

  useEffect(() => {
    const firstServiceId = servicesQuery.data?.[0]?.id;
    if (!firstServiceId) {
      return;
    }

    const hasEmptyLine = invoiceForm.getValues("items").some((line) => !line.serviceId);
    if (hasEmptyLine) {
      const hydrated = invoiceForm.getValues("items").map((line) => ({
        ...line,
        serviceId: line.serviceId || firstServiceId,
      }));
      invoiceForm.setValue("items", hydrated);
    }
  }, [servicesQuery.data, invoiceForm]);

  useEffect(() => {
    const currentDiscountType = invoiceForm.getValues("discountType");
    const manualDiscountEnabled = settingsQuery.data.pricing.allowManualDiscount;
    if (!manualDiscountEnabled) {
      invoiceForm.setValue("discountType", "NONE");
      invoiceForm.setValue("discountValue", 0);
      return;
    }
    if (!allowedDiscountTypes.includes(currentDiscountType)) {
      invoiceForm.setValue("discountType", allowedDiscountTypes[0] ?? "NONE");
    }
  }, [allowedDiscountTypes, invoiceForm, settingsQuery.data.pricing.allowManualDiscount]);

  const openInvoices = useMemo(
    () => invoicesQuery.data?.filter((invoice) => invoice.balance > 0) ?? [],
    [invoicesQuery.data],
  );

  const refundablePayments = useMemo(
    () =>
      paymentsQuery.data?.filter((payment) => payment.amount - payment.refundedAmount > 0) ?? [],
    [paymentsQuery.data],
  );

  const selectedInvoiceId = paymentForm.watch("invoiceId");
  const selectedInvoice = openInvoices.find((invoice) => invoice.id === selectedInvoiceId);

  useEffect(() => {
    if (selectedInvoice) {
      paymentForm.setValue("amount", selectedInvoice.balance);
    }
  }, [selectedInvoice, paymentForm]);

  const selectedPaymentId = refundForm.watch("paymentId");
  const selectedPayment = refundablePayments.find((payment) => payment.id === selectedPaymentId);

  useEffect(() => {
    if (selectedPayment) {
      refundForm.setValue(
        "amount",
        Number((selectedPayment.amount - selectedPayment.refundedAmount).toFixed(2)),
      );
    }
  }, [selectedPayment, refundForm]);

  const createInvoiceMutation = useMutation({
    mutationFn: (values: InvoiceValues) =>
      mockApi.billing.createInvoice(
        {
          patientId: values.patientId,
          encounterId: values.encounterId?.trim() || undefined,
          discountType: values.discountType,
          discountValue: values.discountValue,
          items: values.items,
        },
        user!,
      ),
    onSuccess: () => {
      invoiceForm.reset({
        patientId: "",
        encounterId: "",
        discountType: "NONE",
        discountValue: 0,
        items: [{ serviceId: servicesQuery.data?.[0]?.id ?? "", qty: 1 }],
      });
      refreshBillingQueries(queryClient);
    },
  });

  const addPaymentMutation = useMutation({
    mutationFn: (values: PaymentValues) =>
      mockApi.billing.addPayment(
        {
          invoiceId: values.invoiceId,
          amount: values.amount,
          method: values.method,
        },
        user!,
      ),
    onSuccess: () => {
      paymentForm.reset({
        invoiceId: "",
        amount: 0,
        method: "CASH",
      });
      refreshBillingQueries(queryClient);
    },
  });

  const addRefundMutation = useMutation({
    mutationFn: (values: RefundValues) =>
      mockApi.billing.addRefund(
        {
          paymentId: values.paymentId,
          amount: values.amount,
        },
        user!,
      ),
    onSuccess: () => {
      refundForm.reset({ paymentId: "", amount: 0 });
      refreshBillingQueries(queryClient);
    },
  });

  const closeDayMutation = useMutation({
    mutationFn: () => mockApi.billing.closeDay({ businessDate: today }, user!),
    onSuccess: () => {
      refreshBillingQueries(queryClient);
    },
  });

  return (
    <>
      <PageTitle
        title="Billing and Payments"
        subtitle="Create invoices, receive payments, process refunds, and close cashier day."
      />

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, xl: 6 }}>
          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Typography variant="h6" mb={2}>
              Invoice Creation
            </Typography>
            <Typography variant="body2" color="text.secondary" mb={2}>
              Active profile: {activePricingProfile?.name ?? "N/A"} (x
              {(activePricingProfile?.multiplier ?? 1).toFixed(2)}), tax{" "}
              {settingsQuery.data.pricing.taxRatePercent.toFixed(2)}%
            </Typography>

            {createInvoiceMutation.isError && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {createInvoiceMutation.error instanceof Error
                  ? createInvoiceMutation.error.message
                  : "Unable to create invoice."}
              </Alert>
            )}

            <Stack
              component="form"
              spacing={2}
              onSubmit={invoiceForm.handleSubmit((values) => createInvoiceMutation.mutate(values))}
            >
              <TextField
                label="Patient"
                select
                error={Boolean(invoiceForm.formState.errors.patientId)}
                helperText={invoiceForm.formState.errors.patientId?.message}
                {...invoiceForm.register("patientId")}
              >
                {patientsQuery.data?.map((patient) => (
                  <MenuItem key={patient.id} value={patient.id}>
                    {patient.firstName} {patient.lastName} ({patient.mrn})
                  </MenuItem>
                ))}
              </TextField>

              <TextField
                label="Encounter ID (optional)"
                placeholder="enc-15"
                {...invoiceForm.register("encounterId")}
              />

              <Grid container spacing={2}>
                <Grid size={{ xs: 12, md: 6 }}>
                  <TextField
                    label="Discount Type"
                    select
                    error={Boolean(invoiceForm.formState.errors.discountType)}
                    helperText={invoiceForm.formState.errors.discountType?.message}
                    {...invoiceForm.register("discountType")}
                  >
                    {allowedDiscountTypes.map((type) => (
                      <MenuItem key={type} value={type}>
                        {type === "NONE" ? "None" : type === "PERCENT" ? "Percent" : "Fixed Amount"}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <TextField
                    label="Discount Value"
                    type="number"
                    disabled={
                      !settingsQuery.data.pricing.allowManualDiscount ||
                      invoiceForm.watch("discountType") === "NONE"
                    }
                    error={Boolean(invoiceForm.formState.errors.discountValue)}
                    helperText={
                      invoiceForm.formState.errors.discountValue?.message ??
                      (invoiceForm.watch("discountType") === "PERCENT"
                        ? `Max ${settingsQuery.data.pricing.maxDiscountPercent}%`
                        : `Max ${formatMoney(settingsQuery.data.pricing.maxDiscountFixed)}`)
                    }
                    slotProps={{
                      input: {
                        startAdornment: (
                          <InputAdornment position="start">
                            {invoiceForm.watch("discountType") === "PERCENT" ? "%" : currencySymbol}
                          </InputAdornment>
                        ),
                      },
                    }}
                    {...invoiceForm.register("discountValue", { valueAsNumber: true })}
                  />
                </Grid>
              </Grid>

              {invoiceLines.fields.map((field, index) => (
                <Grid key={field.id} container spacing={1.5} alignItems="center">
                  <Grid size={{ xs: 12, sm: 7 }}>
                    <TextField
                      label={`Service #${index + 1}`}
                      select
                      error={Boolean(invoiceForm.formState.errors.items?.[index]?.serviceId)}
                      helperText={invoiceForm.formState.errors.items?.[index]?.serviceId?.message}
                      {...invoiceForm.register(`items.${index}.serviceId`)}
                    >
                      {servicesQuery.data?.map((service) => (
                        <MenuItem key={service.id} value={service.id}>
                          {service.name} ({service.code}) -{" "}
                          {formatMoney(resolveServicePrice(service.basePrice))}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                  <Grid size={{ xs: 7, sm: 3 }}>
                    <TextField
                      label="Qty"
                      type="number"
                      inputProps={{ min: 1 }}
                      error={Boolean(invoiceForm.formState.errors.items?.[index]?.qty)}
                      helperText={invoiceForm.formState.errors.items?.[index]?.qty?.message}
                      {...invoiceForm.register(`items.${index}.qty`, { valueAsNumber: true })}
                    />
                  </Grid>
                  <Grid size={{ xs: 5, sm: 2 }}>
                    <IconButton
                      aria-label="remove-line"
                      color="error"
                      disabled={invoiceLines.fields.length === 1}
                      onClick={() => invoiceLines.remove(index)}
                    >
                      <RemoveRoundedIcon />
                    </IconButton>
                  </Grid>
                </Grid>
              ))}

              <Box>
                <Button
                  type="button"
                  startIcon={<AddRoundedIcon />}
                  onClick={() =>
                    invoiceLines.append({
                      serviceId: servicesQuery.data?.[0]?.id ?? "",
                      qty: 1,
                    })
                  }
                >
                  Add Service Line
                </Button>
              </Box>

              <Button type="submit" variant="contained" disabled={createInvoiceMutation.isPending}>
                {createInvoiceMutation.isPending ? "Creating..." : "Create Invoice"}
              </Button>
            </Stack>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, xl: 6 }}>
          <Stack spacing={2.5}>
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Typography variant="h6" mb={2}>
                Receive Payment
              </Typography>

              {addPaymentMutation.isError && (
                <Alert severity="error" sx={{ mb: 2 }}>
                  {addPaymentMutation.error instanceof Error
                    ? addPaymentMutation.error.message
                    : "Unable to process payment."}
                </Alert>
              )}

              <Stack
                component="form"
                spacing={2}
                onSubmit={paymentForm.handleSubmit((values) => addPaymentMutation.mutate(values))}
              >
                <TextField
                  label="Open Invoice"
                  select
                  error={Boolean(paymentForm.formState.errors.invoiceId)}
                  helperText={paymentForm.formState.errors.invoiceId?.message}
                  {...paymentForm.register("invoiceId")}
                >
                  {openInvoices.map((invoice) => (
                    <MenuItem key={invoice.id} value={invoice.id}>
                      {invoice.id} | {patientLookup.get(invoice.patientId)} | Balance{" "}
                      {formatMoney(invoice.balance)}
                    </MenuItem>
                  ))}
                </TextField>

                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 6 }}>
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
                  <Grid size={{ xs: 12, sm: 6 }}>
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
                </Grid>

                <Button type="submit" variant="contained" color="secondary" disabled={addPaymentMutation.isPending}>
                  {addPaymentMutation.isPending ? "Processing..." : "Take Payment"}
                </Button>
              </Stack>
            </Paper>

            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Typography variant="h6" mb={2}>
                Refund
              </Typography>

              {addRefundMutation.isError && (
                <Alert severity="error" sx={{ mb: 2 }}>
                  {addRefundMutation.error instanceof Error
                    ? addRefundMutation.error.message
                    : "Unable to process refund."}
                </Alert>
              )}

              <Stack
                component="form"
                spacing={2}
                onSubmit={refundForm.handleSubmit((values) => addRefundMutation.mutate(values))}
              >
                <TextField
                  label="Payment"
                  select
                  error={Boolean(refundForm.formState.errors.paymentId)}
                  helperText={refundForm.formState.errors.paymentId?.message}
                  {...refundForm.register("paymentId")}
                >
                  {refundablePayments.map((payment) => (
                    <MenuItem key={payment.id} value={payment.id}>
                      {payment.id} | {paymentLookup.get(payment.invoiceId)} | Refundable{" "}
                      {formatMoney(payment.amount - payment.refundedAmount)}
                    </MenuItem>
                  ))}
                </TextField>

                <TextField
                  label="Refund Amount"
                  type="number"
                  error={Boolean(refundForm.formState.errors.amount)}
                  helperText={refundForm.formState.errors.amount?.message}
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">{currencySymbol}</InputAdornment>
                      ),
                    },
                  }}
                  {...refundForm.register("amount", { valueAsNumber: true })}
                />

                <Button type="submit" variant="outlined" color="warning" disabled={addRefundMutation.isPending}>
                  {addRefundMutation.isPending ? "Refunding..." : "Issue Refund"}
                </Button>
              </Stack>
            </Paper>
          </Stack>
        </Grid>

        <Grid size={{ xs: 12 }}>
          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" mb={2} gap={1}>
              <Typography variant="h6">Invoices</Typography>
              <Typography variant="body2" color="text.secondary">
                {invoicesQuery.data?.length ?? 0} invoices
              </Typography>
            </Stack>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Invoice</TableCell>
                  <TableCell>Patient</TableCell>
                  <TableCell>Total</TableCell>
                  <TableCell>Paid</TableCell>
                  <TableCell>Balance</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Created</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {invoicesQuery.data?.map((invoice) => (
                  <TableRow key={invoice.id} hover>
                    <TableCell>{invoice.id}</TableCell>
                    <TableCell>{patientLookup.get(invoice.patientId) ?? invoice.patientId}</TableCell>
                    <TableCell>{formatMoney(invoice.total)}</TableCell>
                    <TableCell>{formatMoney(invoice.paidAmount)}</TableCell>
                    <TableCell>{formatMoney(invoice.balance)}</TableCell>
                    <TableCell>
                      <Chip size="small" color={statusChipColor(invoice.status)} label={invoice.status} />
                    </TableCell>
                    <TableCell>{formatDateTime(invoice.createdAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, md: 7 }}>
          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Typography variant="h6" mb={2}>
              Daily Cashier Summary ({today})
            </Typography>
            {dailySummaryQuery.data && (
              <Stack spacing={1.25}>
                <Typography>Cash: {formatMoney(dailySummaryQuery.data.totalsByMethod.CASH)}</Typography>
                <Typography>Card: {formatMoney(dailySummaryQuery.data.totalsByMethod.CARD)}</Typography>
                <Typography>Payments: {dailySummaryQuery.data.paymentsCount}</Typography>
                <Typography>Refunds: {dailySummaryQuery.data.refundsCount}</Typography>
                <Typography fontWeight={700}>
                  Net Total: {formatMoney(dailySummaryQuery.data.netTotal)}
                </Typography>
              </Stack>
            )}
            <Button
              sx={{ mt: 2 }}
              variant="contained"
              onClick={() => closeDayMutation.mutate()}
              disabled={closeDayMutation.isPending}
            >
              {closeDayMutation.isPending ? "Closing..." : "Close Cashier Day"}
            </Button>
            {closeDayMutation.isError && (
              <Alert severity="error" sx={{ mt: 2 }}>
                {closeDayMutation.error instanceof Error
                  ? closeDayMutation.error.message
                  : "Could not close cashier day."}
              </Alert>
            )}
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, md: 5 }}>
          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Typography variant="h6" mb={2}>
              Cash Closures
            </Typography>
            <Stack spacing={1.25}>
              {cashClosuresQuery.data?.map((close) => (
                <Paper key={close.id} variant="outlined" sx={{ p: 1.5 }}>
                  <Typography fontWeight={600}>{close.businessDate}</Typography>
                  <Typography variant="body2">Net: {formatMoney(close.netTotal)}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    Closed at {formatDateTime(close.createdAt)}
                  </Typography>
                </Paper>
              ))}
              {!cashClosuresQuery.data?.length && (
                <Typography color="text.secondary">No day closures yet.</Typography>
              )}
            </Stack>
          </Paper>
        </Grid>
      </Grid>
    </>
  );
}

function refreshBillingQueries(queryClient: ReturnType<typeof useQueryClient>): void {
  queryClient.invalidateQueries({ queryKey: queryKeys.settings() });
  queryClient.invalidateQueries({ queryKey: queryKeys.pricingProfiles() });
  queryClient.invalidateQueries({ queryKey: queryKeys.invoices() });
  queryClient.invalidateQueries({ queryKey: queryKeys.payments() });
  queryClient.invalidateQueries({ queryKey: queryKeys.refunds() });
  queryClient.invalidateQueries({ queryKey: queryKeys.cashSummary(today) });
  queryClient.invalidateQueries({ queryKey: queryKeys.cashClosures() });
  queryClient.invalidateQueries({ queryKey: queryKeys.dashboard() });
  queryClient.invalidateQueries({ queryKey: queryKeys.auditEvents() });
}

