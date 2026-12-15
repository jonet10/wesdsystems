import { jsPDF } from "jspdf";
import { getMention, sortBySubjectOrder } from "@/lib/schoolSubjects";
import { fitLogoBox, loadPdfLogo, type LoadedLogo } from "@/lib/pdf-logo";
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

/** Constantes de mise en page interne du bulletin (mm). */
const PAD_MM = 3;
const LOGO_MAX_HEIGHT_MM = 10;
const LOGO_GAP_MM = 1.4;
const SCHOOL_LINE_MM = 3.4;
const ADDRESS_STEP_MM = 3.3;
const TITLE_STEP_MM = 3.8;
const YEAR_STEP_MM = 3.1;
const RULE_STEP_MM = 2.1 + 3.2;
const INFO_BLOCK_MM = 13.6;
const TABLE_HEADER_MM = 5.4;
const TABLE_SUMMARY_MM = 5.4 * 3;
const ASSIDUITE_BLOCK_MM = 1.8 + 9.2;
const OBSERVATIONS_GAP_MM = 2;
const OBSERVATIONS_HEIGHT_MM = 15;
/** Espace entre le bloc d'observations (ou assiduité) et la ligne de signature. */
const SIGNATURE_GAP_MM = 8.5;
/** Distance entre la ligne de signature et le bas du cadre. */
const SIGNATURE_BOTTOM_MM = 5.5;
const ROW_MIN_MM = 2.8;
const ROW_IDEAL_MM = 6.2;
const ROW_MAX_MM = 6.8;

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

function buildAddress(settings: SchoolSetting | null): string {
  return [settings?.address, settings?.phone ? `Tél : ${settings.phone}` : ""]
    .filter(Boolean)
    .join(" — ");
}

interface BulletinLayout {
  frameHeight: number;
  rowHeight: number;
  subjects: any[];
  schoolLines: string[];
  address: string;
  logoBox: { width: number; height: number };
}

/**
 * Calcule la hauteur réelle du bulletin : le cadre se termine juste sous les
 * signatures, sans grand blanc entre le tableau et celles-ci. La hauteur des
 * lignes s'adapte au nombre de matières pour ne jamais déborder.
 */
function buildLayout(
  doc: jsPDF,
  card: any,
  width: number,
  settings: SchoolSetting | null,
  logo: LoadedLogo | null,
  maxHeight: number,
): BulletinLayout {
  const innerWidth = width - PAD_MM * 2;
  const logoBox = fitLogoBox(logo, innerWidth, LOGO_MAX_HEIGHT_MM);

  doc.setFont("times", "bold");
  doc.setFontSize(10);
  const schoolLines = (
    doc.splitTextToSize(
      String(settings?.name || "Établissement Scolaire").toUpperCase(),
      innerWidth,
    ) as string[]
  ).slice(0, 2);

  const address = buildAddress(settings);
  const subjects = sortBySubjectOrder(card.subjects || [], (subject: any) => subject.subject_name);
  const rowCount = Math.max(1, subjects.length);

  const fixedHeight =
    PAD_MM +
    (logoBox.height > 0 ? logoBox.height + LOGO_GAP_MM : 0) +
    schoolLines.length * SCHOOL_LINE_MM +
    (address ? ADDRESS_STEP_MM : 0) +
    TITLE_STEP_MM +
    YEAR_STEP_MM +
    RULE_STEP_MM +
    INFO_BLOCK_MM +
    TABLE_HEADER_MM +
    TABLE_SUMMARY_MM +
    ASSIDUITE_BLOCK_MM +
    OBSERVATIONS_GAP_MM +
    OBSERVATIONS_HEIGHT_MM +
    SIGNATURE_GAP_MM +
    SIGNATURE_BOTTOM_MM;

  const availableForRows = Math.max(ROW_MIN_MM * rowCount, maxHeight - fixedHeight);
  const rowHeight = Math.max(
    ROW_MIN_MM,
    Math.min(ROW_MAX_MM, availableForRows / rowCount, ROW_IDEAL_MM),
  );

  // Hauteur réelle compacte : le cadre se termine juste sous les signatures
  // sans laisser un grand espace vide sur les classes à peu de matières.
  const naturalHeight = fixedHeight + rowCount * rowHeight;
  const frameHeight = Math.min(maxHeight, Math.max(naturalHeight, 105));

  return {
    frameHeight,
    rowHeight,
    subjects,
    schoolLines,
    address,
    logoBox,
  };
}

