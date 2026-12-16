import { getElementGeometry } from "@/lib/screenplay/formatting";
import type {
  ClientScriptElement,
  ScreenplaySettingsResolved,
} from "@/lib/screenplay/types";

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

  for (const el of params.elements) {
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
