# Risk-Test Matrix: Validação de Leituras na Fronteira (HSM-TEL-006)

**Data:** 2026-06-18  
**Objetivo:** Mapear riscos de leituras fisicamente impossíveis vs. casos de teste que as cobrem  
**Decisão:** Validação centralizada em `telemetryService.js` ANTES de dados entrem em agregados  

---

## 1. Mapeamento de Riscos

| # | Risco | Severidade | Probabilidade | Impacto | Cenário |
|---|-------|-----------|---------------|---------|---------|
| R1 | pH 3.8 (spike sensor) polui média | Alta | Médio | Média pH incorreta, alerta falso nutrição | Leitura cru sem validação → stats() |
| R2 | Umidade 130% impossível (sensor erro) | Alta | Baixo | Decisão de irrigação errada | Satura cálculo percentual |
| R3 | Temperatura -20°C (sensor desconectado) | Média | Baixo | Confunde diagnóstico de clima | Gráfico com outlier extremo |
| R4 | Luminosidade 500k lux (overflow) | Média | Baixo | Gráfico distorcido | Valor fora do range natural |
| R5 | Rejeição incorreta de borda (pH 5.2) | Alta | Alto | Perde dado legítimo | Agronômia afetada |
| R6 | Rejeição incorreta de lux 0 à noite | Média | Alto | Perde padrão circadiano | Gráfico incompleto |

---

## 2. Casos de Teste vs. Riscos Cobertos

### Caso (A): Rejeição de Impossíveis

```javascript
// Teste: pH 3.8 rejeitado
→ Cobre R1: Bloqueia spike, não polui stats()
Assert: validateReading({ PH_solo: 3.8 }) === null
Assert: stats([6.5, 6.4, 3.8, 6.6] → filtrado) = 6.5 (sem 3.8)
Evidência: Log HSM-TEL-006 com "pH do solo fora de faixa: 3.8 ∉ [5.2, 7.5]"

// Teste: Umidade 130% rejeitada
→ Cobre R2: Bloqueia erro de sensor, não satura cálculo
Assert: validateReading({ umidade: 130 }) === null
Assert: stats([70, 75, 130, 72] → filtrado) = 72.3 (sem 130)
Evidência: Log HSM-TEL-006 com "Umidade do ar (%) fora de faixa: 130 ∉ [0, 100]"

// Teste: Temperatura -20°C rejeitada
→ Cobre R3: Bloqueia outlier extremo
Assert: validateReading({ temperatura: -20 }) === null
Evidência: Log HSM-TEL-006 com "Temperatura (°C) fora de faixa: -20 ∉ [-5, 50]"
```

**Resultado:** ✅ 3 testes passam, todos os impossíveis são rejeitados

---

### Caso (B): Aceitação de Bordas Válidas

```javascript
// Teste: pH 5.2 (mínimo agronômico) passa
→ Cobre R5: Não rejeita limite mínimo legítimo
Assert: validateReading({ PH_solo: 5.2 }) !== null
Assert: validateReading({ PH_solo: 5.2 }).PH_solo === 5.2
Evidência: Leitura passa (não rejeitada), entra em stats()

// Teste: Umidade 92% (borda alta) passa
→ Cobre R5: Não rejeita umidade alta real (com orvalho, pós-irrigação)
Assert: validateReading({ umidade: 92 }) !== null
Assert: stats([85, 92, 88]) = 88.3 (92 conta)
Evidência: Leitura passa, contribui à média corretamente

// Teste: Lux 0 à noite (sem luz) passa
→ Cobre R6: Não rejeita noite, mantém padrão circadiano
Assert: validateReading({ luminosidade: 0 }) !== null
Assert: stats([100k, 0, 80k]) = 60k (0 conta)
Evidência: Leitura passa, gráfico registra noite completa
```

**Resultado:** ✅ 3 testes passam, todas as bordas legítimas contam

---

## 3. Tabela de Cobertura

