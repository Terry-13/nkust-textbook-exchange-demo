(() => {
  "use strict";

  const CONFIG = window.NKUST_CONFIG || {};
  const STORAGE_KEY = "nkust-textbook-exchange-demo-v2";
  const SESSION_KEY = "nkust-supabase-session-v1";
  const isConfigured = Boolean(CONFIG.supabaseUrl && CONFIG.publishableKey &&
    !CONFIG.supabaseUrl.includes("YOUR_") && !CONFIG.publishableKey.includes("YOUR_"));
  const statusNames = { available: "可交換", reserved: "洽談中", exchanged: "已交換", withdrawn: "已下架" };
  const demoBooks = [
    { id: "demo-1", title: "資料結構與演算法", author: "周志遠", isbn: "978986XXXXXXX", course: "工程資訊｜資料結構", condition: "良好", price: 250, status: "available", seller: "資工系同學", note: "有少量筆記，內頁完整。可約建工校區面交。", color: 0 },
    { id: "demo-2", title: "微積分：觀念與應用", author: "James Stewart", isbn: "978986XXXXXXX", course: "理學｜微積分", condition: "普通", price: 180, status: "available", seller: "電機系同學", note: "封面有使用痕跡，內容沒有缺頁。", color: 1 },
    { id: "demo-3", title: "普通物理學", author: "Halliday、Resnick", isbn: "978986XXXXXXX", course: "理學｜普通物理", condition: "全新", price: 0, status: "available", seller: "機械系同學", note: "幾乎全新，適合本學期課程使用。", color: 2 },
    { id: "demo-4", title: "經濟學原理", author: "N. Gregory Mankiw", isbn: "978986XXXXXXX", course: "商管設計｜經濟學", condition: "良好", price: 300, status: "reserved", seller: "管理學院同學", note: "已有人詢問，正在確認面交時間。", color: 3 },
    { id: "demo-5", title: "程式設計概論：Python", author: "林信良", isbn: "978986XXXXXXX", course: "工程資訊｜程式設計", condition: "良好", price: 220, status: "exchanged", seller: "資管系同學", note: "已完成交換，感謝下一位同學接手。", color: 4 },
    { id: "demo-6", title: "工程數學", author: "高成", isbn: "978986XXXXXXX", course: "工程資訊｜工程數學", condition: "有使用痕跡", price: 100, status: "withdrawn", seller: "土木系同學", note: "刊登者暫時下架。", color: 5 }
  ];
  let books = [];
  let session = readSession();
  let filter = "available";
  let category = "all";
  let searchText = "";
  let freeOnly = false;
  let view = "grid";
  let toastTimer;

  function readSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); }
    catch (_) { return null; }
  }
  function saveSession(value) {
    session = value;
    if (value) localStorage.setItem(SESSION_KEY, JSON.stringify(value));
    else localStorage.removeItem(SESSION_KEY);
  }
  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }
  function toast(message, type = "") {
    const box = document.querySelector("#toast");
    box.textContent = message;
    box.className = `toast visible ${type}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.remove("visible"), 3200);
  }
  function schoolEmail(email) {
    return typeof email === "string" && email.toLowerCase().endsWith("@nkust.edu.tw");
  }
  function authBase() { return CONFIG.supabaseUrl.replace(/\/$/, "") + "/auth/v1"; }
  function restBase() { return CONFIG.supabaseUrl.replace(/\/$/, "") + "/rest/v1"; }
  async function authRequest(path, body) {
    const response = await fetch(authBase() + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: CONFIG.publishableKey },
      body: JSON.stringify(body)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.msg || data.message || data.error_description || "登入服務目前無法使用。");
    return data;
  }
  async function accessToken() {
    if (!session) return null;
    if (session.expires_at && session.expires_at * 1000 > Date.now() + 60000) return session.access_token;
    try {
      const refreshed = await authRequest("/token?grant_type=refresh_token", { refresh_token: session.refresh_token });
      refreshed.expires_at = Math.floor(Date.now() / 1000) + (refreshed.expires_in || 3600);
      saveSession(refreshed);
      return refreshed.access_token;
    } catch (_) { saveSession(null); return null; }
  }
  async function api(path, options = {}) {
    const token = await accessToken();
    if (!token) throw new Error("請先登入高科大學校信箱。");
    const response = await fetch(restBase() + path, {
      ...options,
      headers: {
        apikey: CONFIG.publishableKey,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Prefer: options.prefer || "return=representation",
        ...(options.headers || {})
      }
    });
    if (response.status === 204) return null;
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || data.details || data.hint || "資料讀取失敗，請稍後再試。");
    return data;
  }
  function base64url(bytes) {
    let binary = "";
    bytes.forEach(byte => binary += String.fromCharCode(byte));
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  async function login() {
    if (!isConfigured) {
      toast("正式登入尚未設定。請先建立 Supabase 專案並填入 docs/config.js。", "warning");
      return;
    }
    try {
      const random = crypto.getRandomValues(new Uint8Array(48));
      const verifier = base64url(random);
      const challenge = base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
      sessionStorage.setItem("nkust-oauth-verifier", verifier);
      const redirect = location.origin + location.pathname;
      const url = new URL(authBase() + "/authorize");
      url.searchParams.set("provider", "google");
      url.searchParams.set("redirect_to", redirect);
      url.searchParams.set("code_challenge", challenge);
      url.searchParams.set("code_challenge_method", "s256");
      location.assign(url.toString());
    } catch (error) { toast(error.message || "無法啟動學校帳戶登入。", "warning"); }
  }
  async function finishLogin() {
    const params = new URLSearchParams(location.search);
    const code = params.get("code");
    const error = params.get("error_description") || params.get("error");
    if (error) { history.replaceState({}, "", location.pathname); toast(error, "warning"); return; }
    if (!code) return;
    const verifier = sessionStorage.getItem("nkust-oauth-verifier");
    sessionStorage.removeItem("nkust-oauth-verifier");
    history.replaceState({}, "", location.pathname);
    if (!verifier) { toast("登入驗證已逾時，請重新登入。", "warning"); return; }
    try {
      const fresh = await authRequest("/token?grant_type=pkce", { auth_code: code, code_verifier: verifier });
      fresh.expires_at = Math.floor(Date.now() / 1000) + (fresh.expires_in || 3600);
      saveSession(fresh);
      const email = fresh.user?.email;
      if (!schoolEmail(email) || !fresh.user?.email_confirmed_at) {
        await signOut(false);
        toast("請使用已驗證的 @nkust.edu.tw 學校信箱登入。", "warning");
        return;
      }
      toast("高科大學校信箱登入成功");
    } catch (error) { toast(error.message || "登入沒有完成，請再試一次。", "warning"); }
  }
  async function signOut(show = true) {
    if (isConfigured && session) {
      try {
        const token = session.access_token;
        await fetch(authBase() + "/logout", { method: "POST", headers: { apikey: CONFIG.publishableKey, Authorization: `Bearer ${token}` } });
      } catch (_) { /* Local session is still cleared. */ }
    }
    saveSession(null);
    if (show) toast("已登出");
    await refreshBooks();
    updateAuthUI();
  }
  function updateAuthUI() {
    const signedIn = Boolean(isConfigured && session && schoolEmail(session.user?.email));
    document.querySelector("#loginButton").hidden = signedIn;
    document.querySelector("#logoutButton").hidden = !signedIn;
    document.querySelector("#accountOpen").hidden = !signedIn;
    document.querySelectorAll("#listButton,#heroListButton,#closingListButton").forEach(button => {
      button.textContent = !isConfigured ? "試著刊登 ＋" : signedIn ? "刊登教科書 ＋" : "登入後刊登 ↗";
    });
    const banner = document.querySelector(".demo-banner");
    if (!isConfigured) {
      banner.innerHTML = '<span class="demo-dot"></span>展示預覽・尚未連接共用資料庫，新增與狀態變更只保存在此瀏覽器';
      banner.hidden = false;
    } else if (!signedIn) {
      banner.innerHTML = '<span class="demo-dot"></span>高科大信箱限定・請登入後查看教科書與交換資料';
      banner.hidden = false;
    } else {
      banner.innerHTML = `<span class="demo-dot"></span>已以學校信箱登入：${escapeHtml(session.user.email)}`;
      banner.hidden = false;
    }
  }
  async function refreshBooks() {
    if (!isConfigured) {
      books = loadDemoBooks();
    } else if (!session || !schoolEmail(session.user?.email)) {
      books = [];
    } else {
      try { books = await api("/books?select=*&order=created_at.desc&limit=300"); }
      catch (error) { books = []; toast(error.message, "warning"); }
    }
    renderBooks();
  }
  function loadDemoBooks() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      return Array.isArray(saved) ? saved : structuredClone(demoBooks);
    } catch (_) { return structuredClone(demoBooks); }
  }
  function saveDemoBooks() { localStorage.setItem(STORAGE_KEY, JSON.stringify(books)); }
  function matchingCategory(book) {
    if (category === "all") return true;
    const course = String(book.course || "");
    return course.includes(category) || (category === "商管設計" && /經濟|管理|設計|行銷/.test(course)) ||
      (category === "工程資訊" && /工程|資訊|電機|機械|程式|資料結構/.test(course)) ||
      (category === "語文通識" && /語文|英文|通識|文學|歷史/.test(course)) ||
      (category === "理學" && /物理|數學|化學|生物|微積分/.test(course));
  }
  function visibleBooks() {
    let result = books.filter(book =>
      (filter === "all" || book.status === filter) && matchingCategory(book) &&
      (!freeOnly || Number(book.price) === 0) &&
      (`${book.title} ${book.author} ${book.isbn} ${book.course}`.toLowerCase().includes(searchText.toLowerCase()))
    );
    const sorting = document.querySelector("#sortBooks").value;
    if (sorting === "price-low") result.sort((a,b) => Number(a.price) - Number(b.price));
    if (sorting === "title") result.sort((a,b) => a.title.localeCompare(b.title, "zh-Hant"));
    if (!isConfigured && sorting === "newest") result.sort((a,b) => String(b.id).localeCompare(String(a.id), undefined, { numeric:true }));
    return result;
  }
  function renderBooks() {
    const visible = visibleBooks();
    const grid = document.querySelector("#bookGrid");
    document.querySelector("#resultCount").textContent = `找到 ${visible.length} 本`;
    grid.classList.toggle("list-view", view === "list");
    if (!visible.length) {
      grid.innerHTML = isConfigured && !session
        ? '<div class="empty-state"><span>⌑</span><h3>登入後，探索高科大教科書</h3><p>使用已驗證的 @nkust.edu.tw 學校信箱，查看同學刊登的書籍與交換資訊。</p><button class="button button-dark" data-login>學校帳戶登入 ↗</button></div>'
        : '<div class="empty-state"><span>⌕</span><h3>這個分類目前還沒有教科書</h3><p>試試其他分類或調整搜尋條件。</p></div>';
      return;
    }
    grid.innerHTML = visible.map((book, index) => {
      const color = Number(book.color ?? index) % 6;
      const status = statusNames[book.status] || "可交換";
      const seller = isConfigured ? "高科大同學" : (book.seller || "高科大同學");
      return `<article class="book-card">
        <button class="card-open" data-open-book="${escapeHtml(book.id)}" aria-label="查看${escapeHtml(book.title)}詳情">
          <div class="cover cover-${color}"><span class="cover-label">${escapeHtml(book.course || "NKUST TEXTBOOK")}</span><strong>${escapeHtml(book.title)}</strong><span class="cover-isbn">${escapeHtml(book.isbn || "CAMPUS EDITION")}</span></div>
          <div class="book-info"><div class="book-title-row"><h3>${escapeHtml(book.title)}</h3><span class="badge ${escapeHtml(book.status)}">${status}</span></div>
          <p>${escapeHtml(book.author || "作者未填")} · ${escapeHtml(book.course || "課程未填")}</p><div class="book-meta"><span>${escapeHtml(book.condition || "書況未填")}</span><strong>${Number(book.price) === 0 ? "免費 / 可議" : `NT$ ${Number(book.price)}`}</strong></div><small>刊登者 ${escapeHtml(seller)}</small></div>
        </button>
        ${book.status === "available" ? `<button class="quick-exchange" data-exchange="${escapeHtml(book.id)}">詢問這本教科書 <span>↗</span></button>` : ""}
      </article>`;
    }).join("");
  }
  function openBook(id) {
    const book = books.find(item => String(item.id) === String(id));
    if (!book) return;
    const dialog = document.querySelector("#bookDialog");
    const color = Number(book.color ?? 0) % 6;
    dialog.innerHTML = `<button class="modal-close" data-close aria-label="關閉">×</button><div class="detail-layout">
      <div class="detail-cover cover-${color}"><span class="cover-label">${escapeHtml(book.course || "NKUST TEXTBOOK")}</span><strong>${escapeHtml(book.title)}</strong><span class="cover-isbn">${escapeHtml(book.isbn || "CAMPUS EDITION")}</span></div>
      <div class="detail-copy"><span class="badge ${escapeHtml(book.status)}">${statusNames[book.status] || "可交換"}</span><p class="eyebrow">TEXTBOOK DETAILS</p><h2>${escapeHtml(book.title)}</h2><p class="detail-author">${escapeHtml(book.author || "作者未填")} · ${escapeHtml(book.course || "課程未填")}</p>
      <div class="price">${Number(book.price) ? `NT$ ${Number(book.price)}` : "免費／可議"}</div>
      <dl class="facts"><div><dt>ISBN</dt><dd>${escapeHtml(book.isbn || "未提供")}</dd></div><div><dt>書況</dt><dd>${escapeHtml(book.condition || "未填")}</dd></div><div><dt>校區</dt><dd>${escapeHtml(book.campus || "與刊登者確認")}</dd></div></dl>
      <p class="description">${escapeHtml(book.note || "刊登者尚未補充說明。")}</p>
      ${book.status === "available" ? `<form id="exchangeForm"><label class="eyebrow" for="exchangeMessage">SEND AN EXCHANGE REQUEST</label><textarea id="exchangeMessage" name="message" maxlength="500" placeholder="簡單介紹你想怎麼交換或約在哪個校區" required></textarea><button class="button button-dark" type="submit">送出交換詢問 ↗</button></form>` : `<p class="notice">目前狀態：${statusNames[book.status] || "已更新"}</p>`}
      </div></div>`;
    dialog.showModal();
    dialog.querySelector("#exchangeForm")?.addEventListener("submit", event => { event.preventDefault(); createRequest(book); });
  }
  function openListing() {
    if (isConfigured && (!session || !schoolEmail(session.user?.email))) { login(); return; }
    const dialog = document.querySelector("#listingDialog");
    dialog.innerHTML = `<button class="modal-close" data-close aria-label="關閉">×</button><p class="eyebrow">LIST A TEXTBOOK</p><h2>讓好書找到下一位讀者</h2><p class="modal-lead">${isConfigured ? "刊登資訊會提供給已登入的高科大信箱使用者查看。" : "展示預覽模式：刊登只會存在這個瀏覽器。"}</p>
      <form id="listingForm"><label class="wide">教科書名稱 *<input name="title" maxlength="120" placeholder="例如：資料結構與演算法" required></label>
      <label>作者<input name="author" maxlength="120" placeholder="作者姓名"></label><label>ISBN<input name="isbn" maxlength="20" placeholder="ISBN 編號"></label>
      <label>課程／領域<input name="course" maxlength="100" placeholder="例如：工程資訊｜資料結構"></label><label>書況<select name="condition"><option>良好</option><option>全新</option><option>普通</option><option>有使用痕跡</option></select></label>
      <label>價格（填 0 為免費／可議）<input name="price" type="number" min="0" max="100000" value="0" required></label><label>方便面交校區<input name="campus" maxlength="30" placeholder="例如：建工校區"></label>
      <label class="wide">補充說明<textarea name="note" maxlength="1000" placeholder="說明書況、筆記、可面交時間等"></textarea></label><button class="button button-dark" type="submit">刊登教科書 ↗</button></form>`;
    dialog.showModal();
  }
  async function submitListing(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.target).entries());
    const price = Number(values.price);
    if (!values.title.trim() || !Number.isInteger(price) || price < 0 || price > 100000) return toast("請確認教科書名稱與價格。", "warning");
    const book = { title: values.title.trim(), author: values.author.trim(), isbn: values.isbn.trim(), course: values.course.trim(), condition: values.condition, price, campus: values.campus.trim(), note: values.note.trim(), status: "available" };
    if (isConfigured) {
      book.seller_id = session.user.id;
      try { await api("/books", { method: "POST", body: JSON.stringify(book) }); }
      catch (error) { toast(error.message, "warning"); return; }
    } else {
      book.id = `demo-${Date.now()}`; book.seller = "展示範例"; book.color = books.length % 6;
      books.unshift(book); saveDemoBooks();
    }
    document.querySelector("#listingDialog").close();
    await refreshBooks();
    toast("教科書已刊登");
  }
  async function createRequest(book) {
    if (isConfigured && (!session || !schoolEmail(session.user?.email))) { login(); return; }
    const message = document.querySelector("#exchangeMessage")?.value.trim() || "";
    if (isConfigured) {
      try { await api("/exchange_requests", { method: "POST", body: JSON.stringify({ book_id: book.id, requester_id: session.user.id, message }) }); }
      catch (error) { toast(error.message, "warning"); return; }
    } else {
      book.status = "reserved"; saveDemoBooks();
    }
    document.querySelector("#bookDialog").close();
    await refreshBooks();
    toast(isConfigured ? "交換詢問已送出，可在「我的交換」查看。" : "展示預覽：已模擬送出交換詢問。");
  }
  async function openAccount() {
    if (!session) return login();
    const dialog = document.querySelector("#accountDialog");
    if (!isConfigured) {
      dialog.innerHTML = '<button class="modal-close" data-close aria-label="關閉">×</button><p class="eyebrow">MY EXCHANGES</p><h2>展示帳戶</h2><p>設定正式登入後，可以管理刊登與交換詢問。</p>';
      dialog.showModal(); return;
    }
    dialog.innerHTML = '<button class="modal-close" data-close aria-label="關閉">×</button><p class="eyebrow">MY CAMPUS EXCHANGE</p><h2>我的教科書</h2><p class="modal-lead">載入刊登與交換詢問中…</p>';
    dialog.showModal();
    try {
      const own = await api(`/books?select=*&seller_id=eq.${encodeURIComponent(session.user.id)}&order=created_at.desc`);
      const received = await api(`/exchange_requests?select=id,book_id,requester_id,message,status,created_at,books(title,seller_id)&books.seller_id=eq.${encodeURIComponent(session.user.id)}&order=created_at.desc`);
      const sent = await api(`/exchange_requests?select=id,book_id,requester_id,message,status,created_at,books(title,seller_id)&requester_id=eq.${encodeURIComponent(session.user.id)}&order=created_at.desc`);
      const rows = own.map(book => `<div class="manage-row"><div><strong>${escapeHtml(book.title)}</strong><small>你的刊登 · ${statusNames[book.status] || book.status}</small></div><select data-book-status="${escapeHtml(book.id)}"><option value="available" ${book.status === "available" ? "selected" : ""}>可交換</option><option value="reserved" ${book.status === "reserved" ? "selected" : ""}>洽談中</option><option value="exchanged" ${book.status === "exchanged" ? "selected" : ""}>已交換</option><option value="withdrawn" ${book.status === "withdrawn" ? "selected" : ""}>已下架</option></select></div>`).join("");
      const requests = [...received.map(item => ({...item, direction:"收到詢問"})), ...sent.map(item => ({...item, direction:"已送出詢問"}))].map(item => {
        const actions = item.status === "pending" ? (item.direction === "收到詢問"
          ? `<select data-request-status="${escapeHtml(item.id)}"><option value="pending" selected>待回覆</option><option value="accepted">接受交換</option><option value="declined">婉拒</option></select>`
          : `<select data-request-status="${escapeHtml(item.id)}"><option value="pending" selected>等待回覆</option><option value="cancelled">取消詢問</option></select>`)
          : `<span class="request-status">${escapeHtml(item.status)}</span>`;
        return `<div class="request-card"><div class="request-card-head"><div><strong>${escapeHtml(item.books?.title || "教科書")}</strong><span>${escapeHtml(item.direction)} · ${escapeHtml(item.status)}</span></div>${actions}</div><p>${escapeHtml(item.message || "沒有附加訊息")}</p></div>`;
      }).join("");
      dialog.innerHTML = `<button class="modal-close" data-close aria-label="關閉">×</button><p class="eyebrow">MY CAMPUS EXCHANGE</p><h2>我的教科書</h2><p class="modal-lead">${escapeHtml(session.user.email)}</p><h3 class="dialog-subhead">我的刊登</h3><div class="manage-list">${rows || '<p class="modal-lead">你目前尚未刊登教科書。</p>'}</div><h3 class="dialog-subhead">交換詢問</h3><div class="request-list">${requests || '<p class="modal-lead">目前沒有交換詢問。</p>'}</div>`;
      dialog.querySelectorAll("[data-book-status]").forEach(select => select.addEventListener("change", async () => {
        try { await api(`/books?id=eq.${encodeURIComponent(select.dataset.bookStatus)}`, { method: "PATCH", body: JSON.stringify({ status: select.value }) }); await refreshBooks(); toast("教科書狀態已更新。"); }
        catch (error) { toast(error.message, "warning"); }
      }));
      dialog.querySelectorAll("[data-request-status]").forEach(select => select.addEventListener("change", async () => {
        try {
          await api(`/exchange_requests?id=eq.${encodeURIComponent(select.dataset.requestStatus)}`, { method: "PATCH", body: JSON.stringify({ status: select.value }) });
          toast("交換詢問狀態已更新。");
          await openAccount();
        } catch (error) { toast(error.message, "warning"); }
      }));
    } catch (error) { dialog.innerHTML = `<button class="modal-close" data-close aria-label="關閉">×</button><p class="eyebrow">MY CAMPUS EXCHANGE</p><h2>讀取失敗</h2><p class="modal-lead">${escapeHtml(error.message)}</p>`; }
  }
  function bindEvents() {
    document.querySelector("#loginButton").addEventListener("click", login);
    document.querySelector("#logoutButton").addEventListener("click", () => signOut());
    document.querySelector("#accountOpen").addEventListener("click", openAccount);
    ["#listButton","#heroListButton","#closingListButton"].forEach(selector => document.querySelector(selector).addEventListener("click", openListing));
    document.querySelector("#searchForm").addEventListener("submit", event => { event.preventDefault(); searchText = document.querySelector("#searchInput").value.trim(); renderBooks(); document.querySelector("#books").scrollIntoView({behavior:"smooth"}); });
    document.querySelector(".filter-row").addEventListener("click", event => {
      const button = event.target.closest("[data-filter]"); if (!button) return;
      filter = button.dataset.filter; document.querySelectorAll("[data-filter]").forEach(item => item.classList.toggle("active", item === button)); renderBooks();
    });
    document.querySelector(".sidebar").addEventListener("click", event => {
      const button = event.target.closest("[data-category]"); if (!button) return;
      category = button.dataset.category; document.querySelectorAll("[data-category]").forEach(item => item.classList.toggle("active", item === button)); renderBooks();
    });
    document.querySelector("#freeOnly").addEventListener("change", event => { freeOnly = event.target.checked; renderBooks(); });
    document.querySelector("#sortBooks").addEventListener("change", renderBooks);
    document.querySelector(".view-toggle").addEventListener("click", event => {
      const button = event.target.closest("[data-view]"); if (!button) return;
      view = button.dataset.view; document.querySelectorAll("[data-view]").forEach(item => item.classList.toggle("active", item === button)); renderBooks();
    });
    document.body.addEventListener("click", event => {
      const open = event.target.closest("[data-open-book]");
      const exchange = event.target.closest("[data-exchange]");
      if (open) openBook(open.dataset.openBook);
      if (exchange) openBook(exchange.dataset.exchange);
      if (event.target.closest("[data-login]")) login();
      const close = event.target.closest("[data-close]"); if (close) close.closest("dialog").close();
    });
    document.body.addEventListener("submit", event => {
      if (event.target.id === "listingForm") submitListing(event);
    });
    document.querySelectorAll("dialog").forEach(dialog => dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); }));
  }
  async function start() {
    bindEvents();
    await finishLogin();
    if (session && isConfigured && !schoolEmail(session.user?.email)) saveSession(null);
    updateAuthUI();
    await refreshBooks();
  }
  start();
})();

