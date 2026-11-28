import type {
  AccountProfile,
  CountryCode,
  Transaction,
  TransactionInput,
} from '../types/aml';
import { evaluateTransaction } from '../engine/amlEngine';

export interface CurrencyMeta {
  countryName: string;
  currencyCode: string;
  currencySymbol: string;
  ratePerUsdc: number;
}

export const COUNTRY_META: Record<CountryCode, CurrencyMeta> = {
  CO: {
    countryName: 'Colombia',
    currencyCode: 'COP',
    currencySymbol: '$',
    ratePerUsdc: 4180,
  },
  VE: {
    countryName: 'Venezuela',
    currencyCode: 'VES',
    currencySymbol: 'Bs.',
    ratePerUsdc: 46.5,
  },
  AR: {
    countryName: 'Argentina',
    currencyCode: 'ARS',
    currencySymbol: '$',
    ratePerUsdc: 1095,
  },
  MX: {
    countryName: 'México',
    currencyCode: 'MXN',
    currencySymbol: '$',
    ratePerUsdc: 20.15,
  },
  PE: {
    countryName: 'Perú',
    currencyCode: 'PEN',
    currencySymbol: 'S/',
    ratePerUsdc: 3.74,
  },
  PA: {
    countryName: 'Panamá',
    currencyCode: 'USD',
    currencySymbol: '$',
    ratePerUsdc: 1,
  },
  US: {
    countryName: 'Estados Unidos',
    currencyCode: 'USD',
    currencySymbol: '$',
    ratePerUsdc: 1,
  },
};

export const FEE_COMPARISON = {
  beloShieldFeePct: 0.004,
  beloShieldEta: '~8 seg',
  traditionalBankFeePct: 0.068,
  traditionalBankEta: '2–4 días hábiles',
};

