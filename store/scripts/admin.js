// Admin dashboard: summary metrics, order status management, and inventory controls.
// Every call goes to /api/admin/*, which the server only answers for admin accounts.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  var money0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  var dateFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  var timeFmt = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" });
  var STATUS_LABELS = { processing: "Processing", shipped: "Shipped", delivered: "Delivered" };
  var STATUSES = ["processing", "shipped", "delivered"];
  var LOW = 3;

  var state = { orders: [], products: [], filter: "all" };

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
    $("m-revenue-sub").textContent = s.order_count ? "Average order " + money.format(s.average_order) + " · products " + money0.format(s.product_revenue) : "No sales yet";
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
    var c4 = el("td", "num", money.format(o.total));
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
  });

  // Keep the numbers fresh while the tab is open
  setInterval(function () { if (!document.hidden) loadSummary(); }, 30000);
})();
