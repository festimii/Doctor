import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  CircularProgress,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from "@mui/material";
import { mockApi } from "../../api/mockApi";
import { queryKeys } from "../../api/queryKeys";
import { PageTitle } from "../../components/layout/PageTitle";

const formatDateTime = (value: string): string =>
  new Date(value).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

export function AuditPage() {
  const auditQuery = useQuery({
    queryKey: queryKeys.auditEvents(),
    queryFn: () => mockApi.audit.list(),
  });

  return (
    <>
      <PageTitle
        title="Audit Trail"
        subtitle="Immutable activity feed for sensitive business and clinical actions."
      />

      <Paper variant="outlined" sx={{ p: 2.5 }}>
        {auditQuery.isLoading ? (
          <Stack alignItems="center" py={8}>
            <CircularProgress />
          </Stack>
        ) : auditQuery.isError ? (
          <Alert severity="error">Failed to load audit events.</Alert>
        ) : (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Time</TableCell>
                <TableCell>Actor</TableCell>
                <TableCell>Role</TableCell>
                <TableCell>Action</TableCell>
                <TableCell>Entity</TableCell>
                <TableCell>Entity ID</TableCell>
                <TableCell>Details</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {auditQuery.data?.map((event) => (
                <TableRow key={event.id} hover>
                  <TableCell>{formatDateTime(event.createdAt)}</TableCell>
                  <TableCell>{event.actorUserId}</TableCell>
                  <TableCell>{event.actorRole}</TableCell>
                  <TableCell>{event.action}</TableCell>
                  <TableCell>{event.entity}</TableCell>
                  <TableCell>{event.entityId}</TableCell>
                  <TableCell>{event.details}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Paper>
    </>
  );
}

