import { api } from './api';

/**
 * API service layer for the NutriGuards web app.
 *
 * All services use the shared axios instance from ./api (baseURL `/api/v1`),
 * which handles auth headers and token refresh automatically.
 *
 * DTOs are intentionally typed as `any` to keep this file simple — the
 * payload shapes mirror the backend NestJS controllers.
 */

// ---------------------------------------------------------------------------
// Clients
// ---------------------------------------------------------------------------
export const clientsApi = {
  getAll: (params?: any) => api.get('/clients', { params }),

  getById: (id: string) => api.get(`/clients/${id}`),

  create: (data: any) => api.post('/clients', data),

  update: (id: string, data: any) => api.patch(`/clients/${id}`, data),

  delete: (id: string) => api.delete(`/clients/${id}`),

  getStats: () => api.get('/clients/stats'),

  getHistory: (id: string, params?: any) =>
    api.get(`/clients/${id}/history`, { params }),

  getActionPlans: (id: string) => api.get(`/clients/${id}/action-plans`),

  // Portal do cliente (item 5 dos diferenciais)
  getPortal: (id: string) => api.get(`/clients/${id}/portal`),
  generatePortal: (id: string, sendEmail?: boolean) =>
    api.post(`/clients/${id}/portal/generate`, { sendEmail }),
  updatePortalSettings: (id: string, data: any) =>
    api.post(`/clients/${id}/portal/settings`, data),
  revokePortal: (id: string) => api.post(`/clients/${id}/portal/revoke`),

  addContact: (id: string, data: any) =>
    api.post(`/clients/${id}/contacts`, data),

  updateContact: (id: string, contactId: string, data: any) =>
    api.patch(`/clients/${id}/contacts/${contactId}`, data),

  deleteContact: (id: string, contactId: string) =>
    api.delete(`/clients/${id}/contacts/${contactId}`),

  getFiles: (id: string, params?: any) =>
    api.get(`/clients/${id}/files`, { params }),

  addFile: (id: string, data: any) => api.post(`/clients/${id}/files`, data),

  deleteFile: (id: string, fileId: string) =>
    api.delete(`/clients/${id}/files/${fileId}`),

  getChecklists: (id: string) =>
    api.get(`/clients/${id}/checklists`),

  assignChecklist: (id: string, checklistId: string) =>
    api.post(`/clients/${id}/checklists`, { checklistId }),

  removeChecklist: (id: string, checklistId: string) =>
    api.delete(`/clients/${id}/checklists/${checklistId}`),
};

// ---------------------------------------------------------------------------
// Checklists
// ---------------------------------------------------------------------------
export const checklistsApi = {
  getAll: (params?: any) => api.get('/checklists', { params }),

  getById: (id: string) => api.get(`/checklists/${id}`),

  create: (data: any) => api.post('/checklists', data),

  update: (id: string, data: any) => api.patch(`/checklists/${id}`, data),

  delete: (id: string) => api.delete(`/checklists/${id}`),

  duplicate: (id: string) => api.post(`/checklists/${id}/duplicate`),

  publish: (id: string) => api.post(`/checklists/${id}/publish`),

  archive: (id: string) => api.post(`/checklists/${id}/archive`),

  addSection: (id: string, data: any) =>
    api.post(`/checklists/${id}/sections`, data),

  updateSection: (id: string, sectionId: string, data: any) =>
    api.patch(`/checklists/${id}/sections/${sectionId}`, data),

  deleteSection: (id: string, sectionId: string) =>
    api.delete(`/checklists/${id}/sections/${sectionId}`),

  reorderSections: (id: string, data: any) =>
    api.patch(`/checklists/${id}/sections/reorder`, data),

  addQuestion: (id: string, sectionId: string, data: any) =>
    api.post(`/checklists/${id}/sections/${sectionId}/questions`, data),

  updateQuestion: (
    id: string,
    sectionId: string,
    questionId: string,
    data: any,
  ) =>
    api.patch(
      `/checklists/${id}/sections/${sectionId}/questions/${questionId}`,
      data,
    ),

  deleteQuestion: (id: string, sectionId: string, questionId: string) =>
    api.delete(`/checklists/${id}/sections/${sectionId}/questions/${questionId}`),

  reorderQuestions: (id: string, sectionId: string, data: any) =>
    api.patch(
      `/checklists/${id}/sections/${sectionId}/questions/reorder`,
      data,
    ),
};

// ---------------------------------------------------------------------------
// Events (agenda)
// ---------------------------------------------------------------------------
export const eventsApi = {
  list: (params?: { from: string; to: string }) => api.get('/events', { params }),

  create: (data: any) => api.post('/events', data),

  update: (id: string, data: any) => api.patch(`/events/${id}`, data),

  remove: (id: string) => api.delete(`/events/${id}`),
};

