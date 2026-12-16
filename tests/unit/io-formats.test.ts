import { describe, expect, it, vi } from "vitest";
import {
  MarginsSchema,
  VietnameseFormatConfigSchema,
} from "@shared/domain/enums";
import type {
  ClientScriptElement,
  ScreenplaySettingsResolved,
} from "@shared/domain/screenplay";
import { exportScreenplayToDocx, parseDocxToElements } from "@main/io/docx";
import { exportScreenplayToFdx, parseFdxToElements } from "@main/io/fdx";
import {
  exportScreenplayToFountain,
  parseFountainToElements,
} from "@main/io/fountain";
import { exportScreenplayToPdf } from "@main/io/pdf";

vi.mock("electron", () => ({
  app: {
    isPackaged: false,
    getPath: () => "/tmp/script-studio-unit-io",
    getAppPath: () => process.cwd(),
  },
}));

function makeSettings(
  overrides: Partial<ScreenplaySettingsResolved> = {}
): ScreenplaySettingsResolved {
  return {
    formatStandard: "vietnamese_custom",
    paperSize: "a4",
    fontFamily: "courier_prime",
    fontSizePt: 12,
    lineHeight: 1.0,
    margins: MarginsSchema.parse({}),
    sceneNumberingRule: "auto_numeric",
    headingStyleRule: "uppercase",
    minutesPerPageEstimate: 1.0,
    vietnameseConfig: VietnameseFormatConfigSchema.parse({}),
    ...overrides,
  };
}

const SAMPLE_ELEMENTS: ClientScriptElement[] = [
  {
    id: "el-1",
    type: "scene_heading",
    content: "NỘI. QUÁN CÀ PHÊ - ĐÊM",
    sortOrder: 0,
    sceneId: "sc-1",
    revisionMarked: true,
    revisionColor: "blue",
  },
  {
    id: "el-2",
    type: "action",
    content: "Mưa rơi ngoài cửa kính. Minh đặt chiếc hộp gỗ xuống bàn.",
    sortOrder: 1,
    sceneId: "sc-1",
  },
  {
    id: "el-3",
    type: "character",
    content: "MINH",
    sortOrder: 2,
    sceneId: "sc-1",
    dualDialogueGroupId: "dg-1",
    dualDialogueSide: "left",
  },
  {
    id: "el-4",
    type: "dialogue",
    content: "Em mở ra xem đi.",
    sortOrder: 3,
    sceneId: "sc-1",
    dualDialogueGroupId: "dg-1",
    dualDialogueSide: "left",
  },
  {
    id: "el-5",
    type: "character",
    content: "LAN",
    sortOrder: 4,
    sceneId: "sc-1",
    dualDialogueGroupId: "dg-1",
    dualDialogueSide: "right",
  },
  {
    id: "el-6",
    type: "dialogue",
    content: "Đây không phải đồ của em!",
    sortOrder: 5,
    sceneId: "sc-1",
    dualDialogueGroupId: "dg-1",
    dualDialogueSide: "right",
  },
  {
    id: "el-7",
    type: "director_note",
    content: "Cận cảnh ánh mắt ngỡ ngàng của Lan",
    sortOrder: 6,
    sceneId: "sc-1",
  },
];

describe("Phase 8 Unit: Offline Fountain, FDX, DOCX & Vietnamese Unicode PDF Formats", () => {
  it("round-trips Fountain format preserving Vietnamese sluglines, director notes & Dual Dialogue (^)", () => {
    const fountain = exportScreenplayToFountain({
      title: "Đêm Mưa Sài Gòn",
      author: "Nguyễn An",
      elements: SAMPLE_ELEMENTS,
    });

    expect(fountain).toContain(".NỘI. QUÁN CÀ PHÊ - ĐÊM");
    expect(fountain).toContain("LAN ^");
    expect(fountain).toContain("[[Cận cảnh ánh mắt ngỡ ngàng của Lan]]");

    const parsed = parseFountainToElements(fountain);
    expect(parsed[0]).toMatchObject({
      type: "scene_heading",
      content: "NỘI. QUÁN CÀ PHÊ - ĐÊM",
    });
    expect(parsed.some((p) => p.dualDialogueSide === "left")).toBe(true);
    expect(parsed.some((p) => p.dualDialogueSide === "right")).toBe(true);
    expect(parsed[parsed.length - 1]).toMatchObject({
      type: "director_note",
      content: "Cận cảnh ánh mắt ngỡ ngàng của Lan",
    });
  });

  it("round-trips Final Draft FDX preserving DualDialogue & Vietnamese UTF-8 text", () => {
    const fdx = exportScreenplayToFdx({
      title: "Đêm Mưa Sài Gòn",
      elements: SAMPLE_ELEMENTS,
    });

    expect(fdx).toContain("<DualDialogue>");
    expect(fdx).toContain('Label="director_note"');

    const parsed = parseFdxToElements(fdx);
    expect(parsed[0].type).toBe("scene_heading");
    expect(parsed.filter((p) => p.dualDialogueSide === "left").length).toBe(2);
    expect(parsed.filter((p) => p.dualDialogueSide === "right").length).toBe(2);
    expect(parsed[parsed.length - 1]).toMatchObject({
      type: "director_note",
      content: "Cận cảnh ánh mắt ngỡ ngàng của Lan",
    });
  });

  it("exports authentic Vietnamese Unicode PDF with Dual Dialogue & bundled fonts offline", async () => {
    const res = await exportScreenplayToPdf({
      title: "Đêm Mưa Sài Gòn — Tiếng Việt có dấu đầy đủ",
      author: "Biên Kịch Việt",
      elements: SAMPLE_ELEMENTS,
      settings: makeSettings(),
      sceneNumberBySceneId: { "sc-1": "1" },
      includeTitlePage: true,
    });

    expect(res.pageCount).toBeGreaterThanOrEqual(1);
    expect(res.buffer.byteLength).toBeGreaterThan(2000);
    expect(res.buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
  });

  it("exports & extracts DOCX with Dual Dialogue and Vietnamese text", async () => {
    const docxBuffer = await exportScreenplayToDocx({
      title: "Đêm Mưa Sài Gòn",
      author: "Nguyễn An",
      elements: SAMPLE_ELEMENTS,
      settings: makeSettings(),
    });

    expect(docxBuffer.byteLength).toBeGreaterThan(2000);
    expect(docxBuffer.subarray(0, 2).toString("ascii")).toBe("PK");

    const extracted = await parseDocxToElements(docxBuffer);
    expect(extracted.length).toBeGreaterThan(0);
    const combined = extracted.map((e) => e.content).join("\n");
    expect(combined).toContain("NỘI. QUÁN CÀ PHÊ - ĐÊM");
  });
});
