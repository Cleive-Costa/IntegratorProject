/**
 * validate-reading-manual-test.js
 * 
 * Script de validação manual para validação de leituras
 * Roda os testes diretamente com Node.js
 */

import { validateReading, validateReadings } from './src/shared/utils/validateReading.js';

// Simulação de stats() de HistoricoPage
function stats(arr) {
  const v = arr.filter(x => x !== null && x !== undefined);
  if (!v.length) return null;
  const min = Math.min(...v).toFixed(1);
  const max = Math.max(...v).toFixed(1);
  const avg = (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1);
  return { min, max, avg };
}

let testCount = 0;
let passCount = 0;
let failCount = 0;

function assert(condition, testName) {
  testCount++;
  if (condition) {
    passCount++;
    console.log(`✅ ${testName}`);
  } else {
    failCount++;
    console.log(`❌ ${testName}`);
  }
}

console.log('\n═══════════════════════════════════════════════════════════');
console.log('TESTES: Validação de Leituras Telemátricas (Decisão 1)');
console.log('═══════════════════════════════════════════════════════════\n');

// ─────────────────────────────────────────────────────────────────────
// CASO (A): Rejeição de leituras impossíveis
// ─────────────────────────────────────────────────────────────────────

console.log('📋 CASO (A): Rejeição de leituras impossíveis');
console.log('─────────────────────────────────────────\n');

const invalidPh = {
  id: 1,
  canteiro_id: 'canteiro-a',
  timestamp: '2026-06-18T12:00:00Z',
  temperatura: 25,
  temperatura_solo: 20,
  umidade: 70,
  umidade_solo: 60,
  PH_solo: 3.8, // ← INVÁLIDO
  luminosidade: 50000,
  status: 'ok',
};
assert(validateReading(invalidPh, 'canteiro-a') === null, 'Rejeita pH 3.8 (abaixo de 5.2)');

const invalidUmidade = {
  ...invalidPh,
  id: 2,
  umidade: 130, // ← INVÁLIDO
  PH_solo: 6.5,
};
assert(validateReading(invalidUmidade, 'canteiro-a') === null, 'Rejeita umidade 130% (acima de 100%)');

const invalidTemp = {
  ...invalidPh,
  id: 3,
  temperatura: -20, // ← INVÁLIDO
  umidade: 70,
  PH_solo: 6.5,
};
assert(validateReading(invalidTemp, 'canteiro-a') === null, 'Rejeita temperatura -20°C (abaixo de -5°C)');

// ─────────────────────────────────────────────────────────────────────
// CASO (B): Aceitação de leituras de borda válidas
// ─────────────────────────────────────────────────────────────────────

console.log('\n📋 CASO (B): Aceitação de leituras de borda (limites válidos)');
console.log('─────────────────────────────────────────────────────────────\n');

const validUmidade92 = {
  id: 10,
  canteiro_id: 'canteiro-a',
  timestamp: '2026-06-18T15:30:00Z',
  temperatura: 25,
  temperatura_solo: 20,
  umidade: 92, // ← BORDA VÁLIDA
  umidade_solo: 60,
  PH_solo: 6.5,
  luminosidade: 50000,
  status: 'ok',
};
const result92 = validateReading(validUmidade92, 'canteiro-a');
assert(result92 !== null && result92.umidade === 92, 'Aprova umidade 92% (borda máxima)');

const validPh52 = {
  ...validUmidade92,
  id: 11,
  PH_solo: 5.2, // ← BORDA VÁLIDA
  umidade: 70,
};
const resultPh = validateReading(validPh52, 'canteiro-a');
assert(resultPh !== null && resultPh.PH_solo === 5.2, 'Aprova pH 5.2 (borda mínima)');

const validLux0 = {
  ...validUmidade92,
  id: 12,
  temperatura: 15,
  temperatura_solo: 14,
  umidade: 80,
  luminosidade: 0, // ← BORDA VÁLIDA (noite)
  PH_solo: 6.5,
};
const resultLux = validateReading(validLux0, 'canteiro-a');
assert(resultLux !== null && resultLux.luminosidade === 0, 'Aprova lux 0 à noite');

