"use client";

import React, { useEffect, useState } from "react";
import { useI18n } from "@/components/providers/I18nProvider";

export interface GraphCharacterNode {
  id: string;
  name: string;
  role: string;
}

export interface GraphRelationshipEdge {
  id: string;
  sourceCharacterId: string;
  targetCharacterId: string;
  relationshipType: string;
  customLabel: string;
  isBidirectional: boolean;
}

const EDGE_COLORS: Record<string, string> = {
  family: "#1E3A5F",
  friendship: "#2E6F40",
  romance: "#BE185D",
  rivalry: "#D97706",
  enemy: "#991B1B",
  professional: "#52525B",
  custom: "#6D28D9",
};

export function CharacterRelationshipGraph({
  characters,
  relationships,
  onSelectCharacter,
}: {
  characters: GraphCharacterNode[];
  relationships: GraphRelationshipEdge[];
  onSelectCharacter: (characterId: string) => void;
}) {
  const { dict } = useI18n();
  const [positions, setPositions] = useState<
    Record<string, { x: number; y: number }>
  >({});
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const width = 680;
  const height = 380;
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) * 0.34;

  useEffect(() => {
    setPositions((prev) => {
      const next: Record<string, { x: number; y: number }> = {};
      const count = Math.max(1, characters.length);
      characters.forEach((ch, idx) => {
        if (prev[ch.id]) {
          next[ch.id] = prev[ch.id];
        } else {
          const angle = (2 * Math.PI * idx) / count - Math.PI / 2;
          next[ch.id] = {
            x: cx + Math.cos(angle) * radius,
            y: cy + Math.sin(angle) * radius,
          };
        }
      });
      return next;
    });
  }, [characters, cx, cy, radius]);

  function handlePointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!draggingId) return;
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const x = Math.max(55, Math.min(width - 55, ((e.clientX - rect.left) / rect.width) * width));
    const y = Math.max(30, Math.min(height - 30, ((e.clientY - rect.top) / rect.height) * height));
    setPositions((prev) => ({
      ...prev,
      [draggingId]: { x, y },
    }));
  }

  return (
    <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--text-primary)]">
          {dict.story.characters.relationshipGraphTitle}
        </span>
        <div className="flex flex-wrap gap-2 text-[10px] text-[var(--text-muted)]">
          {Object.entries(EDGE_COLORS).map(([type, color]) => (
            <span key={type} className="inline-flex items-center gap-1">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: color }}
              />
              {dict.story.characters.relTypes[
                type as keyof typeof dict.story.characters.relTypes
              ] || type}
            </span>
          ))}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto select-none rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
        onPointerMove={handlePointerMove}
        onPointerUp={() => setDraggingId(null)}
        onPointerLeave={() => setDraggingId(null)}
      >
        {/* Edges */}
        {relationships.map((rel) => {
          const p1 = positions[rel.sourceCharacterId];
          const p2 = positions[rel.targetCharacterId];
          if (!p1 || !p2) return null;
          const color = EDGE_COLORS[rel.relationshipType] || EDGE_COLORS.custom;
          const midX = (p1.x + p2.x) / 2;
          const midY = (p1.y + p2.y) / 2;
          const label =
            rel.customLabel ||
            dict.story.characters.relTypes[
              rel.relationshipType as keyof typeof dict.story.characters.relTypes
            ] ||
            rel.relationshipType;

          return (
            <g key={rel.id}>
              <line
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={color}
                strokeWidth={2}
                strokeDasharray={rel.isBidirectional ? undefined : "5 3"}
              />
              <rect
                x={midX - 36}
                y={midY - 9}
                width={72}
                height={18}
                rx={4}
                fill="var(--bg-surface)"
                stroke={color}
                strokeWidth={1}
              />
              <text
                x={midX}
                y={midY + 3}
                textAnchor="middle"
                fontSize={10}
                fill="var(--text-primary)"
              >
                {label.slice(0, 14)}
              </text>
            </g>
          );
        })}

        {/* Nodes */}
        {characters.map((ch) => {
          const pos = positions[ch.id];
          if (!pos) return null;
          return (
            <g
              key={ch.id}
              transform={`translate(${pos.x}, ${pos.y})`}
              onPointerDown={(e) => {
                e.stopPropagation();
                setDraggingId(ch.id);
              }}
              onDoubleClick={() => onSelectCharacter(ch.id)}
              style={{ cursor: "grab" }}
            >
              <rect
                x={-54}
                y={-20}
                width={108}
                height={40}
                rx={6}
                fill="var(--bg-canvas)"
                stroke="var(--border-strong)"
                strokeWidth={1.5}
              />
              <text
                x={0}
                y={-2}
                textAnchor="middle"
                fontSize={11}
                fontWeight={600}
                fill="var(--text-primary)"
              >
                {ch.name.slice(0, 15)}
              </text>
              <text
                x={0}
                y={12}
                textAnchor="middle"
                fontSize={9}
                fill="var(--text-muted)"
              >
                {ch.role.slice(0, 16)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
