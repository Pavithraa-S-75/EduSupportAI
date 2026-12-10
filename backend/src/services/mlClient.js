const { AppError } = require('../utils/errors');

async function request(path, body) {
  const baseUrl = process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000';
  const timeoutMs = Number(process.env.ML_SERVICE_TIMEOUT_MS || 5000);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    const data = await response.json();
    if (!response.ok) throw new AppError(response.status === 400 ? 400 : 502, data.error || 'ML service rejected request');
    return data;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(503, error.name === 'AbortError' ? 'ML service timed out' : 'ML service is unavailable');
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = { predict: input => request('/predict', input), evaluate: () => request('/evaluate', {}) };
