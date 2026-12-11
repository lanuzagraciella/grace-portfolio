// Account dashboard: profile and order history for the signed-in customer.
// The server only returns this customer's orders; nothing here can ask for anyone else's.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var dateFmt = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", day: "numeric" });
  var monthFmt = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long" });
  var COUNTRIES = { US: "United States", CA: "Canada", GB: "United Kingdom", AU: "Australia", AE: "United Arab Emirates", PT: "Portugal", JP: "Japan" };
  var STATUS = { processing: "Processing", shipped: "Shipped", delivered: "Delivered" };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function done() { $("loading").hidden = true; $("main").removeAttribute("aria-busy"); }
  function fail(msg) { done(); $("account-error").textContent = msg; $("account-error").hidden = false; }

  Auth.me().then(function (user) {
    if (!user) {
      if (Auth.offline) return fail("Can't reach the store server. Start it with npm start, then reload this page.");
      location.replace("login.html?next=account.html");
      return;
    }
    return Auth.api("GET", "/api/orders").then(function (r) {
      if (r.status === 401) { location.replace("login.html?next=account.html"); return; }
      if (!r.ok) return fail(r.data.error || "Couldn't load your orders.");
      render(user, r.data.orders);
    });
  });

  $("sign-out").addEventListener("click", function () {
    Auth.logout().then(function () { location.replace("index.html"); });
  });

  function render(user, orders) {
    done();
    $("account").hidden = false;
    $("sign-out").hidden = false;
    $("greeting").textContent = "Hello, " + Auth.firstName(user) + ".";
    document.title = "Your account — Halden";
    $("profile-name").textContent = user.name;
    $("profile-email").textContent = user.email;
    $("profile-since").textContent = monthFmt.format(new Date(user.created_at));
    $("profile-count").textContent = String(orders.length);

    var list = $("orders");
    $("orders-empty").hidden = orders.length > 0;
    list.replaceChildren.apply(list, orders.map(renderOrder));

    // account.html#order-ATL-XXXXXXXX opens that order (used by the checkout confirmation)
    var target = location.hash && document.getElementById(location.hash.slice(1));
    if (target && target.tagName === "DETAILS") {
      target.open = true;
      target.scrollIntoView({ block: "start" });
      target.querySelector("summary").focus();
    }
  }

  function renderOrder(o) {
    var li = el("li", "order");
    var d = el("details", "order__details");
    d.id = "order-" + o.order_number;

    var s = el("summary", "order__summary");
    var count = o.items.reduce(function (n, i) { return n + i.qty; }, 0);
    s.append(
      cell("Order", o.order_number),
      cell("Placed", dateFmt.format(new Date(o.created_at))),
      cell("Items", String(count)),
      cell("Total", Cart.formatExact(o.total)),
      statusCell(o.status)
    );
    d.appendChild(s);

    var body = el("div", "order__body");

    var track = el("div", "order__tracking");
    track.append(el("p", "eyebrow muted", "Tracking number"), el("p", "order__tracking-number", o.tracking_number));
    body.appendChild(track);

    var items = el("ul", "summary__list");
    items.setAttribute("role", "list");
    o.items.forEach(function (i) {
      var row = el("li", "summary__item");
      var media = el("div", "summary__media");
      var img = el("img"); img.src = i.image; img.alt = ""; img.width = 800; img.height = 1000; img.loading = "lazy";
      media.append(img, el("span", "summary__qty", String(i.qty)));
      var info = el("div", "summary__info");
      info.append(el("p", "summary__name", i.title), el("p", "muted", Cart.formatExact(i.unit_price) + " × " + i.qty));
      row.append(media, info, el("p", "summary__price", Cart.formatExact(i.line_total)));
      items.appendChild(row);
    });
    body.appendChild(items);

    var meta = el("div", "order__meta");
    var a = o.ship_to;
    var addr = el("address", "order__address");
    [a.firstName + " " + a.lastName, a.address1, a.address2, [a.city, a.region, a.postalCode].filter(Boolean).join(", "), COUNTRIES[a.country] || a.country]
      .filter(Boolean).forEach(function (line, n) { if (n) addr.appendChild(el("br")); addr.appendChild(document.createTextNode(line)); });
    meta.append(block("Ship to", addr), block("Method", document.createTextNode(o.shipping.label + " · " + o.shipping.detail)));
    if (o.payment) meta.append(block("Payment", document.createTextNode(o.payment.provider === "stripe" ? "Paid with Stripe (test mode)" : "Paid in demo mode (no card charged)")));

    var totals = el("dl", "summary__totals");
    totals.append(
      row2("Subtotal", Cart.formatExact(o.subtotal)),
      o.discount ? row2("Discount (" + o.discount.code + ")", "−" + Cart.formatExact(o.discount.amount)) : document.createTextNode(""),
      row2("Shipping", o.shipping.price === 0 ? "Complimentary" : Cart.formatExact(o.shipping.price))
    );
    var grand = row2("Total", Cart.formatExact(o.total));
    grand.className = "summary__grand";
    totals.appendChild(grand);
    meta.appendChild(totals);
    body.appendChild(meta);

    d.appendChild(body);
    li.appendChild(d);
    return li;
  }

  function cell(label, value) {
    var c = el("span", "order__cell");
    c.append(el("span", "eyebrow muted", label), el("span", "order__value", value));
    return c;
  }
  function statusCell(status) {
    var c = el("span", "order__cell order__cell--status");
    c.append(el("span", "eyebrow muted", "Status"), el("span", "status", STATUS[status] || status));
    return c;
  }
  function block(label, content) {
    var b = el("div", "order__block");
    b.append(el("p", "eyebrow muted", label), content);
    return b;
  }
  function row2(dt, dd) {
    var d = el("div");
    d.append(el("dt", null, dt), el("dd", null, dd));
    return d;
  }

  var year = $("year");
  if (year) year.textContent = new Date().getFullYear();
})();
