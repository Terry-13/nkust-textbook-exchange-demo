const STORAGE_KEY = "nkust-textbook-exchange-showcase-v1";
const initialBooks = [
  { id: 1, title: "資料結構與演算法", author: "周志遠", isbn: "978986XXXXXXX", course: "資料結構", condition: "良好", price: 250, status: "available", seller: "資工系同學", note: "有少量筆記，內頁完整。可約建工校區面交。", color: 0 },
  { id: 2, title: "微積分：觀念與應用", author: "James Stewart", isbn: "978986XXXXXXX", course: "微積分", condition: "普通", price: 180, status: "available", seller: "電機系同學", note: "封面有使用痕跡，內容沒有缺頁。", color: 1 },
  { id: 3, title: "普通物理學", author: "Halliday、Resnick", isbn: "978986XXXXXXX", course: "普通物理", condition: "全新", price: 420, status: "available", seller: "機械系同學", note: "幾乎全新，適合本學期課程使用。", color: 2 },
  { id: 4, title: "經濟學原理", author: "N. Gregory Mankiw", isbn: "978986XXXXXXX", course: "經濟學", condition: "良好", price: 300, status: "reserved", seller: "管理學院同學", note: "已有人詢問，正在確認面交時間。", color: 3 },
  { id: 5, title: "程式設計概論：Python", author: "林信良", isbn: "978986XXXXXXX", course: "程式設計", condition: "良好", price: 220, status: "exchanged", seller: "資管系同學", note: "已完成交換，感謝下一位同學接手。", color: 4 },
  { id: 6, title: "工程數學", author: "高成", isbn: "978986XXXXXXX", course: "工程數學", condition: "有使用痕跡", price: 100, status: "withdrawn", seller: "土木系同學", note: "刊登者暫時下架。", color: 5 }
];
const statusNames = { available: "可交換", reserved: "洽談中", exchanged: "已交換", withdrawn: "已下架" };
let books = loadBooks();
let filter = "available";
let searchText = "";
let toastTimer;

