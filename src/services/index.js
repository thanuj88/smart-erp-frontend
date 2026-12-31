import api from './api';

function persistAuth(data) {
  const access = data.accessToken || data.token;
  if (access) localStorage.setItem('token', access);
  if (data.refreshToken) localStorage.setItem('refreshToken', data.refreshToken);
  if (data.user) localStorage.setItem('user', JSON.stringify(data.user));
}

export const authService = {
  login: async (email, password, captchaToken) => {
    const response = await api.post('/auth/login', { email, password, captchaToken });
    persistAuth(response.data);
    return response.data;
  },

  loginPin: async (email, pin, tenantId, branchId, captchaToken) => {
    const response = await api.post('/auth/login/pin', { email, pin, tenantId, branchId, captchaToken });
    persistAuth(response.data);
    return response.data;
  },

  register: async (payload) => {
    const response = await api.post('/auth/register', payload);
    return response.data;
  },

  verifyEmail: async (token) => {
    const response = await api.post('/auth/verify-email', { token });
    return response.data;
  },

  resendVerification: async (email) => {
    const response = await api.post('/auth/resend-verification', { email });
    return response.data;
  },

  forgotPassword: async (email, captchaToken) => {
    const response = await api.post('/auth/forgot-password', { email, captchaToken });
    return response.data;
  },

  resetPassword: async (token, newPassword) => {
    const response = await api.post('/auth/reset-password', { token, newPassword });
    return response.data;
  },

  logout: async () => {
    const refreshToken = localStorage.getItem('refreshToken');
    if (refreshToken) {
      try {
        await api.post('/auth/logout', { refreshToken });
      } catch {
        /* session cleared locally regardless */
      }
    }
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
  },

  getCurrentUser: () => {
    const userStr = localStorage.getItem('user');
    return userStr ? JSON.parse(userStr) : null;
  },

  getProfile: async () => {
    const response = await api.get('/auth/profile');
    localStorage.setItem('user', JSON.stringify(response.data));
    return response.data;
  },

  setPin: async (pin) => {
    const response = await api.post('/auth/pin', { pin });
    return response.data;
  },

  changePassword: async (currentPassword, newPassword) => {
    const response = await api.post('/auth/change-password', {
      currentPassword,
      newPassword,
    });
    // The server signs out every session on a password change and returns a fresh pair for this one.
    persistAuth(response.data);
    return response.data;
  },

  listBranches: async (tenantId) => {
    const response = await api.get(`/auth/branches?tenantId=${tenantId}`);
    return response.data;
  },
};

export const settingsService = {
  get: async () => {
    const response = await api.get('/settings');
    return response.data;
  },
  update: async (payload) => {
    const response = await api.put('/settings', payload);
    return response.data;
  },
  updateModules: async (enabledModules) => {
    const response = await api.put('/settings/modules', { enabledModules });
    return response.data;
  },
  resetBusinessData: async () => {
    const response = await api.post('/settings/reset-business-data', { confirmation: 'RESET' });
    return response.data;
  },
};

export const platformService = {
  getReports: async () => {
    const response = await api.get('/platform/reports');
    return response.data;
  },
  listTenants: async (includeDeleted = false) => {
    const response = await api.get('/platform/tenants', { params: { includeDeleted } });
    return response.data;
  },
  createTenant: async (payload) => {
    const response = await api.post('/platform/tenants', payload);
    return response.data;
  },
  deleteTenant: async (tenantId) => {
    const response = await api.delete(`/platform/tenants/${tenantId}`);
    return response.data;
  },
  updateTenantStatus: async (tenantId, status) => {
    const response = await api.patch(`/platform/tenants/${tenantId}/status`, { status });
    return response.data;
  },
  assignTenantPlan: async (tenantId, planCode) => {
    const response = await api.put(`/platform/tenants/${tenantId}/plan`, { planCode });
    return response.data;
  },
  updateBusinessType: async (tenantId, payload) => {
    const response = await api.patch(`/platform/tenants/${tenantId}/business-type`, payload);
    return response.data;
  },
  listPlans: async () => {
    const response = await api.get('/platform/plans');
    return response.data;
  },
  listFeatures: async () => {
    const response = await api.get('/platform/features');
    return response.data.features || [];
  },
  createPlan: async (payload) => {
    const response = await api.post('/platform/plans', payload);
    return response.data;
  },
  updatePlan: async (code, payload) => {
    const response = await api.put(`/platform/plans/${code}`, payload);
    return response.data;
  },
  listUsers: async () => {
    const response = await api.get('/platform/users');
    return response.data;
  },
  createUser: async (payload) => {
    const response = await api.post('/platform/users', payload);
    return response.data;
  },
  updateUser: async (id, payload) => {
    const response = await api.put(`/platform/users/${id}`, payload);
    return response.data;
  },
  listPermissions: async () => {
    const response = await api.get('/platform/permissions');
    return response.data;
  },
  createPermission: async (payload) => {
    const response = await api.post('/platform/permissions', payload);
    return response.data;
  },
  listRoles: async () => {
    const response = await api.get('/platform/roles');
    return response.data;
  },
  createRole: async (payload) => {
    const response = await api.post('/platform/roles', payload);
    return response.data;
  },
  getRole: async (code) => {
    const response = await api.get(`/platform/roles/${code}`);
    return response.data;
  },
  updateRolePermissions: async (code, permissions) => {
    const response = await api.put(`/platform/roles/${code}/permissions`, { permissions });
    return response.data;
  },
};

