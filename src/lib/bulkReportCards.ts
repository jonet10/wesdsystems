import { jsPDF } from "jspdf";
import { getMention, sortBySubjectOrder } from "@/lib/schoolSubjects";
import type { SchoolSetting } from "@/modules/school/types";

export type BulletinSheetSize = "letter" | "legal";

interface DownloadBulkReportCardsOptions {
  reportCards: any[];
  settings: SchoolSetting | null;
  academicYearName?: string | null;
  className?: string | null;
  periodName?: string | null;
  sheetSize?: BulletinSheetSize;
}

const PAGE_DIMENSIONS: Record<BulletinSheetSize, { width: number; height: number; label: string }> = {
  letter: { width: 279.4, height: 215.9, label: "8.5 × 11 paysage" },
  legal: { width: 355.6, height: 215.9, label: "8.5 × 14 paysage" },
};

/** Marges de 1 cm sur tous les côtés. */
const MARGIN_MM = 10;
/** Espace central entre les deux bulletins (le trait de coupe passe au milieu). */
const CENTER_GAP_MM = 20;

function formatNumber(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  const n = Number(value);
  if (Number.isNaN(n)) return "";
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, "");
}

function sanitizeFileName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

type LoadedLogo = { dataUrl: string; format: "PNG" | "JPEG"; ratio: number };

async function loadLogo(url?: string | null): Promise<LoadedLogo | null> {
  if (!url) return null;
  try {
    const response = await fetch(url, { mode: "cors" });
    if (!response.ok) return null;
    const blob = await response.blob();
    const format: "PNG" | "JPEG" | null = blob.type.includes("png")
      ? "PNG"
      : blob.type.includes("jpeg") || blob.type.includes("jpg")
        ? "JPEG"
        : null;
    if (!format) return null;

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Logo illisible"));
      reader.readAsDataURL(blob);
    });

    const ratio = await new Promise<number>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image.width / Math.max(1, image.height));
      image.onerror = () => reject(new Error("Logo invalide"));
      image.src = dataUrl;
    });

    if (!dataUrl || !Number.isFinite(ratio) || ratio <= 0) return null;
    return { dataUrl, format, ratio };
  } catch {
    return null;
  }
}