// ---------------------------------------------------------------------------
// Inspections
// ---------------------------------------------------------------------------
export const inspectionsApi = {
  getActionPlanSuggestions: (id: string) => api.get(`/inspections/${id}/action-plan-suggestions`),
  acceptActionPlanSuggestions: (id: string, data: any) =>
    api.post(`/inspections/${id}/action-plans/accept-suggestions`, data),
  getAll: (params?: any) => api.get('/inspections', { params }),

  calendar: (params?: { from: string; to: string }) => api.get('/inspections/calendar', { params }),

  getById: (id: string) => api.get(`/inspections/${id}`),

  create: (data: any) => api.post('/inspections', data),

  update: (id: string, data: any) => api.patch(`/inspections/${id}`, data),

  delete: (id: string) => api.delete(`/inspections/${id}`),

  start: (id: string) => api.post(`/inspections/${id}/start`),

  complete: (id: string) => api.post(`/inspections/${id}/complete`),

  cancel: (id: string) => api.post(`/inspections/${id}/cancel`),

  submitAnswers: (id: string, data: any) =>
    api.post(`/inspections/${id}/answers`, data),

  addNonConformity: (id: string, data: any) =>
    api.post(`/inspections/${id}/non-conformities`, data),

  updateNonConformity: (id: string, ncId: string, data: any) =>
    api.patch(`/inspections/${id}/non-conformities/${ncId}`, data),

  deleteNonConformity: (id: string, ncId: string) =>
    api.delete(`/inspections/${id}/non-conformities/${ncId}`),

  addActionPlan: (id: string, data: any) =>
    api.post(`/inspections/${id}/action-plans`, data),

  updateActionPlan: (id: string, apId: string, data: any) =>
    api.patch(`/inspections/${id}/action-plans/${apId}`, data),

  deleteActionPlan: (id: string, apId: string) =>
    api.delete(`/inspections/${id}/action-plans/${apId}`),

  addAttachment: (id: string, data: any) =>
    api.post(`/inspections/${id}/attachments`, data),

  deleteAttachment: (id: string, attachmentId: string) =>
    api.delete(`/inspections/${id}/attachments/${attachmentId}`),

  getStats: (params?: any) => api.get('/inspections/stats', { params }),
};

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------
export const documentsApi = {
  getAll: (params?: any) => api.get('/documents', { params }),

  getById: (id: string) => api.get(`/documents/${id}`),

  create: (data: any) => api.post('/documents', data),

  update: (id: string, data: any) => api.patch(`/documents/${id}`, data),

  delete: (id: string) => api.delete(`/documents/${id}`),

  getExpiringSoon: (params?: any) =>
    api.get('/documents/expiring-soon', { params }),

  getVersions: (id: string, params?: any) =>
    api.get(`/documents/${id}/versions`, { params }),

  getVersion: (id: string, versionId: string) =>
    api.get(`/documents/${id}/versions/${versionId}`),

  addVersion: (id: string, data: any) =>
    api.post(`/documents/${id}/versions`, data),

  getSignatures: (id: string) => api.get(`/documents/${id}/signatures`),

  sign: (id: string, data?: any) => api.post(`/documents/${id}/sign`, data),

  share: (id: string) => api.post(`/documents/${id}/share`),
};

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------
export interface ReportImageUploadOptions {
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

export const reportsApi = {
  getAll: (params?: any) => api.get('/reports', { params }),

  getById: (id: string) => api.get(`/reports/${id}`),

  create: (data: any) => api.post('/reports', data),

  update: (id: string, data: any) => api.patch(`/reports/${id}`, data),

  delete: (id: string) => api.delete(`/reports/${id}`),

  generatePdf: (id: string, data?: any) =>
    api.post(`/reports/${id}/generate-pdf`, data),

  getPdfUrl: (id: string) => api.get(`/reports/${id}/pdf`),

  /**
   * Baixa o PDF via servidor (stream autenticado) — o navegador NUNCA
   * acessa o MinIO diretamente (fix do "Failed to fetch" por CORS/CSP).
   */
  download: async (id: string, filename?: string) => {
    const { data } = await api.get(`/reports/${id}/download`, { responseType: 'blob' });
    const blobUrl = URL.createObjectURL(data as Blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename || `relatorio-${id}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
  },

  sign: (id: string, data?: any) => api.post(`/reports/${id}/sign`, data),

  share: (id: string) => api.post(`/reports/${id}/share`),

  // Public endpoint — no auth required
  validateReport: (id: string) => api.get(`/reports/validate/${id}`),

  // ── Imagens do relatório ──────────────────────────────────────────
  getImages: (id: string) => api.get(`/reports/${id}/images`),

  uploadImages: (
    id: string,
    files: Array<File | Blob>,
    options: ReportImageUploadOptions = {},
  ) => {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));
    return api.post(`/reports/${id}/images`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (event) => {
        if (options.onProgress && event.total) {
          options.onProgress(Math.round((event.loaded / event.total) * 100));
        }
      },
      signal: options.signal,
    });
  },

  replaceImage: (
    imageId: string,
    file: File | Blob,
    options: ReportImageUploadOptions = {},
  ) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.patch(`/reports/images/${imageId}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (event) => {
        if (options.onProgress && event.total) {
          options.onProgress(Math.round((event.loaded / event.total) * 100));
        }
      },
      signal: options.signal,
    });
  },

