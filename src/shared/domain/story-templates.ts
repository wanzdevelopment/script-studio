import { z } from "zod";
import type { StructureType } from "@shared/domain/enums";

export const RELATIONSHIP_TYPES = [
  "family",
  "friendship",
  "romance",
  "rivalry",
  "enemy",
  "professional",
  "custom",
] as const;
export type RelationshipType = (typeof RELATIONSHIP_TYPES)[number];

export const CHARACTER_ROLES = [
  "protagonist",
  "antagonist",
  "deuteragonist",
  "supporting",
  "mentor",
  "comic_relief",
  "minor",
  "other",
] as const;
export type CharacterRole = (typeof CHARACTER_ROLES)[number];

export const CONTINUITY_CATEGORIES = [
  "prop",
  "costume",
  "makeup",
  "location",
  "timeline",
  "character_state",
  "dialogue",
  "plot_thread",
  "other",
] as const;
export type ContinuityCategory = (typeof CONTINUITY_CATEGORIES)[number];

export const CONTINUITY_STATUSES = [
  "open",
  "in_review",
  "resolved",
] as const;
export type ContinuityStatus = (typeof CONTINUITY_STATUSES)[number];

export const CONTINUITY_SEVERITIES = [
  "low",
  "medium",
  "high",
  "critical",
] as const;
export type ContinuitySeverity = (typeof CONTINUITY_SEVERITIES)[number];

export const STORY_ELEMENT_CATEGORIES = [
  "worldbuilding",
  "theme",
  "rule",
  "location",
  "faction",
  "artifact",
  "custom",
] as const;
export type StoryElementCategory = (typeof STORY_ELEMENT_CATEGORIES)[number];

export const STORY_ARC_TYPES = [
  "main",
  "subplot",
  "character",
  "season",
  "theme",
  "custom",
] as const;
export type StoryArcType = (typeof STORY_ARC_TYPES)[number];

export const STORY_ARC_STATUSES = ["planned", "active", "resolved"] as const;
export type StoryArcStatus = (typeof STORY_ARC_STATUSES)[number];

export const SYNOPSIS_SLOTS = [
  "logline",
  "one_sentence_premise",
  "short_synopsis",
  "long_synopsis",
  "full_synopsis",
] as const;
export type SynopsisSlot = (typeof SYNOPSIS_SLOTS)[number];

export const CharacterPhysicalProfileSchema = z.object({
  appearance: z.string().max(4000).default(""),
  height: z.string().max(120).default(""),
  bodyType: z.string().max(120).default(""),
  hair: z.string().max(120).default(""),
  eyes: z.string().max(120).default(""),
  distinctiveFeatures: z.string().max(1000).default(""),
  clothingStyle: z.string().max(1000).default(""),
});
export type CharacterPhysicalProfile = z.infer<
  typeof CharacterPhysicalProfileSchema
>;

export const CharacterPsychologicalProfileSchema = z.object({
  personality: z.string().max(4000).default(""),
  strengths: z.string().max(2000).default(""),
  weaknesses: z.string().max(2000).default(""),
  fears: z.string().max(2000).default(""),
  desires: z.string().max(2000).default(""),
  needs: z.string().max(2000).default(""),
  beliefs: z.string().max(2000).default(""),
  values: z.string().max(2000).default(""),
  internalConflict: z.string().max(3000).default(""),
  externalConflict: z.string().max(3000).default(""),
});
export type CharacterPsychologicalProfile = z.infer<
  typeof CharacterPsychologicalProfileSchema
>;

export const CharacterDevelopmentProfileSchema = z.object({
  background: z.string().max(4000).default(""),
  backstory: z.string().max(8000).default(""),
  motivation: z.string().max(3000).default(""),
  characterArc: z.string().max(4000).default(""),
  relationshipsSummary: z.string().max(3000).default(""),
  majorDecisions: z.string().max(4000).default(""),
  turningPoints: z.string().max(4000).default(""),
  finalState: z.string().max(3000).default(""),
});
export type CharacterDevelopmentProfile = z.infer<
  typeof CharacterDevelopmentProfileSchema
