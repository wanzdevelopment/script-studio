export interface SnapshotElement {
  id: string;
  type: string;
  content: string;
  sceneId?: string | null;
  dualDialogueGroupId?: string | null;
  dualDialogueSide?: string | null;
  revisionColor?: string;
  revisionMarked?: boolean;
}

export interface WordDiffToken {
  kind: "equal" | "added" | "removed";
  text: string;
}

export interface ElementDiffRow {
  kind: "equal" | "added" | "removed" | "modified";
  baseElement?: SnapshotElement;
  targetElement?: SnapshotElement;
  wordDiff?: WordDiffToken[];
}

export interface SceneDiffSummary {
  sceneKey: string;
  heading: string;
  status: "unchanged" | "added" | "removed" | "moved" | "modified";
  baseIndex: number | null;
  targetIndex: number | null;
}

export interface ScreenplayDiffResult {
  summary: {
    addedElements: number;
    removedElements: number;
    modifiedElements: number;
    unchangedElements: number;
    addedScenes: number;
    removedScenes: number;
    movedScenes: number;
  };
  sceneDiffs: SceneDiffSummary[];
  elementDiffs: ElementDiffRow[];
}

function diffWords(aText: string, bText: string): WordDiffToken[] {
  const aWords = aText.split(/(\s+)/);
  const bWords = bText.split(/(\s+)/);
  const m = aWords.length;
  const n = bWords.length;

  if (m * n > 25000) {
    return [
      { kind: "removed", text: aText },
      { kind: "added", text: bText },
    ];
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (aWords[i] === bWords[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const tokens: WordDiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (aWords[i] === bWords[j]) {
      tokens.push({ kind: "equal", text: aWords[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      tokens.push({ kind: "removed", text: aWords[i] });
      i += 1;
    } else {
      tokens.push({ kind: "added", text: bWords[j] });
      j += 1;
    }
  }
  while (i < m) {
    tokens.push({ kind: "removed", text: aWords[i] });
    i += 1;
  }
  while (j < n) {
    tokens.push({ kind: "added", text: bWords[j] });
    j += 1;
  }

  return tokens;
}

function diffElementSlice(
  baseElements: SnapshotElement[],
  targetElements: SnapshotElement[]
): ElementDiffRow[] {
  const m = baseElements.length;
  const n = targetElements.length;
  const sig = (el: SnapshotElement) => `${el.type}\u0000${el.content.trim()}`;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (sig(baseElements[i]) === sig(targetElements[j])) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const rawRows: ElementDiffRow[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (sig(baseElements[i]) === sig(targetElements[j])) {
      rawRows.push({
        kind: "equal",
        baseElement: baseElements[i],
        targetElement: targetElements[j],
      });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rawRows.push({ kind: "removed", baseElement: baseElements[i] });
      i += 1;
    } else {
      rawRows.push({ kind: "added", targetElement: targetElements[j] });
      j += 1;
    }
  }
  while (i < m) {
    rawRows.push({ kind: "removed", baseElement: baseElements[i] });
    i += 1;
  }
  while (j < n) {
    rawRows.push({ kind: "added", targetElement: targetElements[j] });
    j += 1;
  }

  const elementDiffs: ElementDiffRow[] = [];
  for (let k = 0; k < rawRows.length; k += 1) {
    const curr = rawRows[k];
    const next = rawRows[k + 1];
    if (
      curr.kind === "removed" &&
      next?.kind === "added" &&
      curr.baseElement &&
      next.targetElement &&
      curr.baseElement.type === next.targetElement.type
    ) {
      elementDiffs.push({
        kind: "modified",
        baseElement: curr.baseElement,
        targetElement: next.targetElement,
        wordDiff: diffWords(curr.baseElement.content, next.targetElement.content),
      });
      k += 1;
    } else {
      elementDiffs.push(curr);
    }
  }

  return elementDiffs;
}

interface SceneBucket {
  key: string;
  heading: string;
  fingerprint: string;
  elements: SnapshotElement[];
}

function partitionIntoScenes(elements: SnapshotElement[]): {
  preamble: SnapshotElement[];
  scenes: SceneBucket[];
} {
  const preamble: SnapshotElement[] = [];
  const scenes: SceneBucket[] = [];
  const usedKeys = new Map<string, number>();

  let currentHeading = "";
  let currentKey = "";
  let currentEls: SnapshotElement[] = [];

  const flush = () => {
    if (currentKey) {
      scenes.push({
        key: currentKey,
        heading: currentHeading,
        fingerprint: currentEls.map((e) => `${e.type}:${e.content.trim()}`).join("\n"),
        elements: currentEls,
      });
    }
  };

  for (const el of elements) {
    if (el.type === "scene_heading") {
      flush();
      currentHeading = el.content.trim() || "(Untitled Scene)";
      const baseKey = el.sceneId || `heading:${currentHeading.toUpperCase()}`;
      const seenCount = usedKeys.get(baseKey) ?? 0;
      usedKeys.set(baseKey, seenCount + 1);
      currentKey = seenCount === 0 ? baseKey : `${baseKey}#${seenCount}`;
      currentEls = [el];
    } else if (currentKey) {
      currentEls.push(el);
    } else {
      preamble.push(el);
    }
  }
  flush();

  return { preamble, scenes };
}

export function compareScreenplaySnapshots(
  baseElements: SnapshotElement[],
  targetElements: SnapshotElement[]
): ScreenplayDiffResult {
  const basePart = partitionIntoScenes(baseElements);
  const targetPart = partitionIntoScenes(targetElements);

  const baseMap = new Map<string, { index: number; bucket: SceneBucket }>();
  basePart.scenes.forEach((bucket, idx) => {
    baseMap.set(bucket.key, { index: idx, bucket });
  });

  const targetMap = new Map<string, { index: number; bucket: SceneBucket }>();
  targetPart.scenes.forEach((bucket, idx) => {
    targetMap.set(bucket.key, { index: idx, bucket });
  });

  const sceneDiffs: SceneDiffSummary[] = [];
  const elementDiffs: ElementDiffRow[] = [];

  if (basePart.preamble.length > 0 || targetPart.preamble.length > 0) {
    elementDiffs.push(
      ...diffElementSlice(basePart.preamble, targetPart.preamble)
    );
  }

  let addedScenes = 0;
  let removedScenes = 0;
  let movedScenes = 0;

  targetPart.scenes.forEach((tb, tIdx) => {
    const matchedBase = baseMap.get(tb.key);
    if (!matchedBase) {
      addedScenes += 1;
      sceneDiffs.push({
        sceneKey: tb.key,
        heading: tb.heading,
        status: "added",
        baseIndex: null,
        targetIndex: tIdx + 1,
      });
      for (const el of tb.elements) {
        elementDiffs.push({ kind: "added", targetElement: el });
      }
    } else {
      const moved = matchedBase.index !== tIdx;
      const changed = matchedBase.bucket.fingerprint !== tb.fingerprint;
      if (moved) movedScenes += 1;
      sceneDiffs.push({
        sceneKey: tb.key,
        heading: tb.heading,
        status: moved ? "moved" : changed ? "modified" : "unchanged",
        baseIndex: matchedBase.index + 1,
        targetIndex: tIdx + 1,
      });
      elementDiffs.push(
        ...diffElementSlice(matchedBase.bucket.elements, tb.elements)
      );
    }
  });

  basePart.scenes.forEach((bb, bIdx) => {
    if (!targetMap.has(bb.key)) {
      removedScenes += 1;
      sceneDiffs.push({
        sceneKey: bb.key,
        heading: bb.heading,
        status: "removed",
        baseIndex: bIdx + 1,
        targetIndex: null,
      });
      for (const el of bb.elements) {
        elementDiffs.push({ kind: "removed", baseElement: el });
      }
    }
  });

  let addedElements = 0;
  let removedElements = 0;
  let modifiedElements = 0;
  let unchangedElements = 0;

  for (const row of elementDiffs) {
    if (row.kind === "added") addedElements += 1;
    else if (row.kind === "removed") removedElements += 1;
    else if (row.kind === "modified") modifiedElements += 1;
    else unchangedElements += 1;
  }

  return {
    summary: {
      addedElements,
      removedElements,
      modifiedElements,
      unchangedElements,
      addedScenes,
      removedScenes,
      movedScenes,
    },
    sceneDiffs,
    elementDiffs,
  };
}
