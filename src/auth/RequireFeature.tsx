import { CircularProgress, Stack } from "@mui/material";
import type { ReactNode } from "react";
import type { FeatureModuleKey } from "../types/domain";
import { ModuleDisabledNotice } from "../features/common/ModuleDisabledNotice";
import { useSystemSettings } from "../settings/useSystemSettings";

interface RequireFeatureProps {
  feature: FeatureModuleKey;
  children: ReactNode;
}

export function RequireFeature({ feature, children }: RequireFeatureProps) {
  const settingsQuery = useSystemSettings();

  if (settingsQuery.isLoading) {
    return (
      <Stack alignItems="center" justifyContent="center" minHeight={300}>
        <CircularProgress />
      </Stack>
    );
  }

  if (!settingsQuery.data.features[feature]) {
    return <ModuleDisabledNotice moduleKey={feature} />;
  }

  return <>{children}</>;
}