function drawBulletin(
  doc: jsPDF,
  x: number,
  y: number,
  width: number,
  height: number,
  card: any,
  settings: SchoolSetting | null,
  logo: LoadedLogo | null,
  academicYearName: string,
  periodName: string,
) {
  const pad = 3;
  const left = x + pad;
  const right = x + width - pad;
  const innerWidth = width - pad * 2;
  const center = x + width / 2;

  doc.setDrawColor(17, 17, 17);
  doc.setTextColor(0, 0, 0);
  doc.setLineWidth(0.35);
  doc.rect(x, y, width, height);

  let cursor = y + pad;

  if (logo) {
    const logoHeight = 8;
    const logoWidth = Math.min(logoHeight * logo.ratio, innerWidth * 0.6);
    try {
      doc.addImage(logo.dataUrl, logo.format, center - logoWidth / 2, cursor, logoWidth, logoHeight);
      cursor += logoHeight + 1.2;
    } catch {
      // Le logo est optionnel : on continue sans lui.
    }
  }

  // ── En-tête ─────────────────────────────────────────────────────────────
  doc.setFont("times", "bold");
  doc.setFontSize(10);
  const schoolLines = doc.splitTextToSize(
    String(settings?.name || "Établissement Scolaire").toUpperCase(),
    innerWidth,
  ) as string[];
  schoolLines.slice(0, 2).forEach((lineText) => {
    cursor += 3.4;
    doc.text(lineText, center, cursor, { align: "center" });
  });

  doc.setFont("times", "normal");
  doc.setFontSize(6.3);
  const address = [settings?.address, settings?.phone ? `Tél : ${settings.phone}` : ""]
    .filter(Boolean)
    .join(" — ");
  if (address) {
    cursor += 3.3;
    doc.text(address, center, cursor, { align: "center" });
  }

  cursor += 3.8;
  doc.setFont("times", "bold");
  doc.setFontSize(8.2);
  doc.setCharSpace(0.35);
  doc.text("BULLETIN SCOLAIRE", center, cursor, { align: "center" });
  doc.setCharSpace(0);

  cursor += 3.1;
  doc.setFont("times", "normal");
  doc.setFontSize(6.3);
  doc.text(
    `Année académique : ${academicYearName || "—"} — ${periodName || ""}`,
    center,
    cursor,
    { align: "center" },
  );

  cursor += 2.1;
  doc.setLineWidth(0.55);
  doc.line(left, cursor, right, cursor);
  doc.setLineWidth(0.15);
  doc.line(left, cursor + 0.75, right, cursor + 0.75);
  cursor += 3.2;

  // ── Informations élève ──────────────────────────────────────────────────
  const infoFont = 7.1;
  const colWidth = innerWidth / 2;
  const infoRow = (label: string, value: string, columnX: number, rowY: number) => {
    doc.setFont("times", "bold");
    doc.setFontSize(infoFont);
    doc.text(`${label} :`, columnX, rowY);
    const labelWidth = doc.getTextWidth(`${label} : `);
    doc.setFont("times", "normal");
    const valueText = String(value || "-");
    const maxWidth = Math.max(8, colWidth - labelWidth - 1.5);
    const fitted = (doc.splitTextToSize(valueText, maxWidth) as string[])[0] || "-";
    doc.text(fitted, columnX + labelWidth + 0.8, rowY);
  };

  infoRow("Élève", card.student_name, left, cursor + 2.9);
  infoRow("Classe", card.className || "", left + colWidth, cursor + 2.9);
  infoRow("Matricule", card.matricule || "-", left, cursor + 7);
  infoRow("Rang", String(card.rank ?? "-"), left + colWidth, cursor + 7);
  cursor += 9.4;

  // ── Tableau des matières ────────────────────────────────────────────────
  const subjects = sortBySubjectOrder(card.subjects || [], (subject: any) => subject.subject_name);
  const rows: any[] =
    subjects.length > 0
      ? subjects
      : [{ subject_name: "Aucune note disponible", coef: "", average: null }];

  const subjectCol = innerWidth * 0.62;
  const coefCol = innerWidth * 0.16;
  const noteCol = innerWidth - subjectCol - coefCol;
  const coefX = left + subjectCol;
  const noteX = left + subjectCol + coefCol;

  const drawRow = (
    rowHeight: number,
    subjectText: string,
    coefText: string,
    noteText: string,
    options: { shade?: number; bold?: boolean; fontSize?: number; noteBold?: boolean } = {},
  ) => {
    const { shade, bold, fontSize = 7.1, noteBold } = options;
    if (shade !== undefined) {
      doc.setFillColor(shade, shade, shade);
      doc.rect(left, cursor, innerWidth, rowHeight, "F");
      doc.setFillColor(255, 255, 255);
    }
    doc.setDrawColor(17, 17, 17);
    doc.setLineWidth(0.18);
    doc.rect(left, cursor, innerWidth, rowHeight);
    doc.line(coefX, cursor, coefX, cursor + rowHeight);
    doc.line(noteX, cursor, noteX, cursor + rowHeight);

    const baseline = cursor + rowHeight / 2 + fontSize * 0.352 * 0.34;

    doc.setFontSize(fontSize);
    doc.setFont("times", bold ? "bold" : "normal");
    doc.text(subjectText, left + 1.5, baseline);
    doc.text(coefText, coefX + coefCol / 2, baseline, { align: "center" });
    doc.setFont("times", bold || noteBold ? "bold" : "normal");
    doc.text(noteText, noteX + noteCol / 2, baseline, { align: "center" });

    cursor += rowHeight;
  };

  drawRow(5.4, "DISCIPLINES", "COEF.", "NOTES", { shade: 236, bold: true, fontSize: 6.2 });

  rows.forEach((subject: any) => {
    const note =
      subject.average !== null && subject.average !== undefined
        ? formatNumber(subject.average)
        : "-";
    drawRow(5.6, String(subject.subject_name || ""), formatNumber(subject.coef), note, {
      noteBold: true,
    });
  });

  drawRow(5.4, "Total", formatNumber(card.totalCoefficients), formatNumber(card.totalPoints), {
    shade: 243,
    bold: true,
    fontSize: 7,
  });

  drawRow(
    5.4,
    "Moyenne générale",
    "10",
    card.overallAverage !== null && card.overallAverage !== undefined
      ? formatNumber(card.overallAverage)
      : "",
    { shade: 230, bold: true, fontSize: 7.2 },
  );

  // Mention : le libellé occupe les deux dernières colonnes.
  const mentionShade = 248;
  doc.setFillColor(mentionShade, mentionShade, mentionShade);
  doc.rect(left, cursor, innerWidth, 5.4, "F");
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(17, 17, 17);
  doc.setLineWidth(0.18);
  doc.rect(left, cursor, innerWidth, 5.4);
  doc.line(coefX, cursor, coefX, cursor + 5.4);
  doc.setFont("times", "bold");
  doc.setFontSize(7);
  doc.text("Mention", left + 1.5, cursor + 5.4 / 2 + 0.84);
  doc.text(getMention(card.overallAverage), coefX + (coefCol + noteCol) / 2, cursor + 5.4 / 2 + 0.84, {
    align: "center",
  });
  cursor += 5.4;

  // ── Assiduité ───────────────────────────────────────────────────────────
  cursor += 1.8;
  const assiduiteHeight = 9.2;
  doc.setDrawColor(17, 17, 17);
  doc.setLineWidth(0.18);
  doc.rect(left, cursor, innerWidth, assiduiteHeight);
  doc.setFont("times", "normal");
  doc.setFontSize(6.1);
  doc.text(
    `Abs. non justifiées : ${formatNumber(card.absences_count ?? 0)}    ` +
      `Abs. justifiées : ${formatNumber(card.excused_absences_count ?? 0)}    ` +
      `Retards : ${formatNumber(card.tardiness_count ?? 0)}`,
    left + 1.5,
    cursor + 3.5,
  );
  doc.text(
    `Présence : ${formatNumber(card.presence_percentage ?? 100)}%    ` +
      `Jours de classe : ${formatNumber(card.total_school_days ?? 0)}`,
    left + 1.5,
    cursor + 7,
  );
  cursor += assiduiteHeight;

  // ── Signatures (uniquement La Direction et Responsable) ─────────────────
  const signatureBaseline = y + height - 6.5;
  doc.setFont("times", "bold");
  doc.setFontSize(7.2);
  doc.text("La Direction : _____________________", left, signatureBaseline);
  doc.text("Responsable : ______________________", right, signatureBaseline, { align: "right" });
}

