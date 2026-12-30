import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { FormattingPlan, DocumentModel, SummaryReport, AuditReport } from '../api/client';

export interface CurrentUser {
  id: number;
  email: string;
  full_name?: string;
  avatar_url?: string;
}

interface AppState {
  // Auth User
  currentUser: CurrentUser | null;

  // Session & Settings
  sessionId: string | null;
  provider: string;
  apiKey: string;

  // Document State
  filename: string | null;
  documentModel: DocumentModel | null;
  audit: AuditReport | null;

  // Workflow State
  selectedTemplate: string;
  resumeMode: 'original_layout' | 'professional';
  plan: FormattingPlan | null;
  report: SummaryReport | null;

  // Pixel-perfect mode
  strictMode: boolean;
  useNativeStyle: boolean;

  // Theme
  darkMode: boolean;

  // Actions
  setCurrentUser: (user: CurrentUser | null) => void;
  logoutUser: () => void;
  setSession: (id: string, filename: string) => void;
  setAnalysisResults: (doc: DocumentModel, plan: FormattingPlan, audit?: AuditReport) => void;
  setTemplate: (name: string) => void;
  setResumeMode: (mode: 'original_layout' | 'professional') => void;
  updatePlanItem: (itemId: string, enabled: boolean) => void;
  setReport: (report: SummaryReport) => void;
  setSettings: (provider: string, apiKey: string) => void;
  setStrictMode: (strict: boolean) => void;
  toggleDarkMode: () => void;
  resetSession: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      currentUser: null,
      sessionId: null,
      provider: 'groq',
      apiKey: '',
      filename: null,
      documentModel: null,
      audit: null,
      selectedTemplate: 'Native',
      resumeMode: 'original_layout',
      plan: null,
      report: null,
      strictMode: false,
      useNativeStyle: true,
      darkMode: false,

      setCurrentUser: (user) => set({ currentUser: user }),

      logoutUser: () => set({
        currentUser: null,
        sessionId: null,
        filename: null,
        documentModel: null,
        plan: null,
        report: null,
      }),

      setSession: (id, filename) => set({ sessionId: id, filename }),

      setAnalysisResults: (doc, plan, audit) => set({ documentModel: doc, plan, audit: audit || null }),

      setTemplate: (name) => set({
        selectedTemplate: name,
        useNativeStyle: name === 'Native',
      }),

      setResumeMode: (mode) => set({ resumeMode: mode }),

      updatePlanItem: (itemId, enabled) => set((state) => {
        if (!state.plan) return state;
        const newItems = state.plan.items.map(i =>
          i.id === itemId ? { ...i, enabled } : i
        );
        const newStrict = itemId === 'strict_cleanup' ? enabled : state.strictMode;
        return { plan: { ...state.plan, items: newItems }, strictMode: newStrict };
      }),

      setReport: (report) => set({ report }),

      setSettings: (provider, apiKey) => set({ provider, apiKey }),

      setStrictMode: (strict) => set((state) => {
        const plan = state.plan;
        if (plan) {
          const newItems = plan.items.map(i =>
            i.id === 'strict_cleanup' ? { ...i, enabled: strict } : i
          );
          return { strictMode: strict, plan: { ...plan, items: newItems } };
        }
        return { strictMode: strict };
      }),

      toggleDarkMode: () => set((state) => {
        const next = !state.darkMode;
        if (typeof document !== 'undefined') {
          document.documentElement.setAttribute('data-theme', next ? 'dark' : 'light');
        }
        return { darkMode: next };
      }),

      resetSession: () => set({
        sessionId: null,
        filename: null,
        documentModel: null,
        plan: null,
        report: null,
      }),
    }),
    {
      name: 'ai-doc-formatter-session',
      partialize: (state) => ({
        currentUser: state.currentUser,
        sessionId: state.sessionId,
        filename: state.filename,
        provider: state.provider,
        apiKey: state.apiKey,
        selectedTemplate: state.selectedTemplate,
        strictMode: state.strictMode,
        darkMode: state.darkMode,
      }),
    }
  )
);
