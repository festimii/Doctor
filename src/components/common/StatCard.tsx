import { alpha } from "@mui/material/styles";
import { Box, Card, CardContent, Stack, Typography } from "@mui/material";
import type { ReactNode } from "react";

interface StatCardProps {
  title: string;
  value: string | number;
  icon: ReactNode;
  helper?: string;
}

export function StatCard({ title, value, icon, helper }: StatCardProps) {
  return (
    <Card
      sx={{
        height: "100%",
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(15,108,116,0.05) 100%)",
      }}
    >
      <CardContent>
        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
          <Typography variant="subtitle2" color="text.secondary">
            {title}
          </Typography>
          <Box
            sx={{
              display: "grid",
              placeItems: "center",
              width: 44,
              height: 44,
              borderRadius: "50%",
              bgcolor: alpha("#0f6c74", 0.08),
            }}
          >
            {icon}
          </Box>
        </Stack>

        <Typography variant="h4" mb={0.75}>
          {value}
        </Typography>

        {helper && (
          <Typography variant="body2" color="text.secondary">
            {helper}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}