export const INITIAL_ACCOUNTS: AccountProfile[] = [
  {
    id: 'acc-valeria',
    handle: '$valeria.dev',
    name: 'Valeria Mendoza',
    country: 'CO',
    role: 'freelancer',
    accountAgeDays: 420,
    verifiedTier: 'verified',
    priorCleanTxCount: 14,
    balanceUsdc: 3450,
    graphPosition: { x: 115, y: 205 },
    description: 'Desarrolladora remota en Bogotá; cobra en USDC y envía remesas mensuales a su madre.',
  },
  {
    id: 'acc-mama-carmen',
    handle: '$mama.carmen',
    name: 'Carmen Mendoza',
    country: 'VE',
    role: 'unbanked',
    accountAgeDays: 180,
    verifiedTier: 'unbanked_basic',
    priorCleanTxCount: 8,
    balanceUsdc: 420,
    graphPosition: { x: 95, y: 365 },
    description: 'Usuario no bancarizado en Valencia; recibe dólares digitales para gastos del hogar.',
  },
  {
    id: 'acc-client-us',
    handle: '$client.us',
    name: 'Northstar Studio LLC',
    country: 'US',
    role: 'merchant',
    accountAgeDays: 600,
    verifiedTier: 'verified',
    priorCleanTxCount: 32,
    balanceUsdc: 18500,
    graphPosition: { x: 105, y: 72 },
    description: 'Cliente corporativo en EE. UU. que paga nómina freelance a LATAM.',
  },
  {
    id: 'acc-diego',
    handle: '$diego.design',
    name: 'Diego Santoro',
    country: 'AR',
    role: 'freelancer',
    accountAgeDays: 310,
    verifiedTier: 'verified',
    priorCleanTxCount: 19,
    balanceUsdc: 2180,
    graphPosition: { x: 315, y: 65 },
    description: 'Diseñador de producto en Córdoba; cobra honorarios y paga servicios regionales.',
  },
  {
    id: 'acc-sofia',
    handle: '$sofia.ops',
    name: 'Sofía Ramírez',
    country: 'MX',
    role: 'merchant',
    accountAgeDays: 540,
    verifiedTier: 'verified',
    priorCleanTxCount: 27,
    balanceUsdc: 2950,
    graphPosition: { x: 280, y: 185 },
    description: 'Consultora de operaciones en CDMX con historial limpio multi-corredor.',
  },

  // Mule / Scam cluster
  {
    id: 'acc-temp14',
    handle: '$cta.temp14',
    name: 'Cuenta Temporal 14',
    country: 'CO',
    role: 'remittance_sender',
    accountAgeDays: 4,
    verifiedTier: 'new_unverified',
    priorCleanTxCount: 0,
    balanceUsdc: 510,
    graphPosition: { x: 255, y: 335 },
    description: 'Cuenta creada hace 4 días; originó micro-envío hacia nodo concentrador en Perú.',
  },
  {
    id: 'acc-temp22',
    handle: '$cta.temp22',
    name: 'Cuenta Temporal 22',
    country: 'VE',
    role: 'remittance_sender',
    accountAgeDays: 3,
    verifiedTier: 'new_unverified',
    priorCleanTxCount: 0,
    balanceUsdc: 390,
    graphPosition: { x: 335, y: 445 },
    description: 'Cuenta de 3 días vinculada a pagos P2P fuera de plataforma.',
  },
  {
    id: 'acc-temp31',
    handle: '$cta.temp31',
    name: 'Cuenta Temporal 31',
    country: 'MX',
    role: 'remittance_sender',
    accountAgeDays: 5,
    verifiedTier: 'new_unverified',
    priorCleanTxCount: 0,
    balanceUsdc: 640,
    graphPosition: { x: 520, y: 245 },
    description: 'Cuenta de 5 días con envíos hacia $cambio.rapido99 y $puente.andino.',
  },
  {
    id: 'acc-cambio-rapido',
    handle: '$cambio.rapido99',
    name: 'Cambio Rápido P2P',
    country: 'PE',
    role: 'suspect_mule',
    accountAgeDays: 2,
    verifiedTier: 'new_unverified',
    priorCleanTxCount: 0,
    balanceUsdc: 1120,
    graphPosition: { x: 455, y: 345 },
    description: 'Cuenta receptora de 2 días con patrón fan-in de múltiples remitentes no relacionados.',
  },
  {
    id: 'acc-salida-express',
    handle: '$salida.express',
    name: 'Salida Express PA',
    country: 'PA',
    role: 'offshore_exit',
    accountAgeDays: 6,
    verifiedTier: 'new_unverified',
    priorCleanTxCount: 0,
    balanceUsdc: 3200,
    graphPosition: { x: 605, y: 425 },
    description: 'Nodo de drenaje rápido que consolida egresos de mulas hacia Panamá.',
  },

  // Smurfing / Structuring & Corridor-Hopping ring
  {
    id: 'acc-carlos',
    handle: '$carlos.import',
    name: 'Carlos Navarro',
    country: 'CO',
    role: 'suspect_structurer',
    accountAgeDays: 19,
    verifiedTier: 'new_unverified',
    priorCleanTxCount: 1,
    balanceUsdc: 4800,
    graphPosition: { x: 525, y: 95 },
    description: 'Cuenta reciente (19 días) ejecutando múltiples envíos justo bajo el umbral de USD 1,000.',
  },
  {
    id: 'acc-puente-andino',
    handle: '$puente.andino',
    name: 'Puente Andino SAC',
    country: 'PE',
    role: 'suspect_structurer',
    accountAgeDays: 12,
    verifiedTier: 'new_unverified',
    priorCleanTxCount: 0,
    balanceUsdc: 1850,
    graphPosition: { x: 715, y: 110 },
    description: 'Intermediario reciente en Lima que retransmite montos fraccionados hacia el sur.',
  },
  {
    id: 'acc-nexo-sur',
    handle: '$nexo.sur',
    name: 'Nexo Sur SRL',
    country: 'AR',
    role: 'suspect_structurer',
    accountAgeDays: 9,
    verifiedTier: 'new_unverified',
    priorCleanTxCount: 0,
    balanceUsdc: 1620,
    graphPosition: { x: 830, y: 245 },
    description: 'Nodo puente en Argentina dentro de ruta de triangulación CO → PE → AR → PA.',
  },
  {
    id: 'acc-vault-istmo',
    handle: '$vault.istmo',
    name: 'Vault Istmo Corp',
    country: 'PA',
    role: 'offshore_exit',
    accountAgeDays: 15,
    verifiedTier: 'new_unverified',
    priorCleanTxCount: 0,
    balanceUsdc: 5400,
    graphPosition: { x: 765, y: 395 },
    description: 'Cuenta concentradora final en Panamá donde convergen flujos sospechosos de la red.',
  },
];

