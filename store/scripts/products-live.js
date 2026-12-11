// Live product data for the storefront.
// data/products.js gives the page something to show instantly (and when opened from disk).
// This script then loads the real price and stock from the server, and keeps a connection open
// so admin changes appear on open pages within moments, without a reload.
// Products are updated in place inside PRODUCTS, so anything holding a reference sees new values.
(function () {
  if (typeof PRODUCTS === "undefined") return;
  var byId = {};
  PRODUCTS.forEach(function (p) { byId[p.product_id] = p; });
  var listeners = [];

  function apply(list) {
    var changed = [];
    (list || []).forEach(function (fresh) {
      var p = byId[fresh.product_id];
      if (!p) return; // new products appear after a reload; the page has no card for them yet
      if (p.price !== fresh.price || p.stock_count !== fresh.stock_count) {
        changed.push({ id: p.product_id, before: { price: p.price, stock_count: p.stock_count } });
        p.price = fresh.price;
        p.stock_count = fresh.stock_count;
      }
    });
    if (changed.length) listeners.forEach(function (fn) { fn(changed); });
  }

  window.Products = {
    live: false,
    subscribe: function (fn) { listeners.push(fn); },
    get: function (id) { return byId[id]; }
  };

  if (location.protocol === "file:") return; // no server: keep the bundled data

  function load() {
    return fetch("/api/products", { credentials: "same-origin" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d) { Products.live = true; apply(d.products); } })
      .catch(function () {});
  }
  load();

  if ("EventSource" in window) {
    var es = new EventSource("/api/products/events");
    es.addEventListener("products", function (e) {
      try { apply(JSON.parse(e.data)); } catch (err) {}
    });
    // After a dropped connection, catch up on anything missed while it was down.
    var wasDown = false;
    es.addEventListener("error", function () { wasDown = true; });
    es.addEventListener("open", function () { if (wasDown) { wasDown = false; load(); } });
  }
  // Coming back to a tab that was in the background: refresh too.
  document.addEventListener("visibilitychange", function () { if (!document.hidden) load(); });
})();
