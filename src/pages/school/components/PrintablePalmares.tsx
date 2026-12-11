import React from 'react';
import { getMention, sortBySubjectOrder } from '@/lib/schoolSubjects';

interface Subject {
  id: string;
  name: string;
  domain_id: string | null;
  coefficient: number;
}

interface PrintablePalmaresProps {
  schoolName: string;
  className: string;
  periodName: string;
  students: any[];
  /** Évaluations retenues, une par matière. */
  exams: any[];
  subjects: Subject[];
  gradesMap: Record<string, Record<string, string>>;
}

/**
 * Palmarès groupé : toutes les notes de la classe, les matières dans l'ordre
 * Français → Créole → Sciences Sociales → Sciences Expérimentales →
 * Mathématiques, puis les colonnes Total, Moyenne et Mention.
 */
export function PrintablePalmares({
  schoolName,
  className,
  periodName,
  students,
  exams,
  subjects,
  gradesMap
}: PrintablePalmaresProps) {

  if (students.length === 0 || exams.length === 0) return null;

  const orderedExams = sortBySubjectOrder(exams, (exam: any) => {
    const subject = subjects.find((s) => s.id === exam.subject_id);
    return subject?.name || exam?.subject?.name || '';
  });

  const grandMax = orderedExams.reduce((sum, exam) => sum + (Number(exam.max_points) || 0), 0);

  return (
    <div className="hidden print:block w-full text-black printable-area">
      <style>{`
        @media print {
          @page { size: legal landscape; margin: 10mm; }

          /* 1. HIDE NON-PRINTABLE ELEMENTS (MAXIMUM SPECIFICITY) */
          #root aside, #root aside.h-screen, #root header, #root nav, #root .print\\:hidden, #root .subscription-reminder {
            display: none !important;
          }

          /* 2. KILL ALL LAYOUT CONSTRAINTS THAT BREAK PAGINATION */
          html, body, #root, #root > div, #root > div > div, main, .flex-1, .h-screen {
            display: block !important;
            height: auto !important;
            min-height: 0 !important;
            max-height: none !important;
            overflow: visible !important;
            position: static !important;
            margin: 0 !important;
            padding: 0 !important;
          }

          .max-w-6xl, .mx-auto {
            max-width: none !important;
            margin-left: 0 !important;
            margin-right: 0 !important;
          }

          .flex:not(aside):not(header):not(.print\\:hidden):not(.subscription-reminder) {
            display: block !important;
          }

          .space-y-6 > * + *, .space-y-4 > * + *, .mt-6, .p-4, .md\\:p-6 {
            margin-top: 0 !important;
            padding-top: 0 !important;
          }

          .printable-area {
            width: 100%;
            display: block !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .no-print { display: none !important; }

          .vertical-text {
            writing-mode: vertical-rl;
            transform: rotate(180deg);
            white-space: nowrap;
            padding: 2px;
            max-height: 140px;
          }

          table {
            page-break-inside: auto; break-inside: auto;
            page-break-before: avoid !important; break-before: avoid !important;
          }
          tr {
            page-break-inside: avoid; break-inside: avoid;
            page-break-after: auto; break-after: auto;
          }
          thead { display: table-header-group; }
          tfoot { display: table-footer-group; }

          table, th, td {
            border: 1px solid #000000 !important;
            border-color: #000000 !important;
          }
        }
      `}</style>

      <table className="w-full border-collapse border border-black text-[18px] leading-tight mx-auto" style={{ fontFamily: '"Times New Roman", Times, serif' }}>
        <caption className="caption-top mb-5">
          <div className="text-center" style={{ fontFamily: '"Times New Roman", Times, serif' }}>
            <h1 className="text-4xl font-bold m-0 p-0 text-black uppercase">{schoolName}</h1>
            <h3 className="text-lg font-normal m-0 p-0 uppercase text-black mt-2">Classe {className}</h3>
            <h3 className="text-lg font-normal m-0 p-0 text-black">{periodName}</h3>
          </div>
        </caption>

        <thead>
          {/* Subjects row */}
          <tr>
            <th className="border border-black p-2 text-center w-12" rowSpan={2}>#</th>
            <th className="border border-black p-3 text-left text-[15px] whitespace-nowrap bg-transparent font-bold" rowSpan={2}>
              Nom et Prénom
            </th>
            {orderedExams.map((exam) => {
              const subject = subjects.find((s) => s.id === exam.subject_id);
              return (
                <th key={exam.id} className="border border-black align-bottom h-[190px] w-10 p-0 bg-transparent">
                  <div className="vertical-text mx-auto font-bold text-[13px]">
                    {subject?.name || exam?.subject?.name || 'Matière'}
                  </div>
                </th>
              );
            })}
            <th className="border border-black align-bottom h-[190px] w-16 bg-[#A69B70] p-0">
              <div className="vertical-text mx-auto font-black text-[14px]">Total</div>
            </th>
            <th className="border border-black align-bottom h-[190px] w-16 bg-[#A69B70] p-0">
              <div className="vertical-text mx-auto font-black text-[14px]">Moyenne</div>
            </th>
            <th className="border border-black align-bottom h-[190px] w-16 p-0 bg-transparent">
              <div className="vertical-text mx-auto font-black text-[14px]">Mention</div>
            </th>
          </tr>
          {/* Max points row */}
          <tr>
            {orderedExams.map((exam) => (
              <th key={exam.id} className="border border-black p-1 text-center font-normal">
                {Number(exam.max_points) || 0}
              </th>
            ))}
            <th className="border border-black p-1 text-center font-normal bg-[#A69B70]">{grandMax}</th>
            <th className="border border-black p-1 text-center font-normal bg-[#A69B70]">10.00</th>
            <th className="border border-black p-1 text-center bg-transparent"></th>
          </tr>
        </thead>

        <tbody>
          {students.map((student, index) => {
            let total = 0;
            orderedExams.forEach((exam) => {
              const value = Number(gradesMap[student.id]?.[exam.id]);
              if (!Number.isNaN(value)) total += value;
            });
            const moyenne = grandMax > 0 ? (total / grandMax) * 10 : null;

            return (
              <tr key={student.id}>
                <td className="border border-black p-1 text-center font-medium">
                  {String(index + 1).padStart(2, '0')}
                </td>
                <td className="border border-black p-3 font-medium max-w-[260px] overflow-hidden text-ellipsis whitespace-nowrap">
                  {student.first_name} {student.last_name}
                </td>

                {orderedExams.map((exam) => {
                  const value = gradesMap[student.id]?.[exam.id];
                  return (
                    <td key={exam.id} className="border border-black p-1 text-center">
                      {value ?? ''}
                    </td>
                  );
                })}

                <td className="border border-black p-1 text-center font-normal bg-[#A69B70]">
                  {total.toFixed(2).replace('.00', '')}
                </td>
                <td className="border border-black p-1 text-center font-normal bg-[#A69B70]">
                  {moyenne !== null ? moyenne.toFixed(2) : ''}
                </td>
                <td className="border border-black p-1 text-center font-normal text-xs bg-transparent">
                  {moyenne !== null ? getMention(moyenne) : ''}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
