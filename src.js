
import { createClient } from '@supabase/supabase-js';
import './style.css';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
const configured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
const supabase = configured ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const $ = s => document.querySelector(s);

let session = null;
let profile = null;
let products = [];
let sales = [];
let expenses = [];
let logs = [];
let activeTab = 'overview';

const money = n => new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 2
}).format(Number(n || 0));

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));

function shell(content) {
  $('#app').innerHTML = `
    <header>
      <div class="brandmark">VG</div>
      <div>
        <h1>VUSLAT <span>GSM</span></h1>
        <small>STOK & SATIŞ YÖNETİMİ</small>
      </div>
      ${session ? '<button id="logout" class="ghost">Çıkış</button>' : ''}
    </header>
    ${content}
  `;

  $('#logout')?.addEventListener('click', async () => {
    await supabase.auth.signOut();
    session = null;
    profile = null;
    loginScreen();
  });
}

function loginScreen() {
  const params = new URLSearchParams(window.location.search);

  // Şifre yenileme ekranı
  if (params.get('reset') === '1') {
    shell(`
      <main class="login card">
        <p class="eyebrow">VUSLAT GSM</p>
        <h2>Yeni Şifre Belirle</h2>
        <form id="newPasswordForm">
          <label>Yeni şifre
            <input name="password" type="password" minlength="8" required placeholder="En az 8 karakter">
          </label>
          <label>Yeni şifre tekrar
            <input name="password2" type="password" minlength="8" required placeholder="Şifreni tekrar yaz">
          </label>
          <button class="primary">Şifreyi Kaydet</button>
          <p id="resetError" class="error"></p>
        </form>
      </main>
    `);

    $('#newPasswordForm').addEventListener('submit', async e => {
      e.preventDefault();

      const fd = new FormData(e.currentTarget);
      const password = String(fd.get('password'));
      const password2 = String(fd.get('password2'));

      if (password !== password2) {
        $('#resetError').textContent = 'Şifreler aynı değil.';
        return;
      }

      const { error } = await supabase.auth.updateUser({ password });

      if (error) {
        $('#resetError').textContent = error.message;
        return;
      }

      alert('Şifren başarıyla değiştirildi.');
      window.history.replaceState({}, '', '/');
      await supabase.auth.signOut();
      session = null;
      loginScreen();
    });

    return;
  }

  shell(`
    <main class="login card">
      <p class="eyebrow">HOŞ GELDİN</p>
      <h2>Hesabına giriş yap</h2>

      <form id="loginForm">
        <label>Kullanıcı adı
          <input name="username" autocomplete="username" required placeholder="Kullanıcı adın">
        </label>

        <label>Şifre
          <input name="password" type="password" autocomplete="current-password" required placeholder="Şifren">
        </label>

        <button class="primary">Giriş Yap</button>
        <button type="button" id="forgotPassword" class="ghost">Şifremi Unuttum</button>
        <p id="loginError" class="error"></p>
      </form>

      <p class="muted tiny">Yönetici kullanıcı adı: <b>mc23</b></p>
    </main>
    <footer>VUSLAT GSM · BLACK & GOLD</footer>
  `);

  $('#loginForm').addEventListener('submit', async e => {
    e.preventDefault();

    const fd = new FormData(e.currentTarget);
    const username = String(fd.get('username')).trim().toLowerCase();
    const password = String(fd.get('password'));

    if (!configured) {
      $('#loginError').textContent = 'Sistem henüz veritabanına bağlanmadı.';
      return;
    }

    const { data, error } = await supabase.rpc(
      'username_to_login_email',
      { p_username: username }
    );

    if (error || !data) {
      $('#loginError').textContent = 'Kullanıcı adı veya şifre hatalı.';
      return;
    }

    const res = await supabase.auth.signInWithPassword({
      email: data,
      password
    });

    if (res.error) {
      $('#loginError').textContent = 'Kullanıcı adı veya şifre hatalı.';
      return;
    }

    session = res.data.session;
    await loadApp();
  });

  // Şifremi unuttum
  $('#forgotPassword').addEventListener('click', async () => {
    if (!configured) {
      alert('Sistem henüz veritabanına bağlanmadı.');
      return;
    }

    const username = prompt('Kullanıcı adını yaz:');

    if (!username) return;

    const { data: email, error } = await supabase.rpc(
      'username_to_login_email',
      { p_username: username.trim().toLowerCase() }
    );

    if (error || !email) {
      alert('Kullanıcı adı bulunamadı.');
      return;
    }

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + '/?reset=1'
    });

    if (resetError) {
      alert('Şifre yenileme bağlantısı gönderilemedi: ' + resetError.message);
      return;
    }

    alert('Şifre yenileme bağlantısı e-posta adresine gönderildi.');
  });
}

