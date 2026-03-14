import { Box, Paper, Typography } from "@mui/material";
import type { FeatureModuleKey } from "../../types/domain";

const moduleLabel: Record<FeatureModuleKey, string> = {
  reception: "Reception",
  clinical: "Clinical",
  cashier: "Cashier",
  audit: "Audit",
};

export function ModuleDisabledNotice({ moduleKey }: { moduleKey: FeatureModuleKey }) {
  return (
    <Box display="flex" alignItems="center" justifyContent="center" minHeight={360}>
      <Paper variant="outlined" sx={{ p: 4, maxWidth: 520 }}>
        <Typography variant="h6" gutterBottom>
          {moduleLabel[moduleKey]} module is disabled
        </Typography>
        <Typography color="text.secondary">
          An administrator can enable this module from System Settings.
        </Typography>
      </Paper>
    </Box>
  );
}
