export interface OcrBbox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface OcrWord {
  text: string;
  confidence: number;
  bbox: OcrBbox;
}

export interface OcrLineInput {
  text: string;
  confidence: number;
  bbox: OcrBbox;
  words: OcrWord[];
}

export interface DetectedOptionItem {
  text: string;
  bbox: OcrBbox;
  lineCount: number;
  confidence: number;
  hadLeadingMarker: boolean;
}

export interface ExtractedOptionsResult {
  /** All grouped options in top-to-bottom order (may be < 4, 4, or > 4). */
  options: DetectedOptionItem[];
  /** First 4 options mapped directly to A, B, C, D. Missing slots are empty strings (never invented). */
  mapped: {
    A: string;
    B: string;
    C: string;
    D: string;
  };
  /** Extra detected options beyond the first 4 (if any). */
  extras: DetectedOptionItem[];
  /** Cleaned raw lines sorted top-to-bottom for optional manual inspection/merging. */
  lines: Array<{
    text: string;
    bbox: OcrBbox;
    hadLeadingMarker: boolean;
    confidence: number;
  }>;
  /** Number of detected option groups. */
  detectedCount: number;
  /** Warning message if detectedCount !== 4 or text is empty. */
  warning: string | null;
  /** Detection strategy used (for debugging/subtle info). */
  strategy: 'leading-markers' | 'vertical-gaps' | 'line-count' | 'fallback-text';
}

export interface RadioCircleBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  centerY: number;
  centerX: number;
}

// Pure graphical radio buttons, checkboxes, bullets, circles, and selection symbols.
const PURE_MARKER_REGEX =
  /^[\s○◯●◉◎⊙◌◍◦•∙·▪▫□■☐☑☒◇◆▸►▶›»«▷◁○●○\-–—―~^*_+|¦\\\/.,:;()\[\]{}<>©®°øØ¤¢§¶†‡①②③④⑤⑥⑦⑧⑨⑩ⓐⓑⓒⓓⒶⒷⒸⒹ]+$/;

// Tokens Tesseract frequently produces when misreading an empty/filled circular radio button on the left.
const RADIO_MISREAD_REGEX =
  /^(?:[Oo0QCcDdUu]|e|G|8|6|9|\(?[oO0•.*xX✓✔✗✘]\)?|©|®|°|ø|Ø|@|Θ|Ο|ο|〇|◯|○|●|◉|◎|⊙|◦|•|□|■|☐|☑|☒|◇|◆|\(\)|\[\]|0\)|o\)|O\))$/;

const LEADING_MARKER_CHARS =
  /^(?:[○◯●◉◎⊙◌◍◦•∙·▪▫□■☐☑☒◇◆▸►▶›©®°øØ¤¢①②③④⑤⑥⑦⑧⑨⑩ⓐⓑⓒⓓⒶⒷⒸⒹ]+|\(\s*\)|\[\s*\]|\(\s*[•*xXoO0✓✔]\s*\)|[|_¦]+)\s*/;

const TRAILING_NOISE_REGEX = /[\s\u00A0]+$/;

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function clampText(text: string): string {
  return text
    .replace(/\u00A0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(TRAILING_NOISE_REGEX, '')
    .trim();
}

function isValidBbox(b: OcrBbox | undefined | null): b is OcrBbox {
  return Boolean(
    b &&
      Number.isFinite(b.x0) &&
      Number.isFinite(b.y0) &&
      Number.isFinite(b.x1) &&
      Number.isFinite(b.y1) &&
      b.x1 >= b.x0 &&
      b.y1 >= b.y0
  );
}

function unionBbox(boxes: OcrBbox[]): OcrBbox {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const b of boxes) {
    if (b.x0 < x0) x0 = b.x0;
    if (b.y0 < y0) y0 = b.y0;
    if (b.x1 > x1) x1 = b.x1;
    if (b.y1 > y1) y1 = b.y1;
  }
  return {
    x0: Number.isFinite(x0) ? x0 : 0,
    y0: Number.isFinite(y0) ? y0 : 0,
    x1: Number.isFinite(x1) ? x1 : 0,
    y1: Number.isFinite(y1) ? y1 : 0,
  };
}

