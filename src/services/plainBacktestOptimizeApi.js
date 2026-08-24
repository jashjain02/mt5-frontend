/**
 * Plain Backtest Optimize API
 * =============================
 * Small, self-contained API client for the Plain Backtesting "Optimize"
 * mode's /plain-backtest/optimize/* endpoints. Deliberately NOT importing
 * services/api.js or services/plainBacktestApi.js — duplicates the tiny
 * request()/token/error-shape helper instead, for the same isolation
 * reason plainBacktestApi.js's own header comment gives: this feature
 * never shares code paths with any other tab.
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

export async function runPlainBacktestOptimize(params) {
  return request('/plain-backtest/optimize/run', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function getPlainBacktestOptimizeSession(sessionId) {
  return request(`/plain-backtest/optimize/session/${sessionId}`, {
    method: 'GET',
  });
}

export async function stopPlainBacktestOptimize(sessionId) {
  return request(`/plain-backtest/optimize/session/${sessionId}/stop`, {
    method: 'POST',
  });
}

export async function getPlainBacktestOptimizeSessions(options = {}) {
  const params = new URLSearchParams();
  if (options.symbol)    params.append('symbol',    options.symbol);
  if (options.timeframe) params.append('timeframe', options.timeframe);
  if (options.limit)     params.append('limit',     options.limit);
  return request(`/plain-backtest/optimize/sessions?${params.toString()}`, {
    method: 'GET',
  });
}

export async function deletePlainBacktestOptimizeSession(sessionId) {
  return request(`/plain-backtest/optimize/session/${sessionId}`, {
    method: 'DELETE',
  });
}

export default {
  runPlainBacktestOptimize,
  stopPlainBacktestOptimize,
  getPlainBacktestOptimizeSession,
  getPlainBacktestOptimizeSessions,
  deletePlainBacktestOptimizeSession,
};
