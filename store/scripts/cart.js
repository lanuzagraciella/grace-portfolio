// Cart: state saved in localStorage, the nav badge, "Add to cart" buttons, and the slide-out bag drawer.
// Exposes window.Cart for catalog.js and checkout.js. Requires PRODUCTS (data/products.js).
(function () {
  var STORAGE_KEY = "atelier.cart.v1";
  var PROMO_KEY = "atelier.promo.v1"; // the applied promo code and its rule, so totals can update instantly
  var FREE_SHIPPING_THRESHOLD = 150;
  // Whole prices show as "$48"; anything with cents always shows both digits ("$34.50", never "$34.5").
  var whole = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  var cents = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });
  var currency = { format: function (n) { return (Number.isInteger(n) ? whole : cents).format(n); } };
  var currencyExact = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

  var byId = {};
  (window.PRODUCTS || []).forEach(function (p) { byId[p.product_id] = p; });

  // ---- Storage (falls back to memory if localStorage is unavailable) ----
  var memory = null;
  function read() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      var data = raw ? JSON.parse(raw) : null;
      return data && Array.isArray(data.items) ? data.items : [];
    } catch (e) { return memory || []; }
  }
  function write(items) {
    memory = items;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ items: items, updated: Date.now() })); } catch (e) {}
  }

  // Only id + qty are stored; price, title and stock always come from the product table,
  // so a stale cart can never show an old price. Unknown or sold-out items are dropped.
  function sanitize(items) {
    var seen = {};
    return items.reduce(function (out, it) {
      var p = it && byId[it.id];
      if (!p || seen[it.id] || p.stock_count <= 0) return out;
      var qty = Math.min(Math.max(1, Math.floor(Number(it.qty) || 1)), p.stock_count);
      seen[it.id] = true;
      out.push({ id: it.id, qty: qty });
      return out;
    }, []);
  }

  var items = sanitize(read());
  var listeners = [];
  function commit(next) {
    items = sanitize(next);
    write(items);
    listeners.forEach(function (fn) { fn(); });
  }

  // Keep tabs in sync
  window.addEventListener("storage", function (e) {
    if (e.key === STORAGE_KEY) { items = sanitize(read()); listeners.forEach(function (fn) { fn(); }); }
    if (e.key === PROMO_KEY) { promo = readPromo(); promoError = ""; listeners.forEach(function (fn) { fn(); }); }
  });

  function qtyOf(id) {
    for (var i = 0; i < items.length; i++) if (items[i].id === id) return items[i].qty;
    return 0;
  }

  var Cart = {
    FREE_SHIPPING_THRESHOLD: FREE_SHIPPING_THRESHOLD,
    format: function (n) { return currency.format(n); },
    formatExact: function (n) { return currencyExact.format(n); },
    product: function (id) { return byId[id]; },

    lines: function () {
      return items.map(function (it) {
        var p = byId[it.id];
        return { id: it.id, qty: it.qty, product: p, lineTotal: round(p.price * it.qty) };
      });
    },
    count: function () { return items.reduce(function (n, it) { return n + it.qty; }, 0); },
    subtotal: function () { return round(Cart.lines().reduce(function (n, l) { return n + l.lineTotal; }, 0)); },
    qtyOf: qtyOf,

    // ---- Promo code ----
    // The rule comes from the server; the amount is recalculated here as the bag changes, using the
    // same maths as the server. The server works it out again when the order is placed.
    promo: function () { return promo; },
    discount: function () { return discountFor(promo, Cart.subtotal()); },
    // How much more the shopper needs to spend before the code's minimum is met (0 when it is).
    promoShortfall: function () { return promo && promo.min_subtotal > Cart.subtotal() ? round(promo.min_subtotal - Cart.subtotal()) : 0; },
    totalBeforeShipping: function () { return round(Cart.subtotal() - Cart.discount()); },
    promoError: function () { return promoError; },
    applyPromo: function (code) {
      code = String(code || "").trim();
      if (!code) { setPromo(promo, "Enter a promo code."); return Promise.resolve({ ok: false }); }
      if (location.protocol === "file:") {
        setPromo(promo, "Promo codes need the store server. Start it with npm start, then reload.");
        return Promise.resolve({ ok: false });
      }
      return checkCode(code).then(function (r) {
        if (r.ok) { setPromo(r.rule, ""); announce(r.rule.code + " applied: " + r.rule.label + "."); }
        else setPromo(promo, r.error);
        return r;
      });
    },
    removePromo: function (error) { setPromo(null, error || ""); },
    clearPromoError: function () { if (promoError) setPromo(promo, ""); },

    shippingOptions: function () {
      var free = Cart.subtotal() >= FREE_SHIPPING_THRESHOLD;
      return [
        { id: "standard", label: "Standard", detail: "3–5 business days", price: free ? 0 : 12 },
        { id: "express", label: "Express", detail: "1–2 business days", price: 28 }
      ];
    },

    // Returns { ok, reason } — reason is "sold-out" or "max" when nothing could be added.
    add: function (id, qty) {
      var p = byId[id];
      if (!p || p.stock_count <= 0) return { ok: false, reason: "sold-out" };
      var current = qtyOf(id);
      if (current >= p.stock_count) return { ok: false, reason: "max" };
      var next = items.slice();
      var target = Math.min(current + (qty || 1), p.stock_count);
      if (current) next = next.map(function (it) { return it.id === id ? { id: id, qty: target } : it; });
      else next.push({ id: id, qty: target });
      commit(next);
      return { ok: true };
    },
    setQty: function (id, qty) {
      qty = Math.floor(Number(qty));
      if (!qty || qty < 1) return Cart.remove(id);
      commit(items.map(function (it) { return it.id === id ? { id: id, qty: qty } : it; }));
    },
    remove: function (id) { commit(items.filter(function (it) { return it.id !== id; })); },
    clear: function () { promo = null; promoError = ""; writePromo(); commit([]); },
    subscribe: function (fn) { listeners.push(fn); },

    open: function (trigger) { openBag(trigger); }
  };
  function round(n) { return Math.round(n * 100) / 100; }
  window.Cart = Cart;

  // ---- Promo state ---------------------------------------------------------------
  var promo = readPromo();
  var promoError = "";
  function readPromo() {
    try {
      var p = JSON.parse(localStorage.getItem(PROMO_KEY));
      return p && typeof p.code === "string" && (p.kind === "percent" || p.kind === "fixed") ? p : null;
    } catch (e) { return null; }
  }
  function writePromo() {
    try { if (promo) localStorage.setItem(PROMO_KEY, JSON.stringify(promo)); else localStorage.removeItem(PROMO_KEY); } catch (e) {}
  }
  function setPromo(next, error) {
    promo = next;
    promoError = error || "";
    writePromo();
    listeners.forEach(function (fn) { fn(); });
  }
  // Same rules as discounts.amountFor() on the server, in cents to avoid rounding drift.
  function discountFor(rule, subtotal) {
    if (!rule) return 0;
    var sub = Math.round(subtotal * 100);
    if (sub < Math.round((rule.min_subtotal || 0) * 100)) return 0;
    var off = rule.kind === "percent" ? Math.round(sub * rule.percent_off / 100) : Math.min(Math.round(rule.amount_off * 100), sub);
    return off / 100;
  }
  function checkCode(code) {
    return fetch("/api/discounts/validate", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: code })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (r.ok && d.discount) return { ok: true, rule: d.discount };
        return { ok: false, status: r.status, reason: d.reason, error: d.error || "We couldn't check that code. Please try again." };
      });
    }, function () { return { ok: false, error: "We couldn't reach the store. Check your connection and try again." }; });
  }
  // A saved code may have been turned off since it was applied: check it once per page load.
  if (promo && location.protocol !== "file:") {
    checkCode(promo.code).then(function (r) {
      if (r.ok) { if (JSON.stringify(r.rule) !== JSON.stringify(promo)) setPromo(r.rule, ""); }
      else if (r.status === 404 || r.status === 422) setPromo(null, r.error + " It was removed from your bag.");
    });
  }

  // ---- Small DOM helpers -----------------------------------------------------
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  var announcer = el("p", "visually-hidden");
  announcer.setAttribute("role", "status");
  announcer.setAttribute("aria-live", "polite");
  document.body.appendChild(announcer);
  function announce(msg) { announcer.textContent = ""; setTimeout(function () { announcer.textContent = msg; }, 30); }

  // ---- Promo code field (used in the bag and on the checkout summary) ----------
  // Cart.mountPromo(container) renders the field into container and keeps it in step with the cart.
  var promoFields = 0;
  Cart.mountPromo = function (container) {
    var uid = "promo-" + (++promoFields);
    var wrap = el("div", "promo");
    wrap.innerHTML =
      '<form class="promo__form" novalidate>' +
        '<label class="promo__label" for="' + uid + '">Promo code</label>' +
        '<div class="promo__row">' +
          '<input class="promo__input" id="' + uid + '" name="promo" type="text" maxlength="32" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="' + uid + '-msg">' +
          '<button class="btn btn--ghost promo__apply" type="submit">Apply</button>' +
        '</div>' +
      '</form>' +
      '<div class="promo__applied" hidden>' +
        '<p class="promo__summary"><span class="promo__tag"></span> <span class="promo__label-text muted"></span></p>' +
        '<button class="link-button promo__remove" type="button">Remove</button>' +
      '</div>' +
      '<p class="promo__msg" id="' + uid + '-msg" aria-live="polite"></p>';
    container.appendChild(wrap);

    var formEl = wrap.querySelector(".promo__form");
    var input = wrap.querySelector(".promo__input");
    var apply = wrap.querySelector(".promo__apply");
    var applied = wrap.querySelector(".promo__applied");
    var msg = wrap.querySelector(".promo__msg");
    var busy = false;

    formEl.addEventListener("submit", function (e) {
      e.preventDefault();
      if (busy) return;
      busy = true;
      apply.disabled = true;
      apply.textContent = "Checking…";
      Cart.applyPromo(input.value).then(function (r) {
        busy = false;
        apply.disabled = false;
        apply.textContent = "Apply";
        if (r && r.ok) { input.value = ""; var rm = wrap.querySelector(".promo__remove"); if (rm) rm.focus(); }
        else input.focus();
      });
    });
    input.addEventListener("input", function () { Cart.clearPromoError(); });
    wrap.querySelector(".promo__remove").addEventListener("click", function () {
      var code = Cart.promo() && Cart.promo().code;
      Cart.removePromo();
      announce((code || "Promo code") + " removed. Subtotal " + Cart.format(Cart.subtotal()) + ".");
      input.focus();
    });

    function render() {
      var p = Cart.promo();
      var err = Cart.promoError();
      formEl.hidden = !!p;
      applied.hidden = !p;
      if (p) {
        wrap.querySelector(".promo__tag").textContent = p.code;
        wrap.querySelector(".promo__label-text").textContent = p.label +
          (p.expires_at ? " · ends " + new Date(p.expires_at).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
      }
      var shortfall = Cart.promoShortfall();
      var text = err || (p && shortfall ? "Add " + Cart.formatExact(shortfall) + " more to use this code." : "");
      msg.textContent = text;
      msg.classList.toggle("is-error", !!err);
      msg.hidden = !text;
      if (err) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
    }
    Cart.subscribe(render);
    render();
    return wrap;
  };

  // ---- Badge -----------------------------------------------------------------
  function renderBadge(bump) {
    var n = Cart.count();
    document.querySelectorAll("[data-bag-count]").forEach(function (b) {
      b.textContent = String(n);
      if (bump) { b.classList.remove("is-bumped"); void b.offsetWidth; b.classList.add("is-bumped"); }
    });
    document.querySelectorAll("[data-bag-label]").forEach(function (l) {
      l.textContent = ", " + n + (n === 1 ? " item" : " items");
    });
  }

  // ---- Add to cart buttons (any element with data-add-to-cart="<product_id>") --
  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-add-to-cart]");
    if (!btn || btn.disabled) return;
    var id = btn.getAttribute("data-add-to-cart");
    var p = byId[id];
    var res = Cart.add(id, 1);
    var label = btn.dataset.label || btn.textContent;
    btn.dataset.label = label;
    if (res.ok) {
      renderBadge(true);
      btn.textContent = "Added";
      announce(p.title + " added to bag. " + Cart.count() + " items in bag.");
    } else {
      btn.textContent = res.reason === "max" ? "All in bag" : "Out of stock";
      announce(res.reason === "max" ? "All available " + p.title + " are already in your bag." : p.title + " is out of stock.");
    }
    btn.classList.add("is-confirmed");
    clearTimeout(btn._t);
    btn._t = setTimeout(function () { btn.textContent = label; btn.classList.remove("is-confirmed"); }, 1600);
  });

  // ---- Bag drawer -------------------------------------------------------------
  var bag = null, list, countEl, subtotalEl, progressEl, progressBar, checkoutBtn, body, footer, lastTrigger;

  function buildBag() {
    bag = el("dialog", "bag");
    bag.id = "bag";
    bag.setAttribute("aria-labelledby", "bag-title");
    bag.innerHTML =
      '<div class="bag__inner">' +
        '<header class="bag__head">' +
          '<h2 class="bag__title" id="bag-title">Your bag <span class="bag__count"></span></h2>' +
          '<button class="bag__close link-button" type="button">Close</button>' +
        '</header>' +
        '<div class="bag__progress"><p class="bag__progress-text"></p><div class="bag__bar"><span></span></div></div>' +
        '<p class="bag__notice" hidden></p>' +
        '<div class="bag__body"><ul class="bag__list" role="list"></ul></div>' +
        '<footer class="bag__foot">' +
          '<div class="bag__promo"></div>' +
          '<dl class="bag__totals">' +
            '<div><dt>Subtotal</dt><dd class="bag__subtotal"></dd></div>' +
            '<div class="bag__discount-row" hidden><dt>Discount <span class="bag__discount-code"></span></dt><dd class="bag__discount"></dd></div>' +
            '<div class="bag__total-row" hidden><dt>Total</dt><dd class="bag__total"></dd></div>' +
          '</dl>' +
          '<p class="bag__note muted">Shipping is calculated at checkout.</p>' +
          '<a class="btn bag__checkout" href="checkout.html">Checkout</a>' +
        '</footer>' +
      '</div>';
    document.body.appendChild(bag);

    list = bag.querySelector(".bag__list");
    countEl = bag.querySelector(".bag__count");
    subtotalEl = bag.querySelector(".bag__subtotal");
    progressEl = bag.querySelector(".bag__progress-text");
    progressBar = bag.querySelector(".bag__bar span");
    checkoutBtn = bag.querySelector(".bag__checkout");
    body = bag.querySelector(".bag__body");
    footer = bag.querySelector(".bag__foot");
    Cart.mountPromo(bag.querySelector(".bag__promo"));

    bag.querySelector(".bag__close").addEventListener("click", closeBag);
    bag.addEventListener("click", function (e) { if (e.target === bag) closeBag(); });
    bag.addEventListener("cancel", function (e) { e.preventDefault(); closeBag(); });

    // Delegated line-item controls
    list.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-action]");
      if (!b) return;
      var id = b.closest("[data-id]").getAttribute("data-id");
      var p = byId[id];
      var q = qtyOf(id);
      if (b.dataset.action === "inc") Cart.setQty(id, Math.min(q + 1, p.stock_count));
      if (b.dataset.action === "dec") Cart.setQty(id, Math.max(q - 1, 1));
      if (b.dataset.action === "remove") {
        Cart.remove(id);
        announce(p.title + " removed. Subtotal " + Cart.format(Cart.subtotal()) + ".");
        return;
      }
      announce(p.title + ": quantity " + qtyOf(id) + ". Subtotal " + Cart.format(Cart.subtotal()) + ".");
    });
    list.addEventListener("change", function (e) {
      if (!e.target.matches("input[data-qty]")) return;
      var id = e.target.closest("[data-id]").getAttribute("data-id");
      var p = byId[id];
      var v = Math.floor(Number(e.target.value));
      if (!v || v < 1) v = 1;
      Cart.setQty(id, Math.min(v, p.stock_count));
      announce(p.title + ": quantity " + qtyOf(id) + ". Subtotal " + Cart.format(Cart.subtotal()) + ".");
    });
  }

  function renderBag() {
    if (!bag) return;
    var lines = Cart.lines();
    var n = Cart.count();
    var sub = Cart.subtotal();

    // Remember focus so re-rendering doesn't drop the user's place
    var active = document.activeElement;
    var focusKey = active && bag.contains(active) ? active.getAttribute("data-key") : null;

    countEl.textContent = n ? "(" + n + ")" : "";
    var noticeEl = bag.querySelector(".bag__notice");
    noticeEl.textContent = notice;
    noticeEl.hidden = !notice;
    subtotalEl.textContent = Cart.formatExact(sub);
    var off = Cart.discount();
    bag.querySelector(".bag__discount-row").hidden = !off;
    bag.querySelector(".bag__total-row").hidden = !off;
    bag.querySelector(".bag__totals").classList.toggle("has-discount", !!off);
    if (off) {
      bag.querySelector(".bag__discount-code").textContent = "(" + Cart.promo().code + ")";
      bag.querySelector(".bag__discount").textContent = "−" + Cart.formatExact(off);
      bag.querySelector(".bag__total").textContent = Cart.formatExact(Cart.totalBeforeShipping());
    }

    var left = FREE_SHIPPING_THRESHOLD - sub;
    progressEl.textContent = left > 0
      ? "You're " + Cart.format(left) + " away from complimentary shipping."
      : "Your order ships complimentary.";
    progressBar.style.width = Math.min(100, (sub / FREE_SHIPPING_THRESHOLD) * 100) + "%";
    progressBar.parentNode.hidden = left <= 0;

    bag.classList.toggle("is-empty", !lines.length);
    footer.hidden = !lines.length;
    bag.querySelector(".bag__progress").hidden = !lines.length;

    if (!lines.length) {
      list.replaceChildren();
      var empty = el("li", "bag__empty");
      empty.appendChild(el("p", "bag__empty-title", "Your bag is empty."));
      empty.appendChild(el("p", "muted", "Pieces you add will wait here, even if you close the page."));
      var cont = el("a", "btn btn--ghost", "Continue shopping");
      cont.href = "index.html#shop";
      cont.setAttribute("data-key", "continue");
      cont.addEventListener("click", function () {
        if (document.getElementById("shop")) { closeBag(); }
      });
      empty.appendChild(cont);
      list.appendChild(empty);
    } else {
      list.replaceChildren.apply(list, lines.map(renderLine));
    }

    if (focusKey) {
      var again = bag.querySelector('[data-key="' + focusKey + '"]');
      if (again && !again.disabled) again.focus();
      else (list.querySelector("[data-key]") || bag.querySelector(".bag__close")).focus();
    }
  }

  function renderLine(l) {
    var p = l.product;
    var li = el("li", "line");
    li.setAttribute("data-id", p.product_id);

    var media = el("div", "line__media");
    var img = el("img");
    img.src = p.image; img.alt = ""; img.width = 800; img.height = 1000;
    media.appendChild(img);

    var info = el("div", "line__info");
    var top = el("div", "line__top");
    var t = el("div");
    t.appendChild(el("p", "eyebrow muted", p.category));
    t.appendChild(el("h3", "line__title", p.title));
    t.appendChild(el("p", "line__unit muted", Cart.format(p.price) + " each"));
    top.appendChild(t);
    top.appendChild(el("p", "line__total", Cart.formatExact(l.lineTotal)));
    info.appendChild(top);

    var controls = el("div", "line__controls");
    var stepper = el("div", "stepper");
    stepper.setAttribute("role", "group");
    stepper.setAttribute("aria-label", "Quantity for " + p.title);

    var dec = el("button", "stepper__btn", "−");
    dec.type = "button"; dec.dataset.action = "dec"; dec.setAttribute("data-key", p.product_id + ":dec");
    dec.setAttribute("aria-label", "Decrease quantity");
    dec.disabled = l.qty <= 1;

    var input = el("input", "stepper__input");
    input.type = "number"; input.inputMode = "numeric"; input.min = "1"; input.max = String(p.stock_count);
    input.value = String(l.qty); input.setAttribute("data-qty", ""); input.setAttribute("data-key", p.product_id + ":qty");
    input.setAttribute("aria-label", "Quantity");

    var inc = el("button", "stepper__btn", "+");
    inc.type = "button"; inc.dataset.action = "inc"; inc.setAttribute("data-key", p.product_id + ":inc");
    inc.setAttribute("aria-label", "Increase quantity");
    inc.disabled = l.qty >= p.stock_count;

    stepper.append(dec, input, inc);
    controls.appendChild(stepper);

    var rm = el("button", "link-button line__remove", "Remove");
    rm.type = "button"; rm.dataset.action = "remove"; rm.setAttribute("data-key", p.product_id + ":remove");
    rm.setAttribute("aria-label", "Remove " + p.title);
    controls.appendChild(rm);
    info.appendChild(controls);

    if (l.qty >= p.stock_count) info.appendChild(el("p", "line__note muted", "That's all we have — " + p.stock_count + " available."));

    li.append(media, info);
    return li;
  }

  function openBag(trigger) {
    if (!bag) buildBag();
    lastTrigger = trigger || document.activeElement;
    renderBag();
    bag.classList.remove("is-closing");
    bag.showModal();
    document.documentElement.classList.add("has-modal");
    bag.querySelector(".bag__close").focus();
  }
  function closeBag() {
    if (!bag || !bag.open || bag.classList.contains("is-closing")) return;
    bag.classList.add("is-closing");
    var done = function () {
      bag.removeEventListener("animationend", done);
      clearTimeout(t);
      bag.classList.remove("is-closing");
      bag.close();
      notice = "";
      document.documentElement.classList.remove("has-modal");
      if (lastTrigger && lastTrigger.focus) lastTrigger.focus();
    };
    var t = setTimeout(done, 400); // fallback when animations are off
    bag.addEventListener("animationend", done);
  }

  document.querySelectorAll("[data-open-bag]").forEach(function (b) {
    b.addEventListener("click", function (e) { e.preventDefault(); openBag(b); });
  });

  Cart.subscribe(function () { renderBadge(false); renderBag(); });

  // ---- Live price and stock changes (from the admin dashboard) ---------------
  // Product objects are updated in place, so prices are already current; stock limits are
  // re-applied here, and the bag explains anything that changed for items in it.
  var notice = "";
  if (window.Products) {
    Products.subscribe(function (changed) {
      var before = {};
      items.forEach(function (it) { before[it.id] = it.qty; });
      var notes = [];
      changed.forEach(function (c) {
        if (!before[c.id]) return;
        var p = byId[c.id];
        if (p.stock_count === 0) notes.push(p.title + " is now out of stock and was removed from your bag.");
        else if (p.stock_count < before[c.id]) notes.push("Only " + p.stock_count + " of " + p.title + " left, so your bag now has " + p.stock_count + ".");
        else if (p.price !== c.before.price) notes.push(p.title + " is now " + currency.format(p.price) + ".");
      });
      if (notes.length) { notice = notes.join(" "); announce(notice); }
      commit(items); // re-checks stock and re-renders the badge and bag
    });
  }
  renderBadge(false);

  // index.html#bag opens the drawer (used by "Edit bag" links from checkout)
  if (location.hash === "#bag" && document.querySelector("[data-open-bag]")) {
    openBag(document.querySelector("[data-open-bag]"));
  }
})();
