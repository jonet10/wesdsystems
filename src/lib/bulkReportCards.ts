import { getMention, sortBySubjectOrder } from "@/lib/schoolSubjects";
import type { SchoolSetting } from "@/modules/school/types";

export type BulletinSheetSize = "letter" | "legal";

interface PrintBulkReportCardsOptions {
  reportCards: any[];
  settings: SchoolSetting | null;
  academicYearName?: string | null;
  className?: string | null;
  periodName?: string | null;
  sheetSize?: BulletinSheetSize;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatNumber(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  const n = Number(value);
  if (Number.isNaN(n)) return "";
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, "");
}

const PAGE_DIMENSIONS: Record<BulletinSheetSize, { width: string; height: string; label: string }> = {
  letter: { width: "11in", height: "8.5in", label: "8.5 × 11 paysage" },
  legal: { width: "14in", height: "8.5in", label: "8.5 × 14 paysage" },
};

function buildBulletin(card: any, settings: SchoolSetting | null, academicYearName: string, periodName: string) {
  const orderedSubjects = sortBySubjectOrder(card.subjects || [], (s: any) => s.subject_name);

  const rows = orderedSubjects
    .map((subject: any) => {
      const note = subject.average !== null && subject.average !== undefined ? formatNumber(subject.average) : "-";
      return `<tr>
        <td class="subj">${escapeHtml(subject.subject_name)}</td>
        <td class="num">${formatNumber(subject.coef)}</td>
        <td class="num"><strong>${note}</strong></td>
      </tr>`;
    })
    .join("");

  const totalPoints = formatNumber(card.totalPoints);
  const totalCoef = formatNumber(card.totalCoefficients);
  const moyenne = card.overallAverage !== null && card.overallAverage !== undefined
    ? formatNumber(card.overallAverage)
    : "";
  const mention = getMention(card.overallAverage);

  const logo = settings?.logo_url
    ? `<img class="b-logo" src="${escapeHtml(settings.logo_url)}" alt="Logo" />`
    : "";

  return `<div class="bulletin">
    <div class="b-head">
      ${logo}
      <div class="b-school">${escapeHtml(settings?.name || "Établissement Scolaire")}</div>
      <div class="b-sub">${escapeHtml(settings?.address || "")}${settings?.phone ? ` — Tél : ${escapeHtml(settings.phone)}` : ""}</div>
      <div class="b-title">Bulletin Scolaire
        <small>Année académique : ${escapeHtml(academicYearName || "—")} — ${escapeHtml(periodName || "")}</small>
      </div>
    </div>

    <div class="b-info">
      <div><b>Élève :</b> ${escapeHtml(card.student_name)}</div>
      <div><b>Classe :</b> ${escapeHtml(card.className || "")}</div>
      <div><b>Matricule :</b> ${escapeHtml(card.matricule || "-")}</div>
      <div><b>Rang :</b> ${escapeHtml(card.rank ?? "-")}</div>
    </div>

    <table class="b-table">
      <thead>
        <tr><th class="subj">Disciplines</th><th class="num">Coef.</th><th class="num">Notes</th></tr>
      </thead>
      <tbody>
        ${rows || `<tr><td class="subj" colspan="3">Aucune note disponible</td></tr>`}
        <tr class="total"><td class="subj">Total</td><td class="num">${totalCoef}</td><td class="num">${totalPoints}</td></tr>
        <tr class="avg"><td class="subj">Moyenne générale</td><td class="num">10</td><td class="num">${moyenne}</td></tr>
        <tr class="mention"><td class="subj">Mention</td><td class="num" colspan="2">${escapeHtml(mention)}</td></tr>
      </tbody>
    </table>

    <div class="b-assiduite">
      <span>Abs. non justifiées : <b>${formatNumber(card.absences_count ?? 0)}</b></span>
      <span>Abs. justifiées : <b>${formatNumber(card.excused_absences_count ?? 0)}</b></span>
      <span>Retards : <b>${formatNumber(card.tardiness_count ?? 0)}</b></span>
      <span>Présence : <b>${formatNumber(card.presence_percentage ?? 100)}%</b></span>
      <span>Jours de classe : <b>${formatNumber(card.total_school_days ?? 0)}</b></span>
    </div>

    <div class="b-spacer"></div>

    <div class="b-sign">
      <div>La Direction : _____________________</div>
      <div>Responsable : ______________________</div>
    </div>
  </div>`;
}

/**
 * Ouvre une fenêtre d'impression contenant TOUS les bulletins de la classe,
 * placés 2 par feuille (8.5 × 11 ou 8.5 × 14), avec une marge de 1 cm sur
 * tous les côtés et un trait de coupe au centre (guillotine).
 * L'utilisateur peut ensuite choisir « Enregistrer au format PDF ».
 */