/** Capability codes used for UI gating (must match backend PERMISSIONS) */
export const PERMISSIONS = {
  SALES_CREATE: 'sales:create',
  SALES_VIEW: 'sales:view',
  INVENTORY_MANAGE: 'inventory:manage',
  INVENTORY_VIEW: 'inventory:view',
  REPORTS_VIEW: 'reports:view',
  USERS_VIEW: 'users:view',
  USERS_MANAGE: 'users:manage',
  SETTINGS_MANAGE: 'settings:manage',
  SUBSCRIPTION_MANAGE: 'subscription:manage',
  PLATFORM_MANAGE: 'platform:manage',
  TENANTS_VIEW: 'tenants:view',
  TENANTS_MANAGE: 'tenants:manage',
  ROLES_MANAGE: 'roles:manage',
};

export const itemService = {
  getAll: async () => {
    const response = await api.get('/items');
    return response.data;
  },

  getAvailable: async () => {
    const response = await api.get('/items/available');
    return response.data;
  },

  getById: async (id) => {
    const response = await api.get(`/items/${id}`);
    return response.data;
  },

  getByCategory: async (categoryId) => {
    const response = await api.get(`/items/category/${categoryId}`);
    return response.data;
  },

  create: async (itemData) => {
    const response = await api.post('/items', itemData);
    return response.data;
  },

  update: async (id, itemData) => {
    const response = await api.put(`/items/${id}`, itemData);
    return response.data;
  },

  delete: async (id) => {
    const response = await api.delete(`/items/${id}`);
    return response.data;
  },

  // Moves units from return stock to sellable stock in one atomic update.
  releaseReturns: async (id, quantity) => {
    const response = await api.post(`/items/${id}/release-returns`, { quantity });
    return response.data;
  },

  search: async (query) => {
    const response = await api.get(`/items/search?q=${query}`);
    return response.data;
  },
};

export const categoryService = {
  getAll: async () => {
    const response = await api.get('/categories');
    return response.data;
  },

  getById: async (id) => {
    const response = await api.get(`/categories/${id}`);
    return response.data;
  },

  create: async (categoryData) => {
    const response = await api.post('/categories', categoryData);
    return response.data;
  },

  update: async (id, categoryData) => {
    const response = await api.put(`/categories/${id}`, categoryData);
    return response.data;
  },

  delete: async (id) => {
    const response = await api.delete(`/categories/${id}`);
    return response.data;
  },

  search: async (query) => {
    const response = await api.get(`/categories/search?q=${query}`);
    return response.data;
  },
};

export const promotionService = {
  getAll: async () => {
    const response = await api.get('/promotions');
    return response.data;
  },

  getActive: async () => {
    const response = await api.get('/promotions/active');
    return response.data;
  },

  getById: async (id) => {
    const response = await api.get(`/promotions/${id}`);
    return response.data;
  },

  create: async (data) => {
    const response = await api.post('/promotions', data);
    return response.data;
  },

  update: async (id, data) => {
    const response = await api.put(`/promotions/${id}`, data);
    return response.data;
  },

  delete: async (id) => {
    const response = await api.delete(`/promotions/${id}`);
    return response.data;
  },
};