function loadBooks() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved);
  } catch (_) { /* Use the examples if browser storage is unavailable. */ }
  return structuredClone(initialBooks);
}
function saveBooks() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(books)); }
  catch (_) { showToast("瀏覽器未保存變更，重新整理後會恢復範例資料。", "warning"); }
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}
function renderBooks() {
  const visible = books.filter(book => {
    const statusMatch = filter === "all" || book.status === filter;
    const haystack = `${book.title} ${book.author} ${book.isbn} ${book.course}`.toLowerCase();
    return statusMatch && haystack.includes(searchText.toLowerCase());
  });
  document.querySelector("#resultCount").textContent = `${visible.length} 本教科書`;
  document.querySelector("#listHeading").textContent = searchText ? "搜尋結果" : filter === "available" ? "高科大最近上架" : `${statusNames[filter] || "全部"}教科書`;
  document.querySelector("#bookGrid").innerHTML = visible.length ? visible.map(book => `
    <article class="book-card" data-book="${book.id}">
      <button class="card-open" data-open-book="${book.id}" aria-label="查看${escapeHtml(book.title)}詳情">
        <div class="cover cover-${Number(book.color) % 6}"><span class="cover-label">${escapeHtml(book.course || "NKUST EDITION")}</span><strong>${escapeHtml(book.title)}</strong><span class="cover-isbn">${escapeHtml(book.isbn || "TEXTBOOK")}</span></div>
        <div class="book-info"><div class="book-title-row"><h3>${escapeHtml(book.title)}</h3><span class="badge ${book.status}">${statusNames[book.status]}</span></div>
        <p>${escapeHtml(book.author || "作者未填")} · ${escapeHtml(book.course || "課程未填")}</p><div class="book-meta"><span>${escapeHtml(book.condition)}</span><strong>${Number(book.price) === 0 ? "可議價" : `NT$ ${Number(book.price)}`}</strong></div><small>刊登者 ${escapeHtml(book.seller || "高科大同學")}</small></div>
      </button>
      ${book.status === "available" ? `<button class="quick-exchange" data-exchange="${book.id}">我要交換 <span>↗</span></button>` : ""}
    </article>`).join("") : `<div class="empty-state"><span>📚</span><h3>目前沒有符合的教科書</h3><p>換個關鍵字或瀏覽其他狀態看看。</p><button class="button button-outline" data-reset>顯示全部教科書</button></div>`;
}
function showToast(message, type = "success") {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.className = `toast visible ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2800);
}
function openBook(id) {
  const book = books.find(item => item.id === Number(id));
  if (!book) return;
  const dialog = document.querySelector("#bookDialog");
  dialog.innerHTML = `<button class="modal-close" data-close aria-label="關閉">×</button><div class="detail-layout">
    <div class="detail-cover cover-${Number(book.color) % 6}"><span class="cover-label">${escapeHtml(book.course || "NKUST EDITION")}</span><strong>${escapeHtml(book.title)}</strong><span class="cover-isbn">${escapeHtml(book.isbn || "TEXTBOOK")}</span></div>
    <div class="detail-copy"><span class="badge ${book.status}">${statusNames[book.status]}</span><p class="eyebrow">TEXTBOOK DETAILS</p><h2>${escapeHtml(book.title)}</h2><p class="detail-author">${escapeHtml(book.author || "作者未填")} · ${escapeHtml(book.course || "課程未填")}</p>
    <div class="price">${Number(book.price) === 0 ? "可議價／免費" : `NT$ ${Number(book.price)}`}</div>
    <dl class="facts"><div><dt>ISBN</dt><dd>${escapeHtml(book.isbn || "未提供")}</dd></div><div><dt>書況</dt><dd>${escapeHtml(book.condition)}</dd></div><div><dt>刊登者</dt><dd>${escapeHtml(book.seller || "高科大同學")}</dd></div></dl>
    <p class="description">${escapeHtml(book.note || "刊登者尚未補充說明。")}</p>
    ${book.status === "available" ? `<button class="button button-primary" data-exchange="${book.id}">提出交換詢問</button>` : `<p class="notice">目前狀態：${statusNames[book.status]}</p>`}
    <p class="demo-note">展示互動：不會真的傳送訊息或聯絡刊登者。</p></div></div>`;
  dialog.showModal();
}
function openManager() {
  const dialog = document.querySelector("#manageDialog");
  if (dialog.open) dialog.close();
  const options = Object.entries(statusNames).map(([value, label]) => `<option value="${value}">${label}</option>`).join("");
  dialog.innerHTML = `<button class="modal-close" data-close aria-label="關閉">×</button><p class="eyebrow">SHOWCASE CONTROLS</p><h2>展示管理</h2><p class="modal-lead">調整狀態只會影響這個瀏覽器的展示資料。</p>
    <div class="manage-list">${books.map(book => `<div class="manage-row"><div><strong>${escapeHtml(book.title)}</strong><small>${escapeHtml(book.seller || "高科大同學")}</small></div><label class="sr-only" for="status-${book.id}">設定${escapeHtml(book.title)}狀態</label><select id="status-${book.id}" data-status="${book.id}">${options.replace(`value="${book.status}"`, `value="${book.status}" selected`)}</select></div>`).join("")}</div>
    <form id="addBookForm" class="add-book-form"><h3>新增範例教科書</h3><div class="form-grid"><label>書名<input name="title" required maxlength="80" placeholder="例如：線性代數"></label><label>課程<input name="course" maxlength="50" placeholder="例如：工程數學"></label><label>書況<select name="condition"><option>良好</option><option>全新</option><option>普通</option><option>有使用痕跡</option></select></label><label>價格<input name="price" type="number" min="0" max="100000" value="0"></label></div><button class="button button-primary" type="submit">加入展示</button></form>
    <div class="manager-actions"><button class="text-button" data-reset-demo>還原預設範例</button><button class="button button-outline" data-close>完成</button></div>`;
  dialog.showModal();
}
function requestExchange(id) {
  const book = books.find(item => item.id === Number(id));
  if (!book || book.status !== "available") return;
  book.status = "reserved";
  saveBooks();
  renderBooks();
  const detailDialog = document.querySelector("#bookDialog");
  if (detailDialog.open) detailDialog.close();
  showToast(`已模擬送出「${book.title}」的交換詢問`);
}

document.querySelector("#searchForm").addEventListener("submit", event => {
  event.preventDefault();
  searchText = document.querySelector("#searchInput").value.trim();
  renderBooks();
  document.querySelector("#books").scrollIntoView({ behavior: "smooth" });
});
document.querySelector(".filter-row").addEventListener("click", event => {
  const button = event.target.closest("[data-filter]");
  if (!button) return;
  filter = button.dataset.filter;
  document.querySelectorAll("[data-filter]").forEach(item => item.classList.toggle("active", item === button));
  renderBooks();
});
document.body.addEventListener("click", event => {
  const open = event.target.closest("[data-open-book]");
  const exchange = event.target.closest("[data-exchange]");
  const close = event.target.closest("[data-close]");
  const reset = event.target.closest("[data-reset]");
  const resetDemo = event.target.closest("[data-reset-demo]");
  if (open) openBook(open.dataset.openBook);
  if (exchange) requestExchange(exchange.dataset.exchange);
  if (close) close.closest("dialog").close();
  if (reset) { filter = "all"; searchText = ""; document.querySelector("#searchInput").value = ""; document.querySelectorAll("[data-filter]").forEach(item => item.classList.toggle("active", item.dataset.filter === "all")); renderBooks(); }
  if (event.target.closest("#manageOpen") || event.target.closest("#manageOpenBottom")) openManager();
  if (event.target.closest("#exchangeNav")) document.querySelector("#exchange").scrollIntoView({ behavior: "smooth" });
  if (resetDemo) { books = structuredClone(initialBooks); saveBooks(); renderBooks(); openManager(); showToast("範例資料已還原"); }
});
document.body.addEventListener("change", event => {
  const select = event.target.closest("[data-status]");
  if (!select) return;
  const book = books.find(item => item.id === Number(select.dataset.status));
  if (book) { book.status = select.value; saveBooks(); renderBooks(); showToast(`${book.title}已改為「${statusNames[book.status]}」`); }
});
document.body.addEventListener("submit", event => {
  if (event.target.id !== "addBookForm") return;
  event.preventDefault();
  const data = new FormData(event.target);
  const title = String(data.get("title") || "").trim();
  if (!title) return;
  books.unshift({ id: Date.now(), title, author: "高科大同學", isbn: "", course: String(data.get("course") || ""), condition: String(data.get("condition") || "良好"), price: Math.max(0, Number(data.get("price")) || 0), status: "available", seller: "展示範例", note: "這是展示管理新增的教科書。", color: books.length % 6 });
  saveBooks(); renderBooks(); openManager(); showToast("範例教科書已加入展示");
});
document.querySelectorAll("dialog").forEach(dialog => dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); }));
renderBooks();

