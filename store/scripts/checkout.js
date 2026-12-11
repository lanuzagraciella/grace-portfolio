// Two-step checkout: 1) shipping details form, 2) order review, then a confirmation.
// "Place order" needs a signed-in customer. It sends product ids, quantities and the address to
// the server, which prices the order, saves it to that customer with a tracking number, and
// returns it. Payment is simulated: no gateway is called.
// Steps live in the URL hash (#shipping, #review, #confirmed) so Back/Forward work.
(function () {
  var Cart = window.Cart;
  var FORM_KEY = "atelier.checkout.v1";   // sessionStorage: personal details last only for this browser session
  var ORDER_KEY = "atelier.lastOrderId.v1"; // only the id; the order itself is fetched from the server

  var $ = function (id) { return document.getElementById(id); };
  var form = $("shipping-form");
  var steps = { shipping: $("step-shipping"), review: $("step-review"), confirmed: $("step-confirmed"), empty: $("step-empty") };
  var summary = $("summary");
  var summaryDetails = $("summary-details");

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function load(key) { try { return JSON.parse(sessionStorage.getItem(key)) || null; } catch (e) { return null; } }
  function save(key, v) { try { sessionStorage.setItem(key, JSON.stringify(v)); } catch (e) {} }
  function drop(key) { try { sessionStorage.removeItem(key); } catch (e) {} }

  // ---- Form state ------------------------------------------------------------
  var FIELDS = ["email", "phone", "firstName", "lastName", "country", "address1", "address2", "city", "region", "postalCode"];
  var MESSAGES = {
    email: { valueMissing: "Enter your email address.", typeMismatch: "Enter an email address like name@example.com." },
    firstName: { valueMissing: "Enter your first name." },
    lastName: { valueMissing: "Enter your last name." },
    address1: { valueMissing: "Enter your street address." },
    city: { valueMissing: "Enter your city." },
    postalCode: { valueMissing: "Enter your postal code." }
  };
  var NO_POSTAL_CODES = ["AE"];

  var state = load(FORM_KEY) || { shipping: {}, method: "standard" };

  // Signed-in customers get their name and email filled in (only into empty fields).
  Auth.me().then(function (user) {
    if (!user) return;
    var parts = String(user.name).trim().split(/\s+/);
    var fill = { email: user.email, firstName: parts[0], lastName: parts.slice(1).join(" ") };
    Object.keys(fill).forEach(function (k) {
      if (fill[k] && !form.elements[k].value && !state.shipping[k]) form.elements[k].value = fill[k];
    });
    readForm();
  });

  function restoreForm() {
    FIELDS.forEach(function (name) {
      if (state.shipping[name] != null) form.elements[name].value = state.shipping[name];
    });
    syncPostalRequirement();
  }
  function readForm() {
    var data = {};
    FIELDS.forEach(function (name) { data[name] = form.elements[name].value.trim(); });
    var checked = form.querySelector('input[name="method"]:checked');
    state.shipping = data;
    state.method = checked ? checked.value : "standard";
    save(FORM_KEY, state);
  }
  function syncPostalRequirement() {
    var optional = NO_POSTAL_CODES.indexOf(form.elements.country.value) !== -1;
    form.elements.postalCode.required = !optional;
    form.querySelector("[data-postal-optional]").hidden = !optional;
    if (optional) setError(form.elements.postalCode, "");
  }

  // ---- Validation ------------------------------------------------------------
  function setError(input, msg) {
    var field = input.closest(".field");
    var id = input.id + "-error";
    var err = $(id);
    if (!err) {
      err = el("p", "field__error");
      err.id = id;
      field.appendChild(err);
    }
    err.textContent = msg;
    err.hidden = !msg;
    field.classList.toggle("has-error", !!msg);
    if (msg) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
    var hint = field.querySelector(".field__hint");
    var ids = [hint && hint.id, msg ? id : null].filter(Boolean).join(" ");
    if (ids) input.setAttribute("aria-describedby", ids); else input.removeAttribute("aria-describedby");
  }
  function messageFor(input) {
    if (input.validity.valid) return "";
    var m = MESSAGES[input.name] || {};
    for (var k in m) if (input.validity[k]) return m[k];
    return input.validationMessage;
  }
  function validateField(input) {
    var msg = messageFor(input);
    setError(input, msg);
    return !msg;
  }
  function validateAll() {
    var invalid = [];
    FIELDS.forEach(function (name) {
      var input = form.elements[name];
      if (!validateField(input)) invalid.push(input);
    });
    var sumEl = $("error-summary");
    if (invalid.length) {
      sumEl.textContent = invalid.length === 1 ? "Please check the highlighted field." : "Please check the " + invalid.length + " highlighted fields.";
      sumEl.hidden = false;
      invalid[0].focus();
    } else {
      sumEl.hidden = true;
    }
    return !invalid.length;
  }
  function isSavedValid() {
    // Re-check saved data against the form's rules without showing errors.
    restoreForm();
    return FIELDS.every(function (name) { return form.elements[name].validity.valid; });
  }

  // Hints get ids so aria-describedby can reference them
  form.querySelectorAll(".field__hint").forEach(function (h, i) {
    h.id = h.id || "hint-" + i;
    var input = h.closest(".field").querySelector("input, select");
    input.setAttribute("aria-describedby", h.id);
  });

  // Validate a field once the user leaves it; after that, re-check as they type.
  form.addEventListener("focusout", function (e) {
    if (e.target.name && MESSAGES[e.target.name] && e.target.value) { e.target.dataset.touched = "1"; validateField(e.target); }
  });
  form.addEventListener("input", function (e) {
    if (e.target.dataset && e.target.dataset.touched) validateField(e.target);
    readForm();
  });
  form.addEventListener("change", function (e) {
    if (e.target.name === "country") syncPostalRequirement();
    if (e.target.name === "method") renderSummary();
    readForm();
  });
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!validateAll()) return;
    readForm();
    go("review");
  });

  // ---- Shipping options ------------------------------------------------------
  function selectedMethod() {
    var opts = Cart.shippingOptions();
    return opts.filter(function (o) { return o.id === state.method; })[0] || opts[0];
  }
  function renderShippingOptions() {
    var wrap = $("shipping-options");
    var opts = Cart.shippingOptions();
    wrap.replaceChildren.apply(wrap, opts.map(function (o) {
      var label = el("label", "option");
      var input = el("input");
      input.type = "radio"; input.name = "method"; input.value = o.id;
      input.checked = o.id === selectedMethod().id;
      var text = el("span", "option__text");
      text.append(el("span", "option__label", o.label), el("span", "option__detail muted", o.detail));
      label.append(input, text, el("span", "option__price", o.price === 0 ? "Complimentary" : Cart.formatExact(o.price)));
      return label;
    }));
  }

  // ---- Order summary (sidebar) --------------------------------------------------
  function renderSummary(order) {
    var lines = order ? order.lines : Cart.lines().map(function (l) {
      return { title: l.product.title, image: l.product.image, qty: l.qty, lineTotal: l.lineTotal };
    });
    var subtotal = order ? order.subtotal : Cart.subtotal();
    var ship = order ? order.shipping : selectedMethod();
    // A placed order shows the discount the server applied; before that, the live estimate.
    var discount = order ? order.discount : (Cart.discount() ? { code: Cart.promo().code, amount: Cart.discount() } : null);
    var off = discount ? discount.amount : 0;
    var total = order ? order.total : Math.round((subtotal - off + ship.price) * 100) / 100;

    $("sum-discount-row").hidden = !off;
    if (off) {
      $("sum-discount-code").textContent = "(" + discount.code + ")";
      $("sum-discount").textContent = "−" + Cart.formatExact(off);
    }
    // The code can't be changed once the order is placed.
    $("summary-promo").hidden = !!order;

    var list = $("summary-list");
    list.replaceChildren.apply(list, lines.map(function (l) {
      var li = el("li", "summary__item");
      var media = el("div", "summary__media");
      var img = el("img"); img.src = l.image; img.alt = ""; img.width = 800; img.height = 1000;
      media.append(img, el("span", "summary__qty", String(l.qty)));
      var t = el("div", "summary__info");
      t.append(el("p", "summary__name", l.title), el("p", "muted", "Qty " + l.qty));
      li.append(media, t, el("p", "summary__price", Cart.formatExact(l.lineTotal)));
      return li;
    }));
    $("sum-subtotal").textContent = Cart.formatExact(subtotal);
    $("sum-shipping").textContent = ship.price === 0 ? "Complimentary" : Cart.formatExact(ship.price);
    $("sum-total").textContent = Cart.formatExact(total);
    $("summary-toggle-total").textContent = Cart.formatExact(total);
    summary.querySelector(".summary__edit").hidden = !!order;
  }

  // ---- Review ------------------------------------------------------------------
  function countryName(code) {
    var opt = form.elements.country.querySelector('option[value="' + code + '"]');
    return opt ? opt.textContent : code;
  }
  function renderReview() {
    var s = state.shipping;
    var contact = $("review-contact");
    contact.replaceChildren(document.createTextNode(s.email));
    if (s.phone) { contact.appendChild(el("br")); contact.appendChild(document.createTextNode(s.phone)); }

    var lines = [
      s.firstName + " " + s.lastName,
      s.address1,
      s.address2,
      [s.city, s.region, s.postalCode].filter(Boolean).join(", "),
      countryName(s.country)
    ].filter(Boolean);
    var addr = $("review-address");
    addr.replaceChildren();
    lines.forEach(function (l, i) { if (i) addr.appendChild(el("br")); addr.appendChild(document.createTextNode(l)); });

    var m = selectedMethod();
    $("review-method").textContent = m.label + " · " + m.detail + " · " + (m.price === 0 ? "Complimentary" : Cart.formatExact(m.price));

    $("order-error").hidden = true;
    Auth.me().then(renderAccountGate);
  }

  function renderAccountGate(user) {
    var place = $("place-order");
    $("auth-gate").hidden = !!user;
    place.hidden = !user;
    var as = $("signed-in-as");
    as.hidden = !user;
    if (user) as.textContent = "Signed in as " + user.email;
    if (!user && Auth.offline) {
      $("order-error").textContent = "Can't reach the store server. Start it with npm start, then reload this page.";
      $("order-error").hidden = false;
    }
  }

  document.querySelectorAll("[data-edit]").forEach(function (b) {
    b.addEventListener("click", function () {
      var target = b.getAttribute("data-edit");
      go("shipping", function () {
        var f = target === "shipping" ? form.querySelector('input[name="method"]:checked') : form.elements[target];
        if (f) { f.focus(); f.scrollIntoView({ block: "center" }); }
      });
    });
  });
  document.querySelectorAll("[data-goto]").forEach(function (b) {
    b.addEventListener("click", function () { go(b.getAttribute("data-goto")); });
  });

  // ---- Place order (simulated payment) -------------------------------------------
  $("place-order").addEventListener("click", function () {
    var lines = Cart.lines();
    if (!lines.length) return route();
    var btn = this;
    var err = $("order-error");
    err.hidden = true;
    btn.disabled = true;
    btn.textContent = "Placing order…";

    Auth.api("POST", "/api/orders", {
      items: lines.map(function (l) { return { product_id: l.id, qty: l.qty }; }),
      shipTo: state.shipping,
      shippingMethod: selectedMethod().id,
      // Only send a code that currently gives a discount; the server checks it again.
      discountCode: Cart.discount() ? Cart.promo().code : undefined
    }).then(function (r) {
      btn.disabled = false;
      btn.textContent = "Place order";
      if (r.ok) {
        save(ORDER_KEY, r.data.order.id);
        confirmedOrder = r.data.order;
        drop(FORM_KEY);
        placing = true;   // don't let the cart-cleared event route to the empty state
        Cart.clear();
        placing = false;
        go("confirmed");
        return;
      }
      if (r.status === 401) { Auth.me(true).then(renderAccountGate); return; }
      if (r.data.fields && r.data.fields.promo) {
        // The code stopped working (for example an admin turned it off). Take it off, show the
        // new total, and let the shopper decide: nothing is charged at a price they haven't seen.
        Cart.removePromo(r.data.fields.promo);
        err.textContent = r.data.fields.promo + " We've removed it from your order. Check the new total, then place your order again.";
        err.hidden = false;
        err.scrollIntoView({ block: "center" });
        return;
      }
      err.textContent = r.data.error || "We couldn't place your order. Please try again.";
      if (r.data.fields) err.textContent += " (" + Object.keys(r.data.fields).join(", ") + ")";
      err.hidden = false;
      err.scrollIntoView({ block: "center" });
    });
  });
  var confirmedOrder = null;

  // Server orders use items/line_total; the summary sidebar uses lines/lineTotal.
  function summaryFromOrder(o) {
    return {
      lines: o.items.map(function (i) { return { title: i.title, image: i.image, qty: i.qty, lineTotal: i.line_total }; }),
      subtotal: o.subtotal,
      discount: o.discount,
      total: o.total,
      shipping: o.shipping
    };
  }
  function renderConfirmed(o) {
    $("confirmed-number").textContent = "Order " + o.order_number;
    $("confirmed-title").textContent = "Thank you, " + o.ship_to.firstName + ".";
    $("confirmed-text").textContent = "Your order is confirmed and saved to your account. A confirmation would go to " + o.email + " once email is connected.";
    $("confirmed-tracking").textContent = o.tracking_number;
    $("confirmed-tracking-block").hidden = false;
    $("confirmed-history").href = "account.html#order-" + o.order_number;
    renderSummary(summaryFromOrder(o));
  }

  // ---- Routing ----------------------------------------------------------------
  var afterRender = null;
  var placing = false;
  function go(step, then) {
    afterRender = then || null;
    if (location.hash === "#" + step) route();
    else location.hash = step;
  }

  function show(name) {
    Object.keys(steps).forEach(function (k) { steps[k].hidden = k !== name; });
    var indicator = $("steps");
    indicator.hidden = name === "confirmed" || name === "empty";
    var order = ["shipping", "review"];
    indicator.querySelectorAll(".steps__item").forEach(function (li) {
      var i = order.indexOf(li.dataset.step), cur = order.indexOf(name);
      li.classList.toggle("is-done", i < cur);
      if (i === cur) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    });
    summary.hidden = name === "empty";
    document.title = ({ shipping: "Shipping", review: "Review order", confirmed: "Order received", empty: "Your bag is empty" })[name] + " — Atelier";
  }

  var firstRoute = true;
  function route() {
    var step = (location.hash || "#shipping").slice(1);
    var lastOrderId = load(ORDER_KEY);

    if (step === "confirmed" && lastOrderId) {
      show("confirmed");
      if (confirmedOrder && confirmedOrder.id === lastOrderId) {
        renderConfirmed(confirmedOrder);
        return focusStep("confirmed");
      }
      // After a refresh: fetch it again. The server only returns it to the customer who placed it.
      Auth.api("GET", "/api/orders/" + encodeURIComponent(lastOrderId)).then(function (r) {
        if (r.ok) { confirmedOrder = r.data.order; renderConfirmed(confirmedOrder); focusStep("confirmed"); }
        else { drop(ORDER_KEY); history.replaceState(null, "", "#shipping"); route(); }
      });
      return;
    }

    if (!Cart.count()) { show("empty"); return focusStep("empty"); }

    renderShippingOptions();
    renderSummary();

    if (step === "review" && isSavedValid()) {
      show("review");
      renderReview();
      return focusStep("review");
    }

    if (step !== "shipping") { history.replaceState(null, "", "#shipping"); }
    show("shipping");
    restoreForm();
    focusStep("shipping");
  }

  function focusStep(name) {
    var cb = afterRender; afterRender = null;
    if (firstRoute) { firstRoute = false; if (cb) cb(); return; } // don't steal focus on page load
    window.scrollTo(0, 0);
    if (cb) cb(); else steps[name].querySelector("h1").focus();
  }

  window.addEventListener("hashchange", route);
  // Bag changed (another tab, or a live price/stock update): refresh the numbers in place.
  // Only re-route when the bag became empty, so nobody loses their place in the form.
  Cart.subscribe(function () {
    if (placing || !steps.confirmed.hidden) return;
    if (!Cart.count()) return route();
    if (!steps.empty.hidden) return route();
    renderShippingOptions();
    renderSummary();
    if (!steps.review.hidden) renderReview();
  });

  Cart.mountPromo($("summary-promo"));

  // Summary: open on desktop, collapsible on small screens
  var mq = window.matchMedia("(min-width: 64rem)");
  function syncSummary() { summaryDetails.open = mq.matches; }
  mq.addEventListener("change", syncSummary);
  syncSummary();

  var year = $("year");
  if (year) year.textContent = new Date().getFullYear();

  route();
})();