interface SeedTxSpec {
  id: string;
  hoursAgo: number;
  senderId: string;
  recipientId: string;
  amountUsdc: number;
  concept: string;
  verificationStatus?: Transaction['verificationStatus'];
  analystStatus?: Transaction['analystStatus'];
}

const SEED_SPECS: SeedTxSpec[] = [
  {
    id: 'TX-1001',
    hoursAgo: 72,
    senderId: 'acc-client-us',
    recipientId: 'acc-valeria',
    amountUsdc: 1450,
    concept: 'Honorarios sprint desarrollo noviembre',
    analystStatus: 'approved_released',
  },
  {
    id: 'TX-1002',
    hoursAgo: 68,
    senderId: 'acc-valeria',
    recipientId: 'acc-mama-carmen',
    amountUsdc: 175,
    concept: 'Remesa hogar mercado y medicinas',
    analystStatus: 'approved_released',
  },
  {
    id: 'TX-1007',
    hoursAgo: 52,
    senderId: 'acc-valeria',
    recipientId: 'acc-sofia',
    amountUsdc: 110,
    concept: 'Suscripción herramientas equipo',
    analystStatus: 'approved_released',
  },
  {
    id: 'TX-1003',
    hoursAgo: 48,
    senderId: 'acc-client-us',
    recipientId: 'acc-diego',
    amountUsdc: 1200,
    concept: 'Diseño UI/UX sistema de pagos',
    analystStatus: 'approved_released',
  },
  {
    id: 'TX-1004',
    hoursAgo: 36,
    senderId: 'acc-valeria',
    recipientId: 'acc-mama-carmen',
    amountUsdc: 165,
    concept: 'Remesa mensual familia',
    analystStatus: 'approved_released',
  },
  {
    id: 'TX-1009',
    hoursAgo: 30,
    senderId: 'acc-diego',
    recipientId: 'acc-carlos',
    amountUsdc: 210,
    concept: 'Anticipo importación monitor',
    analystStatus: 'approved_released',
  },
  {
    id: 'TX-1005',
    hoursAgo: 26,
    senderId: 'acc-diego',
    recipientId: 'acc-sofia',
    amountUsdc: 320,
    concept: 'Soporte operativo diseño LATAM',
    analystStatus: 'approved_released',
  },
  {
    id: 'TX-1008',
    hoursAgo: 22,
    senderId: 'acc-sofia',
    recipientId: 'acc-temp14',
    amountUsdc: 145,
    concept: 'Compra insumo proveedor local',
    analystStatus: 'approved_released',
  },
  {
    id: 'TX-1006',
    hoursAgo: 18,
    senderId: 'acc-valeria',
    recipientId: 'acc-mama-carmen',
    amountUsdc: 180,
    concept: 'Apoyo servicios hogar',
    analystStatus: 'approved_released',
  },

  // Prevented P2P scam baseline
  {
    id: 'TX-2007',
    hoursAgo: 6.5,
    senderId: 'acc-diego',
    recipientId: 'acc-cambio-rapido',
    amountUsdc: 380,
    concept: 'Cambio divisas tasa especial',
    verificationStatus: 'cancelled_by_user',
    analystStatus: 'approved_released',
  },

  // Smurfing & corridor-hopping ring
  {
    id: 'TX-3001',
    hoursAgo: 5.2,
    senderId: 'acc-carlos',
    recipientId: 'acc-puente-andino',
    amountUsdc: 940,
    concept: 'Pago factura lote #1',
    analystStatus: 'approved_released',
  },
  {
    id: 'TX-2001',
    hoursAgo: 4.5,
    senderId: 'acc-temp14',
    recipientId: 'acc-cambio-rapido',
    amountUsdc: 240,
    concept: 'Cambio urgente divisas',
  },
  {
    id: 'TX-3002',
    hoursAgo: 4.0,
    senderId: 'acc-carlos',
    recipientId: 'acc-nexo-sur',
    amountUsdc: 975,
    concept: 'Pago factura lote #2',
    analystStatus: 'approved_released',
  },
  {
    id: 'TX-2002',
    hoursAgo: 3.4,
    senderId: 'acc-temp22',
    recipientId: 'acc-cambio-rapido',
    amountUsdc: 310,
    concept: 'Pago P2P tasa especial',
  },
  {
    id: 'TX-2005',
    hoursAgo: 3.1,
    senderId: 'acc-temp31',
    recipientId: 'acc-puente-andino',
    amountUsdc: 320,
    concept: 'Pago puente logístico',
    analystStatus: 'open',
  },
  {
    id: 'TX-3003',
    hoursAgo: 2.8,
    senderId: 'acc-carlos',
    recipientId: 'acc-vault-istmo',
    amountUsdc: 950,
    concept: 'Pago factura lote #3',
    verificationStatus: 'pending',
  },
  {
    id: 'TX-2003',
    hoursAgo: 2.1,
    senderId: 'acc-temp31',
    recipientId: 'acc-cambio-rapido',
    amountUsdc: 290,
    concept: 'Transferencia rápida WhatsApp',
  },
  {
    id: 'TX-3004',
    hoursAgo: 2.0,
    senderId: 'acc-puente-andino',
    recipientId: 'acc-nexo-sur',
    amountUsdc: 920,
    concept: 'Reenvío compensación comercial',
  },
  {
    id: 'TX-2004',
    hoursAgo: 1.3,
    senderId: 'acc-cambio-rapido',
    recipientId: 'acc-salida-express',
    amountUsdc: 780,
    concept: 'Liquidación inmediata',
    analystStatus: 'open',
  },
  {
    id: 'TX-3005',
    hoursAgo: 1.1,
    senderId: 'acc-nexo-sur',
    recipientId: 'acc-vault-istmo',
    amountUsdc: 910,
    concept: 'Cierre liquidación regional',
  },
  {
    id: 'TX-2006',
    hoursAgo: 0.8,
    senderId: 'acc-salida-express',
    recipientId: 'acc-vault-istmo',
    amountUsdc: 740,
    concept: 'Consolidación tesorería regional',
    analystStatus: 'open',
  },
];