function joinWordTexts(words: OcrWord[]): string {
  if (words.length === 0) return '';
  let out = words[0].text;
  for (let i = 1; i < words.length; i++) {
    const prev = words[i - 1];
    const curr = words[i];
    const gap = curr.bbox.x0 - prev.bbox.x1;
    const avgHeight = Math.max(
      1,
      ((prev.bbox.y1 - prev.bbox.y0) + (curr.bbox.y1 - curr.bbox.y0)) / 2
    );
    // Keep normal spacing; avoid inserting spaces only when Tesseract broke a tight token/punctuation.
    const noSpacePunct = /^[.,;:!?)}\]]$/.test(curr.text) || /^[({[\u0902\u0903\u093E-\u094F\u0962\u0963]$/.test(curr.text);
    const prevOpen = /^[({\[]$/.test(prev.text);
    if (noSpacePunct || prevOpen || gap < -avgHeight * 0.08) {
      out += curr.text;
    } else {
      out += ` ${curr.text}`;
    }
  }
  return clampText(out);
}

/**
 * Merges OCR line fragments that share the same visual horizontal row
 * (for example, when Tesseract emits a radio button and its text or a math
 * fraction's pieces as separate lines with overlapping y-ranges).
 */
function mergeSameRowLines(rawLines: OcrLineInput[]): OcrLineInput[] {
  const valid = rawLines
    .filter((l) => isValidBbox(l.bbox))
    .map((l) => ({
      ...l,
      words: (l.words || [])
        .filter((w) => isValidBbox(w.bbox) && clampText(w.text).length > 0)
        .map((w) => ({ ...w, text: clampText(w.text) }))
        .sort((a, b) => a.bbox.x0 - b.bbox.x0),
    }))
    .filter((l) => l.words.length > 0 || clampText(l.text).length > 0);

  if (valid.length <= 1) return valid;

  valid.sort((a, b) => {
    const cyA = (a.bbox.y0 + a.bbox.y1) / 2;
    const cyB = (b.bbox.y0 + b.bbox.y1) / 2;
    if (Math.abs(cyA - cyB) > 4) return cyA - cyB;
    return a.bbox.x0 - b.bbox.x0;
  });

  const merged: OcrLineInput[] = [];

  for (const line of valid) {
    const h = Math.max(1, line.bbox.y1 - line.bbox.y0);
    const cy = (line.bbox.y0 + line.bbox.y1) / 2;

    const prev = merged[merged.length - 1];
    if (prev) {
      const prevH = Math.max(1, prev.bbox.y1 - prev.bbox.y0);
      const prevCy = (prev.bbox.y0 + prev.bbox.y1) / 2;
      const overlapY = Math.min(prev.bbox.y1, line.bbox.y1) - Math.max(prev.bbox.y0, line.bbox.y0);
      const minH = Math.min(prevH, h);
      const centerDiff = Math.abs(cy - prevCy);

      const isSameRow =
        (overlapY > minH * 0.45 && centerDiff < Math.max(prevH, h) * 0.55) ||
        centerDiff < minH * 0.35;

      // Only merge if horizontally disjoint or slightly touching (avoid merging two stacked lines)
      const horizontallyDistinct =
        line.bbox.x0 >= prev.bbox.x1 - minH * 0.3 || prev.bbox.x0 >= line.bbox.x1 - minH * 0.3;

      if (isSameRow && horizontallyDistinct) {
        const combinedWords = [...prev.words, ...line.words].sort(
          (a, b) => a.bbox.x0 - b.bbox.x0
        );
        const combinedBbox = unionBbox([prev.bbox, line.bbox]);
        const totalWords = Math.max(1, prev.words.length + line.words.length);
        const weightedConf =
          (prev.confidence * Math.max(1, prev.words.length) +
            line.confidence * Math.max(1, line.words.length)) /
          totalWords;
        merged[merged.length - 1] = {
          text: combinedWords.length > 0 ? joinWordTexts(combinedWords) : clampText(`${prev.text} ${line.text}`),
          confidence: weightedConf,
          bbox: combinedBbox,
          words: combinedWords,
        };
        continue;
      }
    }

    merged.push(line);
  }

  return merged;
}

interface CleanedLine {
  text: string;
  bbox: OcrBbox;
  textX0: number;
  height: number;
  confidence: number;
  hadLeadingMarker: boolean;
  words: OcrWord[];
}

/**
 * Strips radio buttons, circular selection icons, checkboxes, and bullets from
 * the left edge of each line while preserving real numeric/text answers.
 */
function stripLeadingMarkers(
  lines: OcrLineInput[],
  detectedCircles: RadioCircleBox[] = []
): CleanedLine[] {
  if (lines.length === 0) return [];

  const lineHeights = lines.map((l) => Math.max(1, l.bbox.y1 - l.bbox.y0));
  const medHeight = Math.max(8, median(lineHeights));

  // Step 1: Detect whether there is a vertically aligned left-edge "radio gutter" column
  // where Tesseract may have misread circles as O / 0 / © / C / () / •.
  const firstWordCandidates = lines
    .map((line, index) => {
      const first = line.words[0];
      if (!first || line.words.length < 2) return null;
      const w = first.bbox.x1 - first.bbox.x0;
      const h = Math.max(1, first.bbox.y1 - first.bbox.y0);
      const next = line.words[1];
      const gapToNext = next.bbox.x0 - first.bbox.x1;
      const matchesRadio =
        PURE_MARKER_REGEX.test(first.text) || RADIO_MISREAD_REGEX.test(first.text);
      if (!matchesRadio) return null;
      // Radio button token is compact (not a wide word) and usually separated from text by a gap
      const maxTokenWidth = Math.max(medHeight * 2.1, h * 2.1);
      if (w > maxTokenWidth) return null;
      return {
        index,
        centerX: (first.bbox.x0 + first.bbox.x1) / 2,
        x0: first.bbox.x0,
        x1: first.bbox.x1,
        gapToNext,
        nextX0: next.bbox.x0,
        isPureSymbol: PURE_MARKER_REGEX.test(first.text),
        text: first.text,
      };
    })
    .filter((c): c is NonNullable<typeof c> => c !== null);

  // Determine the dominant left-gutter X center if >= 2 lines share an aligned leading symbol/misread.
  const radioColumnIndices = new Set<number>();
  if (firstWordCandidates.length >= 2) {
    let bestCluster: typeof firstWordCandidates = [];
    for (const seed of firstWordCandidates) {
      const cluster = firstWordCandidates.filter(
        (c) => Math.abs(c.centerX - seed.centerX) <= Math.max(16, medHeight * 0.95)
      );
      if (cluster.length > bestCluster.length) {
        bestCluster = cluster;
      }
    }

    if (bestCluster.length >= 2) {
      const gutterX = median(bestCluster.map((c) => c.centerX));
      const nextXMedian = median(bestCluster.map((c) => c.nextX0));
      // Check that these tokens genuinely sit to the LEFT of the main text column
      const hasClearGutter =
        bestCluster.every((c) => c.isPureSymbol) ||
        bestCluster.some((c) => c.gapToNext >= medHeight * 0.2) ||
        nextXMedian - gutterX >= medHeight * 0.65;

      // Extra safety against stripping real short numeric answers like "0 1 2" (unlikely in MCQ)
      // or two-word options like "C programming" / "D block": require either a pure symbol,
      // OR the token appears on >= 2 aligned rows AND isn't unique plain letters forming prose.
      const distinctTexts = new Set(bestCluster.map((c) => c.text.toLowerCase()));
      const looksLikeConsistentRadio =
        bestCluster.every((c) => c.isPureSymbol) ||
        distinctTexts.size <= Math.max(2, Math.ceil(bestCluster.length * 0.6)) ||
        bestCluster.some((c) => c.gapToNext >= medHeight * 0.55);

      if (hasClearGutter && looksLikeConsistentRadio) {
        for (const c of bestCluster) {
          radioColumnIndices.add(c.index);
        }
      }
    }
  }

  // Also check if pixel-level circle detector found radio buttons aligned with each line
  const hasPixelCircleOnLine = (bbox: OcrBbox): boolean => {
    if (detectedCircles.length === 0) return false;
    const cy = (bbox.y0 + bbox.y1) / 2;
    const h = Math.max(1, bbox.y1 - bbox.y0);
    return detectedCircles.some(
      (circle) =>
        circle.centerX <= bbox.x0 + h * 0.8 &&
        Math.abs(circle.centerY - cy) <= Math.max(h * 0.9, (circle.y1 - circle.y0) * 0.9)
    );
  };

  const cleaned: CleanedLine[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let words = [...line.words];
    let hadLeadingMarker = hasPixelCircleOnLine(line.bbox);

    // Strip leading pure marker tokens (safe even without a gutter column)
    while (words.length > 0 && PURE_MARKER_REGEX.test(words[0].text)) {
      words.shift();
      hadLeadingMarker = true;
    }

    // If this line belongs to the aligned radio gutter column, strip the misread radio token
    // ONLY if real option text remains to its right (never erase a standalone "0" or "O").
    if (radioColumnIndices.has(i) && words.length >= 2) {
      const first = words[0];
      if (PURE_MARKER_REGEX.test(first.text) || RADIO_MISREAD_REGEX.test(first.text)) {
        words.shift();
        hadLeadingMarker = true;
      }
    }

    // Strip trailing stray marker artifacts (rare right-border checkbox or dot noise)
    while (
      words.length >= 2 &&
      /^[○◯●◉◎⊙◌◍◦•▪▫□■☐☑☒◇◆|¦]+$/.test(words[words.length - 1].text)
    ) {
      words.pop();
    }

    // Reconstruct text from remaining words (or fallback to line.text when words[] is absent)
    let text = words.length > 0 ? joinWordTexts(words) : clampText(line.text);

    // Strip any inline leading Unicode radio/bullet characters Tesseract attached to the first word
    // (e.g., "○96" or "●72" or "()84" with no space).
    let strippedInline = false;
    while (LEADING_MARKER_CHARS.test(text)) {
      const nextText = text.replace(LEADING_MARKER_CHARS, '').trim();
      if (nextText === text) break;
      text = nextText;
      hadLeadingMarker = true;
      strippedInline = true;
    }

    // Avoid turning a lone marker like "○" or "()" into an option
    if (!text || PURE_MARKER_REGEX.test(text)) {
      continue;
    }

    // If stripped an inline marker from words[0], update the word box text gracefully
    if (strippedInline && words.length > 0) {
      const updatedFirst = words[0].text.replace(LEADING_MARKER_CHARS, '').trim();
      if (updatedFirst) {
        words[0] = { ...words[0], text: updatedFirst };
      } else {
        words.shift();
      }
    }

    const activeBbox = words.length > 0 ? unionBbox(words.map((w) => w.bbox)) : line.bbox;
    cleaned.push({
      text,
      bbox: activeBbox,
      textX0: activeBbox.x0,
      height: Math.max(1, activeBbox.y1 - activeBbox.y0),
      confidence: line.confidence,
      hadLeadingMarker,
      words,
    });
  }

  return cleaned;
}

/**
 * Joins multiple lines that belong to the same option (e.g. a wrapped English/Hindi sentence)
 * without losing spaces, mathematical symbols, or Unicode characters.
 */
function combineLinesText(lines: CleanedLine[]): string {
  if (lines.length === 0) return '';
  let result = lines[0].text;
  for (let i = 1; i < lines.length; i++) {
    const next = lines[i].text;
    // De-hyphenate only clear ASCII word-wrap hyphens (e.g., "constitu-" + "tion")
    if (/[A-Za-z]-$/.test(result) && /^[a-z]/.test(next)) {
      result = result.slice(0, -1) + next;
    } else {
      result = `${result} ${next}`;
    }
  }
  return clampText(result);
}

function buildGroup(lines: CleanedLine[]): DetectedOptionItem {
  const weightedTotal = lines.reduce((acc, l) => acc + l.confidence * Math.max(1, l.text.length), 0);
  const weightSum = Math.max(1, lines.reduce((acc, l) => acc + Math.max(1, l.text.length), 0));
  return {
    text: combineLinesText(lines),
    bbox: unionBbox(lines.map((l) => l.bbox)),
    lineCount: lines.length,
    confidence: Math.round(weightedTotal / weightSum),
    hadLeadingMarker: lines[0].hadLeadingMarker,
  };
}

/**
 * Determines split indices (line indices where a NEW option starts, always including 0)
 * using leading radio markers first, then vertical coordinate gap analysis.
 */
function computeOptionGroups(
  lines: CleanedLine[]
): { groups: DetectedOptionItem[]; strategy: ExtractedOptionsResult['strategy'] } {
  if (lines.length === 0) {
    return { groups: [], strategy: 'line-count' };
  }
  if (lines.length === 1) {
    return { groups: [buildGroup(lines)], strategy: 'line-count' };
  }

  // Strategy 1: Leading radio/circle/bullet markers detected on lines.
  // Each line with a leading marker starts a new option; unmarked continuation lines
  // stay grouped with the preceding option!
  const markerIndices: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].hadLeadingMarker) markerIndices.push(i);
  }
  if (markerIndices.length >= 2) {
    // Only trust marker-based splitting if either:
    // - Most lines have markers (single-line options), OR
    // - We detect at least 2 options with wrapped continuation lines (ideal MCQ case), AND
    //   we don't leave a lone unmarked option stranded before the first marker (unless it's genuine text).
    const splitStarts = new Set<number>(markerIndices);
    if (!splitStarts.has(0)) splitStarts.add(0);

    // Edge case: if there are > 4 lines and marker count is >= 2 and <= 4,
    // double check that a huge vertical gap didn't separate an un-marked option.
    const sortedStarts = Array.from(splitStarts).sort((a, b) => a - b);
    const groups: DetectedOptionItem[] = [];
    for (let s = 0; s < sortedStarts.length; s++) {
      const start = sortedStarts[s];
      const end = s + 1 < sortedStarts.length ? sortedStarts[s + 1] : lines.length;
      const slice = lines.slice(start, end);
      if (slice.length > 0) groups.push(buildGroup(slice));
    }

    // Only accept marker strategy when it doesn't collapse everything into 1 group
    // and isn't missing obvious markers on half a 4-line image.
    const allLinesAre4OrLess = lines.length <= 4;
    if (groups.length === 4 || (!allLinesAre4OrLess && groups.length >= 2 && groups.length <= 6)) {
      return { groups, strategy: 'leading-markers' };
    }
    if (allLinesAre4OrLess && groups.length < lines.length) {
      // e.g. 4 lines like `96`, `72`, `84`, `63` where only 2 circles were detected:
      // fall through to vertical-gap check so we don't accidentally merge `72` and `84`!
    } else if (groups.length >= 2) {
      return { groups, strategy: 'leading-markers' };
    }
  }

  // Compute vertical gaps and center distances between consecutive lines
  const medHeight = Math.max(8, median(lines.map((l) => l.height)));
  const gaps = lines.slice(1).map((line, i) => ({
    splitBefore: i + 1,
    gap: line.bbox.y0 - lines[i].bbox.y1,
    centerGap:
      (line.bbox.y0 + line.bbox.y1) / 2 - (lines[i].bbox.y0 + lines[i].bbox.y1) / 2,
    prevText: lines[i].text,
    nextText: line.text,
    prevHeight: lines[i].height,
    nextHeight: line.height,
  }));

  const rawGapValues = gaps.map((g) => g.gap);
  const medGap = median(rawGapValues);
  const minGap = Math.min(...rawGapValues);
  const maxGap = Math.max(...rawGapValues);

  // Strategy 2: When there are 4 or fewer lines, check if they look like distinct single-line options.
  // In typical MCQ screenshots (`96`, `72`, `84`, `63`), all 3 gaps are roughly equal!
  if (lines.length <= 4) {
    // Only merge two lines inside a <= 4 line screenshot if one gap is CLEARLY much tighter
    // than the other gaps AND the next line looks like a wrapped continuation of a sentence.
    const shouldMergeAny =
      lines.length >= 3 &&
      maxGap > Math.max(medHeight * 0.45, minGap * 1.9 + 4) &&
      gaps.some(
        (g) =>
          g.gap < maxGap * 0.48 &&
          g.prevText.length >= 18 &&
          !/[.?!।]$/.test(g.prevText)
      );

    if (!shouldMergeAny) {
      return {
        groups: lines.map((l) => buildGroup([l])),
        strategy: 'line-count',
      };
    }

    const threshold = (minGap + maxGap) / 2;
    const groups: DetectedOptionItem[] = [];
    let current: CleanedLine[] = [lines[0]];
    for (const g of gaps) {
      if (g.gap >= threshold) {
        groups.push(buildGroup(current));
        current = [lines[g.splitBefore]];
      } else {
        current.push(lines[g.splitBefore]);
      }
    }
    groups.push(buildGroup(current));
    return { groups, strategy: 'vertical-gaps' };
  }

  // Strategy 3: More than 4 lines — separate wrapped multi-line options using vertical gaps!
  const sortedDesc = [...gaps].sort((a, b) => b.gap - a.gap);

  // Strong bimodal check for exactly 4 options (3 largest vertical gaps clearly exceed the 4th gap)
  const thirdGap = sortedDesc[2]?.gap ?? 0;
  const fourthGap = sortedDesc[3]?.gap ?? 0;
  const hasClearFourOptionSplit =
    sortedDesc.length >= 4 &&
    thirdGap > Math.max(4, fourthGap * 1.28) &&
    thirdGap - fourthGap >= Math.max(3, medHeight * 0.14);

  if (hasClearFourOptionSplit) {
    const splitSet = new Set<number>(sortedDesc.slice(0, 3).map((g) => g.splitBefore));
    const groups: DetectedOptionItem[] = [];
    let current: CleanedLine[] = [lines[0]];
    for (let i = 1; i < lines.length; i++) {
      if (splitSet.has(i)) {
        groups.push(buildGroup(current));
        current = [lines[i]];
      } else {
        current.push(lines[i]);
      }
    }
    groups.push(buildGroup(current));
    return { groups, strategy: 'vertical-gaps' };
  }

  // General gap-jump clustering (handles 2, 3, 5, 6+ options without forcing 4!)
  const positiveGaps = rawGapValues.filter((g) => g > -medHeight * 0.2).sort((a, b) => a - b);
  let largestJump = 0;
  let splitThreshold = Math.max(medGap * 1.28, medHeight * 0.65);

  for (let i = 0; i < positiveGaps.length - 1; i++) {
    const jump = positiveGaps[i + 1] - positiveGaps[i];
    if (jump > largestJump) {
      largestJump = jump;
      splitThreshold = (positiveGaps[i] + positiveGaps[i + 1]) / 2;
    }
  }

  const hasBimodalJump = largestJump >= Math.max(4, medHeight * 0.18);
  const centerGaps = gaps.map((g) => g.centerGap);
  const medCenterGap = median(centerGaps);

  const groups: DetectedOptionItem[] = [];
  let current: CleanedLine[] = [lines[0]];

  for (const g of gaps) {
    const startsNewByGap = hasBimodalJump
      ? g.gap >= splitThreshold
      : g.gap >= Math.max(medGap * 1.15, medHeight * 0.52) ||
        g.centerGap >= medCenterGap * 1.22;

    if (startsNewByGap) {
      groups.push(buildGroup(current));
      current = [lines[g.splitBefore]];
    } else {
      current.push(lines[g.splitBefore]);
    }
  }
  groups.push(buildGroup(current));

  // If no distinct vertical gaps were found at all (e.g., evenly spaced list of 5+ single-line items),
  // split into individual lines so the user gets a transparent >4 warning instead of mashed text!
  if (groups.length === 1 && lines.length >= 2) {
    return {
      groups: lines.map((l) => buildGroup([l])),
      strategy: 'line-count',
    };
  }

  return { groups, strategy: 'vertical-gaps' };
}

function buildResult(
  groups: DetectedOptionItem[],
  cleanedLines: CleanedLine[],
  strategy: ExtractedOptionsResult['strategy']
): ExtractedOptionsResult {
  const mapped = {
    A: groups[0]?.text ?? '',
    B: groups[1]?.text ?? '',
    C: groups[2]?.text ?? '',
    D: groups[3]?.text ?? '',
  };
  const extras = groups.slice(4);
  const detectedCount = groups.length;

  let warning: string | null = null;
  if (detectedCount === 0) {
    warning =
      'No readable option text was detected. Try a sharper, tightly cropped screenshot of the four options or enter them manually.';
  } else if (detectedCount < 4) {
    const missingCount = 4 - detectedCount;
    warning = `Detected ${detectedCount} option${detectedCount === 1 ? '' : 's'} instead of 4. ${missingCount} slot${missingCount === 1 ? ' was' : 's were'} left blank — please review and fill manually.`;
  } else if (detectedCount > 4) {
    warning = `Detected ${detectedCount} options instead of 4. The first 4 were placed in A–D; review the extra ${extras.length} item${extras.length === 1 ? '' : 's'} below to merge or adjust manually.`;
  }

  return {
    options: groups,
    mapped,
    extras,
    lines: cleanedLines.map((l) => ({
      text: l.text,
      bbox: l.bbox,
      hadLeadingMarker: l.hadLeadingMarker,
      confidence: l.confidence,
    })),
    detectedCount,
    warning,
    strategy,
  };
}

/**
 * Main entry point: extracts vertically stacked MCQ options from Tesseract.js line
 * coordinates without requiring A/B/C/D labels.
 */
export function extractOptionsFromOcrLines(
  rawLines: OcrLineInput[],
  options?: {
    fallbackText?: string;
    detectedCircles?: RadioCircleBox[];
  }
): ExtractedOptionsResult {
  const merged = mergeSameRowLines(rawLines);
  const cleaned = stripLeadingMarkers(merged, options?.detectedCircles || []);

  if (cleaned.length > 0) {
    const { groups, strategy } = computeOptionGroups(cleaned);
    return buildResult(groups, cleaned, strategy);
  }

  // Fallback only if Tesseract returned plain text without block/line coordinates
  const fallback = (options?.fallbackText || '')
    .split(/\r?\n/)
    .map((line) => {
      let text = clampText(line);
      let hadLeadingMarker = false;
      while (LEADING_MARKER_CHARS.test(text)) {
        const next = text.replace(LEADING_MARKER_CHARS, '').trim();
        if (next === text) break;
        text = next;
        hadLeadingMarker = true;
      }
      return { text, hadLeadingMarker };
    })
    .filter((entry) => entry.text.length > 0 && !PURE_MARKER_REGEX.test(entry.text));

  const fallbackGroups: DetectedOptionItem[] = fallback.map((entry, idx) => ({
    text: entry.text,
    bbox: { x0: 0, y0: idx * 30, x1: 100, y1: idx * 30 + 20 },
    lineCount: 1,
    confidence: 0,
    hadLeadingMarker: entry.hadLeadingMarker,
  }));

  return buildResult(fallbackGroups, [], 'fallback-text');
}

export interface ExtractedQuestionAndOptionsResult {
  questionText: string;
  options: string[];
  splitStrategy:
    | 'explicit-labels'
    | 'radio-markers'
    | 'question-punctuation'
    | 'vertical-gap'
    | 'heuristic'
    | 'question-only'
    | 'empty';
  warning: string | null;
  rawLineCount: number;
}

function matchOptionLabel(text: string): { label: string; group: 'upper' | 'lower' | 'digit' | 'hindi'; rest: string } | null {
  const trimmed = clampText(text);
  // Require strict punctuation for A-F/a-f/1-6 labels (avoid false-matching normal sentences like "A man went..."!)
  const strict = /^\s*(?:\(([A-Fa-f1-6कखगघङच])\)|([A-Fa-f1-6कखगघङच])[.):\-–]|\[([A-Fa-f1-6कखगघङच])\])\s*(.+)$/.exec(trimmed);
  if (!strict) return null;
  const rawLabel = (strict[1] || strict[2] || strict[3] || '').trim();
  const rest = clampText(strict[4] || '');
  if (!rawLabel || !rest) return null;

  if (/^[A-F]$/.test(rawLabel)) return { label: rawLabel, group: 'upper', rest };
  if (/^[a-f]$/.test(rawLabel)) return { label: rawLabel, group: 'lower', rest };
  if (/^[1-6]$/.test(rawLabel)) return { label: rawLabel, group: 'digit', rest };
  if (/^[कखगघङच]$/.test(rawLabel)) return { label: rawLabel, group: 'hindi', rest };
  return null;
}

