import type { CurrentUser } from '../store/session';

export const API_BASE = import.meta.env.VITE_API_BASE ?? (import.meta.env.PROD ? '' : 'http://localhost:8000');

if (import.meta.env.PROD && !import.meta.env.VITE_API_BASE) {
  console.error("CRITICAL: VITE_API_BASE is missing in production. API calls will fail due to Vercel rewrites intercepting relative paths. Please configure VITE_API_BASE in Vercel project settings.");
}

/** Fetch wrapper that sends Authorization header and credentials, handling 401 cleanly */
async function apiFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const token = localStorage.getItem('auth_token');
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, { ...options, headers, credentials: 'include' });
  if (res.status === 401) {
    const publicPaths = ['/', '/template', '/plan', '/processing', '/preview', '/about', '/privacy', '/terms', '/login', '/register'];
    if (!publicPaths.includes(window.location.pathname)) {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('docter-storage');
      window.location.href = '/login';
    }
  }
  return res;
}

/** Safely parse JSON response or throw server error text */
async function parseJsonResponse(res: Response): Promise<any> {
  const text = await res.text();
  let data: any = {};
  try {
    data = JSON.parse(text);
  } catch {
    if (!res.ok) {
      throw new Error(`Server error (${res.status}). Please try again or check deployment logs.`);
    }
    return {};
  }
  if (!res.ok) {
    throw new Error(data.detail || data.message || `Request failed with status ${res.status}`);
  }
  if (data && data.access_token) {
    localStorage.setItem('auth_token', data.access_token);
  }
  return data;
}


export interface FormattingPlanItem {
  id: string;
  description: string;
  enabled: boolean;
  confidence?: number;
  element_id?: number;
}

export interface FormattingPlan {
  session_id: string;
  summary: Record<string, number>;
  items: FormattingPlanItem[];
}

export interface DocumentModel {
  filename: string;
  elements: any[];
}

export interface AuditIssue {
  id: string;
  severity: 'warning' | 'info';
  title: string;
  description: string;
  impact: string;
}

export interface AuditReport {
  health_score: number;
  issue_count: number;
  issues: AuditIssue[];
}

export interface AnalyzeResponse {
  session_id: string;
  document: DocumentModel;
  plan: FormattingPlan;
  audit?: AuditReport;
}

export interface ChangeRecord {
  paragraph_preview: string;
  change_type: string;
  old_value: string;
  new_value: string;
  rule: string;
}

export interface SummaryReport {
  pages_processed: number;
  paragraphs_formatted: number;
  headings_detected: number;
  tables_improved: number;
  lists_fixed: number;
  formatting_time_s: number;
  changes?: ChangeRecord[];
  change_summary?: Record<string, number>;
  total_changes?: number;
}