  deleteImage: (imageId: string) => api.delete(`/reports/images/${imageId}`),
};

// ---------------------------------------------------------------------------
// Recipes
// ---------------------------------------------------------------------------
export const recipesApi = {
  getAll: (params?: any) => api.get('/recipes', { params }),

  getById: (id: string) => api.get(`/recipes/${id}`),

  create: (data: any) => api.post('/recipes', data),

  update: (id: string, data: any) => api.patch(`/recipes/${id}`, data),

  delete: (id: string) => api.delete(`/recipes/${id}`),

  addIngredient: (id: string, data: any) =>
    api.post(`/recipes/${id}/ingredients`, data),

  updateIngredient: (id: string, ingredientId: string, data: any) =>
    api.patch(`/recipes/${id}/ingredients/${ingredientId}`, data),

  deleteIngredient: (id: string, ingredientId: string) =>
    api.delete(`/recipes/${id}/ingredients/${ingredientId}`),

  calculateCost: (id: string, data?: any) =>
    api.post(`/recipes/${id}/calculate-cost`, data),

  calculateNutritional: (id: string, data?: any) =>
    api.post(`/recipes/${id}/calculate-nutritional`, data),

  saveNutritional: (id: string, data: any) =>
    api.post(`/recipes/${id}/nutritional`, data),
};

// ---------------------------------------------------------------------------
// Labels (nutritional labeling)
// ---------------------------------------------------------------------------
export const labelsApi = {
  getAll: (params?: any) => api.get('/labels', { params }),

  getById: (id: string) => api.get(`/labels/${id}`),

  create: (data: any) => api.post('/labels', data),

  update: (id: string, data: any) => api.patch(`/labels/${id}`, data),

  delete: (id: string) => api.delete(`/labels/${id}`),
};

// ---------------------------------------------------------------------------
// Suppliers
// ---------------------------------------------------------------------------
export const suppliersApi = {
  getAll: (params?: any) => api.get('/suppliers', { params }),

  getById: (id: string) => api.get(`/suppliers/${id}`),

  create: (data: any) => api.post('/suppliers', data),

  update: (id: string, data: any) => api.patch(`/suppliers/${id}`, data),

  delete: (id: string) => api.delete(`/suppliers/${id}`),

  addCertificate: (id: string, data: any) =>
    api.post(`/suppliers/${id}/certificates`, data),

  addEvaluation: (id: string, data: any) =>
    api.post(`/suppliers/${id}/evaluations`, data),

  /** Consulta CNPJ na Brasil API via backend */
  cnpjLookup: (cnpj: string) =>
    api.get(`/suppliers/cnpj-lookup/${cnpj.replace(/\D/g, '')}`),
};

// ---------------------------------------------------------------------------
// Inventory
// ---------------------------------------------------------------------------
export const inventoryApi = {
  getAll: (params?: any) => api.get('/inventory', { params }),

  getById: (id: string) => api.get(`/inventory/${id}`),

  create: (data: any) => api.post('/inventory', data),

  update: (id: string, data: any) => api.patch(`/inventory/${id}`, data),

  delete: (id: string) => api.delete(`/inventory/${id}`),

  getAlerts: (params?: any) => api.get('/inventory/alerts', { params }),

  addMovement: (id: string, data: any) =>
    api.post(`/inventory/${id}/movements`, data),
};

// ---------------------------------------------------------------------------
// Financial
// ---------------------------------------------------------------------------
export const financialApi = {
  getAll: (params?: any) => api.get('/financial', { params }),

  getById: (id: string) => api.get(`/financial/${id}`),

  create: (data: any) => api.post('/financial', data),

  update: (id: string, data: any) => api.patch(`/financial/${id}`, data),

  delete: (id: string) => api.delete(`/financial/${id}`),

  getCashFlow: (params?: any) => api.get('/financial/cash-flow', { params }),

  getCategories: (params?: any) =>
    api.get('/financial/categories', { params }),
};