// ─────────────────────────────────────────────────────────────────────
// INTEGRAÇÃO: Impacto em stats()
// ─────────────────────────────────────────────────────────────────────

console.log('\n📋 INTEGRAÇÃO: Impacto em stats()');
console.log('─────────────────────────────────\n');

// Caso: pH 3.8 NÃO entra em média
const historicoComSpike = [
  { PH_solo: 6.5, id: 1 },
  { PH_solo: 6.4, id: 2 },
  { PH_solo: 3.8, id: 3 }, // ← SPIKE
  { PH_solo: 6.6, id: 4 },
];

const validatedPhValues = historicoComSpike.map((r) => {
  const validated = validateReading(r, 'canteiro-a');
  return validated ? validated.PH_solo : null;
});

const statsResult = stats(validatedPhValues);
const expectedAvg = ((6.5 + 6.4 + 6.6) / 3).toFixed(1);
assert(
  validatedPhValues[2] === null && statsResult.avg === expectedAvg,
  `pH 3.8 rejeitado NÃO entra em média (avg = ${statsResult.avg}, esperado = ${expectedAvg})`
);

// Caso: Umidade 130% NÃO entra em média
const historicoUmidade = [
  { umidade: 70, id: 1 },
  { umidade: 75, id: 2 },
  { umidade: 130, id: 3 }, // ← INVÁLIDA
  { umidade: 72, id: 4 },
];

const validatedUmidadeValues = historicoUmidade.map((r) => {
  const validated = validateReading(r, 'canteiro-a');
  return validated ? validated.umidade : null;
});

const statsUmidade = stats(validatedUmidadeValues);
const expectedUmidadeAvg = ((70 + 75 + 72) / 3).toFixed(1);
assert(
  validatedUmidadeValues[2] === null && statsUmidade.avg === expectedUmidadeAvg,
  `Umidade 130% rejeitada NÃO entra em média (avg = ${statsUmidade.avg}, esperado = ${expectedUmidadeAvg})`
);

// Caso: Bordas válidas CONTAM em stats()
const historicoBordas = [
  { umidade: 85, PH_solo: 6.5, luminosidade: 100_000, id: 1 },
  { umidade: 92, PH_solo: 5.2, luminosidade: 0, id: 2 }, // ← todas bordas
  { umidade: 88, PH_solo: 6.4, luminosidade: 80_000, id: 3 },
];

const validatedUmidadeBordas = historicoBordas.map((r) => {
  const validated = validateReading(r, 'canteiro-a');
  return validated ? validated.umidade : null;
});

const statsUmidadeBordas = stats(validatedUmidadeBordas);
const expectedBordaAvg = ((85 + 92 + 88) / 3).toFixed(1);
assert(
  validatedUmidadeBordas.every(x => x !== null) && statsUmidadeBordas.avg === expectedBordaAvg,
  `Bordas válidas contam em stats() (avg = ${statsUmidadeBordas.avg}, esperado = ${expectedBordaAvg})`
);

// ─────────────────────────────────────────────────────────────────────
// validateReadings() — Filtragem de arrays
// ─────────────────────────────────────────────────────────────────────

console.log('\n📋 validateReadings() — Filtragem de arrays');
console.log('──────────────────────────────────────────\n');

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
  },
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
  },
];

const filtered = validateReadings(readings, 'canteiro-a');
assert(
  filtered.length === 2 && filtered.map(r => r.id).join(',') === '1,4',
  'Filtra array removendo inválidas (mantém apenas IDs 1 e 4)'
);

// ─────────────────────────────────────────────────────────────────────
// Resumo
// ─────────────────────────────────────────────────────────────────────

console.log('\n═══════════════════════════════════════════════════════════');
console.log(`\n📊 RESULTADO: ${passCount}/${testCount} testes passaram`);
if (failCount > 0) {
  console.log(`❌ ${failCount} testes falharam`);
  process.exit(1);
} else {
  console.log('✅ Todos os testes passaram!');
  process.exit(0);
}
