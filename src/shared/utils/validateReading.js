/**
 * validateReading.js — Validação de leituras telemátricas
 *
 * Propósito: Rejeitar leituras fisicamente impossíveis ou fora de faixa agronômica
 * antes que entrem nos agregados (stats, gráficos, alertas).
 *
 * Faixas definidas com base em:
 * - Agronomia (pH, umidade ideal para culturas)
 * - Especificação de sensores IoT típicos (temperatura, lux)
 * - Limites físicos (umidade 0-100%)
 */

import { logger } from './logger.js';
import { ERROR_CODES } from './errors.js';

/**
 * FAIXAS VÁLIDAS por métrica
 * 
 * pH_solo (5.2–7.5):
 *   - Baseado em literatura agrícola
 *   - Maioria das culturas em hidroponia/solo: 6.0–7.0
 *   - Limite inferior: 5.2 (pH mínimo viável)
 *   - Limite superior: 7.5 (pH máximo recomendado)
 *   - Caso de borda: pH 5.2 VÁLIDO (limite inferior)
 *
 * umidade (0–100%):
 *   - Limites físicos (0% = seco, 100% = saturado)
 *   - Valores fora = impossível
 *   - Caso de borda: 92% VÁLIDO (umidade alta mas realista)
 *
 * temperatura (–5 a +50°C):
 *   - Faixa operacional sensor DHT22 / DHT11 (típicos em IoT)
 *   - Mínimo: –5°C (câmara fria, noite rigorosa)
 *   - Máximo: +50°C (estufa, clima quente)
 *   - Caso de borda: temperatura legítima em qualquer ponto dessa faixa
 *
 * luminosidade (0–150.000 lux):
 *   - 0 lux: à noite (VÁLIDO)
 *   - ~130k lux: radiação solar máxima ao nível do solo
 *   - Caso de borda: lux 0 à noite VÁLIDO
 *
 * temperatura_solo, umidade_solo: similares
 */
const VALID_RANGES = {
  temperatura:       { min: -5,   max: 50,    label: 'Temperatura (°C)' },
  temperatura_solo:  { min: -5,   max: 50,    label: 'Temperatura do solo (°C)' },
  umidade:           { min: 0,    max: 100,   label: 'Umidade do ar (%)' },
  umidade_solo:      { min: 0,    max: 100,   label: 'Umidade do solo (%)' },
  PH_solo:           { min: 5.2,  max: 7.5,   label: 'pH do solo' },
  luminosidade:      { min: 0,    max: 150_000, label: 'Luminosidade (lux)' },
};

/**
 * Valida uma leitura individual
 * @param {string} metric - nome da métrica (ex: 'pH_solo')
 * @param {number} value - valor a validar
 * @returns {{valid: boolean, reason?: string}}
 */
function validateMetric(metric, value) {
  // null/undefined são filtrados em outro lugar (sensor offline)
  if (value === null || value === undefined) {
    return { valid: true }; // ← permite passagem (já é tratado em stats())
  }

  const range = VALID_RANGES[metric];
  if (!range) {
    // Métrica desconhecida → passa (conservador)
    return { valid: true };
  }

  if (value < range.min || value > range.max) {
    return {
      valid: false,
      reason: `${range.label} fora de faixa: ${value} ∉ [${range.min}, ${range.max}]`,
    };
  }

  return { valid: true };
}

/**
 * Valida uma leitura completa (objeto com múltiplas métricas)
 * Retorna NULL se QUALQUER métrica estiver inválida (fail-fast)
 * 
 * @param {Object} reading - leitura telemetrica
 * @param {string} canteiroId - para logging
 * @returns {Object|null} reading original ou null se inválida
 */
export function validateReading(reading, canteiroId = 'unknown') {
  if (!reading || typeof reading !== 'object') {
    return reading; // pass-through
  }

  // Status 'offline' já é tratado no telemetryService
  if (reading.status === 'offline') {
    return reading;
  }

  // Verifica cada métrica
  const metricsToCheck = [
    'temperatura',
    'temperatura_solo',
    'umidade',
    'umidade_solo',
    'PH_solo',
    'luminosidade',
  ];

  for (const metric of metricsToCheck) {
    const value = reading[metric];
    const { valid, reason } = validateMetric(metric, value);

    if (!valid) {
      logger.warn('validateReading', 'invalid_reading', {
        code: ERROR_CODES.HSM_TEL_VALIDATION,
        metric,
        value,
        range: `${VALID_RANGES[metric].min}–${VALID_RANGES[metric].max}`,
        reason,
        canteiroId,
        timestamp: reading.timestamp,
      });
      return null; // ← REJEITA a leitura inteira
    }
  }

  return reading; // ← APROVA
}

/**
 * Valida um array de leituras e filtra as inválidas
 * @param {Array} readings - array de leituras
 * @param {string} canteiroId - para logging
 * @returns {Array} filtrado (inválidas removidas)
 */
export function validateReadings(readings, canteiroId = 'unknown') {
  return readings
    .map(r => validateReading(r, canteiroId))
    .filter(r => r !== null);
}