const ORDERED_LABELS: Record<'upper' | 'lower' | 'digit' | 'hindi', string[]> = {
  upper: ['A', 'B', 'C', 'D', 'E', 'F'],
  lower: ['a', 'b', 'c', 'd', 'e', 'f'],
  digit: ['1', '2', '3', '4', '5', '6'],
  hindi: ['क', 'ख', 'ग', 'घ', 'ङ', 'च'],
};

function findExplicitLabelSplit(lines: CleanedLine[]): {
  splitIndex: number;
  groups: string[];
} | null {
  if (lines.length < 2) return null;

  // Scan candidate starting lines for an ordered option sequence (A, B... / a, b... / 1, 2... / क, ख...)
  for (let start = 0; start < lines.length; start++) {
    const firstMatch = matchOptionLabel(lines[start].text);
    if (!firstMatch) continue;
    const seq = ORDERED_LABELS[firstMatch.group];
    if (firstMatch.label !== seq[0]) continue;

    // Avoid treating a question starting with "1." at index 0 as options if there's another "A/B" later
    const matchedStarts: Array<{ lineIdx: number; labelIdx: number; rest: string }> = [
      { lineIdx: start, labelIdx: 0, rest: firstMatch.rest },
    ];
    let expectedIdx = 1;
    for (let i = start + 1; i < lines.length && expectedIdx < seq.length; i++) {
      const m = matchOptionLabel(lines[i].text);
      if (m && m.group === firstMatch.group && m.label === seq[expectedIdx]) {
        matchedStarts.push({ lineIdx: i, labelIdx: expectedIdx, rest: m.rest });
        expectedIdx++;
      }
    }

    // Require at least 2 sequential labels (A & B, or a & b, or 1 & 2...)
    if (matchedStarts.length >= 2) {
      // If start === 0 and label group is 'digit' (e.g. "1. Question..." followed by "2. ..."),
      // check that there are no letter labels lower down and at least 3 sequential digits
      if (start === 0 && firstMatch.group === 'digit' && matchedStarts.length < 3) {
        continue;
      }

      const options: string[] = [];
      for (let m = 0; m < matchedStarts.length; m++) {
        const cur = matchedStarts[m];
        const nextLineIdx = m + 1 < matchedStarts.length ? matchedStarts[m + 1].lineIdx : lines.length;
        const continuationLines = lines.slice(cur.lineIdx + 1, nextLineIdx);
        const combined = [cur.rest, ...continuationLines.map((l) => l.text)]
          .join(' ')
          .replace(/[ \t]+/g, ' ')
          .trim();
        if (combined) options.push(combined);
      }

      if (options.length >= 2) {
        return { splitIndex: start, groups: options };
      }
    }
  }

  return null;
}