// ---------------------------------------------------------------------------
// CRM
// ---------------------------------------------------------------------------
export const crmApi = {
  getFunnel: (params?: any) => api.get('/crm/funnel', { params }),

  getLeads: (params?: any) => api.get('/crm/leads', { params }),

  getLeadById: (id: string) => api.get(`/crm/leads/${id}`),

  createLead: (data: any) => api.post('/crm/leads', data),

  updateLead: (id: string, data: any) => api.patch(`/crm/leads/${id}`, data),

  deleteLead: (id: string) => api.delete(`/crm/leads/${id}`),

  updateStage: (id: string, data: any) =>
    api.patch(`/crm/leads/${id}/stage`, data),

  addActivity: (id: string, data: any) =>
    api.post(`/crm/leads/${id}/activities`, data),
};

// ---------------------------------------------------------------------------
// Contracts
// ---------------------------------------------------------------------------
export const contractsApi = {
  getAll: (params?: any) => api.get('/contracts', { params }),

  getById: (id: string) => api.get(`/contracts/${id}`),

  create: (data: any) => api.post('/contracts', data),

  update: (id: string, data: any) => api.patch(`/contracts/${id}`, data),

  delete: (id: string) => api.delete(`/contracts/${id}`),

  sign: (id: string, data?: any) => api.post(`/contracts/${id}/sign`, data),

  renew: (id: string, data?: any) => api.post(`/contracts/${id}/renew`, data),
};

// ---------------------------------------------------------------------------
// Training
// ---------------------------------------------------------------------------
export const trainingApi = {
  getCourses: (params?: any) => api.get('/training/courses', { params }),

  getCourseById: (id: string) => api.get(`/training/courses/${id}`),

  createCourse: (data: any) => api.post('/training/courses', data),

  updateCourse: (id: string, data: any) =>
    api.patch(`/training/courses/${id}`, data),

  deleteCourse: (id: string) => api.delete(`/training/courses/${id}`),

  publishCourse: (id: string) => api.post(`/training/courses/${id}/publish`),

  addModule: (courseId: string, data: any) =>
    api.post(`/training/courses/${courseId}/modules`, data),

  updateModule: (courseId: string, moduleId: string, data: any) =>
    api.patch(`/training/courses/${courseId}/modules/${moduleId}`, data),

  deleteModule: (courseId: string, moduleId: string) =>
    api.delete(`/training/courses/${courseId}/modules/${moduleId}`),

  enroll: (courseId: string, data?: any) =>
    api.post(`/training/courses/${courseId}/enroll`, data),

  getEnrollments: (params?: any) => api.get('/training/enrollments', { params }),

  updateProgress: (enrollmentId: string, data: any) =>
    api.patch(`/training/enrollments/${enrollmentId}/progress`, data),

  submitQuiz: (moduleId: string, data: any) =>
    api.post(`/training/modules/${moduleId}/quiz/submit`, data),

  getCertificates: (params?: any) =>
    api.get('/training/certificates', { params }),
};

