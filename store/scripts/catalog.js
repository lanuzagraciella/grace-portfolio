// Catalog: renders product cards from PRODUCTS (data/products.js), builds category
// filter pills from the data, filters in place without reloading, and opens a details dialog.
(function () {
  var grid = document.getElementById("catalog-grid");
  var filters = document.getElementById("catalog-filters");
  var status = document.getElementById("catalog-status");
  var dialog = document.getElementById("product-dialog");
  if (!grid || typeof PRODUCTS === "undefined") return;

  var LOW_STOCK = 3;
  var currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 2 });

  function slug(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function stockLabel(n) {
    if (n === 0) return "Sold out";
    if (n <= LOW_STOCK) return "Only " + n + " left";
    return "In stock";
  }

  // ---- Cards -------------------------------------------------------------
  var cards = PRODUCTS.map(function (p) {
    var card = el("article", "card");
    card.dataset.category = slug(p.category);
    if (p.stock_count === 0) card.classList.add("is-sold-out");

    var media = el("div", "card__media");
    var img = el("img");
    img.src = p.image;
    img.alt = p.title;
    img.width = 800; img.height = 1000;
    img.loading = "lazy"; img.decoding = "async";
    media.appendChild(img);
    if (p.stock_count <= LOW_STOCK) media.appendChild(el("span", "card__badge eyebrow", stockLabel(p.stock_count)));

    var body = el("div", "card__body");
    body.appendChild(el("p", "eyebrow muted", p.category));
    var row = el("div", "card__row");
    row.appendChild(el("h3", "card__title", p.title));
    row.appendChild(el("p", "card__price", currency.format(p.price)));
    body.appendChild(row);

    var actions = el("div", "card__actions");
    var add = el("button", "btn card__add", p.stock_count === 0 ? "Sold out" : "Add to cart");
    add.type = "button";
    if (p.stock_count === 0) add.disabled = true;
    else {
      add.setAttribute("data-add-to-cart", p.product_id);
      add.setAttribute("aria-label", "Add to cart: " + p.title);
    }
    var btn = el("button", "btn btn--ghost card__cta", "View details");
    btn.type = "button";
    btn.setAttribute("aria-label", "View details: " + p.title);
    btn.addEventListener("click", function () { openDetails(p, btn); });
    actions.append(add, btn);
    body.appendChild(actions);

    card.append(media, body);
    return card;
  });
  grid.replaceChildren.apply(grid, cards);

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
  function openDetails(p, trigger) {
    lastTrigger = trigger;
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
    add.textContent = p.stock_count === 0 ? "Sold out" : "Add to cart";
    if (p.stock_count === 0) add.removeAttribute("data-add-to-cart");
    else add.setAttribute("data-add-to-cart", p.product_id);
    dialog.showModal();
  }
  function closeDetails() { dialog.close(); }
  dialog.querySelector(".detail__close").addEventListener("click", closeDetails);
  dialog.addEventListener("click", function (e) { if (e.target === dialog) closeDetails(); }); // backdrop
  dialog.addEventListener("close", function () { if (lastTrigger) lastTrigger.focus(); });
})();
