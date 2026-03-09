import Fastify from 'fastify';
import cors from '@fastify/cors';
import {
  agentSearch,
  bootstrapState,
  findAccount,
  findCustomer,
  getState,
  investigate,
  listAccounts,
  listCustomers,
  listTransactions,
  loadState,
  persistState,
  resetState,
} from './data.js';
import { SearchRequest } from './types.js';
import {
  authenticateSandboxUser,
  createLinkToken,
  exchangePublicToken,
  getPlaidAccounts,
  getPlaidBalances,
  getPlaidIdentity,
  getPlaidItem,
  getPlaidTransactions,
  listDemoUsers,
  resolveAccessToken,
  selectAccountsForLink,
} from './auth.js';
import { renderHomePage, renderLinkDemo } from './ui.js';

const PORT = Number(process.env.PORT || 8080);
const BANK_NAME = process.env.BANK_NAME || 'PassID Bank SANDBOX';
const SANDBOX_ID = process.env.SANDBOX_ID || 'passid-bank-sandbox';
const SEED = process.env.SEED || 'passid-demo-001';
const CUSTOMER_COUNT = Number(process.env.CUSTOMER_COUNT || 120);
const TX_DAYS = Number(process.env.TX_DAYS || 120);
const PERSIST_PATH = process.env.PERSIST_PATH || '';
const BOOTSTRAP_ONLY = process.argv.includes('--bootstrap-only');

function initialize() {
  const loaded = PERSIST_PATH ? loadState(PERSIST_PATH) : null;
  if (loaded) return loaded;
  const state = bootstrapState({
    bankName: BANK_NAME,
    sandboxId: SANDBOX_ID,
    seed: SEED,
    customerCount: CUSTOMER_COUNT,
    txDays: TX_DAYS,
  });
  if (PERSIST_PATH) persistState(PERSIST_PATH, state);
  return state;
}

function currentBaseUrl(request: { protocol: string; headers: Record<string, string | string[] | undefined>; hostname: string }) {
  const forwardedProto = typeof request.headers['x-forwarded-proto'] === 'string' ? request.headers['x-forwarded-proto'] : undefined;
  const forwardedHost = typeof request.headers['x-forwarded-host'] === 'string' ? request.headers['x-forwarded-host'] : undefined;
  const proto = forwardedProto || request.protocol || 'http';
  const host = forwardedHost || request.headers.host || request.hostname;
  return `${proto}://${host}`;
}

const state = initialize();
if (BOOTSTRAP_ONLY) {
  console.log(`Bootstrapped ${state.meta.institution_name}`);
  console.log(JSON.stringify(state.meta, null, 2));
  process.exit(0);
}

const app = Fastify({ logger: true, trustProxy: true });
await app.register(cors, { origin: true });

app.get('/', async (request, reply) => {
  reply.type('text/html').send(renderHomePage(currentBaseUrl(request)));
});

app.get('/link/demo', async (request, reply) => {
  reply.type('text/html').send(renderLinkDemo(currentBaseUrl(request)));
});

app.get('/health', async () => ({ ok: true, environment: 'SANDBOX', bank: BANK_NAME }));
app.get('/meta', async () => getState().meta);

app.get('/sandbox/demo-users', async (request) => {
  const limit = Number((request.query as Record<string, string | undefined>)?.limit || 10);
  return {
    environment: 'SANDBOX',
    note: 'Demo-only credentials for the PassID Bank sandbox.',
    demo_users: listDemoUsers(limit),
  };
});

app.post('/link/create', async () => createLinkToken(BANK_NAME));

app.post('/auth/login', async (request, reply) => {
  const body = (request.body || {}) as { username?: string; password?: string; link_token?: string };
  if (!body.username || !body.password) {
    return reply.code(400).send({ error: 'username and password are required' });
  }
  const result = authenticateSandboxUser({
    username: body.username,
    password: body.password,
    link_token: body.link_token,
  });
  if (!result) {
    return reply.code(401).send({ error: 'Invalid credentials or link_token' });
  }
  return result;
});

