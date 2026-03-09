import fs from 'node:fs';
import path from 'node:path';
import { clamp, containsAny, nowIso, randomDigits, RNG } from './utils.js';
const firstNames = ['Jordan', 'Taylor', 'Casey', 'Alex', 'Morgan', 'Cameron', 'Avery', 'Jamie', 'Riley', 'Parker', 'Drew', 'Skyler'];
const lastNames = ['Ellis', 'Patel', 'Nguyen', 'Brooks', 'Diaz', 'Reed', 'Turner', 'Morgan', 'Howard', 'Price', 'Sullivan', 'Long'];
const businessNames = ['Northstar Logistics', 'Blue Harbor Studio', 'Granite Peak Goods', 'Luma Health Ops', 'Atlas Freight Labs', 'Oakline Foods', 'Signal Ridge Media', 'Cedar Lane Commerce'];
const streets = ['101 Cedar Ave', '22 Lake Street', '455 Orchard Road', '11 Market Square', '880 Grove Lane', '74 King Street', '990 River Road'];
const cities = [
    ['New York', 'NY'],
    ['Austin', 'TX'],
    ['Miami', 'FL'],
    ['Seattle', 'WA'],
    ['Denver', 'CO'],
    ['Chicago', 'IL'],
    ['Atlanta', 'GA'],
    ['Phoenix', 'AZ'],
];
const cardMerchants = [
    ['Whole Basket', 'groceries'],
    ['CityFuel', 'gas'],
    ['Nimbus Air', 'travel'],
    ['Metro Dine', 'restaurants'],
    ['CloudMart', 'shopping'],
    ['FitLoop', 'health'],
    ['Nova Telecom', 'utilities'],
    ['Sunline Power', 'utilities'],
    ['HomeCircle', 'home'],
    ['StackStream', 'subscriptions'],
];
const payrollSources = ['Northwind Payroll', 'Atlas Payroll', 'Civic HR', 'Luma Workforce', 'BlueShift Payroll'];
const transferTargets = ['Landlord Holdings', 'Family Transfer', 'Savings Sweep', 'External Brokerage', 'Vendor Payment'];
const riskExplanations = {
    device_change: 'New device fingerprint observed before a funds movement event.',
    velocity_spike: 'Transaction volume exceeded the customer baseline within a short window.',
    geo_mismatch: 'Transaction geography diverged from the recent login footprint.',
    kyc_mismatch: 'Synthetic KYC records contain a profile mismatch requiring manual review.',
    sanctions_hit_mock: 'Synthetic sanctions screening returned a demo-only fuzzy match.',
    chargeback_cluster: 'Multiple disputed card transactions clustered around one merchant family.',
    failed_login_cluster: 'Several failed login attempts preceded an account action.',
    first_time_large_wire: 'First outbound wire above the customer’s historical range.',
};
const currentState = { value: null };
function money(n) {
    return Number(n.toFixed(2));
}
function productName(type) {
    switch (type) {
        case 'checking':
            return 'PassID Everyday Checking';
        case 'savings':
            return 'PassID Smart Savings';
        case 'business_checking':
            return 'PassID Business Operating';
        case 'credit':
            return 'PassID Credit Reserve';
    }
}
function displayName(customer) {
    return customer.customer_type === 'business'
        ? customer.business_name || 'Unnamed Business'
        : `${customer.first_name} ${customer.last_name}`;
}
function createCustomer(rng, index) {
    const segment = index % 10 === 0 ? 'business' : index % 4 === 0 ? 'premium' : 'retail';
    const customer_type = segment === 'business' ? 'business' : 'individual';
    const city = rng.pick(cities);
    const created = new Date();
    created.setUTCDate(created.getUTCDate() - rng.int(20, 360));
    const kycPool = rng.chance(72)
        ? ['verified']
        : rng.chance(55)
            ? ['review']
            : rng.chance(65)
                ? ['pending']
                : ['failed'];
    const kyc_status = kycPool[0];
    const riskBase = segment === 'premium' ? rng.int(8, 42) : segment === 'business' ? rng.int(18, 58) : rng.int(5, 35);
    const risk_score = clamp(riskBase + (kyc_status === 'failed' ? 35 : kyc_status === 'review' ? 18 : 0), 0, 99);
    if (customer_type === 'business') {
        const business_name = `${rng.pick(businessNames)} ${index + 1}`;
        return {
            customer_id: `cus_${String(index + 1).padStart(4, '0')}`,
            customer_type,
            business_name,
            email: `ops-${index + 1}@${business_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.test`,
            phone: `+1-555-${String(1000 + index).padStart(4, '0')}`,
            address: {
                line1: rng.pick(streets),
                city: city[0],
                state: city[1],
                postalCode: String(rng.int(10000, 99999)),
                country: 'US',
            },
            kyc_status,
            risk_score,
            segment,
            created_at: created.toISOString(),
        };
    }
    const first_name = rng.pick(firstNames);
    const last_name = rng.pick(lastNames);
    const dob = new Date();
    dob.setUTCFullYear(dob.getUTCFullYear() - rng.int(23, 66));
    dob.setUTCMonth(rng.int(0, 11), rng.int(1, 28));
    return {
        customer_id: `cus_${String(index + 1).padStart(4, '0')}`,
        customer_type,
        first_name,
        last_name,
        dob: dob.toISOString().slice(0, 10),
        email: `${first_name.toLowerCase()}.${last_name.toLowerCase()}.${index + 1}@example-bank.test`,
        phone: `+1-555-${String(1000 + index).padStart(4, '0')}`,
        address: {
            line1: rng.pick(streets),
            city: city[0],
            state: city[1],
            postalCode: String(rng.int(10000, 99999)),
            country: 'US',
        },
        kyc_status,
        risk_score,
        segment,
        created_at: created.toISOString(),
    };
}
function initialBalance(rng, type, segment) {
    if (type === 'checking')
        return money(segment === 'premium' ? rng.float(5000, 80000) : rng.float(250, 8000));
    if (type === 'savings')
        return money(segment === 'premium' ? rng.float(9000, 40000) : rng.float(1000, 25000));
    if (type === 'business_checking')
        return money(rng.float(10000, 250000));
    return money(rng.float(1000, 22000));
}
function createAccounts(rng, customer, indexOffset) {
    const accounts = [];
    const types = [];
    if (customer.segment === 'business') {
        types.push('business_checking');
        if (rng.chance(50))
            types.push('checking');
        if (rng.chance(40))
            types.push('credit');
    }
    else if (customer.segment === 'premium') {
        types.push('checking', 'savings');
        if (rng.chance(60))
            types.push('credit');
    }
    else {
        types.push('checking');
        if (rng.chance(55))
            types.push('savings');
    }
    types.forEach((account_type, idx) => {
        const status = customer.kyc_status === 'failed' && rng.chance(35)
            ? 'restricted'
            : customer.risk_score > 75 && rng.chance(18)
                ? 'frozen'
                : 'open';
        const opened = new Date(customer.created_at);
        opened.setUTCDate(opened.getUTCDate() + rng.int(0, 10));
        accounts.push({
            account_id: `acc_${String(indexOffset + idx + 1).padStart(5, '0')}`,
            customer_id: customer.customer_id,
            account_type,
            currency: 'USD',
            balance_available: initialBalance(rng, account_type, customer.segment),
            balance_current: 0,
            status,
            product_name: productName(account_type),
            synthetic_account_number: `9${randomDigits(rng, 11)}`,
            synthetic_routing_number: `8${randomDigits(rng, 8)}`,
            opened_at: opened.toISOString(),
        });
        accounts[accounts.length - 1].balance_current = accounts[accounts.length - 1].balance_available;
    });
    return accounts;
}
function createCards(rng, account, idx) {
    if (!['checking', 'business_checking', 'credit'].includes(account.account_type))
        return [];
    const cards = [{
            card_id: `card_${String(idx).padStart(5, '0')}`,
            account_id: account.account_id,
            type: account.account_type === 'credit' ? 'credit' : 'debit',
            status: account.status === 'frozen' ? 'locked' : 'active',
            last4: randomDigits(rng, 4),
            network: rng.chance(55) ? 'visa' : 'mastercard',
            issued_at: account.opened_at,
        }];
    if (rng.chance(18)) {
        cards.push({
            card_id: `card_${String(idx + 1).padStart(5, '0')}`,
            account_id: account.account_id,
            type: 'virtual',
            status: 'active',
            last4: randomDigits(rng, 4),
            network: rng.chance(50) ? 'visa' : 'mastercard',
            issued_at: account.opened_at,
        });
    }
    return cards;
}
function generateTransactionsForAccount(rng, account, customer, txDays) {
    const transactions = [];
    const baseDate = new Date();
    const density = customer.segment === 'business' ? rng.int(60, 140) : customer.segment === 'premium' ? rng.int(45, 100) : rng.int(30, 80);
    const anomalyMode = customer.risk_score > 75 || customer.kyc_status === 'failed';
    for (let i = 0; i < density; i += 1) {
        const daysBack = rng.int(0, txDays);
        const occurred = new Date(baseDate);
        occurred.setUTCDate(occurred.getUTCDate() - daysBack);
        occurred.setUTCHours(rng.int(0, 23), rng.int(0, 59), rng.int(0, 59), 0);
        const posted = new Date(occurred);
        posted.setUTCDate(posted.getUTCDate() + (rng.chance(75) ? 0 : 1));
        let channel = 'card';
        let direction = 'debit';
        let amount = 0;
        let counterparty_name = 'Unknown Counterparty';
        let merchant_category = 'general';
        let description = 'Sandbox transaction';
        const risk_flags = [];
        if (customer.segment === 'business' && rng.chance(25)) {
            channel = rng.chance(60) ? 'ach' : 'wire';
            direction = rng.chance(35) ? 'credit' : 'debit';
            amount = direction === 'credit' ? rng.float(800, 24000) : rng.float(500, 18000);
            counterparty_name = direction === 'credit' ? rng.pick(payrollSources) : rng.pick(transferTargets);
            merchant_category = channel === 'wire' ? 'treasury' : 'payments';
            description = `${channel.toUpperCase()} ${direction} ${counterparty_name}`;
        }
        else if (rng.chance(14)) {
            channel = 'deposit';
            direction = 'credit';
            amount = rng.float(1200, 6500);
            counterparty_name = rng.pick(payrollSources);
            merchant_category = 'income';
            description = `Payroll deposit from ${counterparty_name}`;
        }
        else if (rng.chance(9)) {
            channel = rng.chance(65) ? 'ach' : 'internal_transfer';
            direction = rng.chance(30) ? 'credit' : 'debit';
            amount = rng.float(75, 3200);
            counterparty_name = rng.pick(transferTargets);
            merchant_category = 'transfer';
            description = `${direction === 'debit' ? 'Transfer to' : 'Transfer from'} ${counterparty_name}`;
        }
        else if (rng.chance(5)) {
            channel = 'atm';
            direction = rng.chance(10) ? 'credit' : 'debit';
            amount = rng.float(20, 600);
            counterparty_name = 'ATM Network';
            merchant_category = 'cash';
            description = direction === 'debit' ? 'ATM cash withdrawal' : 'ATM cash deposit';
        }
        else if (rng.chance(4)) {
            channel = 'fee';
            direction = 'debit';
            amount = rng.float(5, 45);
            counterparty_name = 'PassID Bank Fees';
            merchant_category = 'fees';
            description = rng.chance(50) ? 'Monthly service fee' : 'Expedited transfer fee';
        }
        else {
            const merchant = rng.pick(cardMerchants);
            channel = 'card';
            direction = 'debit';
            amount = rng.float(4.5, customer.segment === 'premium' ? 1200 : 480);
            counterparty_name = merchant[0];
            merchant_category = merchant[1];
            description = `Card purchase at ${merchant[0]}`;
        }
        if (anomalyMode && rng.chance(8)) {
            amount = money(amount * rng.float(2.2, 8.5));
            risk_flags.push(rng.chance(50) ? 'velocity_spike' : 'geo_mismatch');
            if (channel === 'wire')
                risk_flags.push('first_time_large_wire');
        }
        if (customer.kyc_status === 'failed' && rng.chance(8)) {
            risk_flags.push('kyc_mismatch');
        }
        if (customer.risk_score > 80 && rng.chance(6)) {
            risk_flags.push('device_change');
        }
        const location = rng.pick(cities);
        const tx = {
            transaction_id: `txn_${account.account_id.slice(-5)}_${String(i + 1).padStart(4, '0')}`,
            account_id: account.account_id,
            counterparty_name,
            channel,
            direction,
            amount: money(amount),
            currency: 'USD',
            status: rng.chance(3) ? 'pending' : rng.chance(2) ? 'failed' : 'posted',
            merchant_category,
            description,
            occurred_at: occurred.toISOString(),
            posted_at: posted.toISOString(),
            location_city: location[0],
            location_country: 'US',
            device_id: rng.chance(55) ? `dev_${randomDigits(rng, 6)}` : undefined,
            risk_flags,
        };
        if (tx.status === 'posted') {
            const delta = tx.direction === 'credit' ? tx.amount : -tx.amount;
            account.balance_current = money(account.balance_current + delta);
            account.balance_available = money(account.balance_available + delta);
        }
        transactions.push(tx);
    }
    return transactions.sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
}
function generateRiskEvents(rng, customer, accounts, transactions) {
    const events = [];
    const flaggedTransactions = transactions.filter((tx) => tx.risk_flags.length > 0);
    flaggedTransactions.slice(0, rng.int(1, Math.min(6, Math.max(1, flaggedTransactions.length)))).forEach((tx, idx) => {
        const eventType = (tx.risk_flags[0] || 'velocity_spike');
        events.push({
            event_id: `risk_${customer.customer_id}_${idx + 1}`,
            customer_id: customer.customer_id,
            account_id: tx.account_id,
            event_type: eventType,
            severity: eventType === 'kyc_mismatch' || eventType === 'first_time_large_wire' ? 'high' : customer.risk_score > 70 ? 'medium' : 'low',
            score_delta: eventType === 'kyc_mismatch' ? 18 : eventType === 'first_time_large_wire' ? 25 : 8,
            explanation: riskExplanations[eventType],
            created_at: tx.occurred_at,
        });
    });
    if (customer.kyc_status === 'failed' && rng.chance(65)) {
        events.push({
            event_id: `risk_${customer.customer_id}_kyc`,
            customer_id: customer.customer_id,
            account_id: accounts[0]?.account_id,
            event_type: 'kyc_mismatch',
            severity: 'high',
            score_delta: 22,
            explanation: riskExplanations.kyc_mismatch,
            created_at: customer.created_at,
        });
    }
    if (customer.risk_score > 82 && rng.chance(40)) {
        events.push({
            event_id: `risk_${customer.customer_id}_device`,
            customer_id: customer.customer_id,
            account_id: accounts[0]?.account_id,
            event_type: 'device_change',
            severity: 'medium',
            score_delta: 10,
            explanation: riskExplanations.device_change,
            created_at: nowIso(),
        });
    }
    return events;
}
export function bootstrapState(options) {
    const rng = new RNG(options.seed);
    const customers = [];
    const accounts = [];
    const cards = [];
    const transactions = [];
    const risk_events = [];
    let accountOffset = 0;
    let cardOffset = 1;
    for (let i = 0; i < options.customerCount; i += 1) {
        const customer = createCustomer(rng, i);
        customers.push(customer);
        const customerAccounts = createAccounts(rng, customer, accountOffset);
        accountOffset += customerAccounts.length;
        accounts.push(...customerAccounts);
        customerAccounts.forEach((account) => {
            const accountCards = createCards(rng, account, cardOffset);
            cardOffset += accountCards.length + 1;
            cards.push(...accountCards);
            const accountTransactions = generateTransactionsForAccount(rng, account, customer, options.txDays);
            transactions.push(...accountTransactions);
        });
        const customerTransactions = transactions.filter((tx) => customerAccounts.some((account) => account.account_id === tx.account_id));
        const customerRiskEvents = generateRiskEvents(rng, customer, customerAccounts, customerTransactions);
        risk_events.push(...customerRiskEvents);
    }
    const meta = {
        environment: 'SANDBOX',
        institution_name: options.bankName,
        institution_type: 'sandbox_bank',
        sandbox_id: options.sandboxId,
        seed: options.seed,
        generated_at: nowIso(),
        counts: {
            customers: customers.length,
            accounts: accounts.length,
            cards: cards.length,
            transactions: transactions.length,
            risk_events: risk_events.length,
        },
    };
    const state = { meta, customers, accounts, cards, transactions, risk_events };
    currentState.value = state;
    return state;
}
export function getState() {
    if (!currentState.value) {
        throw new Error('Bank state not initialized. Call bootstrapState first.');
    }
    return currentState.value;
}
export function setState(state) {
    currentState.value = state;
}
export function persistState(filePath, state) {
    const dir = path.dirname(filePath);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(state, null, 2));
}
export function loadState(filePath) {
    if (!fs.existsSync(filePath))
        return null;
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    currentState.value = parsed;
    return parsed;
}
export function resetState() {
    currentState.value = null;
}
export function listCustomers(limit = 50) {
    return getState().customers.slice(0, limit);
}
export function listAccounts(limit = 100) {
    return getState().accounts.slice(0, limit);
}
export function listTransactions(limit = 150) {
    return [...getState().transactions]
        .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
        .slice(0, limit);
}
export function findCustomer(customerId) {
    const state = getState();
    const customer = state.customers.find((c) => c.customer_id === customerId);
    if (!customer)
        return null;
    const accounts = state.accounts.filter((a) => a.customer_id === customerId);
    const cards = state.cards.filter((card) => accounts.some((account) => account.account_id === card.account_id));
    const accountIds = new Set(accounts.map((a) => a.account_id));
    const transactions = state.transactions.filter((tx) => accountIds.has(tx.account_id));
    const risk_events = state.risk_events.filter((event) => event.customer_id === customerId);
    return { customer, accounts, cards, transactions, risk_events };
}
export function findAccount(accountId) {
    const state = getState();
    const account = state.accounts.find((a) => a.account_id === accountId);
    if (!account)
        return null;
    const customer = state.customers.find((c) => c.customer_id === account.customer_id) || null;
    const cards = state.cards.filter((card) => card.account_id === accountId);
    const transactions = state.transactions.filter((tx) => tx.account_id === accountId);
    const risk_events = state.risk_events.filter((event) => event.account_id === accountId || event.customer_id === account.customer_id);
    return { account, customer, cards, transactions, risk_events };
}
function withinDays(isoDate, days) {
    const now = Date.now();
    const then = new Date(isoDate).getTime();
    return now - then <= days * 24 * 60 * 60 * 1000;
}
export function agentSearch(req) {
    const { query = '', filters = {}, limit = 25 } = req;
    const state = getState();
    const normalizedQuery = query.trim().toLowerCase();
    let customers = [...state.customers];
    let accounts = [...state.accounts];
    let transactions = [...state.transactions];
    if (filters.customer_id) {
        customers = customers.filter((c) => c.customer_id === filters.customer_id);
    }
    if (filters.account_id) {
        accounts = accounts.filter((a) => a.account_id === filters.account_id);
        customers = customers.filter((c) => accounts.some((a) => a.customer_id === c.customer_id));
    }
    if (filters.kyc_status?.length) {
        customers = customers.filter((c) => filters.kyc_status?.includes(c.kyc_status));
    }
    if (typeof filters.risk_min === 'number') {
        customers = customers.filter((c) => c.risk_score >= filters.risk_min);
    }
    if (filters.status?.length) {
        accounts = accounts.filter((a) => filters.status?.includes(a.status));
    }
    if (typeof filters.amount_gte === 'number') {
        transactions = transactions.filter((tx) => tx.amount >= filters.amount_gte);
    }
    if (typeof filters.amount_lte === 'number') {
        transactions = transactions.filter((tx) => tx.amount <= filters.amount_lte);
    }
    if (filters.channel?.length) {
        transactions = transactions.filter((tx) => filters.channel?.includes(tx.channel));
    }
    if (typeof filters.days === 'number') {
        transactions = transactions.filter((tx) => withinDays(tx.occurred_at, filters.days));
    }
    if (normalizedQuery) {
        const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
        customers = customers.filter((customer) => {
            const haystack = [
                customer.customer_id,
                customer.email,
                customer.phone,
                customer.business_name,
                customer.first_name,
                customer.last_name,
                customer.segment,
                customer.kyc_status,
            ]
                .filter(Boolean)
                .join(' ');
            return tokens.every((t) => haystack.toLowerCase().includes(t));
        });
        accounts = accounts.filter((account) => {
            const haystack = [account.account_id, account.account_type, account.status, account.product_name].join(' ');
            return tokens.some((t) => haystack.toLowerCase().includes(t));
        });
        transactions = transactions.filter((tx) => {
            const haystack = [tx.transaction_id, tx.description, tx.counterparty_name, tx.merchant_category, tx.channel, ...tx.risk_flags].join(' ');
            return tokens.some((t) => haystack.toLowerCase().includes(t));
        });
        if (containsAny(normalizedQuery, ['high-risk', 'high risk'])) {
            customers = customers.filter((c) => c.risk_score >= 70);
        }
        if (containsAny(normalizedQuery, ['failed kyc'])) {
            customers = customers.filter((c) => c.kyc_status === 'failed');
        }
        if (containsAny(normalizedQuery, ['review kyc', 'kyc review'])) {
            customers = customers.filter((c) => c.kyc_status === 'review');
        }
        if (containsAny(normalizedQuery, ['wire'])) {
            transactions = transactions.filter((tx) => tx.channel === 'wire');
        }
        if (containsAny(normalizedQuery, ['ach'])) {
            transactions = transactions.filter((tx) => tx.channel === 'ach');
        }
    }
    const customerIdsFromAccounts = new Set(accounts.map((a) => a.customer_id));
    const customerIdsFromTransactions = new Set(transactions
        .map((tx) => state.accounts.find((a) => a.account_id === tx.account_id)?.customer_id)
        .filter(Boolean));
    const matchedCustomers = customers.filter((customer) => customerIdsFromAccounts.size === 0 || customerIdsFromAccounts.has(customer.customer_id) || customerIdsFromTransactions.has(customer.customer_id));
    const results = matchedCustomers.slice(0, limit).map((customer) => {
        const customerAccounts = state.accounts.filter((a) => a.customer_id === customer.customer_id);
        const accountIds = new Set(customerAccounts.map((a) => a.account_id));
        const customerTransactions = transactions.filter((tx) => accountIds.has(tx.account_id));
        const customerRisks = state.risk_events.filter((event) => event.customer_id === customer.customer_id);
        const recentOutgoingTotal = customerTransactions
            .filter((tx) => tx.direction === 'debit' && tx.status === 'posted')
            .reduce((sum, tx) => sum + tx.amount, 0);
        return {
            customer_id: customer.customer_id,
            name: displayName(customer),
            email: customer.email,
            risk_score: customer.risk_score,
            kyc_status: customer.kyc_status,
            segment: customer.segment,
            accounts: customerAccounts.length,
            recent_outgoing_total: money(recentOutgoingTotal),
            top_flags: Array.from(new Set(customerRisks.map((r) => r.event_type).slice(0, 3))),
        };
    });
    const summary = `${results.length} matching customers found across ${transactions.length} filtered transactions.`;
    const recommended_actions = [
        'Review risk events and device changes for the top-matched customers.',
        'Apply step-up verification before high-value outbound activity.',
        'Freeze or restrict accounts only in the sandbox workflow when risk is elevated.',
    ];
    return {
        summary,
        filters_applied: filters,
        customers: results,
        matched_transaction_count: transactions.length,
        recommended_actions,
    };
}
export function investigate(req) {
    const state = getState();
    if (req.customer_id) {
        const bundle = findCustomer(req.customer_id);
        if (!bundle)
            return null;
        const debitTotal = bundle.transactions.filter((t) => t.direction === 'debit' && t.status === 'posted').reduce((s, t) => s + t.amount, 0);
        const creditTotal = bundle.transactions.filter((t) => t.direction === 'credit' && t.status === 'posted').reduce((s, t) => s + t.amount, 0);
        return {
            entity: 'customer',
            customer: bundle.customer,
            graph: {
                accounts: bundle.accounts,
                cards: bundle.cards,
                risk_events: bundle.risk_events,
            },
            metrics: {
                posted_debits: money(debitTotal),
                posted_credits: money(creditTotal),
                net_flow: money(creditTotal - debitTotal),
                transaction_count: bundle.transactions.length,
            },
            narrative: `Customer ${displayName(bundle.customer)} has ${bundle.accounts.length} account(s), ${bundle.cards.length} card(s), and ${bundle.risk_events.length} risk event(s) in the sandbox bank.`
        };
    }
    if (req.account_id) {
        const bundle = findAccount(req.account_id);
        if (!bundle)
            return null;
        const flagged = bundle.transactions.filter((t) => t.risk_flags.length > 0).slice(-10);
        return {
            entity: 'account',
            customer: bundle.customer,
            account: bundle.account,
            cards: bundle.cards,
            recent_flagged_transactions: flagged,
            risk_events: bundle.risk_events,
            narrative: `Account ${bundle.account.account_id} is ${bundle.account.status} with ${flagged.length} recently flagged transaction(s).`,
        };
    }
    const topRisk = [...state.customers]
        .sort((a, b) => b.risk_score - a.risk_score)
        .slice(0, 10)
        .map((c) => ({ customer_id: c.customer_id, name: displayName(c), risk_score: c.risk_score, kyc_status: c.kyc_status }));
    return {
        entity: 'portfolio',
        top_risk_customers: topRisk,
        narrative: `Portfolio view for ${state.meta.institution_name}: ${state.meta.counts.customers} customers, ${state.meta.counts.accounts} accounts, and ${state.meta.counts.transactions} transactions in SANDBOX.`
    };
}