async function loadApp() {
  const { data: u } = await supabase.auth.getUser();

  session = (await supabase.auth.getSession()).data.session;

  const { data: p } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', u.user.id)
    .single();

  profile = p;

  await refreshData();
  dashboard();
}

async function refreshData() {
  const [p, s, e, l] = await Promise.all([
    supabase.from('products').select('*').order('created_at', { ascending: false }),
    supabase.from('sales').select('*, products(name)').order('created_at', { ascending: false }),
    supabase.from('expenses').select('*').order('created_at', { ascending: false }),
    supabase.from('activity_log').select('*').order('created_at', { ascending: false }).limit(100)
  ]);

  products = p.data || [];
  sales = s.data || [];
  expenses = e.data || [];
  logs = l.data || [];
}

function nav() {
  return `<nav>
    ${[
      ['overview', 'Genel Bakış'],
      ['products', 'Ürünler'],
      ['sales', 'Satış'],
      ['expenses', 'Giderler'],
      ['history', 'İşlem Geçmişi'],
      ['staff', 'Çalışanlar']
    ].map(([id, label]) => `
      <button data-tab="${id}" class="${activeTab === id ? 'selected' : ''}">
        ${label}
      </button>
    `).join('')}
  </nav>`;
}

function dashboard() {
  const revenue = sales.reduce((a, x) => a + Number(x.total), 0);
  const gross = sales.reduce((a, x) => a + Number(x.profit), 0);
  const cost = expenses.reduce((a, x) => a + Number(x.amount), 0);

  const body = activeTab === 'overview'
    ? `
      <section class="stats">
        <article><small>Toplam Satış</small><b>${money(revenue)}</b></article>
        <article><small>Satış Kârı</small><b>${money(gross)}</b></article>
        <article><small>Giderler</small><b>${money(cost)}</b></article>
        <article><small>Net Sonuç</small><b>${money(gross - cost)}</b></article>
      </section>

      <section class="card">
        <h2>Stok Durumu</h2>
        <p class="big">${products.reduce((a, p) => a + Number(p.stock), 0)} <small>adet ürün</small></p>
        <p class="muted">Stok alış değeri: ${money(products.reduce((a, p) => a + Number(p.buy_price) * Number(p.stock), 0))}</p>
      </section>

      <section class="card">
        <h2>Son İşlemler</h2>
        ${logs.slice(0, 8).map(logRow).join('') || '<p class="muted">Henüz işlem yok.</p>'}
      </section>
    `
    : activeTab === 'products' ? productsPage()
    : activeTab === 'sales' ? salesPage()
    : activeTab === 'expenses' ? expensesPage()
    : activeTab === 'history'
      ? `<section class="card"><h2>İşlem Geçmişi</h2>${logs.map(logRow).join('') || '<p class="muted">Henüz işlem yok.</p>'}</section>`
      : staffPage();

  shell(`<main>${nav()}${body}</main><footer>VUSLAT GSM · ${esc(profile?.username || '')}</footer>`);

  document.querySelectorAll('[data-tab]').forEach(b => {
    b.onclick = () => {
      activeTab = b.dataset.tab;
      dashboard();
    };
  });

  wireForms();
}

