import { listDemoUsers } from './auth.js';
import { getState } from './data.js';
function escapeHtml(input) {
    return input
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
export function renderHomePage(baseUrl) {
    const state = getState();
    const creds = listDemoUsers(6);
    const sampleUsers = creds
        .map((user) => `<tr><td>${escapeHtml(user.display_name)}</td><td><code>${escapeHtml(user.username)}</code></td><td><code>${escapeHtml(user.password)}</code></td><td>${user.account_ids.length}</td></tr>`)
        .join('');
    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>PassID Bank SANDBOX</title>
  <style>
    body { font-family: Inter, Arial, sans-serif; background:#0b1020; color:#f7f8fb; margin:0; }
    .wrap { max-width: 1080px; margin: 0 auto; padding: 32px 20px 60px; }
    .card { background:#141b34; border:1px solid #2a355d; border-radius:16px; padding:20px; margin-top:18px; box-shadow:0 10px 30px rgba(0,0,0,.18); }
    h1,h2,h3 { margin:0 0 12px; }
    p { color:#c6cee8; line-height:1.5; }
    a.button { display:inline-block; background:#7c9cff; color:#07112d; padding:12px 16px; border-radius:12px; text-decoration:none; font-weight:700; margin-right:10px; }
    .grid { display:grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap:16px; }
    .metric { background:#10172e; border:1px solid #253055; border-radius:14px; padding:16px; }
    .metric small { color:#95a3d5; display:block; margin-bottom:8px; }
    .metric strong { font-size:28px; }
    code { background:#0d1329; padding:2px 6px; border-radius:8px; }
    table { width:100%; border-collapse: collapse; }
    th, td { text-align:left; padding:10px; border-bottom:1px solid #253055; }
    th { color:#9eb0ec; }
    .links a { color:#9eb0ec; text-decoration:none; }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>${escapeHtml(state.meta.institution_name)}</h1>
    <p>Sandbox bank backend for PassID with Plaid-like login, account selection, token exchange, balances, identity, and transactions.</p>
    <div>
      <a class="button" href="${baseUrl}/link/demo">Open Link Demo</a>
      <a class="button" href="${baseUrl}/meta">Open API Meta</a>
    </div>

    <div class="card">
      <h2>Portfolio Snapshot</h2>
      <div class="grid">
        <div class="metric"><small>Customers</small><strong>${state.meta.counts.customers}</strong></div>
        <div class="metric"><small>Accounts</small><strong>${state.meta.counts.accounts}</strong></div>
        <div class="metric"><small>Cards</small><strong>${state.meta.counts.cards}</strong></div>
        <div class="metric"><small>Transactions</small><strong>${state.meta.counts.transactions}</strong></div>
      </div>
    </div>

    <div class="card">
      <h2>Try the Plaid-like flow</h2>
      <p>Use one of these sandbox users in the demo Link page or hit the JSON endpoints directly.</p>
      <table>
        <thead><tr><th>Name</th><th>Username</th><th>Password</th><th>Accounts</th></tr></thead>
        <tbody>${sampleUsers}</tbody>
      </table>
    </div>

    <div class="card links">
      <h2>Useful endpoints</h2>
      <p><a href="${baseUrl}/sandbox/demo-users">/sandbox/demo-users</a> · <a href="${baseUrl}/health">/health</a> · <a href="${baseUrl}/customers">/customers</a> · <a href="${baseUrl}/accounts">/accounts</a> · <a href="${baseUrl}/transactions">/transactions</a></p>
      <p><a href="${baseUrl}/link/demo">/link/demo</a> · <a href="${baseUrl}/meta">/meta</a></p>
    </div>
  </div>
</body>
</html>`;
}
export function renderLinkDemo(baseUrl) {
    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>PassID Bank Link Demo</title>
  <style>
    body { font-family: Inter, Arial, sans-serif; margin:0; background:#f3f5fb; color:#101828; }
    .shell { max-width: 880px; margin: 0 auto; padding: 28px 18px 60px; }
    .card { background:#fff; border:1px solid #dbe2f0; border-radius:18px; padding:22px; margin-top:18px; box-shadow:0 14px 36px rgba(16,24,40,.08); }
    .brand { font-size: 30px; font-weight: 800; }
    .muted { color:#667085; }
    .row { display:grid; grid-template-columns: 1fr 1fr; gap:14px; }
    input, button, select { font:inherit; }
    input { width:100%; padding:12px 14px; border-radius:12px; border:1px solid #cfd7ea; box-sizing:border-box; }
    button { background:#111827; color:#fff; border:0; padding:12px 16px; border-radius:12px; cursor:pointer; font-weight:700; }
    button.secondary { background:#eef2ff; color:#2d3a70; }
    .accounts { display:grid; gap:10px; }
    .account { border:1px solid #d9e2f5; border-radius:14px; padding:12px; }
    code, pre { background:#0f172a; color:#e2e8f0; border-radius:14px; padding:12px; overflow:auto; }
    label { display:block; font-size:14px; font-weight:700; margin-bottom:6px; }
  </style>
</head>
<body>
  <div class="shell">
    <div class="card">
      <div class="brand">PassID Bank SANDBOX</div>
      <p class="muted">Plaid-like sandbox Link flow. Log in with a demo user, choose accounts, exchange the public token, then query balances and transactions.</p>
      <p><a href="${baseUrl}/sandbox/demo-users">View demo users</a></p>
    </div>

    <div class="card">
      <h2>1. Create a link token</h2>
      <button id="createLink">Create Link Token</button>
      <pre id="linkOutput">Click “Create Link Token”.</pre>
    </div>

    <div class="card">
      <h2>2. Log in</h2>
      <div class="row">
        <div>
          <label>Username</label>
          <input id="username" placeholder="jordan.ellis.0001" />
        </div>
        <div>
          <label>Password</label>
          <input id="password" placeholder="passid-0001" />
        </div>
      </div>
      <div style="margin-top:14px; display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
        <button id="loginBtn">Log in</button>
        <button class="secondary" id="loadDemoBtn">Load first demo user</button>
      </div>
      <pre id="loginOutput">Waiting for login.</pre>
    </div>

    <div class="card">
      <h2>3. Select accounts</h2>
      <div class="accounts" id="accounts"></div>
      <div style="margin-top:14px;"><button id="connectBtn">Connect Selected Accounts</button></div>
      <pre id="connectOutput">Waiting for account selection.</pre>
    </div>

    <div class="card">
      <h2>4. Exchange token + call Plaid-style endpoints</h2>
      <button id="exchangeBtn">Exchange Public Token</button>
      <pre id="exchangeOutput">Waiting for token exchange.</pre>
      <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:10px;">
        <button class="secondary" id="accountsBtn">Fetch /plaid/accounts</button>
        <button class="secondary" id="balanceBtn">Fetch /plaid/balance</button>
        <button class="secondary" id="identityBtn">Fetch /plaid/identity</button>
        <button class="secondary" id="txBtn">Fetch /plaid/transactions</button>
      </div>
      <pre id="apiOutput">Waiting for API calls.</pre>
    </div>
  </div>

  <script>
    const state = {
      linkToken: '',
      sessionToken: '',
      publicToken: '',
      accessToken: '',
      loadedAccounts: []
    };

    const out = (id, value) => document.getElementById(id).textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);

    async function post(path, body) {
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body || {})
      });
      return res.json();
    }

    async function loadDemoUser() {
      const res = await fetch('${baseUrl}/sandbox/demo-users?limit=1');
      const data = await res.json();
      const user = data.demo_users?.[0];
      if (!user) return;
      document.getElementById('username').value = user.username;
      document.getElementById('password').value = user.password;
    }

    function renderAccounts(accounts) {
      state.loadedAccounts = accounts || [];
      const wrap = document.getElementById('accounts');
      wrap.innerHTML = '';
      if (!accounts?.length) {
        wrap.innerHTML = '<div class="muted">No accounts loaded yet.</div>';
        return;
      }
      for (const account of accounts) {
        const node = document.createElement('label');
        node.className = 'account';
        node.innerHTML = '<input type="checkbox" name="acct" value="' + account.account_id + '" checked /> <strong>' + account.product_name + '</strong><br><span class="muted">' + account.account_id + ' · balance $' + account.balance_available + '</span>';
        wrap.appendChild(node);
      }
    }

    document.getElementById('createLink').onclick = async () => {
      const data = await post('${baseUrl}/link/create', {});
      state.linkToken = data.link_token;
      out('linkOutput', data);
    };

    document.getElementById('loadDemoBtn').onclick = loadDemoUser;

    document.getElementById('loginBtn').onclick = async () => {
      const username = document.getElementById('username').value;
      const password = document.getElementById('password').value;
      const data = await post('${baseUrl}/auth/login', {
        username,
        password,
        link_token: state.linkToken || undefined
      });
      state.sessionToken = data.session_token || '';
      renderAccounts(data.accounts || []);
      out('loginOutput', data);
    };

    document.getElementById('connectBtn').onclick = async () => {
      const account_ids = Array.from(document.querySelectorAll('input[name="acct"]:checked')).map((node) => node.value);
      const data = await post('${baseUrl}/link/select-accounts', {
        session_token: state.sessionToken,
        account_ids
      });
      state.publicToken = data.public_token || '';
      out('connectOutput', data);
    };

    document.getElementById('exchangeBtn').onclick = async () => {
      const data = await post('${baseUrl}/link/exchange', { public_token: state.publicToken });
      state.accessToken = data.access_token || '';
      out('exchangeOutput', data);
    };

    async function fetchProtected(path) {
      const res = await fetch(path + '?access_token=' + encodeURIComponent(state.accessToken));
      const data = await res.json();
      out('apiOutput', data);
    }

    document.getElementById('accountsBtn').onclick = () => fetchProtected('${baseUrl}/plaid/accounts');
    document.getElementById('balanceBtn').onclick = () => fetchProtected('${baseUrl}/plaid/balance');
    document.getElementById('identityBtn').onclick = () => fetchProtected('${baseUrl}/plaid/identity');
    document.getElementById('txBtn').onclick = () => fetchProtected('${baseUrl}/plaid/transactions');
  </script>
</body>
</html>`;
}
