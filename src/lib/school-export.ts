import jsPDF from "jspdf";
import { autoTable } from "jspdf-autotable";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import type { SchoolSetting } from "@/modules/school/types";
import { fitLogoBox, loadPdfLogo } from "@/lib/pdf-logo";
import * as XLSX from "xlsx";

export interface ExportColumn {
  header: string;
  accessorKey: string;
  cell?: (item: any) => string;
}

export const getBase64ImageFromUrl = async (imageUrl: string): Promise<string> => {
  const res = await fetch(imageUrl);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};

export const exportToPDF = async (
  title: string,
  data: any[],
  columns: ExportColumn[],
  settings: SchoolSetting | null,
  academicYearName: string | null,
  userName: string = "Système",
  footerSummary?: string,
  orientation: "p" | "l" = "p"
) => {
  const doc = new jsPDF(orientation, "pt", "a4");
  const pageWidth = doc.internal.pageSize.width;

  let currentY = 40;

  // ── Logo au-dessus de l'en-tête ─────────────────────────────────────────
  const logo = await loadPdfLogo(settings?.logo_url);
  if (logo) {
    const box = fitLogoBox(logo, pageWidth - 80, 60, 0.3);
    try {
      doc.addImage(
        logo.dataUrl,
        logo.format,
        (pageWidth - box.width) / 2,
        currentY,
        box.width,
        box.height,
      );
      currentY += box.height + 8;
    } catch (e) {
      console.error("Failed to load logo", e);
    }
  }

  // ── En-tête ─────────────────────────────────────────────────────────────
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text(settings?.name || "ÉTABLISSEMENT SCOLAIRE", pageWidth / 2, currentY + 12, {
    align: "center",
  });

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  let headerY = currentY + 26;
  if (settings?.address) { doc.text(`Adresse: ${settings.address}`, pageWidth / 2, headerY, { align: "center" }); headerY += 12; }
  if (settings?.phone) { doc.text(`Téléphone: ${settings.phone}`, pageWidth / 2, headerY, { align: "center" }); headerY += 12; }
  if (settings?.email) { doc.text(`Email: ${settings.email}`, pageWidth / 2, headerY, { align: "center" }); headerY += 12; }
  if (academicYearName) { doc.text(`Année Académique: ${academicYearName}`, pageWidth / 2, headerY, { align: "center" }); headerY += 12; }

  currentY = Math.max(currentY, headerY + 8);

  // Divider
  doc.setLineWidth(1);
  doc.line(40, currentY, pageWidth - 40, currentY);
  currentY += 20;

  // Title
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text(title.toUpperCase(), pageWidth / 2, currentY, { align: "center" });
  currentY += 20;

  // Table
  const tableData = data.map(item => 
    columns.map(col => col.cell ? col.cell(item) : String(item[col.accessorKey] || "-"))
  );

  autoTable(doc, {
    startY: currentY,
    head: [columns.map(col => col.header)],
    body: tableData,
    theme: 'grid',
    headStyles: { fillColor: [41, 128, 185], textColor: 255 },
    styles: { fontSize: 9, cellPadding: 4 },
    margin: { top: 40, right: 40, bottom: 40, left: 40 },
    didDrawPage: (data: any) => {
      const str = "Page " + (doc.internal as any).getNumberOfPages();
      const dateStr = `Imprimé le: ${format(new Date(), "dd/MM/yyyy à HH:mm", { locale: fr })}`;
      const userStr = `Par: ${userName}`;
      const footerY = doc.internal.pageSize.height - 20;
      
      doc.setFontSize(8);
      doc.setFont("helvetica", "italic");
      doc.text(dateStr, 40, footerY);
      doc.text(userStr, pageWidth / 2, footerY, { align: "center" });
      doc.text(str, pageWidth - 40, footerY, { align: "right" });
    }
  });

  // Footer summary
  if (footerSummary) {
    const finalY = (doc as any).lastAutoTable.finalY + 10 || currentY + 20;
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text(footerSummary, 40, finalY);
  }

  doc.save(`${title.replace(/\s+/g, '_').toLowerCase()}.pdf`);
};