function logRow(x) {
  return `
    <div class="log">
      <div>
        <b>${esc(x.action)}</b>
        <small>${esc(x.details || '')}</small>
        <small>${new Date(x.created_at).toLocaleString('tr-TR')} · ${esc(x.actor_name || 'Kullanıcı')}</small>
      </div>
    </div>
  `;
}

function productsPage() {
  return `
    <section class="card">
      <h2>Yeni Ürün Ekle</h2>
      <form id="productForm" class="formgrid">
        <label>Ürün adı<input name="name" required placeholder="iPhone 15 128 GB"></label>
        <label>Kategori<input name="category" placeholder="Telefon / Aksesuar"></label>
        <label>Alış fiyatı (₺)<input name="buy" type="number" min="0" step=".01" required></label>
        <label>Satış fiyatı (₺)<input name="price" type="number" min="0" step=".01" required></label>
        <label>Stok adedi<input name="stock" type="number" min="0" step="1" required value="1"></label>
        <label>Ürün fotoğrafı<input name="photo" type="file" accept="image/*" capture="environment"></label>
        <button class="primary">Ürünü Kaydet</button>
      </form>
    </section>

    <section class="card">
      <h2>Ürünler (${products.length})</h2>
      ${products.map(p => `
        <div class="product">
          ${p.photo_url ? `<img src="${esc(p.photo_url)}">` : '<div class="placeholder">VG</div>'}
          <div class="grow">
            <b>${esc(p.name)}</b>
            <small>${esc(p.category || 'Ürün')}</small>
            <small>Alış ${money(p.buy_price)} · Satış ${money(p.sell_price)}</small>
          </div>
          <strong>${p.stock} adet</strong>
        </div>
      `).join('') || '<p class="muted">Henüz ürün eklenmedi.</p>'}
    </section>
  `;
}

function salesPage() {
  return `
    <section class="card">
      <h2>Satış Yap</h2>
      <form id="saleForm">
        <label>Ürün
          <select name="product" required>
            <option value="">Ürün seç</option>
            ${products.filter(p => p.stock > 0).map(p => `
              <option value="${p.id}">${esc(p.name)} · ${p.stock} adet · ${money(p.sell_price)}</option>
            `).join('')}
          </select>
        </label>
        <label>Adet<input name="qty" type="number" min="1" step="1" value="1" required></label>
        <label>İndirim (₺)<input name="discount" type="number" min="0" step=".01" value="0"></label>
        <button class="primary">Satışı Tamamla</button>
      </form>
    </section>

    <section class="card">
      <h2>Son Satışlar</h2>
      ${sales.slice(0, 30).map(s => `
        <div class="log">
          <div>
            <b>${esc(s.products?.name || 'Ürün')}</b>
            <small>${s.quantity} adet · ${money(s.total)} · Kâr ${money(s.profit)}</small>
            <small>${new Date(s.created_at).toLocaleString('tr-TR')}</small>
          </div>
        </div>
      `).join('') || '<p class="muted">Satış bulunmuyor.</p>'}
    </section>
  `;
}

function expensesPage() {
  return `
    <section class="card">
      <h2>Gider Ekle</h2>
      <form id="expenseForm">
        <label>Gider açıklaması<input name="title" required placeholder="Kira, elektrik, kargo..."></label>
        <label>Tutar (₺)<input name="amount" type="number" min=".01" step=".01" required></label>
        <button class="primary">Gideri Kaydet</button>
      </form>
    </section>

    <section class="card">
      <h2>Giderler</h2>
      ${expenses.map(x => `
        <div class="log">
          <div>
            <b>${esc(x.title)}</b>
            <small>${money(x.amount)} · ${new Date(x.created_at).toLocaleDateString('tr-TR')}</small>
          </div>
        </div>
      `).join('') || '<p class="muted">Gider yok.</p>'}
    </section>
  `;
}

