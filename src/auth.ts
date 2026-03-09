import { findCustomer, getState } from './data.js';
import { Account, Customer } from './types.js';

interface LinkSession {
  link_token: string;
  created_at: string;
  institution_name: string;
}

interface AuthSession {
  session_token: string;
  customer_id: string;
  link_token?: string;
  created_at: string;
}

interface PublicTokenRecord {
  public_token: string;
  customer_id: string;
  account_ids: string[];
  session_token: string;
  created_at: string;
  used: boolean;
}

interface AccessTokenRecord {
  access_token: string;
  item_id: string;
  customer_id: string;
  account_ids: string[];
  institution_name: string;
  created_at: string;
}

export interface SandboxCredential {
  customer_id: string;
  username: string;
  password: string;
  display_name: string;
  account_ids: string[];
}

const linkSessions = new Map<string, LinkSession>();
const authSessions = new Map<string, AuthSession>();
const publicTokens = new Map<string, PublicTokenRecord>();
const accessTokens = new Map<string, AccessTokenRecord>();

function token(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

function slugify(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .replace(/\.{2,}/g, '.');
}

function displayName(customer: Customer) {
  return customer.customer_type === 'business'
    ? customer.business_name || customer.customer_id
    : `${customer.first_name || ''} ${customer.last_name || ''}`.trim();
}

function usernameFor(customer: Customer) {
  if (customer.customer_type === 'business') {
    return `${slugify(customer.business_name || 'business')}.${customer.customer_id.slice(-4)}`;
  }
  const first = slugify(customer.first_name || 'user');
  const last = slugify(customer.last_name || 'demo');
  return `${first}.${last}.${customer.customer_id.slice(-4)}`;
}

function passwordFor(customer: Customer) {
  return `passid-${customer.customer_id.slice(-4)}`;
}

function credentialsFor(customer: Customer): SandboxCredential {
  const state = getState();
  const account_ids = state.accounts
    .filter((account) => account.customer_id === customer.customer_id)
    .map((account) => account.account_id);

  return {
    customer_id: customer.customer_id,
    username: usernameFor(customer),
    password: passwordFor(customer),
    display_name: displayName(customer),
    account_ids,
  };
}

function sanitizeCredential(credential: SandboxCredential) {
  return {
    customer_id: credential.customer_id,
    username: credential.username,
    password: credential.password,
    display_name: credential.display_name,
    account_ids: credential.account_ids,
  };
}

export function listDemoUsers(limit = 10) {
  return getState().customers.slice(0, limit).map((customer) => sanitizeCredential(credentialsFor(customer)));
}

export function createLinkToken(institution_name: string) {
  const link_token = token('link');
  linkSessions.set(link_token, {
    link_token,
    created_at: new Date().toISOString(),
    institution_name,
  });

  return {
    link_token,
    expiration: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    institution_name,
    request_id: token('req'),
  };
}

export function authenticateSandboxUser(params: { username: string; password: string; link_token?: string }) {
  const { username, password, link_token } = params;
  const customer = getState().customers.find((candidate) => {
    const credential = credentialsFor(candidate);
    return credential.username === username && credential.password === password;
  });

  if (!customer) return null;
  if (link_token && !linkSessions.has(link_token)) return null;

  const session_token = token('sess');
  authSessions.set(session_token, {
    session_token,
    customer_id: customer.customer_id,
    link_token,
    created_at: new Date().toISOString(),
  });

  const bundle = findCustomer(customer.customer_id);
  return {
    session_token,
    customer: customer,
    accounts: bundle?.accounts || [],
    request_id: token('req'),
  };
}

export function selectAccountsForLink(params: { session_token: string; account_ids: string[] }) {
  const session = authSessions.get(params.session_token);
  if (!session) return { error: 'Invalid session_token' } as const;

  const bundle = findCustomer(session.customer_id);
  if (!bundle) return { error: 'Customer not found' } as const;

  const allowed = new Set(bundle.accounts.map((account) => account.account_id));
  const chosen = params.account_ids.filter((account_id) => allowed.has(account_id));
  if (!chosen.length) return { error: 'No valid account_ids selected' } as const;

  const public_token = token('public');
  publicTokens.set(public_token, {
    public_token,
    customer_id: session.customer_id,
    account_ids: chosen,
    session_token: session.session_token,
    created_at: new Date().toISOString(),
    used: false,
  });

  return {
    public_token,
    accounts: bundle.accounts.filter((account) => chosen.includes(account.account_id)),
    request_id: token('req'),
  };
}

export function exchangePublicToken(public_token: string, institution_name: string) {
  const record = publicTokens.get(public_token);
  if (!record) return null;
  if (record.used) return null;
  record.used = true;

  const access_token = token('access');
  const item_id = token('item');

  accessTokens.set(access_token, {
    access_token,
    item_id,
    customer_id: record.customer_id,
    account_ids: record.account_ids,
    institution_name,
    created_at: new Date().toISOString(),
  });

  return {
    access_token,
    item_id,
    request_id: token('req'),
  };
}

export function getAccessRecord(access_token: string | undefined) {
  if (!access_token) return null;
  return accessTokens.get(access_token) || null;
}

export function getCustomerForAccessToken(access_token: string) {
  const record = getAccessRecord(access_token);
  if (!record) return null;
  const bundle = findCustomer(record.customer_id);
  if (!bundle) return null;
  return {
    record,
    customer: bundle.customer,
    accounts: bundle.accounts.filter((account) => record.account_ids.includes(account.account_id)),
    cards: bundle.cards.filter((card) => record.account_ids.includes(card.account_id)),
    transactions: bundle.transactions.filter((tx) => record.account_ids.includes(tx.account_id)),
    risk_events: bundle.risk_events,
  };
}

export function getPlaidAccounts(access_token: string) {
  const bundle = getCustomerForAccessToken(access_token);
  if (!bundle) return null;

  return {
    accounts: bundle.accounts.map((account) => ({
      account_id: account.account_id,
      mask: account.synthetic_account_number.slice(-4),
      name: account.product_name,
      official_name: account.product_name,
      type: account.account_type === 'credit' ? 'credit' : 'depository',
      subtype: account.account_type,
      balances: {
        available: account.balance_available,
        current: account.balance_current,
        iso_currency_code: account.currency,
        unofficial_currency_code: null,
      },
      status: account.status,
    })),
    item: {
      institution_name: bundle.record.institution_name,
      item_id: bundle.record.item_id,
    },
  };
}

export function getPlaidBalances(access_token: string) {
  const data = getPlaidAccounts(access_token);
  if (!data) return null;
  return {
    accounts: data.accounts.map((account) => ({
      account_id: account.account_id,
      balances: account.balances,
      name: account.name,
      type: account.type,
      subtype: account.subtype,
    })),
    item: data.item,
  };
}

export function getPlaidIdentity(access_token: string) {
  const bundle = getCustomerForAccessToken(access_token);
  if (!bundle) return null;

  return {
    accounts: bundle.accounts.map((account: Account) => ({
      account_id: account.account_id,
      owners: [
        {
          names: [displayName(bundle.customer)],
          emails: [{ data: bundle.customer.email, primary: true, type: 'primary' }],
          phone_numbers: [{ data: bundle.customer.phone, primary: true, type: 'mobile' }],
          addresses: [
            {
              data: {
                street: bundle.customer.address.line1,
                city: bundle.customer.address.city,
                region: bundle.customer.address.state,
                postal_code: bundle.customer.address.postalCode,
                country: bundle.customer.address.country,
              },
              primary: true,
            },
          ],
        },
      ],
    })),
    item: {
      institution_name: bundle.record.institution_name,
      item_id: bundle.record.item_id,
    },
  };
}

export function getPlaidTransactions(access_token: string, opts: { limit?: number; days?: number; account_id?: string }) {
  const bundle = getCustomerForAccessToken(access_token);
  if (!bundle) return null;

  const days = typeof opts.days === 'number' && Number.isFinite(opts.days) ? opts.days : 30;
  const limit = typeof opts.limit === 'number' && Number.isFinite(opts.limit) ? opts.limit : 100;
  const sinceMs = Date.now() - days * 24 * 60 * 60 * 1000;

  let transactions = bundle.transactions.filter((tx) => new Date(tx.occurred_at).getTime() >= sinceMs);
  if (opts.account_id) {
    transactions = transactions.filter((tx) => tx.account_id === opts.account_id);
  }

  transactions = transactions
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
    .slice(0, limit);

  return {
    accounts: bundle.accounts.map((account) => ({ account_id: account.account_id, name: account.product_name })),
    transactions: transactions.map((tx) => ({
      account_id: tx.account_id,
      transaction_id: tx.transaction_id,
      amount: tx.direction === 'debit' ? tx.amount : -tx.amount,
      iso_currency_code: tx.currency,
      date: tx.occurred_at.slice(0, 10),
      datetime: tx.occurred_at,
      name: tx.counterparty_name,
      merchant_name: tx.counterparty_name,
      category: [tx.merchant_category],
      pending: tx.status === 'pending',
      authorized_date: tx.occurred_at.slice(0, 10),
      payment_channel: tx.channel,
      personal_finance_category: {
        primary: tx.merchant_category.toUpperCase(),
        detailed: tx.merchant_category.toUpperCase(),
      },
      risk_flags: tx.risk_flags,
      location: {
        city: tx.location_city,
        country: tx.location_country,
      },
    })),
    total_transactions: transactions.length,
    item: {
      institution_name: bundle.record.institution_name,
      item_id: bundle.record.item_id,
    },
  };
}

export function getPlaidItem(access_token: string) {
  const record = getAccessRecord(access_token);
  if (!record) return null;
  return {
    item: {
      available_products: ['transactions', 'balance', 'identity'],
      billed_products: ['transactions', 'balance', 'identity'],
      institution_name: record.institution_name,
      item_id: record.item_id,
      webhook: null,
      error: null,
    },
  };
}

export function resolveAccessToken(authHeader: string | undefined, queryToken: string | undefined) {
  if (queryToken) return queryToken;
  if (!authHeader) return undefined;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match?.[1];
}
