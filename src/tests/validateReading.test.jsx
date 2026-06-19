/**
 * validateReading.test.jsx
 *
 * Testes para validação de leituras telemátricas (Decisão 1)
 *
 * Cenários:
 *   (a) Leituras impossíveis (pH 3.8, umidade 130%) são rejeitadas e NÃO entram em stats()
 *   (b) Leituras de borda válidas (pH 5.2, umidade 92%, lux 0) passam e contam em stats()
 */

import { validateReading, validateReadings } from '../shared/utils/validateReading.js';

/**
 * Função auxiliar: simula stats() de HistoricoPage
 * Filtra null/undefined e calcula média
 */
function stats(arr) {
  const v = arr.filter(x => x !== null && x !== undefined);
  if (!v.length) return null;
  const min = Math.min(...v).toFixed(1);
  const max = Math.max(...v).toFixed(1);
  const avg = (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1);
  return { min, max, avg };
}

describe('validateReading — Rejeição de leituras impossíveis na fronteira', () => {
  // ─────────────────────────────────────────────────────────────────────────
  // CASO (A): Rejeição de leituras impossíveis
  // ─────────────────────────────────────────────────────────────────────────

  describe('Caso (a): Rejeição de leituras impossíveis', () => {
    test('rejeita pH 3.8 (abaixo do mínimo 5.2)', () => {
      const invalidReading = {
        id: 1,
        canteiro_id: 'canteiro-a',
        timestamp: '2026-06-18T12:00:00Z',
        temperatura: 25,
        temperatura_solo: 20,
        umidade: 70,
        umidade_solo: 60,
        PH_solo: 3.8, // ← INVÁLIDO (faixa: 5.2–7.5)
        luminosidade: 50000,
        status: 'ok',
      };

      const result = validateReading(invalidReading, 'canteiro-a');
      expect(result).toBeNull(); // ← deve ser rejeitada
    });

    test('rejeita umidade 130% (acima do máximo 100%)', () => {
      const invalidReading = {
        id: 2,
        canteiro_id: 'canteiro-a',
        timestamp: '2026-06-18T12:00:00Z',
        temperatura: 25,
        temperatura_solo: 20,
        umidade: 130, // ← INVÁLIDO (faixa: 0–100)
        umidade_solo: 60,
        PH_solo: 6.5,
        luminosidade: 50000,
        status: 'ok',
      };

      const result = validateReading(invalidReading, 'canteiro-a');
      expect(result).toBeNull();
    });

    test('rejeita temperatura negativa extrema (-20°C)', () => {
      const invalidReading = {
        id: 3,
        canteiro_id: 'canteiro-a',
        timestamp: '2026-06-18T12:00:00Z',
        temperatura: -20, // ← INVÁLIDO (faixa: -5 a +50°C)
        temperatura_solo: 20,
        umidade: 70,
        umidade_solo: 60,
        PH_solo: 6.5,
        luminosidade: 50000,
        status: 'ok',
      };

      const result = validateReading(invalidReading, 'canteiro-a');
      expect(result).toBeNull();
    });

    test('rejeita leitura com múltiplas métrica inválidas (fail-fast)', () => {
      const invalidReading = {
        id: 4,
        canteiro_id: 'canteiro-a',
        timestamp: '2026-06-18T12:00:00Z',
        temperatura: 25,
        temperatura_solo: -10, // ← INVÁLIDO
        umidade: 150, // ← INVÁLIDO
        umidade_solo: 60,
        PH_solo: 3.5, // ← INVÁLIDO
        luminosidade: 50000,
        status: 'ok',
      };

      const result = validateReading(invalidReading, 'canteiro-a');
      expect(result).toBeNull(); // ← rejeita ao encontrar primeira inválida
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // CASO (B): Aceitação de leituras de borda válidas
  // ─────────────────────────────────────────────────────────────────────────

  describe('Caso (b): Aceitação de leituras de borda (limites válidos)', () => {
    test('aprova umidade 92% (borda alta válida)', () => {
      const edgeReading = {
        id: 10,
        canteiro_id: 'canteiro-a',
        timestamp: '2026-06-18T15:30:00Z',
        temperatura: 25,
        temperatura_solo: 20,
        umidade: 92, // ← BORDA VÁLIDA (máx = 100)
        umidade_solo: 60,
        PH_solo: 6.5,
        luminosidade: 50000,
        status: 'ok',
      };

      const result = validateReading(edgeReading, 'canteiro-a');
      expect(result).not.toBeNull();
      expect(result).toEqual(edgeReading); // ← passa sem modificação
    });

    test('aprova pH 5.2 (borda mínima agronômica)', () => {
      const edgeReading = {
        id: 11,
        canteiro_id: 'canteiro-a',
        timestamp: '2026-06-18T15:30:00Z',
        temperatura: 25,
        temperatura_solo: 20,
        umidade: 70,
        umidade_solo: 60,
        PH_solo: 5.2, // ← BORDA VÁLIDA (mín = 5.2)
        luminosidade: 50000,
        status: 'ok',
      };

      const result = validateReading(edgeReading, 'canteiro-a');
      expect(result).not.toBeNull();
      expect(result).toEqual(edgeReading);
    });

    test('aprova lux 0 à noite (borda válida)', () => {
      const edgeReading = {
        id: 12,
        canteiro_id: 'canteiro-a',
        timestamp: '2026-06-18T22:00:00Z', // noite
        temperatura: 15,
        temperatura_solo: 14,
        umidade: 80,
        umidade_solo: 55,
        PH_solo: 6.5,
        luminosidade: 0, // ← BORDA VÁLIDA (mín = 0 à noite)
        status: 'ok',
      };

      const result = validateReading(edgeReading, 'canteiro-a');
      expect(result).not.toBeNull();
      expect(result).toEqual(edgeReading);
    });

    test('aprova combinação de bordas (92%, 5.2, 0)', () => {
      const edgeReading = {
        id: 13,
        canteiro_id: 'canteiro-a',
        timestamp: '2026-06-18T22:30:00Z',
        temperatura: 15,
        temperatura_solo: 14,
        umidade: 92, // ← borda
        umidade_solo: 65,
        PH_solo: 5.2, // ← borda
        luminosidade: 0, // ← borda
        status: 'ok',
      };

      const result = validateReading(edgeReading, 'canteiro-a');
      expect(result).not.toBeNull();
      expect(result).toEqual(edgeReading);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // INTEGRAÇÃO: Inválidas NÃO entram em stats() / Válidas CONTAM em stats()
  // ─────────────────────────────────────────────────────────────────────────

  describe('Integração: Impacto em stats()', () => {
    test('pH 3.8 rejeitado NÃO entra em média', () => {
      // Simula cenário real: histórico com spike pH 3.8 no meio
      const historico = [
        { PH_solo: 6.5, id: 1 }, // válido
        { PH_solo: 6.4, id: 2 }, // válido
        { PH_solo: 3.8, id: 3 }, // INVÁLIDO (spike)
        { PH_solo: 6.6, id: 4 }, // válido
      ];

      // Valida cada leitura
      const validatedPhValues = historico.map((r) => {
        const validated = validateReading(r, 'canteiro-a');
        return validated ? validated.PH_solo : null;
      });

      // Calcula stats (filtra null)
      const result = stats(validatedPhValues);

      expect(result.avg).toBe('6.5'); // (6.5 + 6.4 + 6.6) / 3 = 6.5
      expect(validatedPhValues[2]).toBeNull(); // pH 3.8 é null
    });

    test('umidade 130% rejeitada NÃO entra em média', () => {
      const historico = [
        { umidade: 70, id: 1 },   // válido
        { umidade: 75, id: 2 },   // válido
        { umidade: 130, id: 3 },  // INVÁLIDO
        { umidade: 72, id: 4 },   // válido
      ];

      const validatedUmidadeValues = historico.map((r) => {
        const validated = validateReading(r, 'canteiro-a');
        return validated ? validated.umidade : null;
      });

      const result = stats(validatedUmidadeValues);

      expect(result.avg).toBe('72.3'); // (70 + 75 + 72) / 3 ≈ 72.3
      expect(validatedUmidadeValues[2]).toBeNull();
    });

    test('borda válida (92%, 5.2, lux 0) CONTA em stats()', () => {
      const historico = [
        { umidade: 85, PH_solo: 6.5, luminosidade: 100_000, id: 1 },
        { umidade: 92, PH_solo: 5.2, luminosidade: 0, id: 2 }, // ← bordas
        { umidade: 88, PH_solo: 6.4, luminosidade: 80_000, id: 3 },
      ];

      const validatedUmidade = historico.map((r) => {
        const validated = validateReading(r, 'canteiro-a');
        return validated ? validated.umidade : null;
      });

      const validatedPh = historico.map((r) => {
        const validated = validateReading(r, 'canteiro-a');
        return validated ? validated.PH_solo : null;
      });

      const validatedLux = historico.map((r) => {
        const validated = validateReading(r, 'canteiro-a');
        return validated ? validated.luminosidade : null;
      });

      const statsUmidade = stats(validatedUmidade);
      const statsPh = stats(validatedPh);
      const statsLux = stats(validatedLux);

      // Todas as 3 leituras contam (nenhuma é null)
      expect(statsUmidade.avg).toBe('88.3'); // (85 + 92 + 88) / 3
      expect(statsPh.avg).toBe('6.0'); // (6.5 + 5.2 + 6.4) / 3
      expect(statsLux.avg).toBe('60000.0'); // (100k + 0 + 80k) / 3
      expect(validatedUmidade.every(x => x !== null)).toBe(true);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // validateReadings() — Filtra array
  // ─────────────────────────────────────────────────────────────────────────

  describe('validateReadings() — Filtragem de arrays', () => {
    test('filtra array removendo inválidas', () => {
      const readings = [
        {
          id: 1,
          umidade: 70,
          PH_solo: 6.5,
          temperatura: 25,
          temperatura_solo: 20,
          umidade_solo: 60,
          luminosidade: 50000,
          status: 'ok',
        }, // válido
        {
          id: 2,
          umidade: 130, // ← inválido
          PH_solo: 6.5,
          temperatura: 25,
          temperatura_solo: 20,
          umidade_solo: 60,
          luminosidade: 50000,
          status: 'ok',
        },
        {
          id: 3,
          umidade: 75,
          PH_solo: 3.8, // ← inválido
          temperatura: 25,
          temperatura_solo: 20,
          umidade_solo: 60,
          luminosidade: 50000,
          status: 'ok',
        },
        {
          id: 4,
          umidade: 80,
          PH_solo: 6.6,
          temperatura: 25,
          temperatura_solo: 20,
          umidade_solo: 60,
          luminosidade: 50000,
          status: 'ok',
        }, // válido
      ];

      const result = validateReadings(readings, 'canteiro-a');

      expect(result).toHaveLength(2); // apenas 2 válidas
      expect(result.map(r => r.id)).toEqual([1, 4]);
    });

    test('retorna array vazio se todas forem inválidas', () => {
      const readings = [
        { id: 1, umidade: 150, PH_solo: 6.5, temperatura: 25, temperatura_solo: 20, umidade_solo: 60, luminosidade: 50000, status: 'ok' },
        { id: 2, umidade: 200, PH_solo: 6.5, temperatura: 25, temperatura_solo: 20, umidade_solo: 60, luminosidade: 50000, status: 'ok' },
      ];

      const result = validateReadings(readings, 'canteiro-a');

      expect(result).toHaveLength(0);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Casos especiais
  // ─────────────────────────────────────────────────────────────────────────

  describe('Casos especiais', () => {
    test('status "offline" passa sem validar métrica', () => {
      const offlineReading = {
        id: 50,
        canteiro_id: 'canteiro-a',
        timestamp: '2026-06-18T12:00:00Z',
        temperatura: null,
        temperatura_solo: null,
        umidade: null,
        umidade_solo: null,
        PH_solo: null,
        luminosidade: null,
        status: 'offline',
      };

      const result = validateReading(offlineReading, 'canteiro-a');
      expect(result).toEqual(offlineReading); // ← passa sem mudança
    });

    test('valores null/undefined em métrica são permitidos (já filtrados em stats)', () => {
      const readingWithNulls = {
        id: 51,
        canteiro_id: 'canteiro-a',
        timestamp: '2026-06-18T12:00:00Z',
        temperatura: 25,
        temperatura_solo: null, // ← null é ok (sensor offline)
        umidade: 70,
        umidade_solo: undefined, // ← undefined é ok
        PH_solo: 6.5,
        luminosidade: 50000,
        status: 'ok',
      };

      const result = validateReading(readingWithNulls, 'canteiro-a');
      expect(result).not.toBeNull(); // ← passa
      expect(result).toEqual(readingWithNulls);
    });
  });
});
