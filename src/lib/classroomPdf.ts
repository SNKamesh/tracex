import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { LessonPlan, ExtractedMaterial, LessonStep } from "./classroom";

function pdfSafe(value: unknown): string {
  return String(value ?? "")
    .replace(/\r/g, "")
    .replace(/\t/g, " ")
    .replace(/×/g, "x")
    .replace(/≥/g, ">=")
    .replace(/≤/g, "<=")
    .replace(/→/g, " -> ")
    .replace(/−/g, "-")
    .replace(/–|—/g, "-")
    .replace(/π/g, "pi")
    .replace(/ω/g, "omega")
    .replace(/μ/g, "u")
    .replace(/Ω/g, "ohm")
    .replace(/±/g, "+/-")
    .replace(/°/g, " deg")
    .normalize("NFKD")
    .replace(/[^\x20-\x7E\n]/g, "")
    .trim();
}

function wrapText(text: string, maxWidth: number, font: any, size: number): string[] {
  const words = pdfSafe(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? line + " " + word : word;
    if (line && font.widthOfTextAtSize(candidate, size) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

function describeScene(step: LessonStep): string[] {
  const scene = step.visualScene;
  if (!scene) return [];
  if (scene.kind === "flow") {
    const nodeLabels = scene.nodes.map((node) => node.label);
    const edgeLabels = scene.edges.map((edge) => {
      const from = scene.nodes.find((node) => node.id === edge.from)?.label || edge.from;
      const to = scene.nodes.find((node) => node.id === edge.to)?.label || edge.to;
      return from + (edge.label ? " --" + edge.label + "--> " : " -> ") + to;
    });
    return [
      "Visual: " + scene.title,
      "Concept nodes: " + nodeLabels.join(" | "),
      ...(edgeLabels.length ? ["Connections: " + edgeLabels.join("; ")] : []),
    ];
  }
  if (scene.kind === "plot") {
    return [
      "Plot: " + scene.title,
      "Axes: " + scene.xLabel + " vs " + scene.yLabel,
      ...scene.series.map((series) => {
        const points = series.points.slice(0, 12).map((point) => "(" + point.x + ", " + point.y + ")");
        return series.label + ": " + points.join(", ") + (series.points.length > 12 ? " ..." : "");
      }),
    ];
  }
  return [
    "Circuit schematic: " + scene.title,
    "Canvas: " + scene.width + " x " + scene.height,
    "Components: " + scene.components.map((component) => component.kind + (component.label ? " (" + component.label + ")" : "") + (component.state ? " [" + component.state.toUpperCase() + "]" : "")).join("; "),
    "Wire paths: " + scene.wires.length,
  ];;
}

function stepDetails(step: LessonStep): string[] {
  const lines: string[] = [];
  if (step.sourcePages?.length) lines.push("Source PDF pages: " + step.sourcePages.join(", "));
  if (step.explanation) lines.push("Explanation: " + step.explanation);
  step.boardPoints.forEach((point) => lines.push("Teaching point: " + point));
  if (step.equation) lines.push("Equation: " + step.equation);
  if (step.example) lines.push("Example: " + step.example);
  if (step.checkQuestion) lines.push("Check understanding: " + step.checkQuestion);
  if (step.waveform) {
    lines.push("Waveform: " + step.waveform.label);
    lines.push("Input sequence: " + step.waveform.sequence.join(" "));
    lines.push("Levels: " + step.waveform.levels.join(", "));
    lines.push("Convention: " + step.waveform.convention);
  }
  if (step.simulation) {
    lines.push("Interactive model: " + step.simulation.title);
    lines.push("Parameters: R = " + step.simulation.resistanceOhms + " ohm; C = " + step.simulation.capacitanceMicrofarads + " uF; input = " + step.simulation.inputVoltage + " V; frequency = " + step.simulation.frequencyHz + " Hz" +
      (step.simulation.inductanceMilliHenries ? "; L = " + step.simulation.inductanceMilliHenries + " mH" : ""));
  }
  lines.push(...describeScene(step));
  return lines;
}

export async function createLessonPdf(plan: LessonPlan, material: ExtractedMaterial | null): Promise<Blob> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(plan.title);
  pdf.setSubject(plan.subject);
  pdf.setCreator("TraceX Classroom");
  pdf.setProducer("TraceX Classroom - local lesson export");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pageSize: [number, number] = [595.28, 841.89];
  const margin = 48;
  const contentWidth = pageSize[0] - margin * 2;
  let page = pdf.addPage(pageSize);
  let y = pageSize[1] - margin;

  const addPage = () => {
    page = pdf.addPage(pageSize);
    y = pageSize[1] - margin;
  };
  const ensureRoom = (height: number) => {
    if (y - height < margin + 24) addPage();
  };
  const drawParagraph = (value: string, options: { size?: number; font?: any; color?: ReturnType<typeof rgb>; indent?: number; gap?: number } = {}) => {
    const size = options.size ?? 10;
    const font = options.font ?? regular;
    const indent = options.indent ?? 0;
    const lineHeight = size * 1.48;
    const lines = wrapText(value, contentWidth - indent, font, size);
    for (const line of lines) {
      ensureRoom(lineHeight);
      page.drawText(line, { x: margin + indent, y, size, font, color: options.color ?? rgb(0.16, 0.20, 0.28) });
      y -= lineHeight;
    }
    y -= options.gap ?? 4;
  };
  const drawHeading = (value: string, size = 14) => {
    ensureRoom(size * 2.2);
    page.drawText(pdfSafe(value), { x: margin, y, size, font: bold, color: rgb(0.10, 0.22, 0.48) });
    y -= size * 1.7;
  };

  page.drawText("TRACEX CLASSROOM", { x: margin, y, size: 9, font: bold, color: rgb(0.12, 0.35, 0.72) });
  y -= 28;
  for (const line of wrapText(plan.title, contentWidth, bold, 24)) {
    ensureRoom(32);
    page.drawText(line, { x: margin, y, size: 24, font: bold, color: rgb(0.07, 0.15, 0.34) });
    y -= 31;
  }
  drawParagraph(plan.subject, { size: 13, font: bold, color: rgb(0.22, 0.31, 0.48), gap: 10 });
  drawParagraph("Generated: " + new Date().toLocaleString() + " | Lesson generator: " + (plan.source === "local-template" ? "source-matched TraceX lesson template" : plan.source), { size: 9, color: rgb(0.38, 0.42, 0.50) });
  if (material) {
    drawParagraph("Source file: " + material.name, { size: 9, color: rgb(0.38, 0.42, 0.50) });
    drawParagraph("Source type: " + material.kind + " | Pages/slides: " + material.pagesOrSlides + " | Extracted characters: " + material.text.length.toLocaleString(), { size: 9, color: rgb(0.38, 0.42, 0.50), gap: 12 });
  }
  page.drawLine({ start: { x: margin, y }, end: { x: pageSize[0] - margin, y }, thickness: 1, color: rgb(0.82, 0.86, 0.92) });
  y -= 24;

  plan.steps.forEach((step, index) => {
    drawHeading("STEP " + (index + 1) + " - " + step.title, 14);
    for (const detail of stepDetails(step)) {
      const isTeachingPoint = detail.startsWith("Teaching point:");
      const isSpecial = /^(Equation:|Example:|Check understanding:|Plot:|Visual:|Interactive model:)/.test(detail);
      drawParagraph((isTeachingPoint ? "- " : "") + detail, {
        size: 9.5,
        font: isSpecial ? bold : regular,
        indent: isTeachingPoint ? 10 : 0,
        gap: 3,
      });
    }
    y -= 8;
  });

  const embeddedSourcePages = new Set<number>();
  for (const step of plan.steps) {
    for (const pageNumber of step.sourcePages || []) {
      if (embeddedSourcePages.has(pageNumber)) continue;
      const preview = material?.pageImages?.find((item) => item.page === pageNumber);
      if (!preview) continue;
      const encoded = preview.dataUrl.split(",")[1];
      if (!encoded) continue;
      try {
        const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
        const image = await pdf.embedJpg(bytes);
        const imagePage = pdf.addPage(pageSize);
        const maxWidth = pageSize[0] - margin * 2;
        const maxHeight = pageSize[1] - margin * 2 - 34;
        const scale = Math.min(maxWidth / image.width, maxHeight / image.height);
        const width = image.width * scale;
        const height = image.height * scale;
        imagePage.drawText("ORIGINAL SOURCE PAGE " + pageNumber, {
          x: margin, y: pageSize[1] - margin, size: 11, font: bold, color: rgb(0.10, 0.22, 0.48),
        });
        imagePage.drawImage(image, {
          x: (pageSize[0] - width) / 2,
          y: margin + 8,
          width,
          height,
        });
        embeddedSourcePages.add(pageNumber);
      } catch {
        // Preserve the written lesson if a browser cannot decode one page preview.
      }
    }
  }

  const pages = pdf.getPages();
  pages.forEach((currentPage, index) => {
    currentPage.drawLine({ start: { x: margin, y: 34 }, end: { x: pageSize[0] - margin, y: 34 }, thickness: 0.6, color: rgb(0.86, 0.88, 0.91) });
    currentPage.drawText("Generated locally by TraceX Classroom | Interactive controls are static in this PDF", {
      x: margin, y: 20, size: 7, font: regular, color: rgb(0.48, 0.51, 0.57),
    });
    currentPage.drawText("Page " + (index + 1) + " of " + pages.length, {
      x: pageSize[0] - margin - 62, y: 20, size: 7, font: regular, color: rgb(0.48, 0.51, 0.57),
    });
  });

  return new Blob([await pdf.save()], { type: "application/pdf" });
}