// ---------------------------------------------------------------------------
// Subscriptions
// ---------------------------------------------------------------------------
export const subscriptionsApi = {
  // Public endpoints — no auth required
  getPlans: (params?: any) => api.get('/subscriptions/plans', { params }),

  getPlanById: (id: string) => api.get(`/subscriptions/plans/${id}`),

  validateCoupon: (data: any) =>
    api.post('/subscriptions/validate-coupon', data),

  // Formulário do plano ENTERPRISE (público — o interessado pode não ter conta)
  createEnterpriseLead: (data: {
    name: string;
    email: string;
    companyName?: string;
    whatsapp?: string;
    message?: string;
    source?: string;
  }) => api.post('/subscriptions/enterprise-lead', data),

  getCurrent: () => api.get('/subscriptions/current'),

  create: (data: any) => api.post('/subscriptions', data),

  cancel: (data?: any) => api.post('/subscriptions/cancel', data),

  reactivate: (data?: any) => api.post('/subscriptions/reactivate', data),

  upgrade: (data: any) => api.patch('/subscriptions/upgrade', data),

  getChangePlanPreview: (planId: string) =>
    api.get(`/subscriptions/change-plan/${planId}/preview`),

  changePlan: (planId: string) =>
    api.post('/subscriptions/change-plan', { planId }),

  getInvoices: (params?: any) => api.get('/subscriptions/invoices', { params }),

  getInvoiceById: (id: string) => api.get(`/subscriptions/invoices/${id}`),

  getUsage: () => api.get('/subscriptions/usage'),

  // -------------------------------------------------------------------------
  // Meu Financeiro — dados reais de cobrança da empresa
  // -------------------------------------------------------------------------
  getFinanceSummary: () => api.get('/subscriptions/finance/summary'),

  getFinanceTransactions: (params?: any) =>
    api.get('/subscriptions/finance/transactions', { params }),

  getPaidInvoices: () => api.get('/subscriptions/finance/invoices/paid'),

  getOpenInvoices: () => api.get('/subscriptions/finance/invoices/open'),

  getOverdueInvoices: () => api.get('/subscriptions/finance/invoices/overdue'),

  getFinanceDetails: () => api.get('/subscriptions/finance/details'),
};

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------
export const paymentsApi = {
  // Public endpoint — no auth required
  getMethods: () => api.get('/payments/methods'),

  createCheckout: (data: { planId: string; billingCycle: 'MONTHLY' | 'YEARLY'; couponCode?: string }) =>
    api.post('/payments/create-checkout', data),

  // Chave PÚBLICA do Stripe (pk_) para o checkout embutido — o segredo sk_
  // nunca sai do servidor
  getStripePublicKey: () => api.get('/payments/stripe-public-key'),

  // Checkout transparente (Payment Element dentro da plataforma):
  // cobrança: client_secret do PaymentIntent; trial: setupIntentClientSecret
  // (cartão validado agora, cobrança ao fim dos dias grátis)
  createSubscriptionIntent: (data: { planId: string; billingCycle: 'MONTHLY' | 'YEARLY'; couponCode?: string }) =>
    api.post('/payments/subscription-intent', data),

  // SetupIntent para cadastrar/atualizar o cartão da assinatura (sem cobrar)
  createSetupIntent: () => api.post('/payments/setup-intent'),

  // Confirma o SetupIntent e define o cartão como padrão; com paymentId
  // (checkout do trial) cria a subscription e ativa o teste grátis
  confirmSetupIntent: (setupIntentId: string, paymentId?: string) =>
    api.post('/payments/setup-intent/confirm', { setupIntentId, paymentId }),

  getPaymentMethod: () => api.get('/payments/payment-method'),

  // Regularizar fatura pendente (nova tentativa com cartão, pix ou boleto)
  retryInvoice: (invoiceId: string, method: 'card' | 'pix' | 'boleto') =>
    api.post(`/payments/invoices/${invoiceId}/retry`, { method }),

  createPreference: (data: any) => api.post('/payments/create-preference', data),

  getStatus: (paymentId: string) => api.get(`/payments/status/${paymentId}`),

  getHistory: (params?: any) => api.get('/payments/history', { params }),

  // Assentos extras (R$ 20/mês por usuário além do incluído no plano)
  getSeats: () => api.get('/payments/seats'),

  addSeats: (count = 1) => api.post('/payments/seats/add', { count }),

  syncSeats: () => api.post('/payments/seats/sync'),
};

// ---------------------------------------------------------------------------
// Affiliates
// ---------------------------------------------------------------------------
export const affiliatesApi = {
  // Public endpoint — no auth required
  click: (code: string) => api.get(`/affiliates/click/${code}`),

  apply: (data: any) => api.post('/affiliates/apply', data),

  updateBankData: (data: any) => api.patch('/affiliates/me', data),

  getDashboard: () => api.get('/affiliates/dashboard'),

  getCommissions: (params?: any) =>
    api.get('/affiliates/commissions', { params }),

  withdraw: (data: any) => api.post('/affiliates/withdraw', data),

  // Convite por email — a API envia um email profissional (imagem + detalhes)
  shareEmail: (data: { to: string; message?: string }) =>
    api.post('/affiliates/share-email', data),

  getPayouts: (params?: any) => api.get('/affiliates/payouts', { params }),

  // Admin endpoints
  adminGetApplications: (params?: any) =>
    api.get('/affiliates/admin/applications', { params }),

  adminGetPayouts: (params?: any) =>
    api.get('/affiliates/admin/payouts', { params }),

  adminApprove: (id: string) => api.post(`/affiliates/admin/approve/${id}`),

  adminReject: (id: string) => api.post(`/affiliates/admin/reject/${id}`),

  adminProcessPayout: (id: string, data?: any) =>
    api.post(`/affiliates/admin/payouts/${id}/process`, data),
};

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------
export const usersApi = {
  getAll: (params?: any) => api.get('/users', { params }),

  getById: (id: string) => api.get(`/users/${id}`),

  create: (data: any) => api.post('/users', data),

  // Convite por email: o membro define a própria senha em /aceitar-convite
  invite: (data: any) => api.post('/users/invite', data),

  // Público: aceite do convite (nome + senha definidos pelo convidado)
  claimInvite: (data: any) => api.post('/users/claim-invite', data),

  update: (id: string, data: any) => api.patch(`/users/${id}`, data),

  delete: (id: string) => api.delete(`/users/${id}`),
};

