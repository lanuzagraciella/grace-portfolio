// Catalog: renders product cards from PRODUCTS (data/products.js), builds category
// filter pills from the data, filters in place without reloading, and opens a details dialog.
(function () {
  var grid = document.getElementById("catalog-grid");
  var filters = document.getElementById("catalog-filters");
  var status = document.getElementById("catalog-status");
  var dialog = document.getElementById("product-dialog");
  if (!grid || typeof PRODUCTS === "undefined") return;

  var LOW_STOCK = 3;
  // Whole prices show as "$48"; anything with cents always shows both digits ("$34.50", never "$34.5").
  var whole = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  var cents = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });
  var currency = { format: function (n) { return (Number.isInteger(n) ? whole : cents).format(n); } };

  function slug(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function stockLabel(n) {
    if (n === 0) return "Out of stock";
    if (n <= LOW_STOCK) return "Only " + n + " left";
    return "In stock";
  }

  // ---- Cards -------------------------------------------------------------
  // Each card is built once; paint() sets everything that depends on price and stock,
  // so a live update from the admin dashboard only repaints the affected card.
  var cardById = {};
  var cards = PRODUCTS.map(function (p) {
    var card = el("article", "card");
    card.dataset.category = slug(p.category);

    var media = el("div", "card__media");
    var img = el("img");
    img.src = p.image;
    img.alt = p.title;
    img.width = 800; img.height = 1000;
    img.loading = "lazy"; img.decoding = "async";
    var badge = el("span", "card__badge eyebrow");
    media.append(img, badge);

    var body = el("div", "card__body");
    body.appendChild(el("p", "eyebrow muted", p.category));
    var row = el("div", "card__row");
    row.appendChild(el("h3", "card__title", p.title));
    row.appendChild(el("p", "card__price"));
    body.appendChild(row);

    var actions = el("div", "card__actions");
    var add = el("button", "btn card__add");
    add.type = "button";
    var btn = el("button", "btn btn--ghost card__cta", "View details");
    btn.type = "button";
    btn.setAttribute("aria-label", "View details: " + p.title);
    btn.addEventListener("click", function () { openDetails(p, btn); });
    actions.append(add, btn);
    body.appendChild(actions);

    card.append(media, body);
    cardById[p.product_id] = card;
    paint(card, p);
    return card;
  });
  grid.replaceChildren.apply(grid, cards);

  function paint(card, p) {
    var out = p.stock_count === 0;
    card.classList.toggle("is-sold-out", out);
    card.querySelector(".card__price").textContent = currency.format(p.price);
    var badge = card.querySelector(".card__badge");
    badge.hidden = p.stock_count > LOW_STOCK;
    badge.textContent = stockLabel(p.stock_count);
    var add = card.querySelector(".card__add");
    clearTimeout(add._t); add.classList.remove("is-confirmed"); delete add.dataset.label;
    add.disabled = out;
    add.textContent = out ? "Out of stock" : "Add to cart";
    if (out) { add.removeAttribute("data-add-to-cart"); add.removeAttribute("aria-label"); }
    else { add.setAttribute("data-add-to-cart", p.product_id); add.setAttribute("aria-label", "Add to cart: " + p.title); }
  }

  // ---- Filter pills (built from the data) --------------------------------
  var categories = [];
  var counts = {};
  PRODUCTS.forEach(function (p) {
    if (!(p.category in counts)) { categories.push(p.category); counts[p.category] = 0; }
    counts[p.category]++;
  });

  var pills = [{ key: "all", label: "All", count: PRODUCTS.length }].concat(
    categories.map(function (c) { return { key: slug(c), label: c, count: counts[c] }; })
  ).map(function (f) {
    var b = el("button", "pill");
    b.type = "button";
    b.dataset.filter = f.key;
    b.append(document.createTextNode(f.label), el("span", "pill__count", String(f.count)));
    b.addEventListener("click", function () { applyFilter(f.key, true); });
    return b;
  });
  filters.replaceChildren.apply(filters, pills);

  function applyFilter(key, updateUrl) {
    var valid = pills.some(function (b) { return b.dataset.filter === key; });
    if (!valid) key = "all";

    pills.forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.filter === key)); });

    var shown = 0;
    cards.forEach(function (card) {
      var match = key === "all" || card.dataset.category === key;
      card.hidden = !match;
      if (match) {
        shown++;
        card.classList.remove("is-entering");
        void card.offsetWidth; // restart the fade-in
        card.classList.add("is-entering");
      }
    });

    var label = key === "all" ? "" : " in " + pills.filter(function (b) { return b.dataset.filter === key; })[0].firstChild.textContent;
    status.textContent = shown + (shown === 1 ? " product" : " products") + label;

    if (updateUrl) {
      try {
        var url = new URL(window.location.href);
        if (key === "all") url.searchParams.delete("category"); else url.searchParams.set("category", key);
        history.replaceState(null, "", url);
      } catch (e) { /* some file:// contexts refuse; filtering still works */ }
    }
  }

  // Links elsewhere on the page (nav, footer) can set a filter with data-filter-link.
  document.querySelectorAll("[data-filter-link]").forEach(function (a) {
    a.addEventListener("click", function () { applyFilter(a.getAttribute("data-filter-link"), true); });
  });

  var initial = new URLSearchParams(window.location.search).get("category") || "all";
  applyFilter(initial, false);

  // ---- Details dialog ----------------------------------------------------
  var lastTrigger = null;
  var shownProduct = null;
  function openDetails(p, trigger) {
    lastTrigger = trigger;
    showProduct(p);
    dialog.showModal();
  }
  // Shared by the cards and by the recommendations inside the dialog.
  function showProduct(p) {
    shownProduct = p;
    paintDetails(p);
    loadRelated(p);
  }
  function paintDetails(p) {
    var img = dialog.querySelector(".detail__media img");
    img.src = p.image;
    img.alt = p.title;
    dialog.querySelector(".detail__category").textContent = p.category;
    dialog.querySelector(".detail__title").textContent = p.title;
    dialog.querySelector(".detail__price").textContent = currency.format(p.price);
    dialog.querySelector(".detail__description").textContent = p.description;
    var stock = dialog.querySelector(".detail__stock");
    stock.textContent = stockLabel(p.stock_count);
    stock.classList.toggle("is-low", p.stock_count > 0 && p.stock_count <= LOW_STOCK);
    stock.classList.toggle("is-out", p.stock_count === 0);
    dialog.querySelector(".detail__ref").textContent = "Ref. " + p.product_id;
    var add = dialog.querySelector(".detail__add");
    clearTimeout(add._t); add.classList.remove("is-confirmed"); delete add.dataset.label;
    add.disabled = p.stock_count === 0;
    add.textContent = p.stock_count === 0 ? "Out of stock" : "Add to cart";
    if (p.stock_count === 0) add.removeAttribute("data-add-to-cart");
    else add.setAttribute("data-add-to-cart", p.product_id);
  }
  // ---- Recommended for you ------------------------------------------------
  // Two products from the same category, fetched from the server's database each time the
  // dialog shows a product. A skeleton holds the space while they load.
  var RELATED_COUNT = 2;
  var MIN_SKELETON_MS = 300; // on a fast connection, avoid a one-frame flash of the skeleton
  var related = dialog.querySelector("[data-related]");
  var relatedList = dialog.querySelector("[data-related-list]");
  var relatedStatus = dialog.querySelector("[data-related-status]");
  var relatedRequest = 0;
  var relatedItems = {}; // product_id -> list item, for live price and stock updates

  function findProduct(id) {
    if (window.Products && Products.get(id)) return Products.get(id);
    for (var i = 0; i < PRODUCTS.length; i++) if (PRODUCTS[i].product_id === id) return PRODUCTS[i];
    return null;
  }

  function fetchRelated(p) {
    if (location.protocol === "file:") {
      // Opened from disk there is no server, so apply the same rule to the bundled data.
      var list = PRODUCTS.filter(function (q) { return q.category === p.category && q.product_id !== p.product_id; })
        .sort(function (a, b) { return (b.stock_count > 0) - (a.stock_count > 0) || (a.product_id < b.product_id ? -1 : 1); });
      return Promise.resolve(list.slice(0, RELATED_COUNT));
    }
    return fetch("/api/products/" + encodeURIComponent(p.product_id) + "/related?limit=" + RELATED_COUNT, { credentials: "same-origin" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (d) { return d.products || []; });
  }

  function showSkeleton() {
    relatedList.textContent = "";
    relatedItems = {};
    for (var i = 0; i < RELATED_COUNT; i++) {
      var li = el("li", "related__item is-skeleton");
      li.setAttribute("aria-hidden", "true");
      var media = el("span", "related__media skeleton");
      var text = el("span", "related__text");
      text.appendChild(el("span", "skeleton skeleton--line"));
      text.appendChild(el("span", "skeleton skeleton--line skeleton--short"));
      li.appendChild(media); li.appendChild(text);
      relatedList.appendChild(li);
    }
  }

  function paintRelated(li, p) {
    li.querySelector(".related__price").textContent = currency.format(p.price);
    var stock = li.querySelector(".related__stock");
    stock.textContent = stockLabel(p.stock_count);
    stock.hidden = p.stock_count > LOW_STOCK;
    li.classList.toggle("is-sold-out", p.stock_count === 0);
    li.querySelector("button").setAttribute("aria-label", "View details: " + p.title + ", " + currency.format(p.price) +
      (p.stock_count === 0 ? ", out of stock" : ""));
  }

  function renderRelated(list) {
    relatedList.textContent = "";
    relatedItems = {};
    list.forEach(function (fresh) {
      // Use the page's own product object so Add to cart and live updates keep working after a click.
      var p = findProduct(fresh.product_id) || fresh;
      var li = el("li", "related__item is-entering");
      var btn = el("button", "related__link");
      btn.type = "button";
      var media = el("span", "related__media");
      var img = el("img");
      img.src = p.image; img.alt = ""; img.width = 160; img.height = 200; img.loading = "lazy";
      media.appendChild(img);
      var text = el("span", "related__text");
      text.appendChild(el("span", "related__name", p.title));
      var meta = el("span", "related__meta");
      meta.appendChild(el("span", "related__price"));
      meta.appendChild(el("span", "related__stock"));
      text.appendChild(meta);
      btn.appendChild(media); btn.appendChild(text);
      btn.addEventListener("click", function () {
        showProduct(findProduct(p.product_id) || p);
        dialog.scrollTop = 0;
        dialog.querySelector(".detail__title").focus({ preventScroll: true });
      });
      li.appendChild(btn);
      relatedList.appendChild(li);
      relatedItems[p.product_id] = li;
      paintRelated(li, p);
    });
    related.hidden = list.length === 0;
    related.removeAttribute("aria-busy");
    relatedStatus.textContent = list.length ? list.length + (list.length === 1 ? " recommendation" : " recommendations") + " loaded" : "";
  }

  function loadRelated(p) {
    var request = ++relatedRequest; // a newer product wins if the shopper clicks quickly
    related.hidden = false;
    related.setAttribute("aria-busy", "true");
    relatedStatus.textContent = "Loading recommendations";
    showSkeleton();
    var started = Date.now();
    function current() { return request === relatedRequest && dialog.open; }
    fetchRelated(p).then(function (list) {
      setTimeout(function () { if (current()) renderRelated(list); }, Math.max(0, MIN_SKELETON_MS - (Date.now() - started)));
    }, function () {
      // Recommendations are a nice-to-have: if they can't load, the section quietly goes away.
      if (!current()) return;
      relatedList.textContent = "";
      related.hidden = true;
      related.removeAttribute("aria-busy");
      relatedStatus.textContent = "";
    });
  }

  function closeDetails() { dialog.close(); }
  dialog.querySelector(".detail__close").addEventListener("click", closeDetails);
  dialog.addEventListener("click", function (e) { if (e.target === dialog) closeDetails(); }); // backdrop
  dialog.addEventListener("close", function () {
    shownProduct = null;
    relatedRequest++; // drop any recommendations still loading
    if (lastTrigger) lastTrigger.focus();
  });

  // ---- Live updates (price and stock edited in the admin dashboard) ---------
  if (window.Products) {
    Products.subscribe(function (changed) {
      changed.forEach(function (c) {
        var p = Products.get(c.id);
        if (cardById[c.id]) paint(cardById[c.id], p);
        if (shownProduct && shownProduct.product_id === c.id && dialog.open) paintDetails(p);
        if (relatedItems[c.id] && dialog.open) paintRelated(relatedItems[c.id], p);
      });
    });
  }
})();
