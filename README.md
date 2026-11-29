# beloShield — Seguridad Sin Fricción & Segundo Cerebro AML para Pagos sin Fronteras

> **Hackathon 30X Noviembre · Reto 2: Plata sin fronteras (Belo)**  
> **100% funcional sin API keys externas · Datos 100% sintéticos de simulación**
>
> - **Demo interactiva en vivo:** https://iro007.github.io/beloshield/
> - **Video de presentación (Pitch 1080p):** https://iro007.github.io/beloshield/pitch.html
> - **Repositorio público:** https://github.com/Iro007/beloshield

---

## ¿Qué problema resuelve?

Mover dinero entre países de Latinoamérica (remesas, cobros freelance, cuentas para personas no bancarizadas) sufre dos extremos rotos al mismo tiempo:

1. **Fricción injusta y falsos positivos:** los sistemas tradicionales rechazan transferencias legítimas de migrantes, freelancers y usuarios no bancarizados, o congelan cuentas por días sin explicación.
2. **Estafas P2P, cuentas mula y lavado transfronterizo (*smurfing*):** las redes ilícitas fraccionan montos bajo el umbral regulatorio y triangulan entre varios países en horas, mientras los usuarios honestos no reciben advertencias claras antes de enviar su dinero.

**beloShield** integra una capa nativa de seguridad pre-transacción dentro de una experiencia de **Billetera Belo** (`$belotag`), combinando inclusión sin fricción, detección orgánica en tiempo real y un **Segundo Cerebro AML** consultable — **sin utilizar agentes autónomos sobre los fondos del usuario** (cumpliendo el alcance del Reto 2).

---

## Recorrido sugerido para el jurado (2 minutos)

1. **Inclusión sin fricción y Modo Simple (`Billetera`):**
   - Cambia al perfil **`$mama.carmen` · Sin banco** para ver el **Modo Simple ("Tu primera vez")** con saldo en moneda local (`Bs. 19,530 VES ≈ $420 USDC`) y chips rápidos de `$20` a `$180`.
   - Desde `$valeria.dev`, envía `$180` a `$mama.carmen` (o toca un contacto frecuente): beloShield aprueba el movimiento en ~150 ms sin fricción y actualiza los saldos en vivo.
2. **Escudo anti-estafas con control humano (`Billetera`):**
   - Busca o selecciona **`$cambio.rapido99`** y simula un envío (ej. `$180` o `$450` con nota de cambio urgente).
   - El motor detecta el patrón *fan-in* de cuenta mula y muestra una alerta preventiva en español claro con las señales exactas, permitiendo al usuario hacer clic en **`Cancelar envío y proteger mi dinero`** (sin débito ni congelamiento automático).
3. **Detección orgánica de *smurfing* y verificación en 1 paso (`Billetera`):**
   - Cambia al perfil **`$carlos.import`** e intenta un nuevo envío cercano al umbral regulatorio (ej. `$950` hacia un corredor de la red).
   - Se activa verificación progresiva en 1 clic (`PROGRESSIVE_VERIFY_AML`), reteniendo la liquidación mientras cumplimiento revisa el caso.
4. **Segundo Cerebro AML, comparador de reglas y contrato API (`Segundo Cerebro`):**
   - Cambia a la pestaña **`Segundo Cerebro`**, explora el **Grafo Unificado LATAM (14/14 cuentas conectadas)** con el simulador en vivo, y alterna **`beloShield Adaptativo` vs `Reglas Tradicionales`** (`16` aprobaciones sin fricción frente a `11` en reglas rígidas que bloquean `5` pagos legítimos).
   - Haz consultas en lenguaje natural sobre `$carlos.import`, `$cambio.rapido99` o corredores `CO → PE → PA`, inspecciona la pestaña **`Integración API`** (`POST /v1/pre-tx/evaluate`, `autonomous_fund_action: false`) y abre el borrador visual de **Reporte ROS / SAR**.

---

## Cómo funciona la experiencia integrada

