import { Link } from "react-router-dom";
import { ArrowLeft, Layers } from "lucide-react";
import { AppShell } from "@renderer/components/layout/AppShell";
import { Badge } from "@renderer/components/ui/Badge";
import { Button } from "@renderer/components/ui/Button";
import { EmptyState } from "@renderer/components/ui/EmptyState";
import { useI18n } from "@renderer/providers/I18nProvider";

export function ModulePlaceholderPage({
  titleVi,
  titleEn,
  phaseLabel,
  descriptionVi,
  descriptionEn,
}: {
  titleVi: string;
  titleEn: string;
  phaseLabel: string;
  descriptionVi: string;
  descriptionEn: string;
}) {
  const { locale } = useI18n();
  const isVi = locale === "vi";
  const title = isVi ? titleVi : titleEn;
  const description = isVi ? descriptionVi : descriptionEn;

  return (
    <AppShell pageTitle={title} pageSubtitle={phaseLabel}>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Badge tone="accent">{phaseLabel}</Badge>
          <Link to="/dashboard">
            <Button size="sm" variant="secondary">
              <ArrowLeft className="h-3.5 w-3.5" />
              {isVi ? "Về Dashboard" : "Back to Dashboard"}
            </Button>
          </Link>
        </div>

        <EmptyState
          icon={<Layers className="h-6 w-6" />}
          title={title}
          description={description}
        />
      </div>
    </AppShell>
  );
}