export const printDocument = (
  title: string,
  data: any[],
  columns: ExportColumn[],
  settings: SchoolSetting | null,
  academicYearName: string | null,
  userName: string = "Système",
  footerSummary?: string
) => {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return;

  const tableHeaders = columns.map(c => `<th>${c.header}</th>`).join('');
  const tableRows = data.map(item => {
    return `<tr>${columns.map(col => `<td>${col.cell ? col.cell(item) : (item[col.accessorKey] || "-")}</td>`).join('')}</tr>`;
  }).join('');

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>${title}</title>
        <style>
          body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; padding: 20px; color: #333; }
          .header { text-align: center; margin-bottom: 20px; border-bottom: 2px solid #333; padding-bottom: 20px; }
          .logo { max-width: 100px; max-height: 100px; margin-bottom: 10px; }
          .school-name { font-size: 24px; font-weight: bold; margin: 0 0 10px 0; }
          .school-info { font-size: 14px; margin: 5px 0; color: #555; }
          .title { text-align: center; font-size: 20px; font-weight: bold; margin: 20px 0; text-transform: uppercase; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
          th, td { border: 1px solid #ddd; padding: 8px 12px; text-align: left; font-size: 12px; }
          th { background-color: #f4f4f4; font-weight: bold; }
          tr:nth-child(even) { background-color: #f9f9f9; }
          .footer { margin-top: 40px; border-top: 1px solid #ddd; padding-top: 10px; display: flex; justify-content: space-between; font-size: 10px; color: #777; font-style: italic; }
          @media print {
            body { padding: 0; }
            .footer { position: fixed; bottom: 0; width: 100%; background: white; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          ${settings?.logo_url ? `<img src="${settings.logo_url}" class="logo" />` : ''}
          <h1 class="school-name">${settings?.name || "ÉTABLISSEMENT SCOLAIRE"}</h1>
          ${settings?.address ? `<p class="school-info">Adresse: ${settings.address}</p>` : ''}
          ${settings?.phone ? `<p class="school-info">Téléphone: ${settings.phone}</p>` : ''}
          ${settings?.email ? `<p class="school-info">Email: ${settings.email}</p>` : ''}
          ${academicYearName ? `<p class="school-info">Année Académique: ${academicYearName}</p>` : ''}
        </div>
        
        <div class="title">${title}</div>
        
        <table>
          <thead><tr>${tableHeaders}</tr></thead>
          <tbody>${tableRows}</tbody>
        </table>
        
        ${footerSummary ? `<div style="margin: 10px 0; padding: 8px; background: #f0f0f0; border-radius: 4px; font-size: 13px; font-weight: bold; text-align: center;">${footerSummary}</div>` : ""}
        <div class="footer">
          <div>Imprimé le: ${format(new Date(), "dd/MM/yyyy à HH:mm", { locale: fr })}</div>
          <div>Généré par: ${userName}</div>
        </div>
        
        <script>
          window.onload = () => {
            setTimeout(() => {
              window.print();
              setTimeout(() => window.close(), 500);
            }, 500);
          };
        </script>
      </body>
    </html>
  `;

  printWindow.document.write(html);
  printWindow.document.close();
};

export const exportToExcel = (
  title: string,
  data: any[],
  columns: ExportColumn[]
) => {
  const formattedData = data.map((item) => {
    const row: Record<string, any> = {};
    columns.forEach(col => {
      row[col.header] = col.cell ? col.cell(item) : (item[col.accessorKey] ?? "");
    });
    return row;
  });

  const worksheet = XLSX.utils.json_to_sheet(formattedData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Rapport");
  XLSX.writeFile(workbook, `${title.replace(/\s+/g, '_').toLowerCase()}.xlsx`);
};
