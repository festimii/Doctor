import {
  AppBar,
  Avatar,
  Box,
  Button,
  Chip,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Paper,
  Stack,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import DashboardRoundedIcon from "@mui/icons-material/DashboardRounded";
import LocalHospitalRoundedIcon from "@mui/icons-material/LocalHospitalRounded";
import MenuRoundedIcon from "@mui/icons-material/MenuRounded";
import PeopleAltRoundedIcon from "@mui/icons-material/PeopleAltRounded";
import PointOfSaleRoundedIcon from "@mui/icons-material/PointOfSaleRounded";
import SecurityRoundedIcon from "@mui/icons-material/SecurityRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import SettingsSuggestRoundedIcon from "@mui/icons-material/SettingsSuggestRounded";
import type { ReactElement } from "react";
import { useMemo, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { roleLabels } from "../../auth/roleUtils";
import { useSystemSettings } from "../../settings/useSystemSettings";
import type { FeatureModuleKey, Role } from "../../types/domain";

interface NavItem {
  group: "Overview" | "Workflow" | "Admin";
  label: string;
  path: string;
  icon: ReactElement;
  roles: Role[];
  feature?: FeatureModuleKey;
}

const drawerWidth = 280;

const navItems: NavItem[] = [
  {
    group: "Overview",
    label: "Overview",
    path: "/",
    icon: <DashboardRoundedIcon fontSize="small" />,
    roles: ["ADMIN", "RECEPTION", "DOCTOR", "CASHIER"],
  },
  {
    group: "Workflow",
    label: "Patient Registry",
    path: "/reception/patients",
    icon: <PeopleAltRoundedIcon fontSize="small" />,
    roles: ["ADMIN", "RECEPTION"],
    feature: "reception",
  },
  {
    group: "Workflow",
    label: "Front Desk & Billing",
    path: "/ops/frontdesk-billing",
    icon: <PointOfSaleRoundedIcon fontSize="small" />,
    roles: ["ADMIN", "RECEPTION", "CASHIER"],
  },
  {
    group: "Workflow",
    label: "Cashier Desk",
    path: "/cashier/billing",
    icon: <PointOfSaleRoundedIcon fontSize="small" />,
    roles: ["ADMIN", "CASHIER"],
    feature: "cashier",
  },
  {
    group: "Workflow",
    label: "Clinical Workbench",
    path: "/doctor/clinical",
    icon: <LocalHospitalRoundedIcon fontSize="small" />,
    roles: ["ADMIN", "DOCTOR"],
    feature: "clinical",
  },
  {
    group: "Admin",
    label: "System Settings",
    path: "/admin/settings",
    icon: <SettingsSuggestRoundedIcon fontSize="small" />,
    roles: ["ADMIN"],
  },
  {
    group: "Admin",
    label: "Audit Trail",
    path: "/admin/audit",
    icon: <SecurityRoundedIcon fontSize="small" />,
    roles: ["ADMIN"],
    feature: "audit",
  },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const settingsQuery = useSystemSettings();
  const location = useLocation();
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up("lg"));
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  const allowedNavItems = useMemo(
    () =>
      navItems.filter((item) => {
        if (!user || !item.roles.includes(user.role)) {
          return false;
        }
        if (!item.feature) {
          return true;
        }
        return settingsQuery.data.features[item.feature];
      }),
    [user, settingsQuery.data.features],
  );
  const groupedNavItems = useMemo(
    () =>
      ["Overview", "Workflow", "Admin"].map((group) => ({
        group,
        items: allowedNavItems.filter((item) => item.group === group),
      })),
    [allowedNavItems],
  );
  const activeNavItem = useMemo(
    () =>
      allowedNavItems.find(
        (item) =>
          location.pathname === item.path ||
          (item.path !== "/" && location.pathname.startsWith(`${item.path}/`)),
      ) ?? allowedNavItems[0],
    [allowedNavItems, location.pathname],
  );
  const activeModules = useMemo(
    () =>
      [
        settingsQuery.data.features.reception ? "Reception" : null,
        settingsQuery.data.features.clinical ? "Clinical" : null,
        settingsQuery.data.features.cashier ? "Cashier" : null,
        settingsQuery.data.features.audit ? "Audit" : null,
      ].filter(Boolean) as string[],
    [settingsQuery.data.features],
  );
  const todayLabel = useMemo(
    () =>
      new Intl.DateTimeFormat(settingsQuery.data.localization.locale, {
        weekday: "short",
        month: "short",
        day: "numeric",
      }).format(new Date()),
    [settingsQuery.data.localization.locale],
  );
  const userInitials = useMemo(() => {
    const parts = user?.fullName.split(" ") ?? [];
    return parts
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("");
  }, [user?.fullName]);

  const handleDrawerToggle = (): void => {
    setIsMobileDrawerOpen((prev) => !prev);
  };

  const drawerContent = (
    <Box
      sx={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background:
          "linear-gradient(180deg, rgba(247,252,251,0.98) 0%, rgba(255,255,255,0.94) 42%, rgba(15,108,116,0.06) 100%)",
      }}
    >
      <Box px={2.5} py={2.5}>
        <Paper
          variant="outlined"
          sx={{
            p: 2,
            background:
              "linear-gradient(135deg, rgba(255,255,255,0.96) 0%, rgba(15,108,116,0.07) 68%, rgba(195,106,31,0.08) 100%)",
          }}
        >
          <Stack spacing={1.25}>
            <Typography variant="overline" color="primary.main" fontWeight={700}>
              {settingsQuery.data.branding.applicationName}
            </Typography>
            <Typography variant="h6" sx={{ lineHeight: 1.2 }}>
              {settingsQuery.data.branding.applicationTagline}
            </Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Chip size="small" label={todayLabel} />
              <Chip size="small" color="primary" label={activeNavItem?.label ?? "Workspace"} />
            </Stack>
          </Stack>
        </Paper>
      </Box>

      <Divider />

      <Box sx={{ px: 1.25, py: 1.5, flexGrow: 1, overflowY: "auto" }} className="surface-scroll">
        {groupedNavItems.map((section) =>
          section.items.length > 0 ? (
            <Box key={section.group} mb={1.5}>
              <Typography
                variant="overline"
                color="text.secondary"
                sx={{ px: 1.5, letterSpacing: 1.1 }}
              >
                {section.group}
              </Typography>
              <List sx={{ pt: 0.75 }}>
                {section.items.map((item) => {
                  const isActive =
                    location.pathname === item.path ||
                    (item.path !== "/" && location.pathname.startsWith(`${item.path}/`));

                  return (
                    <ListItemButton
                      key={item.path}
                      component={Link}
                      to={item.path}
                      selected={isActive}
                      onClick={() => setIsMobileDrawerOpen(false)}
                      sx={{
                        mb: 0.75,
                        borderRadius: 3,
                        mx: 0.5,
                        px: 1.5,
                        py: 1.1,
                      }}
                    >
                      <ListItemIcon sx={{ minWidth: 38 }}>{item.icon}</ListItemIcon>
                      <ListItemText primary={item.label} />
                    </ListItemButton>
                  );
                })}
              </List>
            </Box>
          ) : null,
        )}
      </Box>

      <Box p={2}>
        <Paper variant="outlined" sx={{ p: 1.5 }}>
          <Stack direction="row" spacing={1.25} alignItems="center">
            <Avatar sx={{ bgcolor: "primary.main", width: 44, height: 44 }}>{userInitials}</Avatar>
            <Box>
              <Typography variant="caption" color="text.secondary">
                Logged in as
              </Typography>
              <Typography fontWeight={600}>{user?.fullName}</Typography>
            </Box>
          </Stack>
          {user && (
            <Stack direction="row" spacing={1} mt={1.5} flexWrap="wrap" useFlexGap>
              <Chip size="small" label={roleLabels[user.role]} sx={{ bgcolor: "primary.light", color: "white" }} />
              {activeModules.slice(0, 2).map((module) => (
                <Chip key={module} size="small" variant="outlined" label={module} />
              ))}
            </Stack>
          )}
        </Paper>
      </Box>
    </Box>
  );

  return (
    <Box display="flex" minHeight="100vh">
      <AppBar
        position="fixed"
        color="inherit"
        elevation={0}
        sx={{
          borderBottom: "1px solid",
          borderColor: "divider",
          backdropFilter: "blur(10px)",
          bgcolor: "rgba(255,255,255,0.82)",
          zIndex: (muiTheme) => muiTheme.zIndex.drawer + 1,
        }}
      >
        <Toolbar>
          {!isDesktop && (
            <IconButton edge="start" onClick={handleDrawerToggle} sx={{ mr: 1 }}>
              <MenuRoundedIcon />
            </IconButton>
          )}

          <Box sx={{ flexGrow: 1 }}>
            <Typography variant="subtitle2" color="text.secondary">
              {settingsQuery.data.branding.applicationName}
            </Typography>
            <Typography variant="h6">{activeNavItem?.label ?? "Workspace"}</Typography>
          </Box>

          <Chip label={todayLabel} variant="outlined" sx={{ mr: 1.5, display: { xs: "none", md: "inline-flex" } }} />

          <Button
            variant="outlined"
            startIcon={<LogoutRoundedIcon />}
            onClick={logout}
            color="primary"
          >
            Sign Out
          </Button>
        </Toolbar>
      </AppBar>

      <Box
        component="nav"
        sx={{
          width: { lg: drawerWidth },
          flexShrink: { lg: 0 },
        }}
      >
        <Drawer
          variant={isDesktop ? "permanent" : "temporary"}
          open={isDesktop ? true : isMobileDrawerOpen}
          onClose={handleDrawerToggle}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: "block" },
            "& .MuiDrawer-paper": {
              width: drawerWidth,
              borderRight: "1px solid",
              borderColor: "divider",
            },
          }}
        >
          {drawerContent}
        </Drawer>
      </Box>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          px: { xs: 2, md: 3 },
          py: { xs: 2, md: 3 },
        }}
        className="app-grid-bg"
      >
        <Toolbar />
        <Box className="page-enter" sx={{ maxWidth: 1460, mx: "auto" }}>
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}