app.post('/link/select-accounts', async (request, reply) => {
  const body = (request.body || {}) as { session_token?: string; account_ids?: string[] };
  if (!body.session_token || !Array.isArray(body.account_ids)) {
    return reply.code(400).send({ error: 'session_token and account_ids are required' });
  }
  const result = selectAccountsForLink({
    session_token: body.session_token,
    account_ids: body.account_ids,
  });
  if ('error' in result) return reply.code(400).send(result);
  return result;
});

app.post('/link/exchange', async (request, reply) => {
  const body = (request.body || {}) as { public_token?: string };
  if (!body.public_token) {
    return reply.code(400).send({ error: 'public_token is required' });
  }
  const result = exchangePublicToken(body.public_token, BANK_NAME);
  if (!result) return reply.code(400).send({ error: 'Invalid or already-used public_token' });
  return result;
});

app.get('/plaid/accounts', async (request, reply) => {
  const query = request.query as Record<string, string | undefined>;
  const accessToken = resolveAccessToken(request.headers.authorization, query.access_token);
  const result = getPlaidAccounts(accessToken || '');
  if (!result) return reply.code(401).send({ error: 'Invalid access_token' });
  return result;
});

app.get('/plaid/balance', async (request, reply) => {
  const query = request.query as Record<string, string | undefined>;
  const accessToken = resolveAccessToken(request.headers.authorization, query.access_token);
  const result = getPlaidBalances(accessToken || '');
  if (!result) return reply.code(401).send({ error: 'Invalid access_token' });
  return result;
});

app.get('/plaid/identity', async (request, reply) => {
  const query = request.query as Record<string, string | undefined>;
  const accessToken = resolveAccessToken(request.headers.authorization, query.access_token);
  const result = getPlaidIdentity(accessToken || '');
  if (!result) return reply.code(401).send({ error: 'Invalid access_token' });
  return result;
});

app.get('/plaid/transactions', async (request, reply) => {
  const query = request.query as Record<string, string | undefined>;
  const accessToken = resolveAccessToken(request.headers.authorization, query.access_token);
  const result = getPlaidTransactions(accessToken || '', {
    limit: query.limit ? Number(query.limit) : undefined,
    days: query.days ? Number(query.days) : undefined,
    account_id: query.account_id,
  });
  if (!result) return reply.code(401).send({ error: 'Invalid access_token' });
  return result;
});

app.get('/plaid/item', async (request, reply) => {
  const query = request.query as Record<string, string | undefined>;
  const accessToken = resolveAccessToken(request.headers.authorization, query.access_token);
  const result = getPlaidItem(accessToken || '');
  if (!result) return reply.code(401).send({ error: 'Invalid access_token' });
  return result;
});

app.get('/customers', async (request) => {
  const limit = Number((request.query as Record<string, string | undefined>)?.limit || 50);
  return { customers: listCustomers(limit) };
});

app.get('/customers/:customerId', async (request, reply) => {
  const { customerId } = request.params as { customerId: string };
  const result = findCustomer(customerId);
  if (!result) return reply.code(404).send({ error: 'Customer not found' });
  return result;
});

app.get('/customers/:customerId/risk', async (request, reply) => {
  const { customerId } = request.params as { customerId: string };
  const result = findCustomer(customerId);
  if (!result) return reply.code(404).send({ error: 'Customer not found' });
  return {
    customer_id: customerId,
    risk_score: result.customer.risk_score,
    kyc_status: result.customer.kyc_status,
    risk_events: result.risk_events,
  };
});

app.get('/accounts', async (request) => {
  const limit = Number((request.query as Record<string, string | undefined>)?.limit || 100);
  return { accounts: listAccounts(limit) };
});

