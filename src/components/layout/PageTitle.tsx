import { Box, Paper, Stack, Typography } from "@mui/material";
import type { ReactNode } from "react";

interface PageTitleProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

export function PageTitle({ title, subtitle, actions }: PageTitleProps) {
  return (
    <Paper
      variant="outlined"
      sx={{
        mb: 3,
        px: { xs: 2.25, md: 3 },
        py: { xs: 2.25, md: 2.75 },
        background:
          "linear-gradient(135deg, rgba(255,255,255,0.96) 0%, rgba(15,108,116,0.06) 52%, rgba(195,106,31,0.08) 100%)",
      }}
    >
      <Stack
        direction={{ xs: "column", lg: "row" }}
        justifyContent="space-between"
        gap={2}
        alignItems={{ xs: "flex-start", lg: "center" }}
      >
        <Box maxWidth={760}>
          <Typography
            variant="overline"
            color="primary.main"
            fontWeight={700}
            sx={{ letterSpacing: 1.2 }}
          >
            Patient Workflow
          </Typography>
          <Typography variant="h4" gutterBottom={Boolean(subtitle)}>
            {title}
          </Typography>
          {subtitle && (
            <Typography variant="body1" color="text.secondary">
              {subtitle}
            </Typography>
          )}
        </Box>
        {actions && <Box width={{ xs: "100%", lg: "auto" }}>{actions}</Box>}
      </Stack>
    </Paper>
  );
}