// ---------------------------------------------------------------------------
// Companies
// ---------------------------------------------------------------------------
export const companiesApi = {
  getProfile: () => api.get('/companies/profile'),

  updateProfile: (data: any) => api.patch('/companies/profile', data),

  getSettings: () => api.get('/companies/settings'),

  updateSettings: (data: any) => api.patch('/companies/settings', data),

  updateLogo: (logo: string) => api.patch('/companies/logo', { logo }),

  /** Gera logotipo procedimental a partir do nome da empresa (substitui o atual). */
  generateLogo: () => api.post('/companies/logo/generate'),

  /** Remove o logo atual (as exportações voltam ao cabeçalho tipográfico). */
  removeLogo: () => api.delete('/companies/logo'),

  getMine: () => api.get('/companies/mine'),

  create: (data: { name: string }) => api.post('/companies', data),

  delete: () => api.delete('/companies'),

  switch: (id: string) => api.post(`/companies/${id}/switch`),
};

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
export const notificationsApi = {
  getAll: (params?: any) => api.get('/notifications', { params }),

  getUnreadCount: () => api.get('/notifications/unread-count'),

  markRead: (id: string) => api.patch(`/notifications/${id}/read`),

  markAllRead: () => api.patch('/notifications/read-all'),

  delete: (id: string) => api.delete(`/notifications/${id}`),
};