/**
 * Génère et télécharge directement TOUS les bulletins de la classe en un seul
 * fichier PDF, 2 bulletins par feuille (8.5 × 11 ou 8.5 × 14, paysage),
 * avec 1 cm de marge sur tous les côtés et un trait de coupe central.
 */
export async function downloadBulkReportCardsPdf({
  reportCards,
  settings,
  academicYearName,
  className,
  periodName,
  sheetSize = "letter",
}: DownloadBulkReportCardsOptions): Promise<boolean> {
  if (!reportCards || reportCards.length === 0) return false;

  const dims = PAGE_DIMENSIONS[sheetSize];
  const year = academicYearName || "";
  const period = periodName || "";
  const classLabel = className || reportCards[0]?.className || "";

  const sortedCards = [...reportCards].sort((a, b) =>
    String(a.student_name || "").localeCompare(String(b.student_name || ""), "fr", {
      sensitivity: "base",
    }),
  );

  const logo = await loadLogo(settings?.logo_url);

  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: [dims.width, dims.height],
    compress: true,
  });

  const bulletinWidth = (dims.width - MARGIN_MM * 2 - CENTER_GAP_MM) / 2;
  const bulletinHeight = dims.height - MARGIN_MM * 2;
  const leftX = MARGIN_MM;
  const rightX = MARGIN_MM + bulletinWidth + CENTER_GAP_MM;

  const sheetCount = Math.ceil(sortedCards.length / 2);

  for (let index = 0; index < sheetCount; index += 1) {
    if (index > 0) {
      doc.addPage([dims.width, dims.height], "landscape");
    }

    // Trait de coupe central (guillotine).
    doc.setDrawColor(150, 150, 150);
    doc.setLineWidth(0.25);
    doc.setLineDashPattern([1.8, 1.8], 0);
    doc.line(dims.width / 2, MARGIN_MM, dims.width / 2, dims.height - MARGIN_MM);
    doc.setLineDashPattern([], 0);
    doc.setDrawColor(17, 17, 17);

    const leftCard = sortedCards[index * 2];
    const rightCard = sortedCards[index * 2 + 1];

    drawBulletin(
      doc,
      leftX,
      MARGIN_MM,
      bulletinWidth,
      bulletinHeight,
      leftCard,
      settings,
      logo,
      year,
      period,
    );

    if (rightCard) {
      drawBulletin(
        doc,
        rightX,
        MARGIN_MM,
        bulletinWidth,
        bulletinHeight,
        rightCard,
        settings,
        logo,
        year,
        period,
      );
    } else {
      doc.setDrawColor(190, 190, 190);
      doc.setLineWidth(0.25);
      doc.setLineDashPattern([2, 2], 0);
      doc.rect(rightX, MARGIN_MM, bulletinWidth, bulletinHeight);
      doc.setLineDashPattern([], 0);
      doc.setDrawColor(17, 17, 17);
    }
  }

  const fileName = `Bulletins_${sanitizeFileName(classLabel || "Classe")}_${sanitizeFileName(
    period || "Periode",
  )}_${sheetSize === "legal" ? "8.5x14" : "8.5x11"}.pdf`;

  doc.save(fileName);
  return true;
}
