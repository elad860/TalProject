import { defaultCalculatorSettings, defaultEfficiency, emptyScenario, type CalculatorSettings, type EffKey, type ScenarioStrings } from "@/lib/dashboard-state";

export type EmployeeRowKey = "companies" | "independents" | "exempt" | "reports" | "salaries";
export type EmployeeRowInputStrings = { avgNet: string; clients: string };

export type EmployeeTargetsDraft = {
  rowStrings: Record<EmployeeRowKey, EmployeeRowInputStrings>;
  officeMonthlyStr: string;
  timeWasteStr: string;
};

export type DashboardDraft = {
  clientName: string;
  currentStr: ScenarioStrings;
  optimalStr: ScenarioStrings;
  efficiency: Record<EffKey, { current: string; target: string }>;
  calcSettings: CalculatorSettings;
  showWelcomeTip: boolean;
  showEmployerSemanticsNotice: boolean;
};

export type WorkspaceSessionDraft = {
  v: 1;
  dashboard: DashboardDraft;
  employeeTargets: EmployeeTargetsDraft;
};

export const WORKSPACE_SESSION_KEY = "tal-workspace-draft-v1";

export function emptyEmployeeRowStrings(): Record<EmployeeRowKey, EmployeeRowInputStrings> {
  return {
    companies: { avgNet: "", clients: "" },
    independents: { avgNet: "", clients: "" },
    exempt: { avgNet: "", clients: "" },
    reports: { avgNet: "", clients: "" },
    salaries: { avgNet: "", clients: "" },
  };
}

export function emptyWorkspaceSessionDraft(): WorkspaceSessionDraft {
  return {
    v: 1,
    dashboard: {
      clientName: "",
      currentStr: emptyScenario(),
      optimalStr: emptyScenario(),
      efficiency: defaultEfficiency(),
      calcSettings: defaultCalculatorSettings(),
      showWelcomeTip: false,
      showEmployerSemanticsNotice: false,
    },
    employeeTargets: {
      rowStrings: emptyEmployeeRowStrings(),
      officeMonthlyStr: "",
      timeWasteStr: "",
    },
  };
}

export function readWorkspaceSessionDraft(): WorkspaceSessionDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(WORKSPACE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkspaceSessionDraft;
    return parsed?.v === 1 ? parsed : null;
  } catch {
    return null;
  }
}

export function writeWorkspaceSessionDraft(draft: WorkspaceSessionDraft): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(WORKSPACE_SESSION_KEY, JSON.stringify(draft));
  } catch {
    /* ignore */
  }
}

