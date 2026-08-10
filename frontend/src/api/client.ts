import type { CurrentUser } from '../store/session';

const API_BASE = import.meta.env.VITE_API_BASE ?? (import.meta.env.PROD ? '' : 'http://localhost:8000');

/** Fetch wrapper that always sends credentials (HttpOnly cookie) and redirects on 401 */
async function apiFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, { ...options, credentials: 'include' });
  if (res.status === 401) {
    // Token expired or missing — bounce to login
    if (window.location.pathname !== '/login' && window.location.pathname !== '/register') {
      window.location.href = '/login';
    }
  }
  return res;
}

/** Safely parse JSON response or throw server error text */
async function parseJsonResponse(res: Response): Promise<any> {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    if (!res.ok) {
      throw new Error(`Server error (${res.status}). Please check Vercel environment variables.`);
    }
    return {};
  }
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
  // Populated when strict mode was used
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
    const data = await parseJsonResponse(res);
    if (!res.ok) throw new Error(data.detail || 'Registration failed');
    return data;
  },

  async login(email: string, password: string): Promise<CurrentUser> {
    const res = await apiFetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await parseJsonResponse(res);
    if (!res.ok) throw new Error(data.detail || 'Login failed');
    return data;
  },

  async loginWithGoogle(token: string): Promise<CurrentUser> {
    const res = await apiFetch(`${API_BASE}/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    const data = await parseJsonResponse(res);
    if (!res.ok) throw new Error(data.detail || 'Google Login failed');
    return data;
  },

  async updateProfile(full_name?: string, avatar_url?: string): Promise<CurrentUser> {
    const res = await apiFetch(`${API_BASE}/auth/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name, avatar_url }),
    });
    const data = await parseJsonResponse(res);
    if (!res.ok) throw new Error(data.detail || 'Failed to update profile');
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
    if (!res.ok) throw new Error(data.detail || 'Failed to upload avatar image');
    if (data.avatar_url && data.avatar_url.startsWith('/')) {
      data.avatar_url = `${API_BASE}${data.avatar_url}`;
    }
    return data;
  },

  async logout(): Promise<void> {
    await apiFetch(`${API_BASE}/auth/logout`, { method: 'POST' });
  },

  async getMe(): Promise<CurrentUser | null> {
    try {
      const res = await apiFetch(`${API_BASE}/auth/me`);
      if (!res.ok) return null;
      const data = await parseJsonResponse(res);
      if (data.avatar_url && data.avatar_url.startsWith('/')) {
        data.avatar_url = `${API_BASE}${data.avatar_url}`;
      }
      return data;
    } catch {
      return null;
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
    if (!res.ok) throw new Error('Upload failed');
    return res.json();
  },

  async analyzeDocument(sessionId: string, provider: string, apiKey: string): Promise<AnalyzeResponse> {
    const params = new URLSearchParams();
    if (provider) params.append('provider_type', provider);
    if (apiKey) params.append('api_key', apiKey);

    const res = await apiFetch(`${API_BASE}/analyze/${sessionId}?${params.toString()}`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error('Analysis failed');
    return res.json();
  },
  
  async approvePlan(
    sessionId: string,
    plan: FormattingPlan,
    templateName: string,
    strictMode: boolean = false,
  ): Promise<{status: string, file_ready: boolean}> {
    const params = new URLSearchParams();
    if (templateName) params.append('template_name', templateName);
    if (strictMode) params.append('strict_mode', 'true');
    
    const res = await apiFetch(`${API_BASE}/approve/${sessionId}?${params.toString()}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plan),
    });
    if (!res.ok) throw new Error('Approval failed');
    return res.json();
  },
  
  async getPreview(sessionId: string, page: number, mode: 'formatted' | 'original' = 'formatted'): Promise<{
    image_data: string;
    total_pages?: number;
    formatted_total_pages?: number;
    original_total_pages?: number;
    max_total_pages?: number;
    mode?: string;
  }> {
    const res = await apiFetch(`${API_BASE}/preview-image/${sessionId}/${page}?mode=${mode}`);
    if (!res.ok) throw new Error('Preview failed');
    return res.json();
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
    if (!res.ok) throw new Error('Failed to re-format custom style');
    return res.json();
  },
  
  getDownloadUrl(sessionId: string): string {
    return `${API_BASE}/download/${sessionId}`;
  },
  
  getPdfDownloadUrl(sessionId: string): string {
    return `${API_BASE}/download-pdf/${sessionId}`;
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
    if (!res.ok) throw new Error('Batch upload failed');
    return res.json();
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
    if (!res.ok) throw new Error('Batch processing failed');
    return res.json();
  },

  async getBatchStatus(batchId: string): Promise<any> {
    const res = await apiFetch(`${API_BASE}/batch/status/${batchId}`);
    if (!res.ok) throw new Error('Failed to fetch batch status');
    return res.json();
  },

  getBatchZipDownloadUrl(batchId: string): string {
    return `${API_BASE}/batch/download-zip/${batchId}`;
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
    if (!res.ok) throw new Error('Failed to fetch history');
    return res.json();
  },

  async deleteHistory(recordType: 'document' | 'batch', recordId: string): Promise<any> {
    const res = await apiFetch(`${API_BASE}/history/${recordType}/${recordId}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error('Failed to delete history record');
    return res.json();
  },

  async indexDocument(sessionId: string): Promise<any> {
    const res = await apiFetch(`${API_BASE}/documents/${sessionId}/index`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error('Failed to start document indexing');
    return res.json();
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
    return res.json();
  },

  async clearChatHistory(sessionId: string): Promise<any> {
    const res = await apiFetch(`${API_BASE}/documents/${sessionId}/chats`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error('Failed to clear chat history');
    return res.json();
  },

  async createSampleSession(sampleType: string): Promise<{ session_id: string; filename: string }> {
    const res = await apiFetch(`${API_BASE}/sample/${sampleType}`, { method: 'POST' });
    if (!res.ok) throw new Error('Failed to create sample document');
    return res.json();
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
    if (!res.ok) throw new Error('Failed to rewrite text');
    return res.json();
  },

  async inspectLayout(sessionId: string): Promise<{ total_paragraphs: number; heading_count: number; headings_without_keep_with_next: number; orphan_line_risks: number; estimated_pages: number }> {
    const res = await apiFetch(`${API_BASE}/documents/${sessionId}/layout-inspect`);
    if (!res.ok) throw new Error('Failed to inspect document layout');
    return res.json();
  },

  async fixLayoutBreaks(sessionId: string): Promise<{ status: string; fixed_count: number; message: string }> {
    const res = await apiFetch(`${API_BASE}/documents/${sessionId}/fix-layout-breaks`, { method: 'POST' });
    if (!res.ok) throw new Error('Failed to fix layout breaks');
    return res.json();
  },

  async getDocumentParagraphs(sessionId: string): Promise<{ status: string; paragraphs: Array<{ id: number; text: string; is_heading: boolean; style: string }> }> {
    const res = await apiFetch(`${API_BASE}/documents/${sessionId}/paragraphs`);
    if (!res.ok) throw new Error('Failed to fetch document paragraphs');
    return res.json();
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
    if (!res.ok) throw new Error('Failed to rewrite document');
    return res.json();
  },
  
  async getReport(sessionId: string): Promise<{summary: SummaryReport, changes: ChangeRecord[], change_summary: Record<string, number>, total_changes: number}> {
    const res = await apiFetch(`${API_BASE}/report/${sessionId}`);
    if (!res.ok) throw new Error('Report fetch failed');
    return res.json();
  },
  
  async testConnection(provider: string, apiKey: string): Promise<{status: string, message: string}> {
    const res = await apiFetch(`${API_BASE}/settings/test-connection`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider, api_key: apiKey }),
    });
    if (!res.ok) throw new Error('Connection test failed');
    return res.json();
  }
};
