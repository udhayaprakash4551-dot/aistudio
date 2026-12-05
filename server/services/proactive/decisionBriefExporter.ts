import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';
import type { DecisionBrief } from './proactiveTypes.ts';

/**
 * Normalizes strings to safe WinAnsi characters for StandardFonts PDF rendering.
 */
function sanitizePdfText(input: string): string {
  return (input ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ');
}

export function buildSafeBriefFileName(title: string, ext: 'md' | 'pdf'): string {
  const slug = (title || 'decision-brief')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return `echo-decision-brief-${slug || 'report'}.${ext}`;
}

export function renderDecisionBriefMarkdown(brief: DecisionBrief): string {
  const lines: string[] = [];

  lines.push(`# Decision Brief: ${brief.title}`);
  lines.push('');
  lines.push(`- **Topic:** ${brief.topic}`);
  lines.push(`- **Generated:** ${new Date(brief.createdAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`);
  lines.push(`- **Platform:** Echo — Proactive & Decision Intelligence`);
  lines.push('');

  lines.push('## 1. Decision Summary');
  lines.push('');
  lines.push(brief.executiveSummary);
  lines.push('');

  lines.push('## 2. Background & Context');
  lines.push('');
  lines.push(brief.background);
  lines.push('');

  lines.push('## 3. Available Options');
  lines.push('');
  if (brief.availableOptions.length === 0) {
    lines.push('_No explicit alternative options documented in the source library._');
  } else {
    for (const opt of brief.availableOptions) {
      lines.push(`### ${opt.name} (${opt.status})`);
      lines.push('');
      lines.push(opt.summary);
      if (opt.pros.length > 0) {
        lines.push('');
        lines.push('**Strengths:**');
        for (const p of opt.pros) lines.push(`- ${p}`);
      }
      if (opt.cons.length > 0) {
        lines.push('');
        lines.push('**Trade-offs:**');
        for (const c of opt.cons) lines.push(`- ${c}`);
      }
      lines.push('');
    }
  }

  lines.push('## 4. Rejected Alternatives');
  lines.push('');
  if (brief.rejectedAlternatives.length === 0) {
    lines.push('_No rejected alternatives recorded across the analyzed documents._');
  } else {
    for (const rej of brief.rejectedAlternatives) {
      lines.push(`- **${rej.option}** — ${rej.reason} _(Source: ${rej.sourceCitation})_`);
    }
  }
  lines.push('');

  lines.push('## 5. Supporting Evidence & Citations');
  lines.push('');
  if (brief.supportingEvidence.length === 0) {
    lines.push('_No supporting citations attached._');
  } else {
    for (const ev of brief.supportingEvidence) {
      lines.push(`- **${ev.claim}**`);
      lines.push(`  - Source: \`${ev.documentName}\` (${ev.sourceReference})`);
      if (ev.excerpt) {
        lines.push(`  - Excerpt: "${ev.excerpt}"`);
      }
    }
  }
  lines.push('');

  lines.push('## 6. Assumptions & Premise Verification');
  lines.push('');
  if (brief.assumptions.length === 0) {
    lines.push('_No explicit assumptions recorded for this topic._');
  } else {
    for (const asm of brief.assumptions) {
      lines.push(`- **[${asm.status}]** ${asm.statement}`);
      lines.push(`  - Assessment: ${asm.explanation}`);
      lines.push(`  - Citation: ${asm.sourceCitation}`);
    }
  }
  lines.push('');

  lines.push('## 7. Risks & Mitigations');
  lines.push('');
  if (brief.risks.length === 0) {
    lines.push('_No specific risks documented._');
  } else {
    for (const risk of brief.risks) {
      lines.push(`- **[${risk.severity} RISK]** ${risk.risk}`);
      lines.push(`  - Mitigation: ${risk.mitigation}`);
    }
  }
  lines.push('');

  lines.push('## 8. Recommended Next Steps');
  lines.push('');
  if (brief.nextSteps.length === 0) {
    lines.push('_No follow-up actions specified._');
  } else {
    for (const step of brief.nextSteps) {
      lines.push(`1. **[${step.priority}]** ${step.step} _(Owner: ${step.ownerHint})_`);
    }
  }
  lines.push('');

  return lines.join('\n');
}

function wrapTextLines(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const clean = sanitizePdfText(text);
  const paragraphs = clean.split('\n');
  const wrapped: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      wrapped.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) wrapped.push(current);
        // Handle single very long token gracefully
        if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, fontSize) <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) wrapped.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) wrapped.push(current);
  }

  return wrapped;
}

