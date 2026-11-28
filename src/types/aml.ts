export type CountryCode = 'CO' | 'VE' | 'AR' | 'MX' | 'PE' | 'PA' | 'US';

export type AccountRole =
  | 'freelancer'
  | 'unbanked'
  | 'remittance_sender'
  | 'merchant'
  | 'suspect_mule'
  | 'suspect_structurer'
  | 'offshore_exit';

export type VerifiedTier = 'unbanked_basic' | 'verified' | 'new_unverified';

export interface AccountProfile {
  id: string;
  handle: string;
  name: string;
  country: CountryCode;
  role: AccountRole;
  accountAgeDays: number;
  verifiedTier: VerifiedTier;
  priorCleanTxCount: number;
  balanceUsdc: number;
  isDynamicAccount?: boolean;
  graphPosition: { x: number; y: number };
  description: string;
}

export type RuleSeverity = 'trust' | 'low' | 'medium' | 'high' | 'critical';

export interface AmlRuleHit {
  code: string;
  label: string;
  points: number;
  severity: RuleSeverity;
  userExplanation: string;
  analystEvidence: string;
}

export type RiskDecision =
  | 'APPROVE_ZERO_FRICTION'
  | 'WARN_HUMAN_CHECK'
  | 'PROGRESSIVE_VERIFY_AML';

export type VerificationStatus =
  | 'none'
  | 'pending'
  | 'submitted_invoice'
  | 'submitted_payroll'
  | 'submitted_remittance'
  | 'cancelled_by_user'
  | 'confirmed_with_warning';

export type AnalystStatus =
  | 'open'
  | 'approved_released'
  | 'escalated_ros'
  | 'marked_false_positive';

export interface RiskEvaluation {
  score: number;
  rawScore: number;
  decision: RiskDecision;
  triggeredRules: AmlRuleHit[];
  userSummary: string;
  analystSummary: string;
  typologies: string[];
  latencyMs: number;
}

export interface Transaction {
  id: string;
  timestamp: string;
  senderId: string;
  recipientId: string;
  amountUsdc: number;
  fromCountry: CountryCode;
  toCountry: CountryCode;
  concept: string;
  evaluation: RiskEvaluation;
  verificationStatus: VerificationStatus;
  verificationDocLabel?: string;
  analystStatus: AnalystStatus;
  settled?: boolean;
  isSeedTx?: boolean;
  isNewDemoTx?: boolean;
  isLiveSimTx?: boolean;
}

export interface TraditionalComparison {
  adaptiveZeroFriction: number;
  traditionalZeroFriction: number;
  traditionalFalsePositives: number;
  blockedCleanTxs: Array<{
    txId: string;
    route: string;
    amountUsdc: number;
    reason: string;
  }>;
}

export interface TransactionInput {
  senderId: string;
  recipientId: string;
  amountUsdc: number;
  concept: string;
}

export interface KpiMetrics {
  zeroFrictionCount: number;
  falsePositivesPrevented: number;
  scamsBlockedUsdc: number;
  activeAmlAlerts: number;
  avgLatencyMs: number;
}

export type BrainIntent =
  | 'help'
  | 'account'
  | 'smurfing'
  | 'mule'
  | 'legit'
  | 'ros'
  | 'corridor'
  | 'summary';

export interface BrainMetric {
  label: string;
  value: string;
  tone?: 'neutral' | 'good' | 'warn' | 'bad';
}

export interface BrainResponse {
  intent: BrainIntent;
  answerTitle: string;
  summary: string;
  metrics?: BrainMetric[];
  featuredTxIds?: string[];
  tags?: string[];
  bullets: string[];
  highlightedAccountIds: string[];
  highlightedTxIds: string[];
  suggestedAction: string;
  rosCandidateTxId?: string;
}

export interface WebhookPayload {
  endpoint: string;
  method: 'POST';
  request: Record<string, unknown>;
  response: Record<string, unknown>;
}