export const apiClient = {
  // ── Auth ──────────────────────────────────────────────────────────────
  async register(email: string, password: string): Promise<{ id: number; email: string; message: string }> {
    const res = await apiFetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    return parseJsonResponse(res);
  },

  async login(email: string, password: string): Promise<CurrentUser> {
    const res = await apiFetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    return parseJsonResponse(res);
  },

  async loginWithGoogle(token: string): Promise<CurrentUser> {
    const res = await apiFetch(`${API_BASE}/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    return parseJsonResponse(res);
  },

  async updateProfile(full_name?: string, avatar_url?: string): Promise<CurrentUser> {
    const res = await apiFetch(`${API_BASE}/auth/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name, avatar_url }),
    });
    const data = await parseJsonResponse(res);
    if (data.avatar_url && data.avatar_url.startsWith('/')) {
      data.avatar_url = `${API_BASE}${data.avatar_url}`;
    }
    return data;
  },

  async uploadAvatar(file: File): Promise<CurrentUser> {
    const formData = new FormData();
    formData.append('file', file);

    const res = await apiFetch(`${API_BASE}/auth/avatar`, {
      method: 'POST',
      body: formData,
    });
    const data = await parseJsonResponse(res);
    if (data.avatar_url && data.avatar_url.startsWith('/')) {
      data.avatar_url = `${API_BASE}${data.avatar_url}`;
    }
    return data;
  },

  async logout(): Promise<void> {
    await apiFetch(`${API_BASE}/auth/logout`, { method: 'POST' });
  },

  async getMe(): Promise<CurrentUser | null | undefined> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await apiFetch(`${API_BASE}/auth/me`, { signal: controller.signal });
      if (res.status === 401 || res.status === 403) return null;
      if (!res.ok) return undefined;
      const data = await parseJsonResponse(res);
      if (data.avatar_url && data.avatar_url.startsWith('/')) {
        data.avatar_url = `${API_BASE}${data.avatar_url}`;
      }
      return data;
    } catch {
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  },

  // ── Documents ───────────────────────────────────────────────────────
  async uploadDocument(file: File): Promise<{session_id: string, filename: string}> {
    const formData = new FormData();
    formData.append('file', file);

    const res = await apiFetch(`${API_BASE}/upload`, {
      method: 'POST',
      body: formData,
    });
    return parseJsonResponse(res);
  },

  async analyzeDocument(sessionId: string, provider: string, apiKey: string): Promise<AnalyzeResponse> {
    const params = new URLSearchParams();
    if (provider) params.append('provider_type', provider);
    if (apiKey) params.append('api_key', apiKey);

    const res = await apiFetch(`${API_BASE}/analyze/${sessionId}?${params.toString()}`, {
      method: 'POST',
    });
    return parseJsonResponse(res);
  },
  
  async approvePlan(
    sessionId: string,
    plan: FormattingPlan,
    templateName: string,
    strictMode: boolean = false,
    resumeMode: 'original_layout' | 'professional' = 'original_layout',
  ): Promise<{
    status: string;
    file_ready: boolean;
    page_count?: number;
    content_preserved?: boolean;
    pagination_verified?: boolean;
    fallback_recommended?: boolean;
    warnings?: string[];
  }> {
    const params = new URLSearchParams();
    if (templateName) params.append('template_name', templateName);
    if (strictMode) params.append('strict_mode', 'true');
    if (templateName === 'Resume') params.append('resume_mode', resumeMode);
    
    const res = await apiFetch(`${API_BASE}/approve/${sessionId}?${params.toString()}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plan),
    });
    return parseJsonResponse(res);
  },
  
  async getPreview(sessionId: string, page: number, mode: 'formatted' | 'original' = 'formatted', fast: boolean = false): Promise<{
    image_base64?: string;
    image_data?: string;
    format?: string;
    total_pages?: number;
    formatted_total_pages?: number;
    original_total_pages?: number;
    max_total_pages?: number;
    mode?: string;
  }> {
    const res = await apiFetch(`${API_BASE}/preview-image/${sessionId}/${page}?mode=${mode}&fast=${fast}`);
    return parseJsonResponse(res);
  },
  
  async customizeStyle(sessionId: string, params: {
    font_family?: string;
    line_spacing?: number;
    margin_inches?: number;
    accent_color?: string;
    heading_font_family?: string;
    body_font_size_pt?: number;
    h1_size_pt?: number;
    h2_size_pt?: number;
    auto_number_headings?: boolean;
    add_toc?: boolean;
  }): Promise<{status: string, session_id: string}> {
    const res = await apiFetch(`${API_BASE}/customize/${sessionId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    return parseJsonResponse(res);
  },

  async getStyleSnapshot(sessionId: string): Promise<{
    status: string;
    snapshot: {
      font_family?: string;
      body_font_size_pt?: number;
      h1_size_pt?: number;
      h2_size_pt?: number;
      line_spacing?: number;
      margin_inches?: number;
      accent_color?: string;
      auto_number_headings?: boolean;
      add_toc?: boolean;
    };
  }> {
    const res = await apiFetch(`${API_BASE}/documents/${sessionId}/style-snapshot`);
    return parseJsonResponse(res);
  },
  
  getDownloadUrl(sessionId: string): string {
    const token = localStorage.getItem('auth_token');
    const authQuery = token ? `?token=${encodeURIComponent(token)}` : '';
    return `${API_BASE}/download/${sessionId}${authQuery}`;
  },
  
  getPdfDownloadUrl(sessionId: string): string {
    const token = localStorage.getItem('auth_token');
    const authQuery = token ? `?token=${encodeURIComponent(token)}` : '';
    return `${API_BASE}/download-pdf/${sessionId}${authQuery}`;
  },

  async downloadFile(url: string, defaultFilename?: string): Promise<void> {
    const link = document.createElement('a');
    link.href = url;
    if (defaultFilename) {
      link.download = defaultFilename;
    }
    link.target = '_self';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  },

  async downloadDocument(sessionId: string, filename?: string): Promise<void> {
    const res = await apiFetch(`${API_BASE}/download/${sessionId}`);
    if (!res.ok) throw new Error('Download failed');

    let downloadName = filename;
    if (!downloadName) {
      const disposition = res.headers.get('content-disposition');
      if (disposition && disposition.includes('filename=')) {
        const matches = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
        if (matches && matches[1]) {
          downloadName = matches[1].replace(/['"]/g, '').trim();
        }
      }
    }
    if (!downloadName) {
      downloadName = `document_${sessionId.slice(0, 8)}_formatted.docx`;
    }

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = downloadName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  },

  async downloadPdf(sessionId: string, filename?: string): Promise<void> {
    const res = await apiFetch(`${API_BASE}/download-pdf/${sessionId}`);
    if (!res.ok) throw new Error('PDF download failed');

    let downloadName = filename;
    if (!downloadName) {
      const disposition = res.headers.get('content-disposition');
      if (disposition && disposition.includes('filename=')) {
        const matches = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
        if (matches && matches[1]) {
          downloadName = matches[1].replace(/['"]/g, '').trim();
        }
      }
    }
    if (!downloadName) {
      downloadName = `document_${sessionId.slice(0, 8)}_formatted.pdf`;
    }

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = downloadName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  },

  async quickFormat(
    sessionId: string,
    templateName = 'Native',
    resumeMode: 'original_layout' | 'professional' = 'original_layout',
  ): Promise<{status: string, session_id: string, file_ready: boolean}> {
    const params = new URLSearchParams({ template_name: templateName });
    if (templateName === 'Resume') params.append('resume_mode', resumeMode);
    const res = await apiFetch(`${API_BASE}/quick-format/${sessionId}?${params}`, { method: 'POST' });
    return parseJsonResponse(res);
  },

  async uploadBatchFiles(files: File[]): Promise<{
    status: string;
    batch_id: string;
    total_files: number;
    items: Array<{
      index: number;
      session_id: string;
      filename: string;
      size: number;
      status: string;
      changes_count: number;
    }>;
  }> {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));

    const res = await apiFetch(`${API_BASE}/batch/upload`, {
      method: 'POST',
      body: formData,
    });
    return parseJsonResponse(res);
  },

  async processBatch(batchId: string, options: {
    template_name?: string;
    strict_mode?: boolean;
    font_family?: string;
    body_font_size_pt?: number;
    h1_size_pt?: number;
    h2_size_pt?: number;
    line_spacing?: number;
    margin_inches?: number;
    accent_color?: string;
  }): Promise<any> {
    const res = await apiFetch(`${API_BASE}/batch/process/${batchId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options),
    });
    return parseJsonResponse(res);
  },

  async getBatchStatus(batchId: string): Promise<any> {
    const res = await apiFetch(`${API_BASE}/batch/status/${batchId}`);
    return parseJsonResponse(res);
  },

  getBatchZipDownloadUrl(batchId: string): string {
    const token = localStorage.getItem('auth_token');
    const authQuery = token ? `?token=${encodeURIComponent(token)}` : '';
    return `${API_BASE}/batch/download-zip/${batchId}${authQuery}`;
  },

  async getHistory(): Promise<{
    documents: Array<{
      id: number;
      session_id: string;
      filename: string;
      file_size: number;
      template_name: string;
      total_changes: number;
      status: string;
      created_at: string;
    }>;
    batches: Array<{
      id: number;
      batch_id: string;
      total_files: number;
      completed_count: number;
      status: string;
      created_at: string;
    }>;
  }> {
    const res = await apiFetch(`${API_BASE}/history`);
    return parseJsonResponse(res);
  },

  async deleteHistory(recordType: 'document' | 'batch', recordId: string): Promise<any> {
    const res = await apiFetch(`${API_BASE}/history/${recordType}/${recordId}`, {
      method: 'DELETE',
    });
    return parseJsonResponse(res);
  },

  async indexDocument(sessionId: string): Promise<any> {
    const res = await apiFetch(`${API_BASE}/documents/${sessionId}/index`, {
      method: 'POST',
    });
    return parseJsonResponse(res);
  },

  async askQuestion(
    sessionId: string,
    question: string,
    history: Array<{ role: string; content: string }>,
    apiKey: string,
    onChunk: (chunk: string) => void
  ): Promise<void> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (apiKey) headers['X-API-Key'] = apiKey;

    const res = await apiFetch(`${API_BASE}/documents/${sessionId}/ask`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ question, history }),
    });

    if (!res.ok || !res.body) throw new Error('Failed to get answer from Docter AI');

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const text = decoder.decode(value, { stream: true });
      if (text) onChunk(text);
    }
  },

  async getChatHistory(sessionId: string): Promise<Array<{ role: 'user' | 'assistant'; content: string }>> {
    const res = await apiFetch(`${API_BASE}/documents/${sessionId}/chats`);
    if (!res.ok) return [];
    return parseJsonResponse(res);
  },

  async clearChatHistory(sessionId: string): Promise<any> {
    const res = await apiFetch(`${API_BASE}/documents/${sessionId}/chats`, {
      method: 'DELETE',
    });
    return parseJsonResponse(res);
  },

  async createSampleSession(sampleType: string): Promise<{ session_id: string; filename: string }> {
    const res = await apiFetch(`${API_BASE}/sample/${sampleType}`, { method: 'POST' });
    return parseJsonResponse(res);
  },

  async rewriteParagraph(sessionId: string, text: string, mode: string): Promise<{ status: string; rewritten_text: string }> {
    const customApiKey = localStorage.getItem('groq_api_key');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (customApiKey) headers['X-API-Key'] = customApiKey;

    const res = await apiFetch(`${API_BASE}/documents/${sessionId}/rewrite`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ text, mode }),
    });
    return parseJsonResponse(res);
  },

  async inspectLayout(sessionId: string): Promise<{ total_paragraphs: number; heading_count: number; headings_without_keep_with_next: number; orphan_line_risks: number; estimated_pages: number }> {
    const res = await apiFetch(`${API_BASE}/documents/${sessionId}/layout-inspect`);
    return parseJsonResponse(res);
  },

  async fixLayoutBreaks(sessionId: string): Promise<{ status: string; fixed_count: number; message: string }> {
    const res = await apiFetch(`${API_BASE}/documents/${sessionId}/fix-layout-breaks`, { method: 'POST' });
    return parseJsonResponse(res);
  },

  async getDocumentParagraphs(sessionId: string): Promise<{ status: string; paragraphs: Array<{ id: number; text: string; is_heading: boolean; style: string }> }> {
    const res = await apiFetch(`${API_BASE}/documents/${sessionId}/paragraphs`);
    return parseJsonResponse(res);
  },

  async rewriteWholeDocument(sessionId: string, mode: string): Promise<{ status: string; rewritten_count: number; message: string }> {
    const customApiKey = localStorage.getItem('groq_api_key');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (customApiKey) headers['X-API-Key'] = customApiKey;

    const res = await apiFetch(`${API_BASE}/documents/${sessionId}/rewrite-document`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ mode }),
    });
    return parseJsonResponse(res);
  },
  
  async getReport(sessionId: string): Promise<{summary: SummaryReport, changes: ChangeRecord[], change_summary: Record<string, number>, total_changes: number}> {
    const res = await apiFetch(`${API_BASE}/report/${sessionId}`);
    return parseJsonResponse(res);
  },
  
  async testConnection(provider: string, apiKey: string): Promise<{status: string, message: string}> {
    const res = await apiFetch(`${API_BASE}/settings/test-connection`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider, api_key: apiKey }),
    });
    return parseJsonResponse(res);
  }
};