export async function renderDecisionBriefPdf(brief: DecisionBrief): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(sanitizePdfText(`Decision Brief: ${brief.title}`));
  pdfDoc.setAuthor('Echo — Proactive & Decision Intelligence');
  pdfDoc.setCreationDate(new Date(brief.createdAt));

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 612; // US Letter
  const pageHeight = 792;
  const marginX = 50;
  const marginTop = 54;
  const marginBottom = 52;
  const contentWidth = pageWidth - marginX * 2;

  const inkPrimary = rgb(0.06, 0.09, 0.16);
  const inkSecondary = rgb(0.28, 0.34, 0.42);
  const inkAccent = rgb(0.15, 0.39, 0.92);
  const borderLight = rgb(0.86, 0.89, 0.93);

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - marginTop;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY - neededHeight < marginBottom) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      cursorY = pageHeight - marginTop;
    }
  };

  const drawTextBlock = (
    text: string,
    opts: {
      font?: PDFFont;
      size?: number;
      color?: ReturnType<typeof rgb>;
      indent?: number;
      lineGap?: number;
      spaceAfter?: number;
    } = {}
  ) => {
    const font = opts.font ?? fontRegular;
    const size = opts.size ?? 10;
    const color = opts.color ?? inkPrimary;
    const indent = opts.indent ?? 0;
    const lineHeight = size + (opts.lineGap ?? 4.5);
    const lines = wrapTextLines(text, font, size, contentWidth - indent);

    for (const line of lines) {
      ensureSpace(lineHeight);
      if (line.length > 0) {
        page.drawText(line, {
          x: marginX + indent,
          y: cursorY - size,
          size,
          font,
          color,
        });
      }
      cursorY -= lineHeight;
    }
    if (opts.spaceAfter) {
      cursorY -= opts.spaceAfter;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(34);
    cursorY -= 8;
    page.drawLine({
      start: { x: marginX, y: cursorY },
      end: { x: pageWidth - marginX, y: cursorY },
      thickness: 0.75,
      color: borderLight,
    });
    cursorY -= 14;
    drawTextBlock(title, {
      font: fontBold,
      size: 12,
      color: inkPrimary,
      spaceAfter: 4,
    });
  };

  // Document Title Banner
  drawTextBlock('ECHO  |  DECISION BRIEF', {
    font: fontBold,
    size: 9,
    color: inkAccent,
    spaceAfter: 4,
  });
  drawTextBlock(brief.title, {
    font: fontBold,
    size: 18,
    color: inkPrimary,
    lineGap: 5,
    spaceAfter: 6,
  });
  const dateLabel = new Date(brief.createdAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  drawTextBlock(
    `Topic: ${brief.topic}   |   Generated: ${dateLabel}   |   Sources: ${brief.sourceDocumentIds.length} document(s)`,
    {
      font: fontRegular,
      size: 9,
      color: inkSecondary,
      spaceAfter: 8,
    }
  );

  // 1. Summary & Background
  drawSectionHeading('1. Decision Summary & Background');
  drawTextBlock(brief.executiveSummary, { size: 10, spaceAfter: 6 });
  drawTextBlock(brief.background, { size: 9.5, color: inkSecondary, spaceAfter: 6 });

  // 2. Available Options
  drawSectionHeading('2. Available Options');
  if (brief.availableOptions.length === 0) {
    drawTextBlock('No explicit options documented in the analyzed files.', {
      size: 9.5,
      color: inkSecondary,
      spaceAfter: 4,
    });
  } else {
    for (const opt of brief.availableOptions) {
      drawTextBlock(`${opt.name}  [${opt.status}]`, {
        font: fontBold,
        size: 10,
        spaceAfter: 2,
      });
      drawTextBlock(opt.summary, { size: 9.5, indent: 8, spaceAfter: 2 });
      if (opt.pros.length > 0) {
        drawTextBlock(`Strengths: ${opt.pros.join('; ')}`, {
          size: 9,
          color: inkSecondary,
          indent: 12,
          spaceAfter: 2,
        });
      }
      if (opt.cons.length > 0) {
        drawTextBlock(`Trade-offs: ${opt.cons.join('; ')}`, {
          size: 9,
          color: inkSecondary,
          indent: 12,
          spaceAfter: 5,
        });
      }
    }
  }

  // 3. Rejected Alternatives
  drawSectionHeading('3. Rejected Alternatives');
  if (brief.rejectedAlternatives.length === 0) {
    drawTextBlock('No rejected alternatives found across source documents.', {
      size: 9.5,
      color: inkSecondary,
      spaceAfter: 4,
    });
  } else {
    for (const rej of brief.rejectedAlternatives) {
      drawTextBlock(`* ${rej.option}: ${rej.reason}`, {
        size: 9.5,
        indent: 6,
        spaceAfter: 1,
      });
      drawTextBlock(`Source: ${rej.sourceCitation}`, {
        size: 8.5,
        color: inkSecondary,
        indent: 14,
        spaceAfter: 4,
      });
    }
  }

  // 4. Supporting Evidence & Citations
  drawSectionHeading('4. Supporting Evidence & Citations');
  if (brief.supportingEvidence.length === 0) {
    drawTextBlock('No supporting evidence items recorded.', {
      size: 9.5,
      color: inkSecondary,
      spaceAfter: 4,
    });
  } else {
    for (const ev of brief.supportingEvidence) {
      drawTextBlock(`* ${ev.claim}`, { font: fontBold, size: 9.5, indent: 6, spaceAfter: 1 });
      drawTextBlock(`Citation: ${ev.documentName} (${ev.sourceReference})`, {
        size: 8.5,
        color: inkAccent,
        indent: 14,
        spaceAfter: 1,
      });
      if (ev.excerpt) {
        drawTextBlock(`"${ev.excerpt}"`, {
          size: 8.5,
          color: inkSecondary,
          indent: 14,
          spaceAfter: 5,
        });
      }
    }
  }

  // 5. Assumptions & Premise Verification
  drawSectionHeading('5. Assumptions & Premise Verification');
  if (brief.assumptions.length === 0) {
    drawTextBlock('No assumptions identified for this decision.', {
      size: 9.5,
      color: inkSecondary,
      spaceAfter: 4,
    });
  } else {
    for (const asm of brief.assumptions) {
      drawTextBlock(`[${asm.status}] ${asm.statement}`, {
        font: fontBold,
        size: 9.5,
        indent: 6,
        spaceAfter: 1,
      });
      drawTextBlock(`${asm.explanation} (Source: ${asm.sourceCitation})`, {
        size: 8.8,
        color: inkSecondary,
        indent: 14,
        spaceAfter: 5,
      });
    }
  }

  // 6. Risks & Next Steps
  drawSectionHeading('6. Risks & Recommended Next Steps');
  if (brief.risks.length > 0) {
    drawTextBlock('Key Risks:', { font: fontBold, size: 9.5, spaceAfter: 2 });
    for (const r of brief.risks) {
      drawTextBlock(`* [${r.severity}] ${r.risk} — Mitigation: ${r.mitigation}`, {
        size: 9,
        indent: 8,
        spaceAfter: 3,
      });
    }
    cursorY -= 4;
  }
  if (brief.nextSteps.length > 0) {
    drawTextBlock('Next Steps:', { font: fontBold, size: 9.5, spaceAfter: 2 });
    brief.nextSteps.forEach((s, idx) => {
      drawTextBlock(
        `${idx + 1}. [${s.priority}] ${s.step} (Owner: ${s.ownerHint})`,
        {
          size: 9,
          indent: 8,
          spaceAfter: 3,
        }
      );
    });
  }

  // Add clean page numbers to all pages
  const pages = pdfDoc.getPages();
  pages.forEach((p, idx) => {
    const footerText = `Echo Decision Brief  |  Page ${idx + 1} of ${pages.length}`;
    p.drawText(footerText, {
      x: marginX,
      y: 26,
      size: 8,
      font: fontRegular,
      color: inkSecondary,
    });
  });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