export function buildInitialTransactions(): Transaction[] {
  const accountMap = new Map(INITIAL_ACCOUNTS.map((a) => [a.id, a]));
  const baseNow = Date.now();
  const built: Transaction[] = [];

  for (const spec of SEED_SPECS) {
    const sender = accountMap.get(spec.senderId)!;
    const recipient = accountMap.get(spec.recipientId)!;
    const evaluation = evaluateTransaction(
      {
        senderId: spec.senderId,
        recipientId: spec.recipientId,
        amountUsdc: spec.amountUsdc,
        concept: spec.concept,
      },
      INITIAL_ACCOUNTS,
      built,
    );

    const defaultVerification: Transaction['verificationStatus'] =
      spec.verificationStatus ??
      (evaluation.decision === 'PROGRESSIVE_VERIFY_AML' ? 'pending' : 'none');

    const settled =
      defaultVerification !== 'pending' &&
      defaultVerification !== 'cancelled_by_user';

    built.push({
      id: spec.id,
      timestamp: new Date(baseNow - spec.hoursAgo * 3600 * 1000).toISOString(),
      senderId: spec.senderId,
      recipientId: spec.recipientId,
      amountUsdc: spec.amountUsdc,
      fromCountry: sender.country,
      toCountry: recipient.country,
      concept: spec.concept,
      evaluation,
      verificationStatus: defaultVerification,
      analystStatus: spec.analystStatus ?? 'open',
      settled,
      isSeedTx: true,
    });
  }

  return built;
}

