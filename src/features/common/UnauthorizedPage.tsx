import { Box, Button, Paper, Typography } from "@mui/material";
import { Link } from "react-router-dom";

export function UnauthorizedPage() {
  return (
    <Box display="flex" alignItems="center" justifyContent="center" minHeight={420}>
      <Paper variant="outlined" sx={{ p: 4, maxWidth: 440 }}>
        <Typography variant="h5" gutterBottom>
          Access Restricted
        </Typography>
        <Typography variant="body2" color="text.secondary" mb={2.5}>
          Your current role does not have permission to access this module.
        </Typography>
        <Button component={Link} to="/" variant="contained">
          Back to Dashboard
        </Button>
      </Paper>
    </Box>
  );
}