>;

export const StoryStructureSectionSchema = z.object({
  key: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  description: z.string().max(4000).default(""),
  purpose: z.string().max(2000).default(""),
  characterIds: z.array(z.string()).default([]),
  eventIds: z.array(z.string()).default([]),
  sceneIds: z.array(z.string()).default([]),
});
export type StoryStructureSection = z.infer<typeof StoryStructureSectionSchema>;

export const StoryBibleCustomSectionSchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  content: z.string().max(20000).default(""),
});
export type StoryBibleCustomSection = z.infer<
  typeof StoryBibleCustomSectionSchema
>;

interface TemplateSeed {
  key: string;
  en: string;
  vi: string;
  purposeEn: string;
  purposeVi: string;
}

const PRESET_MAP: Record<string, TemplateSeed[]> = {
  three_act: [
    {
      key: "act_1",
      en: "Act I — Setup",
      vi: "Hồi I — Thiết lập",
      purposeEn:
        "Introduce world, protagonist, inciting incident, and Act I turning point.",
      purposeVi:
        "Giới thiệu thế giới, nhân vật chính, biến cố khơi mào và bước ngoặt hồi I.",
    },
    {
      key: "act_2a",
      en: "Act II-A — Confrontation (Rising Action)",
      vi: "Hồi II-A — Đối đầu (Triển khai)",
      purposeEn: "Explore new world, B-story, obstacles leading to the Midpoint.",
      purposeVi: "Thử thách ban đầu, tuyến phụ và leo thang tới Điểm giữa.",
    },
    {
      key: "act_2b",
      en: "Act II-B — Complication & Low Point",
      vi: "Hồi II-B — Khủng hoảng & Điểm rơi",
      purposeEn: "Stakes escalate until All Is Lost and Dark Night of the Soul.",
      purposeVi: "Xung đột đỉnh điểm dẫn đến mất mát lớn nhất.",
    },
    {
      key: "act_3",
      en: "Act III — Resolution",
      vi: "Hồi III — Giải quyết",
      purposeEn: "Climax, final confrontation, and new equilibrium.",
      purposeVi: "Cao trào cuối cùng và kết cục mới.",
    },
  ],
  five_act: [
    {
      key: "act_1",
      en: "Act I — Exposition",
      vi: "Hồi I — Mở đầu",
      purposeEn: "Establish characters and status quo.",
      purposeVi: "Thiết lập bối cảnh và xung đột gốc.",
    },
    {
      key: "act_2",
      en: "Act II — Rising Action",
      vi: "Hồi II — Thắt nút",
      purposeEn: "Complications and commitments.",
      purposeVi: "Phát triển mâu thuẫn.",
    },
    {
      key: "act_3",
      en: "Act III — Climax / Turning Point",
      vi: "Hồi III — Bước ngoặt giữa",
      purposeEn: "Irreversible shift in fortune.",
      purposeVi: "Điểm xoay không thể đảo ngược.",
    },
    {
      key: "act_4",
      en: "Act IV — Falling Action",
      vi: "Hồi IV — Suy thoái / Chuẩn bị đối đầu",
      purposeEn: "Consequences unfold toward final battle.",
      purposeVi: "Hệ quả kéo tới trận quyết chiến.",
    },
    {
      key: "act_5",
      en: "Act V — Denouement",
      vi: "Hồi V — Kết cục",
      purposeEn: "Final climax and aftermath.",
      purposeVi: "Giải quyết triệt để nút thắt.",
    },
  ],
  heros_journey: [
    {
      key: "ordinary_world",
      en: "1. Ordinary World",
      vi: "1. Thế giới bình thường",
      purposeEn: "Hero before the call.",
      purposeVi: "Cuộc sống trước biến cố.",
    },
    {
      key: "call_adventure",
      en: "2. Call to Adventure & Refusal",
      vi: "2. Lời kêu gọi & Từ chối",
      purposeEn: "Disruption and hesitation.",
      purposeVi: "Cơ hội/biến cố và sự do dự.",
    },
    {
      key: "mentor_threshold",
      en: "3. Mentor & Crossing the Threshold",
      vi: "3. Người dẫn đường & Vượt ngưỡng",
      purposeEn: "Commit to the journey.",
      purposeVi: "Bước vào thế giới đặc biệt.",
    },
    {
      key: "tests_allies",
      en: "4. Tests, Allies, Enemies",
      vi: "4. Thử thách, Đồng minh, Kẻ thù",
      purposeEn: "Learn rules of the new world.",
      purposeVi: "Thích nghi và tìm đồng hành.",
    },
    {
      key: "ordeal",
      en: "5. Approach & Supreme Ordeal",
      vi: "5. Thử thách tối thượng",
      purposeEn: "Face greatest fear or death/rebirth.",
      purposeVi: "Đối mặt nỗi sợ lớn nhất.",
    },
    {
      key: "reward_road_back",
      en: "6. Reward & The Road Back",
      vi: "6. Phần thưởng & Đường trở về",
      purposeEn: "Seize the prize and face pursuit.",
      purposeVi: "Giành được mục tiêu và hậu quả.",
    },
    {
      key: "resurrection",
      en: "7. Resurrection & Return with Elixir",
      vi: "7. Tái sinh & Trở về",
      purposeEn: "Final test and transformed return.",
      purposeVi: "Thử thách cuối cùng và mang giá trị mới về.",
    },
  ],
  save_the_cat: [
    {
      key: "opening_image",
      en: "Opening Image & Theme Stated",
      vi: "Hình ảnh mở đầu & Chủ đề",
      purposeEn: "Visual tone and thematic question.",
      purposeVi: "Tông màu thị giác và câu hỏi chủ đề.",
    },
    {
      key: "setup_catalyst",
      en: "Setup, Catalyst & Debate",
      vi: "Thiết lập, Chất xúc tác & Tranh luận",
      purposeEn: "Inciting incident and reluctance.",
      purposeVi: "Biến cố và giằng co nội tâm.",
    },
    {
      key: "break_into_two",
      en: "Break into Two & B Story",
      vi: "Bước vào Hồi II & Tuyến B",
      purposeEn: "Protagonist enters upside-down world.",
      purposeVi: "Lựa chọn chủ động sang thế giới mới.",
    },
    {
      key: "fun_and_games",
      en: "Fun and Games → Midpoint",
      vi: "Khám phá tiền đề → Điểm giữa",
      purposeEn: "Promise of the premise and false victory/defeat.",
      purposeVi: "Thực thi tiền đề đến bước ngoặt giữa.",
    },
    {
      key: "bad_guys_close_in",
      en: "Bad Guys Close In & All Is Lost",
      vi: "Áp lực dồn nén & Mất tất cả",
      purposeEn: "Internal and external collapse.",
      purposeVi: "Sụp đổ cả bên trong lẫn bên ngoài.",
    },
    {
      key: "break_into_three",
      en: "Dark Night → Break into Three",
      vi: "Đêm tối tâm hồn → Bước vào Hồi III",
      purposeEn: "Synthesis of A & B stories.",
      purposeVi: "Tìm ra giải pháp thật sự.",
    },
    {
      key: "finale",
      en: "Finale & Final Image",
      vi: "Cao trào & Hình ảnh kết",
      purposeEn: "Prove transformation.",
      purposeVi: "Chứng minh sự thay đổi.",
    },
  ],
  freytag: [
    {
      key: "exposition",
      en: "Exposition",
      vi: "Giới thiệu",
      purposeEn: "Background and characters.",
      purposeVi: "Bối cảnh và nhân vật.",
    },
    {
      key: "rising_action",
      en: "Rising Action",
      vi: "Leo thang xung đột",
      purposeEn: "Building tension.",
      purposeVi: "Gia tăng căng thẳng.",
    },
    {
      key: "climax",
      en: "Climax",
      vi: "Đỉnh điểm",
      purposeEn: "Peak turning point.",
      purposeVi: "Đỉnh cao kịch tính.",
    },
    {
      key: "falling_action",
      en: "Falling Action",
      vi: "Hạ nhiệt",
      purposeEn: "Unraveling consequences.",
      purposeVi: "Hệ quả sau đỉnh điểm.",
    },
    {
      key: "catastrophe_resolution",
      en: "Resolution / Catastrophe",
      vi: "Kết cục",
      purposeEn: "Final outcome.",
      purposeVi: "Kết thúc câu chuyện.",
    },
  ],
  non_linear: [
    {
      key: "frame_anchor",
      en: "Narrative Anchor / Frame",
      vi: "Điểm neo tường thuật",
      purposeEn: "Primary present-tense framing thread.",
      purposeVi: "Mốc thời gian trung tâm.",
    },
    {
      key: "thread_past",
      en: "Memory / Flashback Thread",
      vi: "Tuyến hồi tưởng / Quá khứ",
      purposeEn: "Past events illuminating motive.",
      purposeVi: "Sự kiện quá khứ soi sáng động cơ.",
    },
    {
      key: "convergence",
      en: "Timeline Convergence",
      vi: "Điểm hội tụ các tuyến",
      purposeEn: "Where threads collide in meaning.",
      purposeVi: "Nơi các mảnh ghép giao nhau.",
    },
  ],
  episodic: [
    {
      key: "teaser",
      en: "Teaser / Cold Open",
      vi: "Mở đầu (Teaser)",
      purposeEn: "Hook audience before title.",
      purposeVi: "Móc câu thu hút đầu tập.",
    },
    {
      key: "act_1",
      en: "Act I — Episode Premise",
      vi: "Hồi I — Vấn đề của tập",
      purposeEn: "Launch episode A & B plots.",
      purposeVi: "Mở tuyến A và B của tập.",
    },
    {
      key: "act_2",
      en: "Act II — Escalation",
      vi: "Hồi II — Leo thang",
      purposeEn: "Complicate episode conflict.",
      purposeVi: "Đẩy mâu thuẫn tập lên cao.",
    },
    {
      key: "act_3",
      en: "Act III — Episode Climax & Tag",
      vi: "Hồi III — Cao trào tập & Kết nối mùa",
      purposeEn: "Resolve episode arc, advance season arc.",
      purposeVi: "Khép tập và đẩy tuyến dài hơi.",
    },
  ],
  short_form: [
    {
      key: "hook",
      en: "Opening Hook",
      vi: "Mở đầu trực diện",
      purposeEn: "Establish conflict rapidly.",
      purposeVi: "Đặt xung đột ngay từ đầu.",
    },
    {
      key: "escalation",
      en: "Central Escalation",
      vi: "Phát triển trung tâm",
      purposeEn: "Deepen tension in minimal scenes.",
      purposeVi: "Đào sâu căng thẳng gọn ghẽ.",
    },
    {
      key: "turn_ending",
      en: "Final Turn & Resonance",
      vi: "Cú xoay & Dư âm",
      purposeEn: "Deliver emotional or thematic payoff.",
      purposeVi: "Tạo điểm nhấn kết phim.",
    },
  ],
  custom: [
    {
      key: "part_1",
      en: "Section 1",
      vi: "Phần 1",
      purposeEn: "Custom story unit.",
      purposeVi: "Phân đoạn tùy chỉnh.",
    },
  ],
};

export function buildStructureSectionsPreset(
  templateType: StructureType | string,
  locale: "vi" | "en" = "vi"
): StoryStructureSection[] {
  const seeds = PRESET_MAP[templateType] ?? PRESET_MAP.custom;
  return seeds.map((s) => ({
    key: s.key,
    title: locale === "en" ? s.en : s.vi,
    description: "",
    purpose: locale === "en" ? s.purposeEn : s.purposeVi,
    characterIds: [],
    eventIds: [],
    sceneIds: [],
  }));
}