function staffPage() {
  return `
    <section class="card">
      <h2>Çalışan Hesabı Oluştur</h2>
      <form id="staffForm">
        <label>Kullanıcı adı<input name="username" required minlength="3"></label>
        <label>Geçici şifre<input name="password" type="password" required minlength="8"></label>
        <button class="primary">Çalışan Oluştur</button>
        <p class="muted tiny">Bu işlem yalnızca yönetici hesabıyla yapılabilir. Çalışanlar da tam yetkilidir.</p>
      </form>
    </section>

    <section class="card">
      <h2>Çalışanlar</h2>
      <p class="muted">Çalışan listesi güvenli yönetici işlemiyle sunucu tarafından oluşturulur. Yeni hesaplar burada açılır.</p>
    </section>
  `;
}

async function log(action, details) {
  await supabase.from('activity_log').insert({
    action,
    details,
    actor_name: profile?.username || 'Kullanıcı'
  });
}

function wireForms() {
  $('#productForm')?.addEventListener('submit', async e => {
    e.preventDefault();

    const f = new FormData(e.currentTarget);
    const file = f.get('photo');
    let photo_url = null;

    if (file?.size) {
      const path = `${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const up = await supabase.storage.from('product-photos').upload(path, file);

      if (up.error) {
        alert(up.error.message);
        return;
      }

      photo_url = supabase.storage.from('product-photos').getPublicUrl(path).data.publicUrl;
    }

    const row = {
      name: f.get('name'),
      category: f.get('category'),
      buy_price: Number(f.get('buy')),
      sell_price: Number(f.get('price')),
      stock: Number(f.get('stock')),
      photo_url
    };

    const { error } = await supabase.from('products').insert(row);

    if (error) {
      alert(error.message);
      return;
    }

    await log('Ürün eklendi', row.name);
    await loadApp();
  });

  $('#saleForm')?.addEventListener('submit', async e => {
    e.preventDefault();

    const f = new FormData(e.currentTarget);
    const p = products.find(x => x.id === f.get('product'));
    const qty = Number(f.get('qty'));
    const discount = Number(f.get('discount') || 0);

    if (!p || qty < 1 || qty > p.stock) {
      alert('Stok miktarı yetersiz.');
      return;
    }

    const total = p.sell_price * qty - discount;

    if (total < 0) {
      alert('İndirim satış tutarından fazla olamaz.');
      return;
    }

    const { error } = await supabase.rpc('record_sale', {
      p_product_id: p.id,
      p_quantity: qty,
      p_discount: discount
    });

    if (error) {
      alert(error.message);
      return;
    }

    await log('Satış', `${p.name} · ${qty} adet · ${money(total)}`);
    await loadApp();
  });

  $('#expenseForm')?.addEventListener('submit', async e => {
    e.preventDefault();

    const f = new FormData(e.currentTarget);
    const row = {
      title: f.get('title'),
      amount: Number(f.get('amount'))
    };

    const { error } = await supabase.from('expenses').insert(row);

    if (error) {
      alert(error.message);
      return;
    }

    await log('Gider eklendi', `${row.title} · ${money(row.amount)}`);
    await loadApp();
  });

  $('#staffForm')?.addEventListener('submit', async e => {
    e.preventDefault();

    const f = new FormData(e.currentTarget);

    const { error } = await supabase.rpc('create_staff_user', {
      p_username: String(f.get('username')).toLowerCase(),
      p_password: String(f.get('password'))
    });

    if (error) {
      alert(error.message);
      return;
    }

    alert('Çalışan hesabı oluşturuldu.');
    e.currentTarget.reset();
  });
}

async function start() {
  if (!configured) {
    loginScreen();
    return;
  }

  const { data } = await supabase.auth.getSession();

  if (data.session) {
    session = data.session;
    await loadApp();
  } else {
    loginScreen();
  }
}

start();