app.get('/accounts/:accountId', async (request, reply) => {
  const { accountId } = request.params as { accountId: string };
  const result = findAccount(accountId);
  if (!result) return reply.code(404).send({ error: 'Account not found' });
  return result;
});

app.get('/accounts/:accountId/transactions', async (request, reply) => {
  const { accountId } = request.params as { accountId: string };
  const result = findAccount(accountId);
  if (!result) return reply.code(404).send({ error: 'Account not found' });
  const limit = Number((request.query as Record<string, string | undefined>)?.limit || 100);
  return { account_id: accountId, transactions: result.transactions.slice(-limit).reverse() };
});

app.post('/accounts/:accountId/freeze', async (request, reply) => {
  const { accountId } = request.params as { accountId: string };
  const state = getState();
  const account = state.accounts.find((a) => a.account_id === accountId);
  if (!account) return reply.code(404).send({ error: 'Account not found' });
  account.status = 'frozen';
  if (PERSIST_PATH) persistState(PERSIST_PATH, state);
  return { ok: true, account_id: accountId, status: account.status };
});

app.post('/accounts/:accountId/unfreeze', async (request, reply) => {
  const { accountId } = request.params as { accountId: string };
  const state = getState();
  const account = state.accounts.find((a) => a.account_id === accountId);
  if (!account) return reply.code(404).send({ error: 'Account not found' });
  account.status = 'open';
  if (PERSIST_PATH) persistState(PERSIST_PATH, state);
  return { ok: true, account_id: accountId, status: account.status };
});

app.get('/transactions', async (request) => {
  const limit = Number((request.query as Record<string, string | undefined>)?.limit || 150);
  return { transactions: listTransactions(limit) };
});

app.get('/transactions/:transactionId', async (request, reply) => {
  const { transactionId } = request.params as { transactionId: string };
  const tx = getState().transactions.find((item) => item.transaction_id === transactionId);
  if (!tx) return reply.code(404).send({ error: 'Transaction not found' });
  return tx;
});

app.post('/agent/search', async (request) => {
  const body = (request.body || {}) as SearchRequest;
  return agentSearch(body);
});

app.post('/agent/investigate', async (request, reply) => {
  const body = (request.body || {}) as { customer_id?: string; account_id?: string };
  const result = investigate(body);
  if (!result) return reply.code(404).send({ error: 'Entity not found' });
  return result;
});

app.post('/simulator/bootstrap', async (request) => {
  const body = (request.body || {}) as Partial<{ seed: string; customerCount: number; txDays: number; bankName: string }>;
  const fresh = bootstrapState({
    bankName: body.bankName || BANK_NAME,
    sandboxId: SANDBOX_ID,
    seed: body.seed || SEED,
    customerCount: body.customerCount || CUSTOMER_COUNT,
    txDays: body.txDays || TX_DAYS,
  });
  if (PERSIST_PATH) persistState(PERSIST_PATH, fresh);
  return fresh.meta;
});

app.post('/simulator/reset', async () => {
  resetState();
  const fresh = bootstrapState({
    bankName: BANK_NAME,
    sandboxId: SANDBOX_ID,
    seed: SEED,
    customerCount: CUSTOMER_COUNT,
    txDays: TX_DAYS,
  });
  if (PERSIST_PATH) persistState(PERSIST_PATH, fresh);
  return fresh.meta;
});

app.post('/simulator/generate-day', async () => {
  const state = getState();
  return {
    ok: true,
    message: 'Daily generation hook reserved for future incremental simulation. Current build seeds a complete synthetic history.',
    counts: state.meta.counts,
  };
});

app.setErrorHandler((error, _request, reply) => {
  app.log.error(error);
  const detail = error instanceof Error ? error.message : 'Unknown error';
  reply.code(500).send({ error: 'Internal server error', detail });
});

app.listen({ port: PORT, host: '0.0.0.0' }).then(() => {
  app.log.info(`Listening on http://0.0.0.0:${PORT}`);
});
