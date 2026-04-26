import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { grossHoursAfterTimeWaste } from "@/lib/calculator-display";
import type { CalculatorSettings, EffKey, ScenarioStrings } from "@/lib/dashboard-state";
import { parseNonNegativeFloat, parseNonNegativeInt } from "@/lib/numeric-input";
import { computeScenario } from "@/lib/pricing-scenario";
import type { EmployeeTargetsDraft } from "@/lib/workspace-session";

type QuotePdfInput = {
  clientName: string;
  createdAt: Date;
  currentStr: ScenarioStrings;
  optimalStr: ScenarioStrings;
  efficiency: Record<EffKey, { current: string; target: string }>;
  calcSettings: CalculatorSettings;
  employeeTargets: EmployeeTargetsDraft;
};

const PAGE_WIDTH = 595.28; // A4 portrait in pt
const PAGE_HEIGHT = 841.89;
const PAGE_MARGIN = 36;
const HEBREW_FONT_FILE = "NotoSansHebrew-Regular.ttf";
const HEBREW_FONT_ALIAS = "NotoSansHebrew";
const FALLBACK_FONT_ALIAS = "helvetica";

const EFF_LABELS: Record<EffKey, string> = {
  matching: "התאמות",
  classifications: "סיווגים",
  salaries: "משכורות",
};

const EMPLOYEE_TYPE_LABELS: Record<keyof EmployeeTargetsDraft["rowStrings"], string> = {
  companies: "חברות",
  independents: "עצמאים",
  exempt: "עוסק פטור",
  reports: "דוחות",
  salaries: "משכורות",
};

function formatNumber(value: number, fractionDigits = 2): string {
  return new Intl.NumberFormat("he-IL", {
    minimumFractionDigits: 0,
    maximumFractionDigits: fractionDigits,
  }).format(Number.isFinite(value) ? value : 0);
}

function formatCurrency(value: number): string {
  return `₪${formatNumber(value, 2)}`;
}

function formatPercent(value: number): string {
  return `${formatNumber(value, 1)}%`;
}

function rtl(value: string): string {
  // Force right-to-left rendering so punctuation/symbols stay in expected Hebrew order.
  return `\u202B${value}\u202C`;
}

function asDateText(value: Date): string {
  return new Intl.DateTimeFormat("he-IL", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(value);
}

function scenarioRows(state: ScenarioStrings): [string, string][] {
  const netHourly = parseNonNegativeFloat(state.employerHourly);
  const grossHourly = netHourly * 1.3;
  const multiplierPct = parseNonNegativeFloat(state.pricingMultiplierPct);
  return [
    ["שעות תפעול לקוח (לא כולל התאמות וסיווגים)", formatNumber(parseNonNegativeFloat(state.netOpsHours), 2)],
    ["כמות ממוצעת לחודש", formatNumber(parseNonNegativeFloat(state.avgMonthlyTx), 2)],
    ["שכר שעתי נטו", formatCurrency(netHourly)],
    ["שכר שעתי ברוטו (מחושב)", formatCurrency(grossHourly)],
    ["מכפיל תמחור", formatPercent(multiplierPct)],
  ];
}

export function makeQuotePdfFileName(clientName: string, at: Date): string {
  const stamp = at.toISOString().replace(/[:.]/g, "-");
  const safeName = clientName
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[^\p{L}\p{N}_-]/gu, "")
    .slice(0, 40);
  return `quote-${safeName || "client"}-${stamp}.pdf`;
}

let hebrewFontBase64Promise: Promise<string | null> | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function loadHebrewFontBase64(): Promise<string | null> {
  if (!hebrewFontBase64Promise) {
    hebrewFontBase64Promise = (async () => {
      try {
        const res = await fetch(`/fonts/${HEBREW_FONT_FILE}`);
        if (!res.ok) return null;
        const buffer = await res.arrayBuffer();
        return arrayBufferToBase64(buffer);
      } catch {
        return null;
      }
    })();
  }
  return hebrewFontBase64Promise;
}

async function ensureHebrewFont(doc: jsPDF): Promise<string> {
  const base64 = await loadHebrewFontBase64();
  if (!base64) {
    throw new Error("Hebrew font is missing: public/fonts/NotoSansHebrew-Regular.ttf");
  }
  doc.addFileToVFS(HEBREW_FONT_FILE, base64);
  doc.addFont(HEBREW_FONT_FILE, HEBREW_FONT_ALIAS, "normal");
  doc.setFont(HEBREW_FONT_ALIAS, "normal");
  return HEBREW_FONT_ALIAS;
}

function drawHorizontalSeparator(doc: jsPDF, y: number): void {
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.8);
  doc.line(PAGE_MARGIN, y, PAGE_WIDTH - PAGE_MARGIN, y);
}

