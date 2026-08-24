/**
 * Plain Backtest API
 * ===================
 * Small, self-contained API client for the Plain Backtesting tab's
 * /plain-backtest/* endpoints. Deliberately NOT importing services/api.js —
 * this file (and the whole Plain Backtesting feature) is fully isolated by
 * design, so the shared api.js is never touched or depended on. Mirrors its
 * token storage (`access_token` in localStorage) and error shape
 * (`{status, message, data}`) purely for consistency with the rest of the
 * app's error handling conventions, not by importing it.
 */

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

function getToken() {
  return localStorage.getItem('access_token');
}

async function request(endpoint, options = {}) {
  const url = `${API_BASE_URL}${endpoint}`;
  const token = getToken();

  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(url, { ...options, headers });
  } catch (error) {
    throw { status: 0, message: 'Network error — check your connection and try again.' };
  }

  let data;
  try {
    data = await response.json();
  } catch (jsonError) {
    throw { status: response.status, message: `Server error (${response.status}): Invalid response format`, data: null };
  }

  if (!response.ok) {
    const detail = data.detail;
    const message = Array.isArray(detail)
      ? detail.map(e => e.msg || JSON.stringify(e)).join('; ')
      : (detail || 'An error occurred');
    throw { status: response.status, message, data };
  }

  return data;
}

export async function runPlainBacktest(params) {
  return request('/plain-backtest/run', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function getPlainBacktestSessions(options = {}) {
  const params = new URLSearchParams();
  if (options.symbol)    params.append('symbol',    options.symbol);
  if (options.timeframe) params.append('timeframe', options.timeframe);
  if (options.limit)     params.append('limit',     options.limit);
  return request(`/plain-backtest/sessions?${params.toString()}`, {
    method: 'GET',
  });
}

export async function getPlainBacktestSession(sessionId) {
  return request(`/plain-backtest/session/${sessionId}`, {
    method: 'GET',
  });
}

export async function deletePlainBacktestSession(sessionId) {
  return request(`/plain-backtest/session/${sessionId}`, {
    method: 'DELETE',
  });
}

// Returns a Blob (the .xlsx file) — bypasses request() since that always
// calls response.json(), which would fail on a binary response.
export async function exportPlainBacktestExcel(payload) {
  const token = getToken();
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/plain-backtest/export`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    console.error('Plain backtest export fetch error:', error);
    throw { status: 0, message: 'Network error — check your connection and try again.' };
  }

  if (!response.ok) {
    if (response.status === 413) {
      throw { status: 413, message: 'This export is too large — try a shorter date range or a larger timeframe.' };
    }
    let message = response.status >= 500 ? 'Server error while building the export.' : 'Export failed';
    try {
      const data = await response.json();
      const detail = data.detail;
      message = Array.isArray(detail) ? detail.map(e => e.msg || JSON.stringify(e)).join('; ') : (detail || message);
    } catch { /* response wasn't JSON */ }
    throw { status: response.status, message };
  }

  return response.blob();
}

export default {
  runPlainBacktest,
  getPlainBacktestSessions,
  getPlainBacktestSession,
  deletePlainBacktestSession,
  exportPlainBacktestExcel,
};