export const saleService = {
  /** payload: { lines: [{ itemId, quantity }], idempotencyKey, orderNumber?, customerPhone? } */
  processCashSale: async (payload) => {
    const response = await api.post('/sales/cash', payload);
    return response.data;
  },

  processInstallmentSale: async (saleData) => {
    const response = await api.post('/sales/installment', saleData);
    return response.data;
  },

  getOrder: async (orderNumber) => {
    const response = await api.get(`/sales/orders/${encodeURIComponent(orderNumber)}`);
    return response.data;
  },

  createReturn: async (payload) => {
    const response = await api.post('/sales/returns', payload);
    return response.data;
  },

  getReturns: async () => {
    const response = await api.get('/sales/returns');
    return response.data;
  },

  getAll: async () => {
    const response = await api.get('/sales');
    return response.data;
  },

  getToday: async () => {
    const response = await api.get('/sales/today');
    return response.data;
  },

  getRecent: async (days = 7) => {
    const response = await api.get(`/sales/recent?days=${days}`);
    return response.data;
  },

  getDailySummary: async () => {
    const response = await api.get('/sales/summary/daily');
    return response.data;
  },

  getWeeklySummary: async () => {
    const response = await api.get('/sales/summary/weekly');
    return response.data;
  },

  getMonthlySummary: async () => {
    const response = await api.get('/sales/summary/monthly');
    return response.data;
  },

  getOverallSummary: async () => {
    const response = await api.get('/sales/summary/overall');
    return response.data;
  },

  getDiscounts: async ({ from, to } = {}) => {
    const response = await api.get('/sales/discounts', { params: { from, to } });
    return response.data;
  },

  getRefundReport: async ({ from, to } = {}) => {
    const response = await api.get('/sales/refunds', { params: { from, to } });
    return response.data;
  },

  getByDateRange: async (startDate, endDate) => {
    const response = await api.get(`/sales/date-range?startDate=${startDate}&endDate=${endDate}`);
    return response.data;
  },

  getSummary: async (range = '1Y') => {
    const response = await api.get(`/sales/summary?range=${range}`);
    return response.data;
  },

  getTrend: async (range = '1Y') => {
    const response = await api.get(`/sales/summary/trend?range=${range}`);
    return response.data;
  },

  getTop: async (range = 'week', limit = 6) => {
    const response = await api.get(`/sales/top?range=${range}&limit=${limit}`);
    return response.data;
  },
};

export const userService = {
  getAll: async () => {
    const response = await api.get('/users');
    return response.data;
  },

  create: async (userData) => {
    const response = await api.post('/users', userData);
    return response.data;
  },

  update: async (id, userData) => {
    const response = await api.put(`/users/${id}`, userData);
    return response.data;
  },

  delete: async (id) => {
    const response = await api.delete(`/users/${id}`);
    return response.data;
  },
};

export const installmentSettingsService = {
  getAll: async () => {
    const response = await api.get('/installment-settings');
    return response.data;
  },

  update: async (settings) => {
    const response = await api.put('/installment-settings', settings);
    return response.data;
  },

  delete: async (months) => {
    const response = await api.delete(`/installment-settings/${months}`);
    return response.data;
  },
};

export const customerService = {
  getAll: async () => {
    const response = await api.get('/customers');
    return response.data;
  },

  getById: async (id) => {
    const response = await api.get(`/customers/${id}`);
    return response.data;
  },

  search: async (query) => {
    const response = await api.get(`/customers/search?q=${encodeURIComponent(query)}`);
    return response.data;
  },

  lookupByPhone: async (phone) => {
    const response = await api.get(`/customers/lookup?phone=${encodeURIComponent(phone)}`);
    return response.data;
  },

  create: async (payload) => {
    const response = await api.post('/customers', payload);
    return response.data;
  },

  update: async (id, payload) => {
    const response = await api.put(`/customers/${id}`, payload);
    return response.data;
  },

  delete: async (id) => {
    const response = await api.delete(`/customers/${id}`);
    return response.data;
  },
};