export function normalizeBelotag(raw: string): string {
  const stripped = raw
    .trim()
    .replace(/^[@$]+/, '')
    .toLowerCase()
    .replace(/\s+/g, '.')
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/\.{2,}/g, '.')
    .replace(/^[._-]+|[._-]+$/g, '');
  return stripped ? `$${stripped}` : '';
}

const DYNAMIC_NODE_SLOTS: { x: number; y: number }[] = [
  { x: 205, y: 455 },
  { x: 420, y: 175 },
  { x: 650, y: 235 },
  { x: 200, y: 120 },
  { x: 465, y: 455 },
  { x: 645, y: 45 },
];

export function createDynamicAccount(
  rawHandle: string,
  country: CountryCode,
  existingCount: number,
): AccountProfile {
  const handle = normalizeBelotag(rawHandle) || `$nuevo.usuario${existingCount}`;
  const slug = handle.replace(/^\$/, '');
  const displayName = slug
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

  const dynamicIndex = Math.max(0, existingCount - INITIAL_ACCOUNTS.length);
  const baseSlot = DYNAMIC_NODE_SLOTS[dynamicIndex % DYNAMIC_NODE_SLOTS.length];
  const ring = Math.floor(dynamicIndex / DYNAMIC_NODE_SLOTS.length);
  const x = Math.min(870, Math.max(55, baseSlot.x + ring * 26));
  const y = Math.min(460, Math.max(45, baseSlot.y - ring * 18));

  return {
    id: `acc-dyn-${slug}-${existingCount}`,
    handle,
    name: displayName || handle,
    country,
    role: 'remittance_sender',
    accountAgeDays: 1,
    verifiedTier: 'new_unverified',
    priorCleanTxCount: 0,
    balanceUsdc: 0,
    isDynamicAccount: true,
    graphPosition: { x, y },
    description: `Cuenta nueva (${handle}) en ${COUNTRY_META[country].countryName} sin historial previo en la red.`,
  };
}

const LIVE_TRAFFIC_STREAM: TransactionInput[] = [
  {
    senderId: 'acc-valeria',
    recipientId: 'acc-mama-carmen',
    amountUsdc: 140,
    concept: 'Remesa compras semana',
  },
  {
    senderId: 'acc-client-us',
    recipientId: 'acc-diego',
    amountUsdc: 890,
    concept: 'Entrega diseño sistema móvil',
  },
  {
    senderId: 'acc-temp14',
    recipientId: 'acc-cambio-rapido',
    amountUsdc: 360,
    concept: 'Cambio rápido tasa especial',
  },
  {
    senderId: 'acc-diego',
    recipientId: 'acc-sofia',
    amountUsdc: 260,
    concept: 'Servicios consultoría diseño',
  },
  {
    senderId: 'acc-carlos',
    recipientId: 'acc-puente-andino',
    amountUsdc: 955,
    concept: 'Pago factura lote #5',
  },
  {
    senderId: 'acc-client-us',
    recipientId: 'acc-valeria',
    amountUsdc: 1150,
    concept: 'Sprint plataforma pagos',
  },
];

export function createLiveTrafficInput(tick: number): TransactionInput {
  return LIVE_TRAFFIC_STREAM[tick % LIVE_TRAFFIC_STREAM.length];
}
