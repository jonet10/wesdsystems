import React, { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Save, FileSpreadsheet, RefreshCw, AlertCircle, Upload, Download, Settings, Printer } from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { ClassCurriculumDialog } from "./ClassCurriculumDialog";
import { PrintablePalmares } from "./PrintablePalmares";
import { getMention, sortBySubjectOrder } from "@/lib/schoolSubjects";

interface BulkGradesGridProps {
  businessId: string;
  academicYearId: string;
  classId: string;
  periodName: string;
}

interface Subject {
  id: string;
  name: string;
  domain_id: string | null;
  coefficient: number;
}

export function BulkGradesGrid({ businessId, academicYearId, classId, periodName }: BulkGradesGridProps) {
  const [students, setStudents] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [exams, setExams] = useState<any[]>([]);
  const [gradesMap, setGradesMap] = useState<Record<string, Record<string, string>>>({}); // studentId -> { examId -> points_obtained }
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [schoolName, setSchoolName] = useState("");
  const [className, setClassName] = useState("");

  const [isCurriculumDialogOpen, setIsCurriculumDialogOpen] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  // Contexte (classe/période/année) de la dernière synchronisation, pour ne pas
  // mélanger les notes locales d'une classe avec celles d'une autre.
  const dataKeyRef = useRef<string>("");
  const gradesRef = useRef<Record<string, Record<string, string>>>({});
  const dirtyRef = useRef(false);

  useEffect(() => { gradesRef.current = gradesMap; }, [gradesMap]);
  useEffect(() => { dirtyRef.current = isDirty; }, [isDirty]);

  // Changer de classe ou de période = nouveau contexte, on repart des données du serveur.
  useEffect(() => {
    setIsDirty(false);
    dirtyRef.current = false;
  }, [classId, periodName, academicYearId]);

  useEffect(() => {
    if (!classId || !periodName || !academicYearId) return;
    fetchData();
  }, [classId, periodName, academicYearId]);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const contextKey = `${classId}|${periodName}|${academicYearId}`;
      const sameContext = dataKeyRef.current === contextKey;
      dataKeyRef.current = contextKey;

      // Fetch Business Name
      const { data: biz } = await supabase.from("businesses").select("name").eq("id", businessId).single();
      if (biz) setSchoolName(biz.name);

      // Fetch Class Name
      const { data: cls } = await supabase.from("school_classes").select("name").eq("id", classId).single();
      if (cls) setClassName(cls.name);

      // 1. Fetch Students
      const { data: enrollments } = await supabase
        .from("school_enrollments")
        .select("student_id, student:school_students(id, first_name, last_name, matricule)")
        .eq("class_id", classId)
        .in("status", ["registered", "active"]);
      
      const stds = (enrollments || []).map((e: any) => e.student).sort((a: any, b: any) => 
        `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`)
      );
      setStudents(stds);

      // 2. Fetch Subjects & Coefficients for this class
      const { data: coefData } = await supabase
        .from("school_class_subject_coefficients")
        .select("subject_id, coefficient, domain_id, subject:school_subjects(id, name)")
        .eq("class_id", classId);
      
      let subjs: Subject[] = [];
      if (coefData && coefData.length > 0) {
        subjs = coefData.map((c: any) => ({
          id: c.subject.id,
          name: c.subject.name,
          domain_id: c.domain_id,
          coefficient: Number(c.coefficient || 10)
        }));
      } else {
        // Fallback
        const { data: classSubjects } = await supabase
          .from("school_subject_classes")
          .select("subject:school_subjects(id, name)")
          .eq("class_id", classId);
        subjs = (classSubjects || []).map((sc: any) => ({
          id: sc.subject.id,
          name: sc.subject.name,
          domain_id: null,
          coefficient: 10
        })).filter(s => s.id);
      }
      setSubjects(subjs);

      // 4. Évaluations de la période.
      //    ⚠️ La période de référence est `period_name`, PAS le libellé `name` :
      //    selon l'écran qui a créé l'évaluation, le nom peut être
      //    "Etape 1", "Etape 1 – Mathématiques" ou "Maths - Etape 1 - Classe".
      const { data: classExams } = await supabase
        .from("school_exams")
        .select("*")
        .eq("class_id", classId)
        .eq("academic_year_id", academicYearId);

      const periodExamsAll = (classExams || []).filter((e: any) => e.period_name === periodName);
      const candidateIds = periodExamsAll.map((e: any) => e.id);

      // 4.1 Notes existantes de tous les candidats (sert à choisir la bonne
      //     évaluation quand des doublons ont été créés).
      let allGrades: any[] = [];
      if (candidateIds.length > 0) {
        const { data: grades } = await supabase
          .from("school_grades")
          .select("*")
          .in("exam_id", candidateIds);
        allGrades = grades || [];
      }

      const gradeCount = new Map<string, number>();
      allGrades.forEach((g: any) => gradeCount.set(g.exam_id, (gradeCount.get(g.exam_id) || 0) + 1));

      // 4.2 Une seule évaluation retenue par matière : celle qui contient le plus
      //     de notes, sinon celle dont le nom mentionne la matière, sinon la plus ancienne.
      const canonicalBySubject = new Map<string, any>();
      periodExamsAll.forEach((exam: any) => {
        const current = canonicalBySubject.get(exam.subject_id);
        if (!current) {
          canonicalBySubject.set(exam.subject_id, exam);
          return;
        }
        const score = (e: any) => [
          gradeCount.get(e.id) || 0,
          e.name && e.name !== periodName ? 1 : 0,
          -(new Date(e.created_at || 0).getTime() || 0),
        ];
        const a = score(exam);
        const b = score(current);
        const better = a[0] !== b[0] ? a[0] > b[0] : a[1] !== b[1] ? a[1] > b[1] : a[2] > b[2];
        if (better) canonicalBySubject.set(exam.subject_id, exam);
      });

      // 4.3 Respecter l'ordre du programme de la classe
      const canonicalExams = subjs
        .map((s) => canonicalBySubject.get(s.id))
        .filter(Boolean) as any[];

      // 4.4 Synchroniser le barème avec les coefficients du programme
      const examsToUpdate: any[] = [];
      const syncedExams = canonicalExams.map((exam: any) => {
        const subject = subjs.find(s => s.id === exam.subject_id);
        if (subject && (exam.max_points !== subject.coefficient || exam.coefficient !== subject.coefficient)) {
          const updatedExam = { ...exam, max_points: subject.coefficient, coefficient: subject.coefficient };
          examsToUpdate.push(updatedExam);
          return updatedExam;
        }
        return exam;
      });

      if (examsToUpdate.length > 0) {
        await supabase.from("school_exams").upsert(examsToUpdate);
      }

      setExams(syncedExams);

      // 5. Notes des évaluations retenues
      const canonicalIds = new Set(syncedExams.map((e: any) => e.id));
      const gMap: Record<string, Record<string, string>> = {};

      allGrades.forEach((g: any) => {
        if (!canonicalIds.has(g.exam_id)) return;
        if (!gMap[g.student_id]) gMap[g.student_id] = {};
        gMap[g.student_id][g.exam_id] = String(g.points_obtained);
      });

      // 5.1 Ne jamais écraser les notes tapées mais pas encore enregistrées
      if (sameContext && dirtyRef.current) {
        Object.entries(gradesRef.current).forEach(([studentId, values]) => {
          Object.entries(values).forEach(([examId, value]) => {
            if (!canonicalIds.has(examId)) return;
            if (value === "" || value === null || value === undefined) return;
            gMap[studentId] = { ...(gMap[studentId] || {}), [examId]: value };
          });
        });
      }

      setGradesMap(gMap);

    } catch (error: any) {
      toast.error("Erreur: " + error.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGenerateExams = async () => {
    // Sauvegarder d'abord les notes déjà tapées : "Générer" recharge la grille
    if (isDirty) {
      const saved = await saveGrades();
      if (!saved) return;
    }

    setIsLoading(true);
    try {
      const existingSubjectIds = exams.map(e => e.subject_id);
      const missingSubjects = subjects.filter(s => !existingSubjectIds.includes(s.id));

      if (missingSubjects.length === 0) {
        toast.info("Déjà généré.");
        setIsLoading(false);
        return;
      }

      const newExams = missingSubjects.map(s => ({
        business_id: businessId,
        class_id: classId,
        subject_id: s.id,
        academic_year_id: academicYearId,
        name: `${periodName} – ${s.name}`,
        period_name: periodName,
        max_points: s.coefficient,
        coefficient: s.coefficient,
        exam_date: new Date().toISOString().split('T')[0]
      }));

      const { error } = await supabase.from("school_exams").insert(newExams);
      if (error) throw error;
      
      toast.success("Généré avec succès !");
      fetchData();
    } catch (error: any) {
      toast.error("Erreur: " + error.message);
      setIsLoading(false);
    }
  };

  const handleGradeChange = (studentId: string, examId: string, value: string) => {
    if (value !== "") {
      const numValue = Number(value);
      const exam = exams.find(e => e.id === examId);
      if (exam && numValue > exam.max_points) {
        toast.warning(`La note saisie (${numValue}) dépasse le maximum autorisé (${exam.max_points}).`);
        return; // Prevent update
      }
      if (numValue < 0) {
        toast.warning("La note ne peut pas être négative.");
        return;
      }
    }

    setGradesMap(prev => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || {}),
        [examId]: value
      }
    }));
    setIsDirty(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, rowIndex: number, colIndex: number) => {
    const table = document.getElementById("bulk-grades-table");
    if (!table) return;

    let targetRow = rowIndex;
    let targetCol = colIndex;

    switch (e.key) {
      case "ArrowUp": targetRow -= 1; break;
      case "ArrowDown": case "Enter": targetRow += 1; break;
      case "ArrowLeft": targetCol -= 1; break;
      case "ArrowRight": case "Tab": targetCol += 1; break;
      default: return;
    }

    if (e.key === "Tab") e.preventDefault();

    if (targetRow < 0) targetRow = 0;
    if (targetRow >= students.length) targetRow = students.length - 1;
    if (targetCol < 0) targetCol = 0;
    if (targetCol >= orderedExams.length) targetCol = orderedExams.length - 1;

    const inputId = `grade-input-${targetRow}-${targetCol}`;
    const nextInput = document.getElementById(inputId);
    if (nextInput) {
      nextInput.focus();
      (nextInput as HTMLInputElement).select();
    }
  };

  const saveGrades = async (): Promise<boolean> => {
    setIsSaving(true);
    try {
      const gradesToUpsert: any[] = [];
      Object.keys(gradesMap).forEach(studentId => {
        Object.keys(gradesMap[studentId]).forEach(examId => {
          const val = gradesMap[studentId][examId];
          if (val && val.trim() !== "") {
            gradesToUpsert.push({
              business_id: businessId,
              student_id: studentId,
              exam_id: examId,
              points_obtained: Number(val),
            });
          }
        });
      });

      if (gradesToUpsert.length === 0) {
        setIsDirty(false);
        return true;
      }

      const { error } = await supabase.from("school_grades").upsert(gradesToUpsert, { onConflict: 'exam_id,student_id' });
      if (error) throw error;
      toast.success(`${gradesToUpsert.length} notes enregistrées !`);
      setIsDirty(false);
      return true;
    } catch (error: any) {
      toast.error("Erreur: " + error.message);
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async () => {
    await saveGrades();
  };

  // Ordre demandé : Français → Créole → Sc. Sociales → Sc. Expérimentales
  // → Mathématiques, puis les autres matières.
  const orderedExams = sortBySubjectOrder(exams, (exam: any) => {
    const subject = subjects.find((s) => s.id === exam.subject_id);
    return subject?.name || exam?.subject?.name || "";
  });

  const totalMax = orderedExams.reduce((sum, exam) => sum + (Number(exam.max_points) || 0), 0);

  const getRowTotals = (studentId: string) => {
    let total = 0;
    orderedExams.forEach((exam) => {
      const raw = gradesMap[studentId]?.[exam.id];
      if (raw === undefined || raw === null || raw === "") return;
      const value = Number(raw);
      if (!Number.isNaN(value)) total += value;
    });
    return {
      total,
      moyenne: totalMax > 0 ? (total / totalMax) * 10 : null,
    };
  };

  const handleExportExcel = () => {
    if (students.length === 0 || orderedExams.length === 0) return;

    const aoa: any[][] = [];
    aoa.push([schoolName]);
    aoa.push([`Période: ${periodName}`, `Classe: ${className}`]);
    aoa.push([]);

    const headerRow: any[] = ["ID", "Nom et Prenom", "Classe"];
    orderedExams.forEach((exam) => {
      const subject = subjects.find((s) => s.id === exam.subject_id);
      headerRow.push(subject?.name || "Inconnu");
    });
    headerRow.push("Total", "Moyenne /10");
    aoa.push(headerRow);

    students.forEach((student) => {
      const { total, moyenne } = getRowTotals(student.id);
      const row: any[] = [student.id, `${student.first_name} ${student.last_name}`, className];
      orderedExams.forEach((exam) => {
        row.push(gradesMap[student.id]?.[exam.id] || "");
      });
      row.push(total, moyenne !== null ? moyenne.toFixed(2) : "");
      aoa.push(row);
    });

    const worksheet = XLSX.utils.aoa_to_sheet(aoa);
    worksheet["!cols"] = [{ wch: 15 }, { wch: 30 }, { wch: 18 }];
    for (let i = 3; i < (headerRow.length || 0); i++) worksheet["!cols"].push({ wch: 15 });

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Notes");
    XLSX.writeFile(workbook, `Notes_${className}_${periodName}.xlsx`);
    toast.success("Fichier Excel généré !");
  };

  const handleExportPalmares = () => {
    if (students.length === 0 || orderedExams.length === 0) return;

    const aoa: any[][] = [];
    aoa.push([schoolName]);
    aoa.push([`Classe: ${className}`, `Période: ${periodName}`]);
    aoa.push([]);

    const headerRow: any[] = ["N°", "Nom et Prénom"];
    orderedExams.forEach((exam) => {
      const subject = subjects.find((s) => s.id === exam.subject_id);
      headerRow.push(subject?.name || "Inconnu");
    });
    headerRow.push("Total", "Moyenne /10", "Mention");
    aoa.push(headerRow);

    students.forEach((student, index) => {
      const { total, moyenne } = getRowTotals(student.id);
      const row: any[] = [index + 1, `${student.first_name} ${student.last_name}`];
      orderedExams.forEach((exam) => {
        row.push(gradesMap[student.id]?.[exam.id] || "");
      });
      row.push(total, moyenne !== null ? moyenne.toFixed(2) : "", moyenne !== null ? getMention(moyenne) : "");
      aoa.push(row);
    });

    const worksheet = XLSX.utils.aoa_to_sheet(aoa);
    worksheet["!cols"] = [{ wch: 6 }, { wch: 30 }];
    for (let i = 2; i < (headerRow.length || 0); i++) worksheet["!cols"].push({ wch: 15 });

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Palmarès");
    XLSX.writeFile(workbook, `Palmares_${className}_${periodName}.xlsx`);
    toast.success("Palmarès groupé exporté !");
  };

  const normalizeString = (str: string) => str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

  const handleImportExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const workbook = XLSX.read(bstr, { type: 'binary' });
        const worksheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[worksheetName];
        
        const aoa: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        
        let headerRowIndex = -1;
        let nameColIndex = -1;
        let idColIndex = -1;

        for (let r = 0; r < aoa.length; r++) {
          const row = aoa[r];
          if (!row) continue;
          for (let c = 0; c < row.length; c++) {
            const cell = String(row[c] || "").toLowerCase();
            if (cell.includes("nom et prenom") || cell.includes("nom") || cell.includes("eleve")) {
              headerRowIndex = r;
              nameColIndex = c;
              for (let i = 0; i < c; i++) {
                if (String(row[i] || "").toLowerCase().includes("id")) {
                  idColIndex = i; break;
                }
              }
              break;
            }
          }
          if (headerRowIndex !== -1) break;
        }

        if (headerRowIndex === -1) {
          toast.error("Ligne Nom et Prenom introuvable.");
          return;
        }

        const headerRow = aoa[headerRowIndex];
        const colToExamMap: Record<number, string> = {};

        headerRow.forEach((colName, cIndex) => {
          if (!colName || cIndex === nameColIndex || cIndex === idColIndex) return;
          const normalizedCol = normalizeString(String(colName));
          const matchedExam = exams.find(ex => {
            const subj = subjects.find(s => s.id === ex.subject_id);
            if (!subj) return false;
            return normalizeString(subj.name) === normalizedCol;
          });
          if (matchedExam) colToExamMap[cIndex] = matchedExam.id;
        });

        let importedCount = 0;
        const newGradesMap = { ...gradesMap };

        for (let r = headerRowIndex + 1; r < aoa.length; r++) {
          const row = aoa[r];
          if (!row || !row[nameColIndex]) continue;
          let studentId = idColIndex !== -1 ? row[idColIndex] : null;
          const studentName = String(row[nameColIndex]);

          if (!studentId) {
            const matchedStudent = students.find(s => normalizeString(`${s.first_name} ${s.last_name}`) === normalizeString(studentName));
            if (matchedStudent) studentId = matchedStudent.id;
          }
          if (!studentId) continue; 
          if (!newGradesMap[studentId]) newGradesMap[studentId] = {};

          Object.keys(colToExamMap).forEach(cIndexStr => {
            const cIndex = Number(cIndexStr);
            const examId = colToExamMap[cIndex];
            const gradeValue = String(row[cIndex]);
            if (gradeValue && gradeValue.trim() !== "" && gradeValue !== "undefined") {
              newGradesMap[studentId][examId] = gradeValue;
              importedCount++;
            }
          });
        }
        setGradesMap(newGradesMap);
        setIsDirty(true);
        toast.success(`${importedCount} notes prêtes à enregistrer.`);
      } catch (error: any) {
        toast.error("Erreur import: " + error.message);
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    };
    reader.readAsBinaryString(file);
  };

  if (!classId) return <div className="p-4 text-center">Sélectionnez une classe.</div>;

  let flatColIndex = 0;

  return (
    <div className="mt-6">
      <div className="space-y-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 bg-muted/30 p-4 rounded-lg border border-border">
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" onClick={() => window.print()} disabled={students.length === 0 || exams.length === 0}>
              <Printer className="mr-2 h-4 w-4" /> Imprimer Palmarès
            </Button>
            <Button variant="outline" onClick={handleExportPalmares} disabled={orderedExams.length === 0}>
              <Download className="mr-2 h-4 w-4" /> Exporter Palmarès (Excel)
            </Button>
            <Button variant="outline" onClick={handleExportExcel} disabled={orderedExams.length === 0}>
            <Download className="mr-2 h-4 w-4" /> Exporter Modèle Excel
          </Button>
          <div className="relative">
            <input type="file" accept=".xlsx, .xls" className="hidden" ref={fileInputRef} onChange={handleImportExcel} />
            <Button variant="outline" onClick={() => fileInputRef.current?.click()} disabled={exams.length === 0}>
              <Upload className="mr-2 h-4 w-4" /> Importer Notes Excel
            </Button>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setIsCurriculumDialogOpen(true)}>
            <Settings className="mr-2 h-4 w-4" /> Configurer le Programme
          </Button>
          {exams.length < subjects.length && (
             <Button variant="secondary" onClick={handleGenerateExams} disabled={isLoading}>
               <AlertCircle className="mr-2 h-4 w-4 text-amber-500" /> Générer
             </Button>
          )}
          <Button onClick={handleSave} disabled={isSaving || exams.length === 0}>
            {isSaving ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} Enregistrer
          </Button>
          {isDirty && (
            <span className="self-center text-xs font-medium text-amber-600 flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5" /> Notes non enregistrées
            </span>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="p-8 text-center"><RefreshCw className="h-8 w-8 animate-spin mx-auto text-muted-foreground" /></div>
      ) : exams.length === 0 ? (
        <div className="text-center p-12 border border-dashed rounded-lg bg-card">
          <FileSpreadsheet className="h-12 w-12 mx-auto text-muted-foreground mb-4 opacity-20" />
          <h3 className="text-lg font-medium mb-2">Aucune colonne</h3>
          <div className="flex justify-center gap-4 mt-4">
            <Button variant="outline" onClick={() => setIsCurriculumDialogOpen(true)}>
              <Settings className="mr-2 h-4 w-4" /> Configurer le Programme
            </Button>
            <Button onClick={handleGenerateExams}>Générer les colonnes ({subjects.length} matières)</Button>
          </div>
        </div>
      ) : (
        <div className="border rounded-lg overflow-x-auto bg-card shadow-sm print:hidden">
          <Table id="bulk-grades-table">
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead className="w-[250px] min-w-[200px] sticky left-0 bg-muted/90 backdrop-blur z-20 border-r">Élève</TableHead>
                {orderedExams.map((exam) => {
                  const subject = subjects.find((s) => s.id === exam.subject_id);
                  return (
                    <TableHead key={exam.id} className="min-w-[100px] text-center border-r font-semibold p-2 bg-muted/30">
                      {subject?.name || 'Inconnu'}<br/>
                      <span className="text-[9px] font-normal text-muted-foreground">Max: {exam.max_points}</span>
                    </TableHead>
                  );
                })}
                <TableHead className="text-center border-r font-bold bg-muted/60 min-w-[90px]">Total</TableHead>
                <TableHead className="text-center font-bold bg-muted/60 min-w-[110px]">Moyenne /10</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {students.map((student, rowIndex) => {
                let colIndexCursor = 0;
                const { total, moyenne } = getRowTotals(student.id);
                return (
                  <TableRow key={student.id} className="hover:bg-muted/30">
                    <TableCell className="font-medium sticky left-0 bg-card z-10 border-r truncate text-xs">
                      {student.first_name} {student.last_name}
                    </TableCell>
                    {orderedExams.map((exam) => {
                      const colIdx = colIndexCursor++;
                      return (
                        <TableCell key={exam.id} className="p-0 border-r text-center">
                          <Input
                            id={`grade-input-${rowIndex}-${colIdx}`}
                            type="number"
                            className="h-9 w-full text-center border-transparent hover:border-input focus:border-primary px-1 font-mono rounded-none text-xs"
                            value={gradesMap[student.id]?.[exam.id] || ""}
                            onChange={(e) => handleGradeChange(student.id, exam.id, e.target.value)}
                            onKeyDown={(e) => handleKeyDown(e, rowIndex, colIdx)}
                          />
                        </TableCell>
                      );
                    })}
                    <TableCell className="text-center border-r font-bold bg-muted/10">
                      {total > 0 ? Number(total.toFixed(2)).toString() : ""}
                    </TableCell>
                    <TableCell className="text-center font-bold bg-muted/10 text-primary">
                      {moyenne !== null && total > 0 ? moyenne.toFixed(2) : ""}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Raccourci vers la configuration */}
      <ClassCurriculumDialog
        open={isCurriculumDialogOpen}
        onOpenChange={(open) => {
          setIsCurriculumDialogOpen(open);
          if (!open) {
            fetchData(); // Refresh grid when dialog closes
          }
        }}
        classId={classId}
        className={className}
        businessId={businessId}
      />
      </div>
      <PrintablePalmares 
        schoolName={schoolName}
        className={className}
        periodName={periodName}
        students={students}
        exams={orderedExams}
        subjects={subjects}
        gradesMap={gradesMap}
      />
    </div>
  );
}