// ---------------------------------------------------------------------------
// Upload
// Backend endpoints consume multipart/form-data (`file` / `files` fields).
// ---------------------------------------------------------------------------
export const uploadApi = {
  uploadFile: (file: File | Blob, folder?: string) => {
    const formData = new FormData();
    formData.append('file', file);
    if (folder) formData.append('folder', folder);
    return api.post('/upload/file', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  uploadFiles: (files: Array<File | Blob>, folder?: string) => {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));
    if (folder) formData.append('folder', folder);
    return api.post('/upload/files', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  deleteFile: (key: string) =>
    api.delete(`/upload/file/${encodeURIComponent(key)}`),

  getSignedUrl: (data: { key: string; expiresIn?: number }) =>
    api.post('/upload/signed-url', data),

  getUploadUrl: (data: { key: string; contentType: string; size?: number }) =>
    api.post('/upload/upload-url', data),
};

// ---------------------------------------------------------------------------
// Admin (SUPER_ADMIN only)
// ---------------------------------------------------------------------------
export const adminApi = {
  getDashboard: () => api.get('/admin/dashboard'),

  getUsers: (params?: any) => api.get('/admin/users', { params }),

  updateUser: (id: string, data: any) => api.patch(`/admin/users/${id}`, data),

  deleteUser: (id: string) => api.delete(`/admin/users/${id}`),

  getCompanies: (params?: any) => api.get('/admin/companies', { params }),

  getSubscriptions: (params?: any) => api.get('/admin/subscriptions', { params }),

  getPayments: (params?: any) => api.get('/admin/payments', { params }),

  getCoupons: (params?: any) => api.get('/admin/coupons', { params }),

  createCoupon: (data: any) => api.post('/admin/coupons', data),

  updateCoupon: (id: string, data: any) => api.patch(`/admin/coupons/${id}`, data),

  deleteCoupon: (id: string) => api.delete(`/admin/coupons/${id}`),

  // Billing (fase de cobrança) — dados reais, somente leitura
  getBillingDashboard: () => api.get('/admin/billing-dashboard'),

  getInvoices: (params?: any) => api.get('/admin/invoices', { params }),

  cancelSubscription: (id: string, reason?: string) =>
    api.post(`/admin/subscriptions/${id}/cancel`, { reason }),

  getCompanyFinance: (id: string) => api.get(`/admin/companies/${id}/finance`),

  getBillingReminderRules: () => api.get('/admin/billing-reminder-rules'),

  updateBillingReminderRules: (data: any) => api.put('/admin/billing-reminder-rules', data),

  getNotifications: (params?: any) => api.get('/admin/notifications', { params }),

  sendPromotion: (data: {
    subject: string;
    title: string;
    bodyText: string;
    buttonText?: string;
    buttonUrl?: string;
  }) => api.post('/newsletter/send-promotion', data),
};

// ---------------------------------------------------------------------------
// Sheets (Planilhas Inteligentes)
// ---------------------------------------------------------------------------
export const sheetsApi = {
  getAll: (params?: any) => api.get('/sheets', { params }),

  getTemplates: () => api.get('/sheets/templates'),

  getTemplate: (id: string) => api.get(`/sheets/templates/${id}`),

  generate: (data: any) => api.post('/sheets', data),

  getById: (id: string) => api.get(`/sheets/${id}`),

  /** Verificação pré-exportação: estrutura esperada + pendências honestas. */
  verify: (id: string) => api.get(`/sheets/${id}/verify`),

  updateCells: (id: string, updates: any[]) =>
    api.patch(`/sheets/${id}/cells`, { updates }),

  autofill: (id: string) => api.post(`/sheets/${id}/autofill`),

  fillDown: (id: string, table: string) =>
    api.post(`/sheets/${id}/fill-down`, { table }),

  save: (id: string, data?: any) => api.post(`/sheets/${id}/save`, data ?? {}),

  addRows: (id: string, table: string, count = 1) =>
    api.post(`/sheets/${id}/rows`, { table, count }),

  removeRow: (id: string, table: string, rowIndex: number) =>
    api.delete(`/sheets/${id}/rows`, { data: { table, rowIndex } }),

  updateMeta: (id: string, data: any) => api.patch(`/sheets/${id}`, data),

  close: (id: string) => api.post(`/sheets/${id}/close`),

  reopen: (id: string) => api.post(`/sheets/${id}/reopen`),

  archive: (id: string) => api.post(`/sheets/${id}/archive`),

  remove: (id: string) => api.delete(`/sheets/${id}`),

  duplicate: (id: string, data: any) => api.post(`/sheets/${id}/duplicate`, data),

  getVersions: (id: string) => api.get(`/sheets/${id}/versions`),

  getVersion: (id: string, version: number) => api.get(`/sheets/${id}/versions/${version}`),

  restoreVersion: (id: string, version: number) =>
    api.post(`/sheets/${id}/restore`, { version }),

  createShare: (id: string, data: any) => api.post(`/sheets/${id}/shares`, data),

  listShares: (id: string) => api.get(`/sheets/${id}/shares`),

  revokeShare: (id: string, shareId: string) =>
    api.delete(`/sheets/${id}/shares/${shareId}`),

  export: (id: string, format: 'xlsx' | 'pdf' | 'csv') =>
    api.get(`/sheets/${id}/export/${format}`, { responseType: 'blob' }),

  // Acesso público via link
  getShared: (token: string) => api.get(`/sheets/shared/${token}`),

  updateShared: (token: string, data: any) =>
    api.patch(`/sheets/shared/${token}/cells`, data),
};

// ---------------------------------------------------------------------------
// Patients (área nutricional)
// ---------------------------------------------------------------------------
export const patientsApi = {
  getAll: (params?: any) => api.get('/patients', { params }),

  getById: (id: string) => api.get(`/patients/${id}`),

  create: (data: any) => api.post('/patients', data),

  update: (id: string, data: any) => api.patch(`/patients/${id}`, data),

  delete: (id: string) => api.delete(`/patients/${id}`),

  // Acesso ao portal
  grantPortalAccess: (id: string, data: any) =>
    api.post(`/patients/${id}/portal-access`, data),

  revokePortalAccess: (id: string) =>
    api.delete(`/patients/${id}/portal-access`),

  // Convite do portal por email (paciente cria a própria senha)
  invitePortalAccess: (id: string, data: any) =>
    api.post(`/patients/${id}/portal-invite`, data),

  claimPortalInvite: (data: any) =>
    api.post('/patients/portal-claim', data),

  // Planos alimentares
  listMealPlans: (id: string) => api.get(`/patients/${id}/meal-plans`),

  createMealPlan: (id: string, data: any) =>
    api.post(`/patients/${id}/meal-plans`, data),

  getMealPlan: (mealPlanId: string) =>
    api.get(`/patients/meal-plans/${mealPlanId}`),

  updateMealPlan: (mealPlanId: string, data: any) =>
    api.patch(`/patients/meal-plans/${mealPlanId}`, data),

  deleteMealPlan: (mealPlanId: string) =>
    api.delete(`/patients/meal-plans/${mealPlanId}`),

  // Água
  listWaterGoals: (id: string) => api.get(`/patients/${id}/water-goals`),

  createWaterGoal: (id: string, data: any) =>
    api.post(`/patients/${id}/water-goals`, data),

  updateWaterGoal: (goalId: string, data: any) =>
    api.patch(`/patients/water-goals/${goalId}`, data),

  deleteWaterGoal: (goalId: string) =>
    api.delete(`/patients/water-goals/${goalId}`),

  listWaterIntakes: (id: string, date?: string) =>
    api.get(`/patients/${id}/water-intakes`, { params: date ? { date } : undefined }),

  createWaterIntake: (id: string, data: any) =>
    api.post(`/patients/${id}/water-intakes`, data),

  // Peso e evolução
  listWeights: (id: string) => api.get(`/patients/${id}/weights`),

  createWeight: (id: string, data: any) =>
    api.post(`/patients/${id}/weights`, data),

  deleteWeight: (weightId: string) =>
    api.delete(`/patients/weights/${weightId}`),

  listEvolution: (id: string) => api.get(`/patients/${id}/evolution`),

  createEvolution: (id: string, data: any) =>
    api.post(`/patients/${id}/evolution`, data),

  deleteEvolution: (entryId: string) =>
    api.delete(`/patients/evolution/${entryId}`),

  // Portal do paciente (role CLIENT)
  portalDashboard: () => api.get('/patients/portal/dashboard'),

  portalEvolution: () => api.get('/patients/portal/evolution'),

  portalAddEvolution: (data: any) =>
    api.post('/patients/portal/evolution', data),

  portalLogWater: (data: any) =>
    api.post('/patients/portal/water-intakes', data),

  portalAddWeight: (data: any) => api.post('/patients/portal/weights', data),
};

// ---------------------------------------------------------------------------
// Feedback (widget, portal e painel administrativo)
// ---------------------------------------------------------------------------
export const feedbackApi = {
  create: (data: any) => api.post('/feedback', data),

  config: () => api.get('/feedback/config'),

  home: () => api.get('/feedback/home'),

  mine: (params?: any) => api.get('/feedback/mine', { params }),

  portal: (params?: any) => api.get('/feedback/portal', { params }),

  getById: (id: string) => api.get(`/feedback/${id}`),

  update: (id: string, data: any) => api.patch(`/feedback/${id}`, data),

  delete: (id: string) => api.delete(`/feedback/${id}`),

  vote: (id: string) => api.post(`/feedback/${id}/vote`),

  unvote: (id: string) => api.delete(`/feedback/${id}/vote`),

  listComments: (id: string) => api.get(`/feedback/${id}/comments`),

  addComment: (id: string, data: any) => api.post(`/feedback/${id}/comments`, data),

  deleteComment: (id: string, commentId: string) =>
    api.delete(`/feedback/${id}/comments/${commentId}`),

  getPreferences: () => api.get('/feedback/preferences'),

  updatePreferences: (data: any) => api.patch('/feedback/preferences', data),

  reviewStatus: () => api.get('/feedback/review'),

  submitReview: (data: any) => api.post('/feedback/review', data),
};

export const adminFeedbackApi = {
  list: (params?: any) => api.get('/admin/feedback', { params }),

  stats: () => api.get('/admin/feedback/stats'),

  getById: (id: string) => api.get(`/admin/feedback/${id}`),

  update: (id: string, data: any) => api.patch(`/admin/feedback/${id}`, data),

  reply: (id: string, data: any) => api.post(`/admin/feedback/${id}/reply`, data),

  delete: (id: string) => api.delete(`/admin/feedback/${id}`),

  deleteComment: (id: string, commentId: string) =>
    api.delete(`/admin/feedback/${id}/comments/${commentId}`),

  getSettings: () => api.get('/admin/feedback/settings'),

  updateSettings: (data: any) => api.patch('/admin/feedback/settings', data),

  aiInsights: () => api.get('/admin/feedback/ai/insights'),

  aiSummary: (id: string) => api.get(`/admin/feedback/${id}/ai-summary`),
};

// ---------------------------------------------------------------------------
// LEIS — biblioteca profissional de legislação sanitária (fontes oficiais)
// ---------------------------------------------------------------------------
export const lawsApi = {
  list: (params?: any) => api.get('/laws', { params }),

  meta: () => api.get('/laws/meta'),

  getById: (id: string) => api.get(`/laws/${id}`),

  /** Atualização administrativa (inclui marcar lastVerifiedAt). */
  update: (id: string, data: any) => api.patch(`/laws/${id}`, data),
};

// ---------------------------------------------------------------------------
// Aggregated export for convenience
// ---------------------------------------------------------------------------
export const apiServices = {
  clients: clientsApi,
  checklists: checklistsApi,
  inspections: inspectionsApi,
  events: eventsApi,
  documents: documentsApi,
  reports: reportsApi,
  recipes: recipesApi,
  suppliers: suppliersApi,
  inventory: inventoryApi,
  financial: financialApi,
  crm: crmApi,
  contracts: contractsApi,
  training: trainingApi,
  subscriptions: subscriptionsApi,
  payments: paymentsApi,
  affiliates: affiliatesApi,
  users: usersApi,
  companies: companiesApi,
  notifications: notificationsApi,
  upload: uploadApi,
  admin: adminApi,
  sheets: sheetsApi,
  patients: patientsApi,
  feedback: feedbackApi,
  adminFeedback: adminFeedbackApi,
  laws: lawsApi,
};
