import { describe, expect, it } from "vitest";
import {
  MarginsSchema,
  VietnameseFormatConfigSchema,
} from "@shared/domain/enums";
import {
  compareScreenplaySnapshots,
  paginateScreenplay,
  parsePastedTextToElements,
  parseSceneHeading,
  wrapTextToLines,
  type ClientScriptElement,
  type ScreenplaySettingsResolved,
} from "@shared/domain/screenplay";

function makeSettings(
  overrides: Partial<ScreenplaySettingsResolved> = {}
): ScreenplaySettingsResolved {
  return {
    formatStandard: "international",
    paperSize: "us_letter",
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

describe("Phase 6 Unit: Screenplay Pagination Engine, Dual Dialogue & Parser", () => {
  it("computes deterministic US Letter vs A4 page capacity under Courier 12pt", () => {
    const elements: ClientScriptElement[] = Array.from({ length: 65 }, (_, i) => ({
      id: `el-${i}`,
      type: "action",
      content: `Dòng hành động tiếng Việt có dấu đầy đủ số ${i + 1}.`,
      sortOrder: i,
      sceneId: "scene-1",
    }));

    const letterResult = paginateScreenplay(elements, makeSettings({ paperSize: "us_letter" }));
    const a4Result = paginateScreenplay(elements, makeSettings({ paperSize: "a4" }));

    expect(letterResult.linesPerPage).toBe(45);
    expect(a4Result.linesPerPage).toBeGreaterThan(letterResult.linesPerPage);
    expect(letterResult.pageCount).toBeGreaterThan(1);
    expect(letterResult.wordCount).toBeGreaterThan(500);
  });

  it("wraps Vietnamese diacritics cleanly without dropping characters", () => {
    const sample =
      "Nguyễn Văn A bước vội qua hành lang tối om, tay cầm chiếc đèn pin nhấp nháy liên hồi.";
    const lines = wrapTextToLines(sample, 30);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.every((l) => l.length <= 30)).toBe(true);
    expect(lines.join(" ").replace(/\s+/g, " ")).toBe(sample);
  });

  it("protects scene_heading and character cues against bottom-of-page orphans", () => {
    const filler: ClientScriptElement[] = Array.from({ length: 22 }, (_, i) => ({
      id: `fill-${i}`,
      type: "action",
      content: `Action beat ${i + 1}`,
      sortOrder: i,
      sceneId: "sc-1",
    }));

    const trailer: ClientScriptElement[] = [
      ...filler,
      {
        id: "char-1",
        type: "character",
        content: "MINH",
        sortOrder: 22,
        sceneId: "sc-1",
      },
      {
        id: "paren-1",
        type: "parenthetical",
        content: "(whispering)",
        sortOrder: 23,
        sceneId: "sc-1",
      },
      {
        id: "dlg-1",
        type: "dialogue",
        content: "We leave at midnight.",
        sortOrder: 24,
        sceneId: "sc-1",
      },
    ];

    const result = paginateScreenplay(trailer, makeSettings());
    expect(result.pageCount).toBe(2);
    const page2Ids = result.pages[1].blocks.map((b) =>
      b.kind === "single" ? b.element.id : b.groupId
    );
    expect(page2Ids).toEqual(["char-1", "paren-1", "dlg-1"]);
  });

  it("splits long dialogue across pages with (MORE) and CHARACTER (CONT'D)", () => {
    const filler: ClientScriptElement[] = Array.from({ length: 18 }, (_, i) => ({
      id: `fill-${i}`,
      type: "action",
      content: `Filler line ${i + 1}`,
      sortOrder: i,
      sceneId: "sc-1",
    }));

    const longSpeech = Array.from(
      { length: 18 },
      (_, i) => `Câu thoại dài thứ ${i + 1} để kiểm tra ngắt trang kịch bản.`
    ).join(" ");

    const elements: ClientScriptElement[] = [
      ...filler,
      {
        id: "char-long",
        type: "character",
        content: "LAN (CONT'D)",
        sortOrder: 18,
        sceneId: "sc-1",
      },
      {
        id: "dlg-long",
        type: "dialogue",
        content: longSpeech,
        sortOrder: 19,
        sceneId: "sc-1",
      },
    ];

    const res = paginateScreenplay(elements, makeSettings());
    expect(res.pageCount).toBe(2);

    const p1Last = res.pages[0].blocks[res.pages[0].blocks.length - 1];
    expect(p1Last.kind).toBe("single");
    if (p1Last.kind === "single") {
      expect(p1Last.isSplitStart).toBe(true);
      expect(p1Last.moreMarker).toBe("(MORE)");
    }

    const p2First = res.pages[1].blocks[0];
    expect(p2First.kind).toBe("single");
    if (p2First.kind === "single") {
      expect(p2First.isSplitContinuation).toBe(true);
      expect(p2First.continuedCharacterCue).toBe("LAN (CONT'D)");
    }
  });

  it("groups dual dialogue into a side-by-side block with max column line height", () => {
    const elements: ClientScriptElement[] = [
      {
        id: "sh-1",
        type: "scene_heading",
        content: "NỘI. PHÒNG HỌP - NGÀY",
        sortOrder: 0,
        sceneId: "sc-1",
      },
      {
        id: "c-left",
        type: "character",
        content: "MINH",
        sortOrder: 1,
        sceneId: "sc-1",
        dualDialogueGroupId: "dg-1",
        dualDialogueSide: "left",
      },
      {
        id: "d-left",
        type: "dialogue",
        content: "Tôi đồng ý với phương án này!",
        sortOrder: 2,
        sceneId: "sc-1",
        dualDialogueGroupId: "dg-1",
        dualDialogueSide: "left",
      },
      {
        id: "c-right",
        type: "character",
        content: "HÙNG",
        sortOrder: 3,
        sceneId: "sc-1",
        dualDialogueGroupId: "dg-1",
        dualDialogueSide: "right",
      },
      {
        id: "d-right",
        type: "dialogue",
        content:
          "Còn tôi thì thấy rủi ro rất lớn và cần thêm thời gian để đánh giá toàn bộ kế hoạch chi tiết trước khi ký duyệt.",
        sortOrder: 4,
        sceneId: "sc-1",
        dualDialogueGroupId: "dg-1",
        dualDialogueSide: "right",
      },
    ];

    const res = paginateScreenplay(elements, makeSettings());
    expect(res.pages[0].blocks).toHaveLength(2);
    const dualBlock = res.pages[0].blocks[1];
    expect(dualBlock.kind).toBe("dual_dialogue");
    if (dualBlock.kind === "dual_dialogue") {
      expect(dualBlock.left).toHaveLength(2);
      expect(dualBlock.right).toHaveLength(2);
      const leftLines = dualBlock.left.reduce((acc, x) => acc + x.linesCount, 0);
      const rightLines = dualBlock.right.reduce((acc, x) => acc + x.linesCount, 0);
      expect(dualBlock.linesCount).toBe(Math.max(leftLines, rightLines, 2));
    }
  });

  it("parses Fountain dual dialogue (^) and bilingual scene headings", () => {
    expect(parseSceneHeading("NỘI./NGOẠI. SÂN GA HÀ NỘI - ĐÊM")).toEqual({
      intExt: "NỘI./NGOẠI.",
      location: "SÂN GA HÀ NỘI",
      timeOfDay: "ĐÊM",
    });

    const parsed = parsePastedTextToElements(`
INT. CAFE - DAY

MINH
Xin chào!

LAN ^
(cười)
Chào anh!
`);
    expect(parsed[0].type).toBe("scene_heading");
    expect(parsed[1]).toMatchObject({
      type: "character",
      content: "MINH",
      dualDialogueSide: "left",
    });
    expect(parsed[2]).toMatchObject({
      type: "dialogue",
      content: "Xin chào!",
      dualDialogueSide: "left",
    });
    expect(parsed[3]).toMatchObject({
      type: "character",
      content: "LAN",
      dualDialogueSide: "right",
    });
    expect(parsed[4].type).toBe("parenthetical");
    expect(parsed[5].dualDialogueGroup).toBe(parsed[1].dualDialogueGroup);
  });

  it("compares screenplay snapshots at scene and word level", () => {
    const diff = compareScreenplaySnapshots(
      [
        { id: "1", type: "scene_heading", content: "INT. ROOM - DAY", sceneId: "s1" },
        { id: "2", type: "action", content: "Minh enters quietly.", sceneId: "s1" },
      ],
      [
        { id: "1", type: "scene_heading", content: "INT. ROOM - DAY", sceneId: "s1" },
        { id: "2", type: "action", content: "Minh enters loudly.", sceneId: "s1" },
      ]
    );
    expect(diff.summary.modifiedElements).toBe(1);
    const modifiedRow = diff.elementDiffs.find((r) => r.kind === "modified");
    expect(modifiedRow?.wordDiff?.some((t) => t.kind === "added" && t.text === "loudly.")).toBe(true);
  });
});
