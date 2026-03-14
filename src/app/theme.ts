import { alpha, createTheme } from "@mui/material/styles";

export const appTheme = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: "#0f6c74",
      light: "#4e9aa0",
      dark: "#0a4d53",
    },
    secondary: {
      main: "#c36a1f",
      light: "#d78d55",
      dark: "#8d4a13",
    },
    success: {
      main: "#2f7d5c",
    },
    warning: {
      main: "#c56b12",
    },
    error: {
      main: "#b63d49",
    },
    info: {
      main: "#2a6f97",
    },
    background: {
      default: "#eef4f2",
      paper: "#ffffff",
    },
    text: {
      primary: "#17212b",
      secondary: "#55606d",
    },
  },
  shape: {
    borderRadius: 18,
  },
  typography: {
    fontFamily: '"IBM Plex Sans", "Segoe UI", sans-serif',
    h1: { fontFamily: '"Space Grotesk", "IBM Plex Sans", sans-serif', fontWeight: 700, lineHeight: 1.06 },
    h2: { fontFamily: '"Space Grotesk", "IBM Plex Sans", sans-serif', fontWeight: 700, lineHeight: 1.08 },
    h3: { fontFamily: '"Space Grotesk", "IBM Plex Sans", sans-serif', fontWeight: 700, lineHeight: 1.12 },
    h4: { fontFamily: '"Space Grotesk", "IBM Plex Sans", sans-serif', fontWeight: 700, lineHeight: 1.16 },
    h5: { fontFamily: '"Space Grotesk", "IBM Plex Sans", sans-serif', fontWeight: 700, lineHeight: 1.18 },
    h6: { fontFamily: '"Space Grotesk", "IBM Plex Sans", sans-serif', fontWeight: 700, lineHeight: 1.2 },
    button: { textTransform: "none", fontWeight: 600 },
    subtitle1: { fontWeight: 600 },
    subtitle2: { fontWeight: 600, letterSpacing: 0.2 },
  },
  components: {
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: "none",
          borderRadius: 22,
          borderColor: alpha("#0f6c74", 0.12),
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 24,
          border: `1px solid ${alpha("#0f6c74", 0.1)}`,
          boxShadow: "0 18px 40px rgba(23, 33, 43, 0.06)",
        },
      },
    },
    MuiButton: {
      defaultProps: {
        disableElevation: true,
      },
      styleOverrides: {
        root: {
          borderRadius: 999,
          paddingInline: 18,
          minHeight: 42,
        },
        contained: {
          boxShadow: "0 12px 24px rgba(15, 108, 116, 0.16)",
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: 999,
          fontWeight: 600,
        },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          boxShadow: "none",
        },
      },
    },
    MuiDivider: {
      styleOverrides: {
        root: {
          borderColor: alpha("#0f6c74", 0.12),
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        head: {
          color: "#42505c",
          fontWeight: 700,
          backgroundColor: alpha("#0f6c74", 0.04),
        },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: {
          "&:last-child td, &:last-child th": {
            borderBottom: 0,
          },
        },
      },
    },
    MuiTextField: {
      defaultProps: {
        fullWidth: true,
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 16,
          backgroundColor: alpha("#ffffff", 0.92),
        },
      },
    },
    MuiTabs: {
      styleOverrides: {
        indicator: {
          height: 4,
          borderRadius: 999,
        },
      },
    },
  },
});