export const installmentPlanService = {
  getAll: async () => {
    const response = await api.get('/installment-plans');
    return response.data;
  },

  getActive: async () => {
    const response = await api.get('/installment-plans/active');
    return response.data;
  },

  getCompleted: async () => {
    const response = await api.get('/installment-plans/completed');
    return response.data;
  },

  getById: async (id) => {
    const response = await api.get(`/installment-plans/${id}`);
    return response.data;
  },

  updateStatus: async (id, status) => {
    const response = await api.put(`/installment-plans/${id}/status`, { status });
    return response.data;
  },
};

export const activityLogService = {
  list: async ({ from, to, action, email, cursor, limit } = {}) => {
    const response = await api.get('/activity-logs', {
      params: { from, to, action, email, cursor, limit },
    });
    return response.data;
  },
};

export const installmentPaymentService = {
  getPending: async () => {
    const response = await api.get('/installment-payments/pending');
    return response.data;
  },

  getOverdue: async () => {
    const response = await api.get('/installment-payments/overdue');
    return response.data;
  },

  recordPayment: async (id, amountPaid, notes) => {
    const response = await api.post(`/installment-payments/${id}/pay`, {
      amountPaid,
      notes,
    });
    return response.data;
  },
};

export const resourceService = {
  list: async () => (await api.get('/resources')).data,
  create: async (payload) => (await api.post('/resources', payload)).data,
  update: async (id, payload) => (await api.put(`/resources/${id}`, payload)).data,
  delete: async (id) => (await api.delete(`/resources/${id}`)).data,
};

export const packageService = {
  list: async () => (await api.get('/packages')).data,
  create: async (payload) => (await api.post('/packages', payload)).data,
  update: async (id, payload) => (await api.put(`/packages/${id}`, payload)).data,
  delete: async (id) => (await api.delete(`/packages/${id}`)).data,
};

export const expenseService = {
  getAll: async () => (await api.get('/expenses')).data,
  create: async (payload) => (await api.post('/expenses', payload)).data,
  update: async (id, payload) => (await api.put(`/expenses/${id}`, payload)).data,
  delete: async (id) => (await api.delete(`/expenses/${id}`)).data,
  getCategories: async () => (await api.get('/expenses/categories')).data,
  createCategory: async (payload) => (await api.post('/expenses/categories', payload)).data,
};

export const exportService = {
  /** CSV file for one dataset. `from` / `to` are days in this browser's time zone. */
  download: async (type, { from, to } = {}) => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    try {
      const response = await api.get(`/exports/${type}`, {
        params: { from: from || undefined, to: to || undefined, tz },
        responseType: 'blob',
      });
      return response.data;
    } catch (error) {
      // With responseType 'blob' the JSON error body arrives as a blob too.
      const body = error.response?.data;
      if (body instanceof Blob) {
        try {
          error.response.data = JSON.parse(await body.text());
        } catch {
          error.response.data = null;
        }
      }
      throw error;
    }
  },
};

export const bookingService = {
  list: async (date) => {
    const params = {};
    if (typeof date === 'string' && date) params.date = date;
    else if (date && typeof date === 'object') {
      if (date.from) params.from = date.from;
      if (date.to) params.to = date.to;
    }
    return (await api.get('/bookings', { params })).data;
  },
  create: async (payload) => (await api.post('/bookings', payload)).data,
  get: async (id) => (await api.get(`/bookings/${id}`)).data,
  update: async (id, payload) => (await api.put(`/bookings/${id}`, payload)).data,
  payBalance: async (id, payload = {}) => (await api.post(`/bookings/${id}/pay-balance`, payload)).data,
  payAdvance: async (id, payload) => (await api.post(`/bookings/${id}/pay-advance`, payload)).data,
  checkIn: async (id, startsAt) => (await api.post(`/bookings/${id}/check-in`, { starts_at: startsAt })).data,
  saveAddOns: async (id, payload) => (await api.post(`/bookings/${id}/add-ons`, payload)).data,
  extend: async (id) => (await api.post(`/bookings/${id}/extend`)).data,
  removeExtension: async (id, managerPin) => (await api.post(`/bookings/${id}/extensions/remove`, { managerPin })).data,
  checkout: async (id, payload) => (await api.post(`/bookings/${id}/checkout`, payload)).data,
  cancel: async (id, payload) => (await api.post(`/bookings/${id}/cancel`, payload || {})).data,
  noShow: async (id) => (await api.post(`/bookings/${id}/no-show`)).data,
};