function drawBulletin(
  doc: jsPDF,
  x: number,
  y: number,
  width: number,
  frameHeight: number,
  card: any,
  settings: SchoolSetting | null,
  logo: LoadedLogo | null,
  academicYearName: string,
  periodName: string,
  layout: BulletinLayout,
) {
  const pad = PAD_MM;
  const left = x + pad;
  const right = x + width - pad;
  const innerWidth = width - pad * 2;
  const center = x + width / 2;

  doc.setDrawColor(17, 17, 17);
  doc.setTextColor(0, 0, 0);
  doc.setLineWidth(0.35);
  doc.rect(x, y, width, frameHeight);

  let cursor = y + pad;

  // ── Logo, au-dessus de l'en-tête ────────────────────────────────────────
  if (logo && layout.logoBox.height > 0) {
    try {
      doc.addImage(
        logo.dataUrl,
        logo.format,
        center - layout.logoBox.width / 2,
        cursor,
        layout.logoBox.width,
        layout.logoBox.height,
      );
      cursor += layout.logoBox.height + LOGO_GAP_MM;
    } catch {
      // Le logo est optionnel : on continue sans lui.
    }
  }

  // ── En-tête ─────────────────────────────────────────────────────────────
  doc.setFont("times", "bold");
  doc.setFontSize(10);
  layout.schoolLines.forEach((lineText) => {
    cursor += SCHOOL_LINE_MM;
    doc.text(lineText, center, cursor, { align: "center" });
  });

  doc.setFont("times", "normal");
  doc.setFontSize(6.3);
  if (layout.address) {
    cursor += ADDRESS_STEP_MM;
    doc.text(layout.address, center, cursor, { align: "center" });
  }

  cursor += TITLE_STEP_MM;
  doc.setFont("times", "bold");
  doc.setFontSize(8.2);
  doc.setCharSpace(0.35);
  doc.text("BULLETIN SCOLAIRE", center, cursor, { align: "center" });
  doc.setCharSpace(0);

  cursor += YEAR_STEP_MM;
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

  // ── Informations élève (centrées comme l'en-tête) ──────────────────────
  const infoFont = 7.1;
  type InfoSegment = { label: string; value: string };

  const drawInfoLine = (segments: InfoSegment[], rowY: number) => {
    const separator = "      ";
    doc.setFontSize(infoFont);

    const widths = segments.map((segment) => {
      const labelText = `${segment.label} : `;
      const valueText = String(segment.value || "-");
      doc.setFont("times", "bold");
      const labelWidth = doc.getTextWidth(labelText);
      doc.setFont("times", "normal");
      const valueWidth = doc.getTextWidth(valueText);
      return { labelText, valueText, labelWidth, valueWidth };
    });

    doc.setFont("times", "normal");
    const separatorWidth = doc.getTextWidth(separator);
    const totalWidth =
      widths.reduce((sum, item) => sum + item.labelWidth + item.valueWidth, 0) +
      separatorWidth * Math.max(0, widths.length - 1);

    let x = center - totalWidth / 2;
    widths.forEach((item, index) => {
      doc.setFont("times", "bold");
      doc.text(item.labelText, x, rowY);
      x += item.labelWidth;
      doc.setFont("times", "normal");
      doc.text(item.valueText, x, rowY);
      x += item.valueWidth;
      if (index < widths.length - 1) x += separatorWidth;
    });
  };

  drawInfoLine([{ label: "Élève", value: card.student_name }], cursor + 3.6);
  drawInfoLine([{ label: "Classe", value: card.className || "" }], cursor + 7.8);
  drawInfoLine(
    [
      { label: "Matricule", value: card.matricule || "-" },
      { label: "Rang", value: String(card.rank ?? "-") },
    ],
    cursor + 12,
  );
  cursor += INFO_BLOCK_MM;

  // ── Tableau des matières ────────────────────────────────────────────────
  const rows: any[] =
    layout.subjects.length > 0
      ? layout.subjects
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

  drawRow(TABLE_HEADER_MM, "DISCIPLINES", "COEF.", "NOTES", {
    shade: 236,
    bold: true,
    fontSize: 6.2,
  });

  rows.forEach((subject: any) => {
    const note =
      subject.average !== null && subject.average !== undefined
        ? formatNumber(subject.average)
        : "-";
    drawRow(
      layout.rowHeight,
      String(subject.subject_name || ""),
      formatNumber(subject.coef),
      note,
      {
        noteBold: true,
        // Le texte suit la hauteur de ligne pour rester lisible même avec
        // beaucoup de matières.
        fontSize: Math.max(5, Math.min(7.1, layout.rowHeight * 2.3)),
      },
    );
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

  // ── Observations (bloc compact entre assiduité et signatures) ─────────────
  const signatureBaseline = y + frameHeight - SIGNATURE_BOTTOM_MM;
  const observationsTop = cursor + OBSERVATIONS_GAP_MM;
  const observationsBottom = Math.min(
    observationsTop + OBSERVATIONS_HEIGHT_MM,
    signatureBaseline - SIGNATURE_GAP_MM + 2,
  );
  const observationsHeight = observationsBottom - observationsTop;

  if (observationsHeight >= 9) {
    doc.setDrawColor(17, 17, 17);
    doc.setLineWidth(0.22);
    doc.rect(left, observationsTop, innerWidth, observationsHeight);

    doc.setFont("times", "bold");
    doc.setFontSize(6.6);
    doc.text("Observations :", left + 1.5, observationsTop + 3.4);

    // Lignes régulières pour les remarques du titulaire.
    doc.setDrawColor(140, 140, 140);
    doc.setLineWidth(0.12);
    const firstLineY = observationsTop + 7.2;
    for (let lineY = firstLineY; lineY <= observationsBottom - 1.8; lineY += 4.8) {
      doc.line(left + 1.5, lineY, right - 1.5, lineY);
    }
    doc.setDrawColor(17, 17, 17);
  }

  // ── Signatures (uniquement La Direction et Responsable) ─────────────────
  doc.setFont("times", "bold");
  doc.setFontSize(7.2);
  doc.text("La Direction : ___________________", left, signatureBaseline);
  doc.text("Responsable : ____________________", right, signatureBaseline, { align: "right" });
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

  const logo = await loadPdfLogo(settings?.logo_url);

  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: [dims.width, dims.height],
    compress: true,
  });

  const bulletinWidth = (dims.width - MARGIN_MM * 2 - CENTER_GAP_MM) / 2;
  const maxBulletinHeight = dims.height - MARGIN_MM * 2;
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

    const leftLayout = buildLayout(
      doc,
      leftCard,
      bulletinWidth,
      settings,
      logo,
      maxBulletinHeight,
    );
    const rightLayout = rightCard
      ? buildLayout(doc, rightCard, bulletinWidth, settings, logo, maxBulletinHeight)
      : null;

    // Les deux bulletins d'une même feuille partagent la même hauteur : les
    // signatures restent alignées après la découpe.
    const frameHeight = Math.max(
      leftLayout.frameHeight,
      rightLayout?.frameHeight ?? 0,
    );

    drawBulletin(
      doc,
      leftX,
      MARGIN_MM,
      bulletinWidth,
      frameHeight,
      leftCard,
      settings,
      logo,
      year,
      period,
      leftLayout,
    );

    if (rightCard && rightLayout) {
      drawBulletin(
        doc,
        rightX,
        MARGIN_MM,
        bulletinWidth,
        frameHeight,
        rightCard,
        settings,
        logo,
        year,
        period,
        rightLayout,
      );
    } else {
      doc.setDrawColor(190, 190, 190);
      doc.setLineWidth(0.25);
      doc.setLineDashPattern([2, 2], 0);
      doc.rect(rightX, MARGIN_MM, bulletinWidth, frameHeight);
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
