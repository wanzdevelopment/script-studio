import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { ScreenplayWorkspaceDto } from "@shared/contracts/screenplay.contract";
import { desktopApi } from "@renderer/api/client";
import { AppShell } from "@renderer/components/layout/AppShell";
import { ScreenplayEditorWorkspace } from "@renderer/components/screenplay/ScreenplayEditorWorkspace";
import { Button } from "@renderer/components/ui/Button";
import { useI18n } from "@renderer/providers/I18nProvider";

export function ScreenplayEditorPage() {
  const { id, screenplayId } = useParams<{
    id: string;
    screenplayId: string;
  }>();
  const { dict } = useI18n();
  const [data, setData] = useState<ScreenplayWorkspaceDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!screenplayId) return;
    let cancelled = false;
    setLoading(true);
    desktopApi.screenplays
      .get(screenplayId)
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [screenplayId]);

  if (loading) {
    return (
      <AppShell pageTitle={dict.common.loading}>
        <div className="p-8 text-sm text-[var(--text-muted)]">
          {dict.common.loading}
        </div>
      </AppShell>
    );
  }

  if (!data) {
    return (
      <AppShell pageTitle={dict.errors.notFoundTitle}>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
          <p className="text-sm text-[var(--text-secondary)]">
            {error ?? dict.errors.notFoundDesc}
          </p>
          <Link to={id ? `/projects/${id}` : "/projects"} className="mt-4 inline-block">
            <Button size="sm">{dict.common.back}</Button>
          </Link>
        </div>
      </AppShell>
    );
  }

  return <ScreenplayEditorWorkspace initialData={data} />;
}
