"use client";

import React from "react";
import { Check, CloudOff, AlertTriangle, Loader2 } from "lucide-react";
import { useI18n } from "@/components/providers/I18nProvider";
import { Badge } from "./Badge";

export type SaveState = "saved" | "unsaved" | "saving" | "offline" | "error";

export function SaveStatusBadge({
  state,
  lastSavedAt,
}: {
  state: SaveState;
  lastSavedAt?: Date | null;
}) {
  const { dict, locale } = useI18n();

  if (state === "saving") {
    return (
      <Badge tone="accent">
        <Loader2 className="h-3 w-3 animate-spin" />
        {dict.common.saving}
      </Badge>
    );
  }
  if (state === "offline") {
    return (
      <Badge tone="warning">
        <CloudOff className="h-3 w-3" />
        {dict.common.offlineCached}
      </Badge>
    );
  }
  if (state === "error") {
    return (
      <Badge tone="danger">
        <AlertTriangle className="h-3 w-3" />
        {dict.common.saveError}
      </Badge>
    );
  }
  if (state === "unsaved") {
    return <Badge tone="warning">{dict.common.unsaved}</Badge>;
  }

  const timeLabel = lastSavedAt
    ? ` · ${lastSavedAt.toLocaleTimeString(locale === "vi" ? "vi-VN" : "en-US", {
        hour: "2-digit",
        minute: "2-digit",
      })}`
    : "";

  return (
    <Badge tone="saved">
      <Check className="h-3 w-3" />
      {dict.common.saved}
      {timeLabel}
    </Badge>
  );
}
