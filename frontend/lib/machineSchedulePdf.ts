import jsPDF from "./limba/jspdf";
import autoTable from "./limba/autotable";
import { addDays, startOfWeekMonday, toLocalDateStr } from "@/lib/calendarWeek";
import { machineCarryoverInfo, machineHasProblem, machineProgress, machineStatus, machineTasksForDay, type MachineOrder, type MachineTag } from "@/lib/machineCalendar";

export type MachinePdfMode = "day" | "week";
export function machineScheduleDays(day: string, mode: MachinePdfMode) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Alege o dată validă.");
  const date = new Date(`${day}T12:00:00`);
  if (Number.isNaN(date.getTime()) || toLocalDateStr(date) !== day) throw new Error("Alege o dată validă.");
  const start = mode === "week" ? startOfWeekMonday(date) : date;
  return Array.from({ length: mode === "week" ? 7 : 1 }, (_, index) => toLocalDateStr(addDays(start, index)));
}

// The built-in PDF font follows the existing exports and transliterates Romanian diacritics.
function pdfText(text: string) { return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[șş]/g, "s").replace(/[țţ]/g, "t").replace(/[ȘŞ]/g, "S").replace(/[ȚŢ]/g, "T"); }

export function exportMachineSchedulePdf({ machine, orders, names, day, mode }: { machine: MachineTag; orders: MachineOrder[]; names: string[]; day: string; mode: MachinePdfMode }) {
  const days = machineScheduleDays(day, mode);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  doc.setProperties({ title: pdfText(`Program ${machine.nume} - ${days[0]}`) });
  for (const [index, date] of days.entries()) {
    if (index) doc.addPage();
    doc.setFont("helvetica", "bold"); doc.setFontSize(16);
    const title = doc.splitTextToSize(pdfText(`Program departament: ${machine.nume}`), 182);
    doc.text(title, 14, 18);
    const y = 20 + title.length * 6;
    doc.setFont("helvetica", "normal"); doc.setFontSize(11);
    doc.text(pdfText(new Date(`${date}T12:00:00`).toLocaleDateString("ro-RO", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" })), 14, y);
    const tasks = machineTasksForDay(orders, machine, date, names);
    if (!tasks.length) { doc.setFontSize(11); doc.text("Nicio lucrare planificata.", 14, y + 12); continue; }
    autoTable(doc, {
      startY: y + 6, margin: { top: 14, bottom: 18, left: 14, right: 14 },
      head: [["Ord.", "Comanda / Task", "Detalii pentru operator", "Stare / Progres"]],
      body: tasks.map((task, position) => {
        const state = machineStatus(machineHasProblem(task.plan) ? "problem" : task.plan.status);
        const carryover = machineCarryoverInfo(task, date);
        return [String(position + 1), pdfText([
          task.order._standaloneTaskId ? "Task fara comanda" : `#${task.order.ibee_id || task.order.numar || task.order.id}`,
          task.order._standaloneTaskId ? "" : task.order.client || "", task.order.titlu || "",
        ].filter(Boolean).join("\n")), pdfText([
          carryover ? `${carryover.finished ? "Terminat cu intarziere" : "Reportata automat"}: ${carryover.days} zile. Ultima zi planificata: ${carryover.plannedEnd}.` : "",
          task.plan.source_task?.title, task.plan.source_task?.details,
          task.plan.operator_details, task.order._standaloneTaskId ? task.order.detalii : "",
          task.order.manual_path ? `Productie: ${task.order.manual_path}` : "",
          task.order.path_nas_print ? `Print: ${task.order.path_nas_print}` : "",
          machineHasProblem(task.plan) && task.plan.problem_desc ? `Problema: ${task.plan.problem_desc}` : "",
        ].filter(Boolean).join("\n\n") || "-"), pdfText(`${state.label}\n${machineProgress(task.plan)}%`)];
      }),
      styles: { fontSize: 10, cellPadding: 3, overflow: "linebreak", valign: "top" },
      headStyles: { fillColor: [67, 56, 202] },
      columnStyles: { 0: { cellWidth: 12 }, 1: { cellWidth: 51 }, 2: { cellWidth: 88 }, 3: { cellWidth: 31 } },
      didParseCell: (data) => { if (data.section === "body" && machineHasProblem(tasks[data.row.index].plan)) data.cell.styles.textColor = [185, 28, 28]; },
    });
  }
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page); doc.setFontSize(9); doc.setTextColor(100);
    doc.text(`${page} / ${pages}`, 196, 289, { align: "right" });
  }
  const filename = `Program_${pdfText(machine.nume).replace(/[^a-zA-Z0-9_-]/g, "_")}_${days[0]}_${mode === "week" ? "saptamana" : "zi"}.pdf`;
  doc.save(filename);
  return doc;
}