function formatQuestionLines(lines: CleanedLine[]): string {
  if (lines.length === 0) return '';
  let text = lines[0].text;
  for (let i = 1; i < lines.length; i++) {
    const prev = lines[i - 1];
    const curr = lines[i];
    const gap = curr.bbox.y0 - prev.bbox.y1;
    const avgH = Math.max(8, (prev.height + curr.height) / 2);
    // Preserve paragraph breaks when vertical spacing is notably larger than normal line wrap
    if (gap > avgH * 0.9) {
      text += `\n${curr.text}`;
    } else if (/[A-Za-z]-$/.test(text) && /^[a-z]/.test(curr.text)) {
      text = text.slice(0, -1) + curr.text;
    } else {
      text += ` ${curr.text}`;
    }
  }
  return text.trim();
}

/**
 * Extracts BOTH question text and its options from a single MCQ screenshot using
 * the existing line-merging, radio-button stripping, and vertical-gap grouping engine.
 */
export function extractQuestionAndOptionsFromOcrLines(
  rawLines: OcrLineInput[],
  options?: {
    fallbackText?: string;
    detectedCircles?: RadioCircleBox[];
  }
): ExtractedQuestionAndOptionsResult {
  const merged = mergeSameRowLines(rawLines);
  const cleaned = stripLeadingMarkers(merged, options?.detectedCircles || []);

  if (cleaned.length === 0) {
    const fallbackLines = (options?.fallbackText || '')
      .split(/\r?\n/)
      .map((l) => clampText(l))
      .filter((l) => l.length > 0 && !PURE_MARKER_REGEX.test(l));

    if (fallbackLines.length === 0) {
      return {
        questionText: '',
        options: [],
        splitStrategy: 'empty',
        warning:
          'No readable text was detected in this screenshot. Try a clearer crop or enter the text manually.',
        rawLineCount: 0,
      };
    }

    const qEnd = fallbackLines.findIndex((l) => /[?？]$/.test(l));
    if (qEnd >= 0 && fallbackLines.length - qEnd - 1 >= 2) {
      return {
        questionText: fallbackLines.slice(0, qEnd + 1).join(' '),
        options: fallbackLines.slice(qEnd + 1),
        splitStrategy: 'question-punctuation',
        warning: null,
        rawLineCount: fallbackLines.length,
      };
    }

    return {
      questionText: fallbackLines.join('\n'),
      options: [],
      splitStrategy: 'question-only',
      warning:
        'Extracted text into the Question field, but could not automatically separate options. Please review and add options manually.',
      rawLineCount: fallbackLines.length,
    };
  }

  // Strategy 1: Explicit option prefixes (A/B/C/D, (a)/(b)/(c)/(d), 1/2/3/4, क/ख/ग/घ)
  const explicitSplit = findExplicitLabelSplit(cleaned);
  if (explicitSplit) {
    const questionText = formatQuestionLines(cleaned.slice(0, explicitSplit.splitIndex));
    return {
      questionText,
      options: explicitSplit.groups,
      splitStrategy: 'explicit-labels',
      warning:
        !questionText
          ? 'Detected options clearly, but no separate question text was found above them.'
          : null,
      rawLineCount: cleaned.length,
    };
  }

  // Strategy 2: Radio circles / bullet markers on the option lines (question above has NO marker)
  const markerIndices = cleaned
    .map((l, idx) => (l.hadLeadingMarker ? idx : -1))
    .filter((idx) => idx >= 0);

  if (markerIndices.length >= 2 && markerIndices[0] >= 1) {
    const splitIdx = markerIndices[0];
    const questionText = formatQuestionLines(cleaned.slice(0, splitIdx));
    const optionLines = cleaned.slice(splitIdx);
    const { groups } = computeOptionGroups(optionLines);
    return {
      questionText,
      options: groups.map((g) => g.text),
      splitStrategy: 'radio-markers',
      warning:
        groups.length < 2
          ? 'Could not detect multiple separate options cleanly. Please review and adjust manually.'
          : null,
      rawLineCount: cleaned.length,
    };
  }

  // Strategy 3: Question-ending punctuation (`?`, `:` before options, Hindi question ending)
  if (cleaned.length >= 3) {
    let bestQEnd = -1;
    let bestScore = -Infinity;

    for (let i = 0; i < cleaned.length - 2; i++) {
      const text = cleaned[i].text;
      const endsWithQMark = /[?？]$/.test(text);
      const endsWithPromptPunct = /[:：—–-]$/.test(text) && /(which|what|who|when|where|how|find|select|choose|निम्न|कौन|क्या|कब|कहाँ|कैसे|सही|मान)/i.test(text);
      if (!endsWithQMark && !endsWithPromptPunct) continue;

      const remaining = cleaned.length - (i + 1);
      const gapAfter = cleaned[i + 1].bbox.y0 - cleaned[i].bbox.y1;
      const medH = Math.max(8, median(cleaned.map((l) => l.height)));
      let score = endsWithQMark ? 10 : 5;
      score += Math.min(8, gapAfter / medH * 4);
      if (remaining >= 2 && remaining <= 6) score += 4;
      if (remaining === 4) score += 3;

      if (score > bestScore) {
        bestScore = score;
        bestQEnd = i;
      }
    }

    if (bestQEnd >= 0) {
      const questionText = formatQuestionLines(cleaned.slice(0, bestQEnd + 1));
      const { groups } = computeOptionGroups(cleaned.slice(bestQEnd + 1));
      if (groups.length >= 2) {
        return {
          questionText,
          options: groups.map((g) => g.text),
          splitStrategy: 'question-punctuation',
          warning: null,
          rawLineCount: cleaned.length,
        };
      }
    }
  }

  // Strategy 4: Significant vertical gap separating the question block from options below
  if (cleaned.length >= 3) {
    const medH = Math.max(8, median(cleaned.map((l) => l.height)));
    const candidateGaps = cleaned.slice(1).map((line, i) => ({
      splitIdx: i + 1,
      gap: line.bbox.y0 - cleaned[i].bbox.y1,
      remainingLines: cleaned.length - (i + 1),
    }));
    const medGap = median(candidateGaps.map((g) => g.gap));
    const topGapCandidates = candidateGaps
      .filter((g) => g.remainingLines >= 2)
      .sort((a, b) => b.gap - a.gap);

    const bestGap = topGapCandidates[0];
    if (bestGap && bestGap.gap > Math.max(medGap * 1.45, medH * 0.65)) {
      const questionText = formatQuestionLines(cleaned.slice(0, bestGap.splitIdx));
      const { groups } = computeOptionGroups(cleaned.slice(bestGap.splitIdx));
      if (groups.length >= 2) {
        return {
          questionText,
          options: groups.map((g) => g.text),
          splitStrategy: 'vertical-gap',
          warning: null,
          rawLineCount: cleaned.length,
        };
      }
    }
  }

  // Strategy 5: Last-resort heuristic when screenshot has >= 5 compact lines (e.g. 1 question + 4 options)
  if (cleaned.length >= 5) {
    const qLineCount = cleaned.length - 4;
    const questionText = formatQuestionLines(cleaned.slice(0, qLineCount));
    const optionsList = cleaned.slice(qLineCount).map((l) => l.text);
    return {
      questionText,
      options: optionsList,
      splitStrategy: 'heuristic',
      warning:
        'Separated the question and options based on line position. Please verify the split before importing.',
      rawLineCount: cleaned.length,
    };
  }

  // 1–4 lines without clear question/option separation: put all text into Question so nothing is lost
  return {
    questionText: formatQuestionLines(cleaned),
    options: [],
    splitStrategy: 'question-only',
    warning:
      'Extracted all detected text into the Question field because options could not be distinguished automatically. You can split or add options manually below.',
    rawLineCount: cleaned.length,
  };
}

