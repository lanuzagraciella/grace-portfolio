// Admin dashboard: summary metrics, order status management, and inventory controls.
// Every call goes to /api/admin/*, which the server only answers for admin accounts.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  var money0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  var dateFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  var dayFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });
  var timeFmt = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" });
  var STATUS_LABELS = { processing: "Processing", shipped: "Shipped", delivered: "Delivered" };
  var STATUSES = ["processing", "shipped", "delivered"];
  var LOW = 3;

  var state = { orders: [], products: [], filter: "all", promos: [], promosLoaded: false };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function say(msg) { var l = $("admin-live"); l.textContent = ""; setTimeout(function () { l.textContent = msg; }, 30); }
  function showError(msg) { var e = $("admin-error"); e.textContent = msg; e.hidden = !msg; }
  // guard() throws these to stop a chain after redirecting; anything else is a real bug.
  function handle(err) {
    if (err && (err.message === "signed out" || err.message === "forbidden")) return;
    console.error(err);
    showError("Something went wrong. Refresh the page to try again.");
  }

  // Any 401/403 means the session ended or the role was removed: leave the page.
  function guard(r) {
    if (r.status === 401) { location.replace("login.html?next=admin.html"); throw new Error("signed out"); }
    if (r.status === 403) { showError("Your account no longer has admin access."); document.querySelectorAll("main button, main input, main select").forEach(function (c) { c.disabled = true; }); throw new Error("forbidden"); }
    return r;
  }

  // ---- Load ---------------------------------------------------------------------
  function loadAll() {
    $("main").setAttribute("aria-busy", "true");
    return Promise.all([
      Auth.api("GET", "/api/admin/summary").then(guard),
      Auth.api("GET", "/api/admin/orders").then(guard),
      Auth.api("GET", "/api/admin/products").then(guard)
    ]).then(function (rs) {
      var bad = rs.filter(function (r) { return !r.ok; })[0];
      if (bad) return showError(bad.data.error || "Couldn't load the dashboard.");
      showError("");
      renderSummary(rs[0].data);
      state.orders = rs[1].data.orders;
      renderOrders();
      mergeProducts(rs[2].data.products, true);
      if (state.promosLoaded) loadPromos();
      stamp();
    }).catch(handle).then(function () { $("main").removeAttribute("aria-busy"); });
  }
  function loadSummary() {
    return Auth.api("GET", "/api/admin/summary").then(guard).then(function (r) { if (r.ok) { renderSummary(r.data); stamp(); } }).catch(handle);
  }
  function stamp() { $("updated").textContent = "Updated " + timeFmt.format(new Date()); }

  // ---- Summary ------------------------------------------------------------------------
  function renderSummary(s) {
    $("m-revenue").textContent = money0.format(s.revenue);
    $("m-revenue-sub").textContent = s.order_count
      ? "Average order " + money.format(s.average_order) + (s.discount_total ? " · promo codes −" + money.format(s.discount_total) : " · products " + money0.format(s.product_revenue))
      : "No sales yet";
    $("m-orders").textContent = String(s.order_count);
    $("m-orders-sub").textContent = STATUSES.map(function (k) { return s.orders_by_status[k] + " " + STATUS_LABELS[k].toLowerCase(); }).join(" · ");
    $("m-low").textContent = String(s.low_stock.length);
    $("m-low").closest(".metric").classList.toggle("is-alert", s.low_stock.length > 0);
    $("m-low-sub").textContent = s.low_stock.length
      ? s.out_of_stock_count + " out of stock · " + (s.low_stock.length - s.out_of_stock_count) + " at " + s.low_stock_threshold + " or fewer"
      : "Everything is well stocked";

    var alerts = $("alerts");
    alerts.hidden = !s.low_stock.length;
    var list = $("alerts-list");
    list.replaceChildren.apply(list, s.low_stock.map(function (p) {
      var li = el("li", "alert");
      li.append(
        el("span", "alert__title", p.title),
        el("span", "status " + (p.stock_count === 0 ? "status--out" : "status--low"), p.stock_count === 0 ? "Out of stock" : p.stock_count + " left")
      );
      var b = el("button", "link-button", "Restock");
      b.type = "button";
      b.addEventListener("click", function () {
        selectTab("inventory");
        var input = document.querySelector('#inventory-body tr[data-id="' + p.product_id + '"] input[name="stock_count"]');
        if (input) { input.scrollIntoView({ block: "center" }); input.focus(); input.select(); }
      });
      li.appendChild(b);
      return li;
    }));
    state.summary = s;
  }

  function renderUnits() {
    var units = state.products.reduce(function (n, p) { return n + p.stock_count; }, 0);
    $("m-units").textContent = units.toLocaleString("en-US");
    $("m-units-sub").textContent = state.products.length + " products";
  }

  // ---- Orders ---------------------------------------------------------------------------
  function renderFilters() {
    var counts = { all: state.orders.length };
    STATUSES.forEach(function (k) { counts[k] = 0; });
    state.orders.forEach(function (o) { counts[o.status] = (counts[o.status] || 0) + 1; });
    var wrap = $("order-filters");
    wrap.replaceChildren.apply(wrap, ["all"].concat(STATUSES).map(function (k) {
      var b = el("button", "pill");
      b.type = "button";
      b.setAttribute("aria-pressed", String(state.filter === k));
      b.append(document.createTextNode(k === "all" ? "All" : STATUS_LABELS[k]), el("span", "pill__count", String(counts[k])));
      b.addEventListener("click", function () { state.filter = k; renderOrders(); });
      return b;
    }));
  }

  function renderOrders() {
    renderFilters();
    var rows = state.orders.filter(function (o) { return state.filter === "all" || o.status === state.filter; });
    var body = $("orders-body");
    body.replaceChildren.apply(body, rows.map(orderRow));
    $("orders-empty").hidden = rows.length > 0;
    $("orders-empty").textContent = state.orders.length && state.filter !== "all" ? "No " + STATUS_LABELS[state.filter].toLowerCase() + " orders." : "No orders yet.";
    $("orders-table").hidden = !rows.length;
  }

  function orderRow(o) {
    var tr = el("tr");
    tr.dataset.id = o.id;

    var c1 = el("td");
    c1.append(el("span", "cell__main", o.order_number), el("span", "cell__sub muted", dateFmt.format(new Date(o.created_at))));
    var c2 = el("td");
    c2.append(el("span", "cell__main", o.customer.name), el("span", "cell__sub muted", o.customer.email));
    var count = o.items.reduce(function (n, i) { return n + i.qty; }, 0);
    var c3 = el("td", "num", String(count));
    c3.title = o.items.map(function (i) { return i.qty + " × " + i.title; }).join("\n");
    var c4 = el("td", "num");
    c4.appendChild(el("span", "cell__main", money.format(o.total)));
    if (o.discount) c4.appendChild(el("span", "cell__sub muted", o.discount.code + " −" + money.format(o.discount.amount)));
    if (o.payment) c4.appendChild(el("span", "cell__sub muted", "Paid · " + (o.payment.provider === "stripe" ? "Stripe" : "Demo")));
    var c5 = el("td", "mono", o.tracking_number);

    var c6 = el("td");
    var label = el("label", "visually-hidden", "Status for order " + o.order_number);
    var select = el("select", "status-select status-select--" + o.status);
    select.id = "status-" + o.id;
    label.htmlFor = select.id;
    STATUSES.forEach(function (k) {
      var opt = el("option", null, STATUS_LABELS[k]);
      opt.value = k;
      opt.selected = o.status === k;
      select.appendChild(opt);
    });
    var note = el("span", "cell__note muted");
    note.setAttribute("aria-hidden", "true");
    select.addEventListener("change", function () { changeStatus(o, select, note); });
    c6.append(label, select, note);

    tr.append(c1, c2, c3, c4, c5, c6);
    return tr;
  }

  function changeStatus(o, select, note) {
    var next = select.value, prev = o.status;
    select.disabled = true;
    note.textContent = "Saving…";
    Auth.api("PATCH", "/api/admin/orders/" + o.id, { status: next }).then(guard).then(function (r) {
      select.disabled = false;
      if (!r.ok) {
        select.value = prev;
        note.textContent = "";
        showError(r.data.error || "Couldn't update that order.");
        return;
      }
      o.status = next;
      select.className = "status-select status-select--" + next;
      note.textContent = "Saved";
      say("Order " + o.order_number + " is now " + STATUS_LABELS[next] + ".");
      setTimeout(function () { note.textContent = ""; }, 2000);
      renderFilters();
      loadSummary();
    }).catch(handle);
  }

  // ---- Inventory --------------------------------------------------------------------------
  // Rows are built once per product and updated in place, so live stock changes from new
  // orders don't wipe out an edit someone is halfway through.
  var rowById = {};

  function mergeProducts(list, replaceAll) {
    if (replaceAll) state.products = list.slice();
    else list.forEach(function (fresh) {
      var i = state.products.findIndex(function (p) { return p.product_id === fresh.product_id; });
      if (i > -1) state.products[i] = Object.assign({}, state.products[i], fresh);
    });
    var body = $("inventory-body");
    state.products.forEach(function (p) {
      var row = rowById[p.product_id];
      if (!row) { row = rowById[p.product_id] = productRow(p); body.appendChild(row.tr); }
      row.setBaseline(p);
    });
    renderUnits();
  }

  function productRow(p) {
    var tr = el("tr");
    tr.dataset.id = p.product_id;

    var c1 = el("td");
    var prod = el("div", "inv__product");
    var thumb = el("div", "inv__thumb");
    var img = el("img"); img.src = p.image; img.alt = ""; img.width = 800; img.height = 1000; img.loading = "lazy";
    thumb.appendChild(img);
    var t = el("div");
    t.append(el("span", "cell__main", p.title), el("span", "cell__sub muted", p.product_id + " · " + p.category));
    prod.append(thumb, t);
    c1.appendChild(prod);

    var priceIn = field("price", "Price for " + p.title, { type: "text", inputMode: "decimal", prefix: "$" });
    var stockIn = field("stock_count", "Stock for " + p.title, { type: "number", inputMode: "numeric", min: "0", step: "1" });
    var c2 = el("td"); c2.appendChild(priceIn.wrap);
    var c3 = el("td"); c3.appendChild(stockIn.wrap);

    var c4 = el("td");
    var badge = el("span", "status");
    c4.appendChild(badge);

    var c5 = el("td", "inv__actions");
    var save = el("button", "btn inv__save", "Save");
    save.type = "button";
    var reset = el("button", "link-button", "Reset");
    reset.type = "button";
    var note = el("span", "cell__note muted");
    c5.append(save, reset, note);

    tr.append(c1, c2, c3, c4, c5);

    var baseline = null;
    function dirty() {
      return priceIn.input.value.trim() !== baseline.price.toFixed(2) || stockIn.input.value.trim() !== String(baseline.stock_count);
    }
    function paintBadge(stock) {
      var out = stock === 0, low = stock > 0 && stock <= LOW;
      badge.className = "status " + (out ? "status--out" : low ? "status--low" : "status--ok");
      badge.textContent = out ? "Out of stock" : low ? "Only " + stock + " left" : "In stock";
    }
    function sync() {
      var d = dirty();
      save.disabled = !d;
      reset.hidden = !d;
      tr.classList.toggle("is-dirty", d);
      var n = Number(stockIn.input.value);
      paintBadge(Number.isInteger(n) && n >= 0 && stockIn.input.value !== "" ? n : baseline.stock_count);
    }
    function setBaseline(p2) {
      var wasDirty = baseline && dirty();
      baseline = { price: p2.price, stock_count: p2.stock_count };
      // Keep someone's unsaved edit; otherwise show the latest values.
      if (!wasDirty) { priceIn.input.value = p2.price.toFixed(2); stockIn.input.value = String(p2.stock_count); }
      else note.textContent = "Now " + p2.stock_count + " in stock on the server";
      sync();
    }

    [priceIn.input, stockIn.input].forEach(function (inp) {
      inp.addEventListener("input", function () { setFieldError(inp, ""); note.textContent = ""; sync(); });
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter" && !save.disabled) { e.preventDefault(); save.click(); } });
    });
    reset.addEventListener("click", function () {
      priceIn.input.value = baseline.price.toFixed(2);
      stockIn.input.value = String(baseline.stock_count);
      setFieldError(priceIn.input, ""); setFieldError(stockIn.input, "");
      note.textContent = "";
      sync();
      priceIn.input.focus();
    });

    save.addEventListener("click", function () {
      var body = {}, ok = true;
      var priceRaw = priceIn.input.value.trim().replace(/^\$/, "");
      if (priceRaw !== baseline.price.toFixed(2)) {
        if (!/^\d+(\.\d{1,2})?$/.test(priceRaw)) { setFieldError(priceIn.input, "Enter a price like 48 or 48.50."); ok = false; }
        else body.price = Number(priceRaw);
      }
      var stockRaw = stockIn.input.value.trim();
      if (stockRaw !== String(baseline.stock_count)) {
        if (!/^\d+$/.test(stockRaw)) { setFieldError(stockIn.input, "Enter a whole number, 0 or more."); ok = false; }
        else body.stock_count = Number(stockRaw);
      }
      if (!ok) { tr.querySelector("[aria-invalid]").focus(); return; }

      save.disabled = true;
      note.textContent = "Saving…";
      Auth.api("PATCH", "/api/admin/products/" + encodeURIComponent(p.product_id), body).then(guard).then(function (r) {
        if (!r.ok) {
          note.textContent = "";
          var f = r.data.fields || {};
          if (f.price) setFieldError(priceIn.input, f.price);
          if (f.stock_count) setFieldError(stockIn.input, f.stock_count);
          if (!f.price && !f.stock_count) showError(r.data.error || "Couldn't save that product.");
          sync();
          return;
        }
        baseline = null; // accept the server's values as the new baseline
        mergeProducts([r.data.product]);
        note.textContent = "Saved · live on the storefront";
        say(p.title + " saved. " + (r.data.product.stock_count === 0 ? "It now shows as out of stock." : ""));
        setTimeout(function () { if (note.textContent.indexOf("Saved") === 0) note.textContent = ""; }, 3000);
        loadSummary();
      }).catch(handle);
    });

    return { tr: tr, setBaseline: setBaseline };
  }

  function field(name, label, opts) {
    var wrap = el("div", "inv__field");
    var input = el("input", "inv__input");
    input.name = name;
    input.type = opts.type;
    input.inputMode = opts.inputMode;
    if (opts.min) input.min = opts.min;
    if (opts.step) input.step = opts.step;
    input.setAttribute("aria-label", label);
    input.autocomplete = "off";
    if (opts.prefix) { wrap.classList.add("has-prefix"); wrap.appendChild(el("span", "inv__prefix", opts.prefix)); }
    wrap.appendChild(input);
    return { wrap: wrap, input: input };
  }
  var errSeq = 0;
  function setFieldError(input, msg) {
    var wrap = input.closest(".inv__field");
    var err = wrap.querySelector(".field__error");
    if (!err) { err = el("p", "field__error"); err.id = "inv-err-" + (++errSeq); wrap.appendChild(err); }
    err.textContent = msg;
    err.hidden = !msg;
    if (msg) { input.setAttribute("aria-invalid", "true"); input.setAttribute("aria-describedby", err.id); }
    else { input.removeAttribute("aria-invalid"); input.removeAttribute("aria-describedby"); }
  }

  // ---- Tabs --------------------------------------------------------------------------------------
  // Orders, Inventory and Promotions. Arrow keys move between tabs; the hash keeps the choice.
  var TABS = ["orders", "inventory", "promotions"];
  function selectTab(name, focusTab) {
    if (TABS.indexOf(name) === -1) name = "orders";
    TABS.forEach(function (t) {
      var tab = $("tab-" + t), on = t === name;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      $("panel-" + t).hidden = !on;
    });
    if (focusTab) $("tab-" + name).focus();
    if (location.hash !== "#" + name) history.replaceState(null, "", name === "orders" ? location.pathname : "#" + name);
    if (name === "promotions" && !state.promosLoaded) loadPromos();
  }
  TABS.forEach(function (t, i) {
    var tab = $("tab-" + t);
    tab.addEventListener("click", function () { selectTab(t); });
    tab.addEventListener("keydown", function (e) {
      var to = null;
      if (e.key === "ArrowRight") to = TABS[(i + 1) % TABS.length];
      if (e.key === "ArrowLeft") to = TABS[(i + TABS.length - 1) % TABS.length];
      if (e.key === "Home") to = TABS[0];
      if (e.key === "End") to = TABS[TABS.length - 1];
      if (to) { e.preventDefault(); selectTab(to, true); }
    });
  });
  window.addEventListener("hashchange", function () { selectTab(location.hash.slice(1)); });

  // ---- Promotions ----------------------------------------------------------------------------
  var promoForm = $("promo-create");
  function loadPromos() {
    return Auth.api("GET", "/api/admin/discounts").then(guard).then(function (r) {
      if (!r.ok) return showError(r.data.error || "Couldn't load promo codes.");
      state.promosLoaded = true;
      state.promos = r.data.discounts;
      renderPromos();
    }).catch(handle);
  }

  function renderPromos() {
    var body = $("promos-body");
    body.replaceChildren.apply(body, state.promos.map(promoRow));
    $("promos-empty").hidden = state.promos.length > 0;
    $("promos-table").hidden = !state.promos.length;
  }

  function promoRow(d) {
    var tr = el("tr", "promo-row" + (d.state === "active" ? "" : " is-inactive"));
    tr.dataset.id = d.id;
    var c1 = el("td");
    c1.append(el("span", "cell__main promo-code", d.code), el("span", "cell__sub muted", "Created " + dateFmt.format(new Date(d.created_at))));
    var c2 = el("td");
    c2.appendChild(el("span", "cell__main", d.kind === "percent" ? d.percent_off + "% off" : (Number.isInteger(d.amount_off) ? money0 : money).format(d.amount_off) + " off"));
    c2.appendChild(el("span", "cell__sub muted", d.min_subtotal ? "Orders of " + money0.format(d.min_subtotal) + " or more" : "Any order"));
    var cLimits = el("td");
    var ended = d.expires_at && new Date(d.expires_at) <= new Date();
    cLimits.appendChild(el("span", "cell__main", d.expires_at ? (ended ? "Ended " : "Ends ") + dayFmt.format(new Date(d.expires_at)) : "No end date"));
    var caps = [];
    if (d.max_uses) caps.push(d.max_uses.toLocaleString("en-US") + " uses in total");
    if (d.max_uses_per_customer) caps.push(d.max_uses_per_customer === 1 ? "Once per customer" : d.max_uses_per_customer + " per customer");
    cLimits.appendChild(el("span", "cell__sub muted", caps.length ? caps.join(" · ") : "No usage limit"));
    var c3 = el("td", "num", d.max_uses ? d.uses + " of " + d.max_uses.toLocaleString("en-US") : String(d.uses));
    var c4 = el("td", "num", money.format(d.total_discount));
    var c5 = el("td");
    var STATE = { active: ["Active", "status--ok"], inactive: ["Inactive", "status--off"], expired: ["Expired", "status--off"], used_up: ["Used up", "status--off"] };
    var st = STATE[d.state] || STATE.inactive;
    c5.appendChild(el("span", "status " + st[1], st[0]));
    var c6 = el("td", "inv__actions");
    var btn = el("button", d.active ? "btn btn--ghost inv__save" : "btn inv__save", d.active ? "Deactivate" : "Activate");
    btn.type = "button";
    btn.setAttribute("aria-label", (d.active ? "Deactivate " : "Activate ") + d.code);
    var note = el("span", "cell__note muted");
    btn.addEventListener("click", function () {
      btn.disabled = true;
      note.textContent = "Saving…";
      Auth.api("PATCH", "/api/admin/discounts/" + d.id, { active: !d.active }).then(guard).then(function (r) {
        if (!r.ok) { btn.disabled = false; note.textContent = ""; showError(r.data.error || "Couldn't update that code."); return; }
        var i = state.promos.findIndex(function (x) { return x.id === d.id; });
        state.promos[i] = r.data.discount;
        renderPromos();
        say(d.code + (r.data.discount.active ? " is active." : " is turned off. Shoppers who try it will see that it's no longer active."));
        var again = document.querySelector('#promos-body tr[data-id="' + d.id + '"] button');
        if (again) again.focus();
      }).catch(handle);
    });
    c6.append(btn, note);
    tr.append(c1, c2, cLimits, c3, c4, c5, c6);
    return tr;
  }

  // Create form
  function kind() { return promoForm.querySelector('input[name="kind"]:checked').value; }
  function syncKind() {
    var pct = kind() === "percent";
    $("pc-value-label").textContent = pct ? "Percentage off" : "Amount off";
    $("pc-value-prefix").hidden = pct;
    $("pc-value-suffix").hidden = !pct;
    var wrap = $("pc-value-wrap");
    wrap.classList.toggle("has-pre", !pct);
    wrap.classList.toggle("has-post", pct);
    $("pc-value").inputMode = pct ? "numeric" : "decimal";
  }
  promoForm.querySelectorAll('input[name="kind"]').forEach(function (r) {
    r.addEventListener("change", function () { syncKind(); promoError("value", ""); });
  });
  syncKind();

  var promoErrSeq = 0;
  function promoError(name, msg) {
    var input = promoForm.elements[name];
    var field = (input.length ? input[0] : input).closest(".field");
    var err = field.querySelector(".field__error");
    if (!err) { err = el("p", "field__error"); err.id = "pc-err-" + (++promoErrSeq); field.appendChild(err); }
    err.textContent = msg;
    err.hidden = !msg;
    field.classList.toggle("has-error", !!msg);
    if (input.length) return; // radio group
    var hint = field.querySelector(".field__hint");
    var ids = [hint && hint.id, msg ? err.id : null].filter(Boolean).join(" ");
    if (msg) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
    if (ids) input.setAttribute("aria-describedby", ids); else input.removeAttribute("aria-describedby");
  }
  var PROMO_FIELDS = ["code", "value", "min_subtotal", "expires_at", "max_uses", "max_uses_per_customer"];
  PROMO_FIELDS.forEach(function (n) {
    promoForm.elements[n].addEventListener("input", function () { promoError(n, ""); $("pc-note").textContent = ""; });
  });
  // The earliest end date is today.
  (function () { var t = new Date(); $("pc-expires").min = t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0"); })();

  promoForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var f = promoForm.elements;
    var code = f.code.value.trim().toUpperCase();
    var value = f.value.value.trim().replace(/^\$|%$/g, "");
    var min = f.min_subtotal.value.trim().replace(/^\$/, "");
    var errs = {};
    if (!code) errs.code = "Enter a code.";
    else if (!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(code)) errs.code = "Use 3–32 letters, numbers, hyphens or underscores, starting with a letter or number.";
    if (kind() === "percent") { if (!/^\d+$/.test(value) || +value < 1 || +value > 100) errs.value = "Enter a whole percentage from 1 to 100."; }
    else if (!/^\d+(\.\d{1,2})?$/.test(value) || +value <= 0) errs.value = "Enter an amount like 20 or 12.50.";
    if (min && !/^\d+(\.\d{1,2})?$/.test(min)) errs.min_subtotal = "Enter an amount like 100, or leave it empty.";
    // "Ends on" is a calendar day: the code works until 23:59:59 that day in the admin's time zone.
    var expires = null, day = f.expires_at.value;
    if (day) {
      var parts = day.split("-").map(Number);
      var end = new Date(parts[0], parts[1] - 1, parts[2], 23, 59, 59, 999);
      if (isNaN(end) || end <= new Date()) errs.expires_at = "Choose today or a later date.";
      else expires = end.toISOString();
    }
    var maxUses = f.max_uses.value.trim(), perCustomer = f.max_uses_per_customer.value.trim();
    if (maxUses && (!/^\d+$/.test(maxUses) || +maxUses < 1)) errs.max_uses = "Enter a whole number like 100, or leave it empty.";
    if (perCustomer && (!/^\d+$/.test(perCustomer) || +perCustomer < 1)) errs.max_uses_per_customer = "Enter a whole number like 1, or leave it empty.";
    else if (perCustomer && maxUses && +perCustomer > +maxUses) errs.max_uses_per_customer = "Can't be more than the total uses.";
    PROMO_FIELDS.forEach(function (n) { promoError(n, errs[n] || ""); });
    var first = PROMO_FIELDS.filter(function (n) { return errs[n]; })[0];
    if (first) { f[first].focus(); return; }

    var submit = $("pc-submit");
    submit.disabled = true;
    $("pc-note").textContent = "Creating…";
    Auth.api("POST", "/api/admin/discounts", {
      code: code, kind: kind(), value: Number(value), min_subtotal: min ? Number(min) : 0, active: f.active.checked,
      expires_at: expires, max_uses: maxUses ? Number(maxUses) : null, max_uses_per_customer: perCustomer ? Number(perCustomer) : null
    }).then(guard).then(function (r) {
      submit.disabled = false;
      if (!r.ok) {
        $("pc-note").textContent = "";
        var fe = r.data.fields || {};
        Object.keys(fe).forEach(function (n) { if (promoForm.elements[n]) promoError(n, fe[n]); });
        var bad = PROMO_FIELDS.filter(function (n) { return fe[n]; })[0];
        if (bad) f[bad].focus(); else showError(r.data.error || "Couldn't create that code.");
        return;
      }
      state.promos.unshift(r.data.discount);
      state.promos.sort(function (a, b) { return (b.active - a.active) || (a.created_at < b.created_at ? 1 : -1); });
      $("pc-note").textContent = "";
      renderPromos();
      $("pc-note").textContent = r.data.discount.code + " created" + (r.data.discount.active ? " and active." : ", inactive.");
      say($("pc-note").textContent);
      PROMO_FIELDS.forEach(function (n) { f[n].value = ""; });
      f.code.focus();
    }).catch(handle);
  });

  // ---- Live: stock drops as customers order -------------------------------------------------
  var summaryTimer = null;
  if ("EventSource" in window) {
    var es = new EventSource("/api/products/events");
    es.addEventListener("products", function (e) {
      try {
        var list = JSON.parse(e.data);
        mergeProducts(list.map(function (p) { return { product_id: p.product_id, price: p.price, stock_count: p.stock_count }; }));
        clearTimeout(summaryTimer);
        summaryTimer = setTimeout(loadSummary, 300);
      } catch (err) {}
    });
  }

  // ---- Start ------------------------------------------------------------------------------------
  $("refresh").addEventListener("click", function () { loadAll().then(function () { say("Dashboard refreshed."); }); });
  $("sign-out").addEventListener("click", function () { Auth.logout().then(function () { location.replace("index.html"); }); });

  Auth.me().then(function (user) {
    if (!user) return location.replace("login.html?next=admin.html");
    if (user.role !== "admin") return location.replace("account.html");
    $("admin-who").textContent = user.email;
    loadAll();
    selectTab(location.hash.slice(1));
  });

  // Keep the numbers fresh while the tab is open
  setInterval(function () { if (!document.hidden) loadSummary(); }, 30000);
})();