export function printBulkReportCards({
  reportCards,
  settings,
  academicYearName,
  className,
  periodName,
  sheetSize = "letter",
}: PrintBulkReportCardsOptions): boolean {
  if (!reportCards || reportCards.length === 0) return false;

  const dims = PAGE_DIMENSIONS[sheetSize];
  const period = periodName || "";
  const year = academicYearName || "";
  const classLabel = className || reportCards[0]?.className || "";

  const sortedCards = [...reportCards].sort((a, b) =>
    String(a.student_name || "").localeCompare(String(b.student_name || ""), "fr", { sensitivity: "base" })
  );

  const sheets: string[] = [];
  for (let i = 0; i < sortedCards.length; i += 2) {
    const left = buildBulletin(sortedCards[i], settings, year, period);
    const right = sortedCards[i + 1]
      ? buildBulletin(sortedCards[i + 1], settings, year, period)
      : `<div class="bulletin bulletin-empty"></div>`;

    sheets.push(`<div class="sheet">
      <div class="cutline"></div>
      ${left}
      ${right}
    </div>`);
  }

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <title>Bulletins — ${escapeHtml(classLabel)} — ${escapeHtml(period)}</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; }
    body { font-family: "Times New Roman", Times, serif; color: #000; background: #fff; }

    @page { size: ${dims.width} ${dims.height}; margin: 1cm; }

    .paper { width: ${dims.width}; margin: 0 auto 1cm; background: #fff; padding: 1cm; }

    .sheet {
      position: relative;
      display: flex;
      gap: 2cm;
      width: 100%;
      height: 19.5cm;
      overflow: hidden;
      break-inside: avoid;
    }

    .cutline {
      position: absolute;
      top: 0;
      bottom: 0;
      left: 50%;
      border-left: 0.7pt dashed #9ca3af;
      pointer-events: none;
    }

    .bulletin {
      flex: 1 1 0;
      min-width: 0;
      height: 100%;
      border: 1.2pt solid #111;
      padding: 2.5mm 3mm;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .bulletin-empty { border-style: dashed; border-color: #d1d5db; }

    .b-head {
      text-align: center;
      border-bottom: 1.6pt double #111;
      padding-bottom: 1.4mm;
      margin-bottom: 1.4mm;
    }
    .b-logo { height: 9mm; max-width: 60%; object-fit: contain; display: block; margin: 0 auto 0.6mm; }
    .b-school { font-size: 10pt; font-weight: 900; text-transform: uppercase; line-height: 1.1; }
    .b-sub { font-size: 6.4pt; line-height: 1.25; color: #333; }
    .b-title { margin-top: 0.8mm; font-size: 8pt; font-weight: 900; text-transform: uppercase; letter-spacing: 0.12em; }
    .b-title small { display: block; margin-top: 0.3mm; font-size: 6.4pt; font-weight: 400; letter-spacing: 0; text-transform: none; color: #333; }

    .b-info {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.4mm 3mm;
      font-size: 7.1pt;
      margin-bottom: 1.1mm;
    }

    .b-table { width: 100%; border-collapse: collapse; font-size: 7.1pt; }
    .b-table th, .b-table td { border: 0.6pt solid #111; padding: 0.55mm 1mm; line-height: 1.15; }
    .b-table th { background: #ececec; font-size: 6.2pt; text-transform: uppercase; }
    .b-table td.subj { text-align: left; }
    .b-table th.subj { text-align: left; }
    .b-table .num { text-align: center; white-space: nowrap; width: 16%; }
    .b-table tr.total td { background: #f3f3f3; font-weight: 700; }
    .b-table tr.avg td { background: #e6e6e6; font-weight: 900; }
    .b-table tr.mention td { background: #f8f8f8; font-weight: 700; }

    .b-assiduite {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 0.4mm 1.5mm;
      border: 0.6pt solid #111;
      border-top: none;
      padding: 0.7mm 1mm;
      font-size: 6.2pt;
    }

    .b-spacer { flex: 1 1 auto; min-height: 1mm; }

    .b-sign {
      display: flex;
      justify-content: space-between;
      gap: 2mm;
      padding-top: 1.2mm;
      font-size: 7pt;
      font-weight: 700;
      white-space: nowrap;
    }

    .toolbar {
      position: sticky;
      top: 0;
      z-index: 10;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 16px;
      margin-bottom: 16px;
      background: #111827;
      color: #fff;
      font-family: Arial, Helvetica, sans-serif;
      font-size: 13px;
    }
    .toolbar button {
      border: 0;
      border-radius: 6px;
      background: #f59e0b;
      color: #111827;
      font-weight: 700;
      padding: 8px 14px;
      cursor: pointer;
    }

    @media screen {
      body { background: #e5e7eb; padding: 1cm; }
      .paper { box-shadow: 0 2px 12px rgba(0, 0, 0, 0.25); }
    }

    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none !important; }
      .paper { width: auto; margin: 0; padding: 0; box-shadow: none; background: transparent; }
      .sheet { page-break-after: always; break-after: page; }
      .sheet:last-child { page-break-after: auto; break-after: auto; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span>${escapeHtml(classLabel)} — ${escapeHtml(period)} — ${sortedCards.length} bulletin(s) — 2 par feuille (${dims.label})</span>
    <button onclick="window.print()">Imprimer / Enregistrer en PDF</button>
  </div>
  <div class="paper">
    ${sheets.join("\n")}
  </div>
  <script>
    window.addEventListener("load", function () {
      setTimeout(function () { window.print(); }, 400);
    });
  </script>
</body>
</html>`;

  const printWindow = window.open("", "_blank");
  if (!printWindow) return false;
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  return true;
}