export async function buildQuotePdf(input: QuotePdfInput): Promise<Blob> {
  const doc = new jsPDF({ orientation: "p", unit: "pt", format: "a4" });
  doc.setR2L(true);
  const activeFont = await ensureHebrewFont(doc);

  const currentMatching = input.efficiency.matching.current;
  const desiredMatching = input.efficiency.matching.target;
  const currentComputed = computeScenario(input.currentStr, currentMatching);
  const desiredComputed = computeScenario(input.optimalStr, desiredMatching);
  const monthlyCostSavings = Math.max(0, currentComputed.grossCost - desiredComputed.grossCost);
  const efficiencyGainPct =
    currentComputed.totalHours > 0
      ? Math.max(0, ((currentComputed.totalHours - desiredComputed.totalHours) / currentComputed.totalHours) * 100)
      : 0;

  doc.setFont(activeFont, "normal");
  doc.setFontSize(19);
  doc.text(rtl(`דוח ניתוח ותמחור עבור: ${input.clientName}`), PAGE_WIDTH - PAGE_MARGIN, 44, { align: "right" });
  doc.setFontSize(11);
  doc.text(rtl("המטרה: אופטימיזציה של רווחיות וניצולת כוח אדם"), PAGE_WIDTH - PAGE_MARGIN, 62, {
    align: "right",
  });
  doc.text(rtl(`תאריך הפקה: ${asDateText(input.createdAt)}`), PAGE_WIDTH - PAGE_MARGIN, 78, { align: "right" });
  drawHorizontalSeparator(doc, 78);

  autoTable(doc, {
    startY: 90,
    head: [[rtl("פרמטר"), rtl("מצב נתון"), rtl("מצב רצוי")]],
    body: scenarioRows(input.currentStr).map(([label, currentValue], index) => [
      rtl(label),
      rtl(currentValue),
      rtl(scenarioRows(input.optimalStr)[index]?.[1] ?? ""),
    ]),
    styles: { font: "NotoSansHebrew", fontSize: 10, halign: "right", cellPadding: 5 },
    headStyles: {
      font: "NotoSansHebrew",
      fillColor: [226, 232, 240],
      textColor: [15, 23, 42],
      halign: "right",
      fontStyle: "bold",
    },
    columnStyles: {
      0: { halign: "right", cellWidth: 190 },
      1: { halign: "left", cellWidth: 75 },
      2: { halign: "left", cellWidth: 75 },
    },
    margin: { left: PAGE_MARGIN, right: PAGE_MARGIN },
    tableWidth: 340,
    theme: "grid",
  });

  const comparisonEndY =
    (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 90;
  doc.setFont(activeFont, "normal");
  doc.setFontSize(12);
  doc.text(rtl("טבלת השוואה בין מצב נתון למצב רצוי"), PAGE_WIDTH - PAGE_MARGIN, 84, { align: "right" });
  drawHorizontalSeparator(doc, comparisonEndY + 12);

  autoTable(doc, {
    startY: comparisonEndY + 24,
    head: [[rtl("סוג מדד"), rtl("Qty/Hr מצב נתון"), rtl("Qty/Hr מצב רצוי")]],
    body: (Object.keys(input.efficiency) as EffKey[]).map((key) => [
      rtl(EFF_LABELS[key]),
      rtl(formatNumber(parseNonNegativeFloat(input.efficiency[key].current), 2)),
      rtl(formatNumber(parseNonNegativeFloat(input.efficiency[key].target), 2)),
    ]),
    styles: { font: "NotoSansHebrew", fontSize: 10, halign: "right", cellPadding: 5 },
    headStyles: {
      font: "NotoSansHebrew",
      fillColor: [30, 41, 59],
      textColor: 255,
      halign: "right",
      fontStyle: "bold",
    },
    columnStyles: {
      0: { halign: "right", cellWidth: 180 },
      1: { halign: "left", cellWidth: 80 },
      2: { halign: "left", cellWidth: 80 },
    },
    margin: { left: PAGE_MARGIN, right: PAGE_MARGIN },
    tableWidth: 340,
    theme: "grid",
  });

  const effEndY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? comparisonEndY + 24;
  drawHorizontalSeparator(doc, effEndY + 10);

  const bottomLineY = effEndY + 20;
  const bottomLineHeight = 128;
  doc.setFillColor(254, 249, 195);
  doc.setDrawColor(234, 179, 8);
  doc.roundedRect(PAGE_MARGIN, bottomLineY, PAGE_WIDTH - PAGE_MARGIN * 2, bottomLineHeight, 8, 8, "FD");
  doc.setFont(activeFont, "normal");
  doc.setFontSize(14);
  doc.text(rtl("סיכום פוטנציאל שיפור"), PAGE_WIDTH - PAGE_MARGIN - 10, bottomLineY + 24, {
    align: "right",
  });
  drawHorizontalSeparator(doc, bottomLineY + 30);

  doc.setFontSize(11);
  doc.text(rtl("הפרש בעלות חודשית"), PAGE_WIDTH - PAGE_MARGIN - 12, bottomLineY + 56, { align: "right" });
  doc.text(rtl("שיפור באחוז הניצולת"), PAGE_WIDTH - PAGE_MARGIN - 12, bottomLineY + 94, { align: "right" });

  doc.setFontSize(20);
  doc.text(rtl(formatCurrency(monthlyCostSavings)), PAGE_MARGIN + 12, bottomLineY + 58, { align: "left" });
  doc.text(rtl(formatPercent(efficiencyGainPct)), PAGE_MARGIN + 12, bottomLineY + 96, { align: "left" });

  doc.addPage("a4", "p");
  doc.setFont(activeFont, "normal");
  doc.setFontSize(17);
  doc.text(rtl("יעדי עובדים ותפוקה"), PAGE_WIDTH - PAGE_MARGIN, 42, { align: "right" });
  drawHorizontalSeparator(doc, 52);

  const officeMonthly = parseNonNegativeFloat(input.employeeTargets.officeMonthlyStr);
  const timeWastePct = parseNonNegativeFloat(input.employeeTargets.timeWasteStr);

  const employeeRows = (Object.keys(input.employeeTargets.rowStrings) as (keyof EmployeeTargetsDraft["rowStrings"])[])
    .map((key) => {
      const row = input.employeeTargets.rowStrings[key];
      const avgNet = parseNonNegativeFloat(row.avgNet);
      const clients = parseNonNegativeInt(row.clients);
      const netHours = avgNet * clients;
      const grossHours = grossHoursAfterTimeWaste(netHours, timeWastePct);
      return [
        rtl(EMPLOYEE_TYPE_LABELS[key]),
        rtl(formatNumber(avgNet, 1)),
        rtl(String(clients)),
        rtl(formatNumber(netHours, 1)),
        rtl(formatNumber(grossHours, 1)),
      ];
    });

  const totalNet = employeeRows.reduce((sum, row) => sum + parseNonNegativeFloat(row[3]), 0);
  const totalGross = grossHoursAfterTimeWaste(totalNet, timeWastePct);
  const utilization = officeMonthly > 0 ? (totalNet / officeMonthly) * 100 : 0;

  const employeeTableWidth = PAGE_WIDTH - 120;
  const employeeTableMarginX = (PAGE_WIDTH - employeeTableWidth) / 2;
  autoTable(doc, {
    startY: 68,
    head: [[rtl("סוג לקוח"), rtl("זמן נטו ממוצע לתיק"), rtl("כמות תיקים"), rtl("סה\"כ שעות נטו"), rtl("סה\"כ שעות ברוטו")]],
    body: employeeRows,
    styles: { font: "NotoSansHebrew", fontSize: 10, halign: "right", cellPadding: 5 },
    headStyles: {
      font: "NotoSansHebrew",
      fillColor: [15, 23, 42],
      textColor: 255,
      halign: "right",
      fontStyle: "bold",
    },
    columnStyles: {
      0: { halign: "right", cellWidth: 120 },
      1: { halign: "left", cellWidth: 85 },
      2: { halign: "left", cellWidth: 70 },
      3: { halign: "left", cellWidth: 85 },
      4: { halign: "left", cellWidth: 85 },
    },
    margin: { left: employeeTableMarginX, right: employeeTableMarginX },
    tableWidth: employeeTableWidth,
    theme: "grid",
  });

  const tableBottomY =
    (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 300;
  const summaryBoxY = tableBottomY + 20;
  const summaryBoxHeight = Math.min(210, PAGE_HEIGHT - summaryBoxY - PAGE_MARGIN);
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(148, 163, 184);
  doc.roundedRect(PAGE_MARGIN, summaryBoxY, PAGE_WIDTH - PAGE_MARGIN * 2, summaryBoxHeight, 8, 8, "FD");

  doc.setFont(activeFont, "normal");
  doc.setFontSize(13);
  doc.text(rtl("תיבת סיכום"), PAGE_WIDTH - PAGE_MARGIN - 10, summaryBoxY + 24, { align: "right" });
  drawHorizontalSeparator(doc, summaryBoxY + 32);

  const summaryRows: Array<[string, string]> = [
    [rtl("קיבולת חודשית משרד"), rtl(formatNumber(officeMonthly, 1))],
    [rtl("ביטול זמן"), rtl(formatPercent(timeWastePct))],
    [rtl("סה\"כ שעות נטו"), rtl(formatNumber(totalNet, 1))],
    [rtl("סה\"כ שעות ברוטו"), rtl(formatNumber(totalGross, 1))],
    [rtl("ניצול משרה"), rtl(formatPercent(utilization))],
    [rtl("עלות שכר לשעה (ברוטו - מצב רצוי)"), rtl(formatCurrency(parseNonNegativeFloat(input.optimalStr.employerHourly) * 1.3))],
    [rtl("מרווח תמחור יעד"), rtl(formatPercent(parseNonNegativeFloat(input.calcSettings.currentPriceToClient)))],
  ];

  doc.setFontSize(11);
  let rowY = summaryBoxY + 52;
  for (const [label, value] of summaryRows) {
    doc.text(label, PAGE_WIDTH - PAGE_MARGIN - 12, rowY, { align: "right" });
    doc.text(value, PAGE_MARGIN + 12, rowY, { align: "left" });
    rowY += 22;
  }

  return doc.output("blob");
}