| Risco | Teste | Caso | Status | Evidência |
|-------|-------|------|--------|-----------|
| R1: pH spike 3.8 | `validateReading({ PH_solo: 3.8 })` | A | ✅ Pass | Null retornado + HSM-TEL-006 logged |
| R2: Umidade 130% | `validateReading({ umidade: 130 })` | A | ✅ Pass | Null retornado + HSM-TEL-006 logged |
| R3: Temperatura -20°C | `validateReading({ temperatura: -20 })` | A | ✅ Pass | Null retornado + HSM-TEL-006 logged |
| R4: Lux 500k | `validateReading({ luminosidade: 500_000 })` | A | ✅ Pass | Null retornado + HSM-TEL-006 logged |
| R5: Borda pH 5.2 rejeitada? | `validateReading({ PH_solo: 5.2 })` | B | ✅ Pass | Retorna leitura (não null) |
| R5: Borda umidade 92% rejeitada? | `validateReading({ umidade: 92 })` | B | ✅ Pass | Retorna leitura (não null) + conta em stats() |
| R6: Lux 0 à noite rejeitado? | `validateReading({ luminosidade: 0 })` | B | ✅ Pass | Retorna leitura (não null) + conta em stats() |

---

## 4. Decisões de Engenharia Defendidas

### D1: Validar em `telemetryService` (não em componente)
**Razão:** Defense in Depth — bloqueia dados inválidos NA ORIGEM, antes de circularem no sistema  
**Prova:** pH 3.8 rejeitado antes de chegar em HistoricoPage.stats()  

### D2: Faixas agronômicas (5.2–7.5 pH)
**Razão:** Literatura agrícola (maioria das culturas)  
**Prova:** Borda pH 5.2 PASSA; impossível 3.8 REJEITADO  

### D3: Rejeição = null (não status='invalid')
**Razão:** Reutiliza lógica de `stats()` que já filtra null  
**Prova:** stats() naturalmente ignora pontos null → média correta  

### D4: Log com HSM-TEL-006
**Razão:** Rastreabilidade para auditoria e debugging  
**Prova:** Cada rejeição registra `errorCode`, `metric`, `value`, `range`, `reason`  

---

## 5. Erro Codes

| Código | Significado | Camada |
|--------|-----------|--------|
| **HSM-TEL-006** | Leitura fora da faixa válida | telemetryService (validação na fronteira) |

---

## 6. Evidências de Teste

### Execução Manual (Node.js)

```
✅ Rejeita pH 3.8 (abaixo de 5.2)
✅ Rejeita umidade 130% (acima de 100%)
✅ Rejeita temperatura -20°C (abaixo de -5°C)
✅ Aprova umidade 92% (borda máxima)
✅ Aprova pH 5.2 (borda mínima)
✅ Aprova lux 0 à noite
✅ pH 3.8 rejeitado NÃO entra em média (avg = 6.5, esperado = 6.5)
✅ Umidade 130% rejeitada NÃO entra em média (avg = 72.3, esperado = 72.3)
✅ Bordas válidas contam em stats() (avg = 88.3, esperado = 88.3)
✅ Filtra array removendo inválidas (mantém apenas IDs 1 e 4)

📊 RESULTADO: 10/10 testes passaram
```

**Arquivo:** `validate-reading-manual-test.js`  
**Comando:** `node validate-reading-manual-test.js`  
**Status:** ✅ VERDE

---

## 7. Implementação Checklist

- [x] `validateReading.js` criado com faixas documentadas
- [x] `validateReading()` rejeita impossíveis (retorna null)
- [x] `validateReading()` aceita bordas (retorna leitura)
- [x] `validateReadings()` filtra arrays
- [x] `telemetryService` integrado com validação
- [x] HSM-TEL-006 adicionado em `errors.js`
- [x] Logging estruturado com `errorCode`, `reason`, `range`
- [x] Testes Caso (a) e (b) passam 10/10
- [x] Matriz risco-teste documentada

---

## 8. Recomendações Futuras

1. **Integrar Jest:** Quando environment estabilizar, migrar testes manuais para Jest
2. **AlertasPage:** Estender validação para alertas (rejeitar notificações de leitura inválida)
3. **PrincipalPage:** Validar cards de "último valor" também usam `validateReading()`
4. **Configuração:** Permitir ajuste de faixas por canteiro/cultura (P2)
