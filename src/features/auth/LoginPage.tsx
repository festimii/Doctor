import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { z } from "zod";
import { useAuth } from "../../auth/AuthContext";
import { useSystemSettings } from "../../settings/useSystemSettings";

const loginSchema = z.object({
  username: z.string().min(1, "Username is required."),
  password: z.string().min(1, "Password is required."),
});

type LoginValues = z.infer<typeof loginSchema>;

const demoUsers = [
  {
    label: "Admin",
    username: "admin",
    password: "admin123",
    description: "Settings, audit, and full access",
  },
  {
    label: "Reception",
    username: "reception",
    password: "reception123",
    description: "Patient registry and front desk",
  },
  {
    label: "Doctor",
    username: "doctor",
    password: "doctor123",
    description: "Clinical workbench",
  },
  {
    label: "Cashier",
    username: "cashier",
    password: "cashier123",
    description: "Billing, refunds, and day close",
  },
] as const;

export function LoginPage() {
  const { user, login } = useAuth();
  const settingsQuery = useSystemSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const [loginError, setLoginError] = useState<string | null>(null);
  const from = (location.state as { from?: string } | undefined)?.from ?? "/";

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      username: "reception",
      password: "reception123",
    },
  });

  if (user) {
    return <Navigate to="/" replace />;
  }

  const onSubmit = async (values: LoginValues): Promise<void> => {
    setLoginError(null);
    try {
      await login(values.username, values.password);
      navigate(from, { replace: true });
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "Login failed.");
    }
  };

  return (
    <Box className="login-shell">
      <Paper
        elevation={0}
        sx={{
          width: "100%",
          maxWidth: 500,
          border: "1px solid",
          borderColor: "divider",
          p: 4,
          background:
            "linear-gradient(165deg, rgba(255,255,255,0.96), rgba(0,95,115,0.04) 100%)",
        }}
      >
        <Stack spacing={2.5}>
          <Box>
            <Typography variant="overline" color="primary.main" fontWeight={700}>
              {settingsQuery.data.branding.applicationName}
            </Typography>
            <Typography variant="h4">Sign In</Typography>
            <Typography variant="body2" color="text.secondary">
              Use a demo role to access Reception, Clinical, Cashier, or Admin modules.
            </Typography>
          </Box>

          {loginError && <Alert severity="error">{loginError}</Alert>}

          <Stack spacing={2} component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
            <TextField
              label="Username"
              autoComplete="username"
              error={Boolean(errors.username)}
              helperText={errors.username?.message}
              {...register("username")}
            />
            <TextField
              label="Password"
              type="password"
              autoComplete="current-password"
              error={Boolean(errors.password)}
              helperText={errors.password?.message}
              {...register("password")}
            />
            <Button type="submit" variant="contained" size="large" disabled={isSubmitting}>
              {isSubmitting ? "Signing in..." : "Sign In"}
            </Button>
          </Stack>

          <Divider />

          <Box>
            <Typography variant="subtitle2" gutterBottom>
              Demo Roles
            </Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap mb={1.5}>
              {demoUsers.map((demoUser) => (
                <Chip
                  key={demoUser.username}
                  label={demoUser.label}
                  onClick={() =>
                    reset({
                      username: demoUser.username,
                      password: demoUser.password,
                    })
                  }
                  sx={{ cursor: "pointer" }}
                />
              ))}
            </Stack>
            <Stack spacing={1}>
              {demoUsers.map((demoUser) => (
                <Typography key={demoUser.username} variant="body2" color="text.secondary">
                  {demoUser.label}: `{demoUser.username}` / `{demoUser.password}` ({demoUser.description})
                </Typography>
              ))}
            </Stack>
          </Box>
        </Stack>
      </Paper>
    </Box>
  );
}