### 1. Billetera Belo (`$belotag`) con Detección Orgánica
- **Saldo real en vivo y cambio de perfil:** inicia como `$valeria.dev` (`$3,450.00 USDC`), con opción de cambiar a `$diego.design`, `$carlos.import` o `$mama.carmen` (Modo Simple con equivalencia en `VES ≈ USDC` a tasa de demo). Cada envío aprobado actualiza saldos y actividad en tiempo real.
- **Buscador libre de `$belotag` + contactos frecuentes:** puedes tocar contactos habituales (`$mama.carmen`, `$diego.design`, `$sofia.ops`), buscar cuentas en la red o **escribir cualquier `$belotag` nuevo** eligiendo país destino (`CO`, `VE`, `AR`, `MX`, `PE`, `PA`).
- **Seguridad silenciosa que se adapta sola:**
  - **Inclusión sin fricción:** remesas habituales y envíos a cuentas no bancarizadas (`$mama.carmen`) se aprueban en ~150 ms evitando falsos positivos.
  - **Escudo anti-estafas con control humano:** al intentar enviar a cuentas con patrón *fan-in* de mula (`$cambio.rapido99`) o montos altos a cuentas nuevas sin historial, despliega una alerta en español claro para que el usuario decida cancelar y proteger su dinero.
  - **Detección orgánica de *smurfing* y verificación en 1 paso:** múltiples envíos cercanos al umbral de USD 1,000 hacia distintos corredores disparan verificación documental en 1 clic sin congelar la cuenta a ciegas.

### 2. Segundo Cerebro AML · Radar Belo & Integración API
- **Grafo SVG cross-border en vivo (`14/14` cuentas conectadas)** con filtro por tipología y botón **Simular tráfico LATAM en vivo** (Play/Pause).
- **Comparador de reglas:** contrasta las aprobaciones de `beloShield Adaptativo` frente a una política tradicional estática para evidenciar falsos positivos evitados.
- **Segundo Cerebro AML (100% local, sin API keys):** responde consultas en español sobre cualquier `$belotag`, país/corredor, *smurfing*, cuentas mula o pagos legítimos, resaltando los nodos involucrados en el grafo.
- **Pestaña `Integración API`:** muestra el contrato y ofrece un cURL copiable para **`POST /v1/pre-tx/evaluate`** (Request y Response JSON) (`ux_action`, `risk_score`, `latency_ms`, `autonomous_fund_action: false`).
- **Reporte ROS / SAR visual:** genera un documento oficial estructurado UIF/GAFI listo para revisión, copia o descarga.

### 3. Estadísticas de Red & Rendimiento AML
- **KPIs y ahorro acumulado en vivo:** volumen evaluado (`USDC`), ahorro estimado frente a banca tradicional (`0.4%` vs `6.8%`), dinero protegido por control humano y latencia SLA (`p50`, `p95` y promedio).
- **Gráficos SVG interactivos locales:** histograma por banda de riesgo (clic para inspeccionar operaciones y saltar a Radar), anillo de decisiones y comparativa `beloShield Adaptativo vs Reglas Tradicionales`.
- **Ranking de corredores LATAM, señales AML vs confianza e inclusión por tipo de cuenta** (`Identidad verificada`, `Sin banco · Modo Simple` y `Cuentas nuevas`).

---

## Cómo ejecutar localmente y despliegue

```bash
npm install
npm run dev
```

- **Demo estática en GitHub Pages (`https://iro007.github.io/beloshield/`):** ejecuta toda la experiencia interactiva (billetera, motor AML, grafo, Segundo Cerebro, visor de contrato API y reportes ROS/SAR) 100% en el navegador sin requerir API keys.
- **Endpoint HTTP `POST /v1/pre-tx/evaluate`:** evaluando sobre la red sintética base, responde en vivo localmente con `npm run dev` o `npm run preview` (middleware Vite en `server/evaluateRequest.ts`) y mediante la función serverless `api/evaluate.ts` + `vercel.json` si se despliega en Vercel.

Para compilar a producción:

```bash
npm run build
```

---

## Cumplimiento del Reto 2 (Belo)
- Flujo completo end-to-end desde la perspectiva del usuario LATAM (`$belotag`).
- Cero datos reales de personas o cuentas (100% dataset sintético).
- Cero agentes autónomos operando fondos del usuario: todo bloqueo o confirmación pasa por decisión humana explícita (`autonomous_fund_action: false`).
