import { getElementGeometry } from "@shared/domain/screenplay";
import type {
  ClientScriptElement,
  ScreenplaySettingsResolved,
} from "@shared/domain/screenplay";

export interface ExportTextSection {
  heading: string;
  body: string;
}

export function exportScreenplayToTxt(params: {
  title: string;
  elements: ClientScriptElement[];
  settings: ScreenplaySettingsResolved;
}): string {
  const lines: string[] = [
    params.title.toUpperCase(),
    "=".repeat(Math.min(60, Math.max(12, params.title.length))),
    "",
  ];

  let i = 0;
  while (i < params.elements.length) {
    const el = params.elements[i];
    const groupId = el.dualDialogueGroupId?.trim() || null;

    if (groupId) {
      let j = i;
      const group: ClientScriptElement[] = [];
      while (
        j < params.elements.length &&
        (params.elements[j].dualDialogueGroupId?.trim() || null) === groupId
      ) {
        group.push(params.elements[j]);
        j += 1;
      }
      const left = group.filter((g) => g.dualDialogueSide !== "right");
      const right = group.filter((g) => g.dualDialogueSide === "right");
      if (left.length > 0 && right.length > 0) {
        lines.push("");
        lines.push("    [DUAL DIALOGUE — LEFT]");
        for (const l of left) {
          lines.push(
            `    ${l.type === "character" ? l.content.toUpperCase() : l.content}`
          );
        }
        lines.push("    [DUAL DIALOGUE — RIGHT]");
        for (const r of right) {
          lines.push(
            `    ${r.type === "character" ? r.content.toUpperCase() : r.content}`
          );
        }
        i = j;
        continue;
      }
    }

    const geo = getElementGeometry(el.type, params.settings);
    const indentSpaces = Math.round(geo.marginLeftIn * 8);
    const pad = " ".repeat(Math.max(0, indentSpaces));
    const text = geo.uppercase ? el.content.toUpperCase() : el.content;

    if (geo.spaceBeforeLines > 0) {
      lines.push("");
    }
    if (geo.textAlign === "right") {
      const rightPad = " ".repeat(Math.max(0, 62 - text.length));
      lines.push(`${rightPad}${text}`);
    } else {
      for (const l of text.split(/\r?\n/)) {
        lines.push(`${pad}${l}`);
      }
    }

    i += 1;
  }

  return lines.join("\n") + "\n";
}

export function exportSectionsToTxt(params: {
  title: string;
  sections: ExportTextSection[];
}): string {
  const lines: string[] = [
    params.title,
    "=".repeat(Math.min(60, Math.max(12, params.title.length))),
    "",
  ];

  for (const sec of params.sections) {
    if (!sec.body.trim()) continue;
    lines.push(`## ${sec.heading}`);
    lines.push(sec.body.trim());
    lines.push("");
  }

  return lines.join("\n");
}
