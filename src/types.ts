export type CustomerType = 'individual' | 'business';
export type KycStatus = 'pending' | 'verified' | 'failed' | 'review';
export type Segment = 'retail' | 'premium' | 'business';
export type AccountType = 'checking' | 'savings' | 'business_checking' | 'credit';
export type AccountStatus = 'open' | 'restricted' | 'closed' | 'frozen';
export type TxChannel = 'card' | 'ach' | 'wire' | 'atm' | 'fee' | 'deposit' | 'internal_transfer';
export type TxDirection = 'credit' | 'debit';
export type TxStatus = 'pending' | 'posted' | 'reversed' | 'failed';
export type CardType = 'debit' | 'virtual' | 'credit';
export type CardNetwork = 'visa' | 'mastercard';
export type CardStatus = 'active' | 'locked' | 'expired';
export type RiskEventType =
  | 'device_change'
  | 'velocity_spike'
  | 'geo_mismatch'
  | 'kyc_mismatch'
  | 'sanctions_hit_mock'
  | 'chargeback_cluster'
  | 'failed_login_cluster'
  | 'first_time_large_wire';
export type Severity = 'low' | 'medium' | 'high';

export interface Address {
  line1: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface Customer {
  customer_id: string;
  customer_type: CustomerType;
  first_name?: string;
  last_name?: string;
  business_name?: string;
  dob?: string;
  email: string;
  phone: string;
  address: Address;
  kyc_status: KycStatus;
  risk_score: number;
  segment: Segment;
  created_at: string;
}

export interface Account {
  account_id: string;
  customer_id: string;
  account_type: AccountType;
  currency: 'USD';
  balance_available: number;
  balance_current: number;
  status: AccountStatus;
  product_name: string;
  synthetic_account_number: string;
  synthetic_routing_number: string;
  opened_at: string;
}

export interface Card {
  card_id: string;
  account_id: string;
  type: CardType;
  status: CardStatus;
  last4: string;
  network: CardNetwork;
  issued_at: string;
}

export interface Transaction {
  transaction_id: string;
  account_id: string;
  counterparty_name: string;
  channel: TxChannel;
  direction: TxDirection;
  amount: number;
  currency: 'USD';
  status: TxStatus;
  merchant_category: string;
  description: string;
  occurred_at: string;
  posted_at: string;
  location_city?: string;
  location_country?: string;
  device_id?: string;
  risk_flags: string[];
}

export interface RiskEvent {
  event_id: string;
  customer_id: string;
  account_id?: string;
  event_type: RiskEventType;
  severity: Severity;
  score_delta: number;
  explanation: string;
  created_at: string;
  resolved_at?: string;
}

export interface SimulatorMeta {
  environment: 'SANDBOX';
  institution_name: string;
  institution_type: 'sandbox_bank';
  sandbox_id: string;
  seed: string;
  generated_at: string;
  counts: {
    customers: number;
    accounts: number;
    cards: number;
    transactions: number;
    risk_events: number;
  };
}

export interface BankState {
  meta: SimulatorMeta;
  customers: Customer[];
  accounts: Account[];
  cards: Card[];
  transactions: Transaction[];
  risk_events: RiskEvent[];
}

export interface SearchFilters {
  customer_id?: string;
  account_id?: string;
  kyc_status?: KycStatus[];
  status?: AccountStatus[];
  risk_min?: number;
  amount_gte?: number;
  amount_lte?: number;
  channel?: TxChannel[];
  days?: number;
}

export interface SearchRequest {
  query?: string;
  filters?: SearchFilters;
  limit?: number;
}

export interface InvestigationRequest {
  customer_id?: string;
  account_id?: string;
}
