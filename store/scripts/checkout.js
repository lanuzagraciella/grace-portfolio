// Two-step checkout: 1) shipping details form, 2) review and pay, then a confirmation.
// Step 2 needs a signed-in customer. It asks the server for a payment session (the server prices
// the bag and creates a Stripe Checkout Session), mounts the payment form (scripts/payment.js),
// and confirms the payment with Stripe. The order is saved by the server only when Stripe's
// webhook confirms the payment, so after paying this page waits (#processing) until it appears.
// Steps live in the URL hash (#shipping, #review, #processing, #confirmed) so Back/Forward work.
(function () {
  var Cart = window.Cart;
  var FORM_KEY = "atelier.checkout.v1";   // sessionStorage: personal details last only for this browser session
  var ORDER_KEY = "atelier.lastOrderId.v1"; // only the id; the order itself is fetched from the server
  var PENDING_KEY = "atelier.pendingPayment.v1"; // the Checkout Session id while we wait for the webhook

  var $ = function (id) { return document.getElementById(id); };
  var form = $("shipping-form");
  var steps = { shipping: $("step-shipping"), review: $("step-review"), processing: $("step-processing"), confirmed: $("step-confirmed"), empty: $("step-empty") };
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

    Auth.me().then(renderAccountGate);
  }

  function renderAccountGate(user) {
    var place = $("place-order");
    $("auth-gate").hidden = !!user;
    place.hidden = !user;
    $("pay").hidden = !user;
    var as = $("signed-in-as");
    as.hidden = !user;
    if (user) as.textContent = "Signed in as " + user.email;
    if (!user && Auth.offline) {
      showOrderError("Can't reach the store server. Start it with npm start, then reload this page.");
    }
    if (user) preparePayment();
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

  // ---- Payment -----------------------------------------------------------------
  // One payment session per version of the order. If the bag, address, shipping method or promo
  // code changes, the old session is dropped and a new one is priced, so the amount the customer
  // confirms is always the amount on screen.
  var pay = { key: null, session: null, controller: null, busy: false, requesting: 0, pendingTimer: null };
  var payBtn = $("place-order");
  var payLabel = $("place-order-label");

  function orderBody() {
    return {
      items: Cart.lines().map(function (l) { return { product_id: l.id, qty: l.qty }; }),
      shipTo: state.shipping,
      shippingMethod: selectedMethod().id,
      // Only send a code that currently gives a discount; the server checks it again.
      discountCode: Cart.discount() ? Cart.promo().code : undefined
    };
  }
  function showOrderError(msg) {
    var err = $("order-error");
    err.textContent = msg;
    err.hidden = !msg;
    if (msg) err.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  function setPayState(stateName, total) {
    // loading → ready (enabled when the form is complete) → processing
    payBtn.classList.toggle("is-busy", stateName === "processing");
    payBtn.setAttribute("aria-busy", String(stateName === "processing" || stateName === "loading"));
    if (stateName === "loading") { payBtn.disabled = true; payLabel.textContent = "Preparing payment…"; }
    if (stateName === "processing") { payBtn.disabled = true; payLabel.textContent = "Processing payment…"; }
    if (stateName === "ready") payLabel.textContent = total ? "Pay " + total : "Pay";
  }
  function resetPayment() {
    if (pay.controller) pay.controller.destroy();
    pay.controller = null; pay.session = null; pay.key = null;
  }

  function preparePayment() {
    if (steps.review.hidden || pay.busy || !Cart.count()) return;
    var body = orderBody();
    var key = JSON.stringify(body);
    if (key === pay.key && pay.controller) return;
    resetPayment();
    pay.key = key;
    var ticket = ++pay.requesting;
    $("pay-loading").hidden = false;
    $("payment-element").hidden = true;
    $("demo-pay").hidden = true;
    setPayState("loading");

    Auth.api("POST", "/api/checkout/sessions", body).then(function (r) {
      if (ticket !== pay.requesting) return; // a newer request replaced this one
      if (!r.ok) {
        pay.key = null;
        $("pay-loading").hidden = true;
        if (r.status === 401) { Auth.me(true).then(renderAccountGate); return; }
        if (r.data.fields && r.data.fields.promo) {
          // The code stopped working (for example an admin turned it off). Take it off and show
          // the new total; a new payment session is created for it.
          var msg = r.data.fields.promo + " We've removed it from your order. Check the new total before you pay.";
          Cart.removePromo(r.data.fields.promo);
          showOrderError(msg);
          return;
        }
        showOrderError(r.data.error || "We couldn't start payment. Please try again.");
        payLabel.textContent = "Pay";
        return;
      }
      var session = r.data.session;
      pay.session = session;
      $("pay-badge").hidden = false;
      $("pay-badge").textContent = "Test mode";
      $("pay-secure-text").textContent = session.provider === "stripe"
        ? "Payments are processed by Stripe. Card details go straight to Stripe and never reach our servers."
        : "Demo payments: Stripe keys aren't connected yet. No card is charged and card details never leave this page.";
      var target = session.provider === "stripe" ? $("payment-element") : $("demo-pay");
      pay.controller = Payment.mount(session, {
        element: $("payment-element"),
        demo: $("demo-pay"),
        onReady: function () { $("pay-loading").hidden = true; target.hidden = false; },
        onChange: function (s) {
          if (pay.busy) return;
          $("pay-loading").hidden = true; target.hidden = false;
          setPayState("ready", s.total);
          payBtn.disabled = !s.canPay;
        },
        onError: function (msg) { $("pay-loading").hidden = true; showOrderError(msg); }
      });
    });
  }

  payBtn.addEventListener("click", function () {
    if (!pay.controller || !pay.session || pay.busy) return;
    showOrderError("");
    pay.busy = true;
    setPayState("processing");
    if (pay.controller.setDisabled) pay.controller.setDisabled(true);
    var session = pay.session;
    pay.controller.confirm().then(function (res) {
      if (res.ok) {
        save(PENDING_KEY, session.id);
        go("processing");
        return;
      }
      pay.busy = false;
      if (pay.controller && pay.controller.setDisabled) pay.controller.setDisabled(false);
      payBtn.disabled = false;
      setPayState("ready", payLabel.dataset.total);
      payLabel.textContent = "Pay " + money(session.amount_total);
      if (res.error) showOrderError(res.error);
    });
  });
  function money(n) { return Cart.formatExact(n); }

  // ---- Waiting for the webhook ----------------------------------------------------
  // Polls the session until the server has written the order (or the payment failed).
  function waitForOrder(sessionId) {
    clearTimeout(pay.pendingTimer);
    $("processing-busy").hidden = false;
    $("processing-problem").hidden = true;
    var started = Date.now();
    (function poll(delay) {
      pay.pendingTimer = setTimeout(function () {
        Auth.api("GET", "/api/checkout/sessions/" + encodeURIComponent(sessionId)).then(function (r) {
          if (steps.processing.hidden) return;
          var s = r.ok && r.data.session;
          if (s && s.status === "paid" && s.order) return orderPaid(s.order);
          if (s && (s.status === "failed" || s.status === "expired")) {
            drop(PENDING_KEY);
            return processingProblem(s.status === "failed" ? "There was a problem with your order" : "Your payment session expired",
              s.failure || "Nothing was charged. Review your order to try again.", Cart.count() ? "#review" : "index.html#shop");
          }
          if (r.status === 404 || r.status === 401) {
            drop(PENDING_KEY);
            return processingProblem("We couldn't find that payment", "If you were charged, your order will appear in your order history. Otherwise, review your order to try again.", "#review");
          }
          if (Date.now() - started > 90000) {
            return processingProblem("Still confirming your payment",
              "Stripe hasn't confirmed your payment yet. If it went through, your order will appear in your order history shortly — you won't be charged twice.", "account.html", "Order history");
          }
          poll(Math.min(2000, delay + 250));
        });
      }, delay);
    })(400);
  }
  function processingProblem(title, text, href, label) {
    pay.busy = false;
    $("processing-busy").hidden = true;
    $("processing-problem").hidden = false;
    $("processing-problem-title").textContent = title;
    $("processing-problem-text").textContent = text;
    var a = $("processing-problem-action");
    a.href = href; a.textContent = label || (href === "#review" ? "Review your order" : "Continue shopping");
    $("processing-problem-title").focus();
  }
  function orderPaid(order) {
    drop(PENDING_KEY);
    save(ORDER_KEY, order.id);
    confirmedOrder = order;
    drop(FORM_KEY);
    placing = true;   // don't let the cart-cleared event route to the empty state
    resetPayment();
    pay.busy = false;
    Cart.clear();
    placing = false;
    go("confirmed");
  }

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
    var p = o.payment;
    $("confirmed-payment").textContent = !p ? "Payment was simulated: no card was charged, and nothing will ship."
      : p.provider === "stripe" ? "Paid with Stripe in test mode (" + p.reference.slice(0, 14) + "…). No real money moved, and nothing will ship."
      : "Paid in demo mode: no card was charged, and nothing will ship. Add Stripe keys to take test payments through Stripe.";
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
    indicator.hidden = name === "confirmed" || name === "empty" || name === "processing";
    var order = ["shipping", "review"];
    indicator.querySelectorAll(".steps__item").forEach(function (li) {
      var i = order.indexOf(li.dataset.step), cur = order.indexOf(name);
      li.classList.toggle("is-done", i < cur);
      if (i === cur) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    });
    summary.hidden = name === "empty";
    if (name !== "review" && name !== "processing" && !pay.busy) resetPayment();
    document.title = ({ shipping: "Shipping", review: "Review and pay", processing: "Confirming payment", confirmed: "Order received", empty: "Your bag is empty" })[name] + " — Halden";
  }

  var firstRoute = true;
  function route() {
    var step = (location.hash || "#shipping").slice(1);
    var lastOrderId = load(ORDER_KEY);
    var pendingId = load(PENDING_KEY);

    if (step === "processing" && pendingId) {
      show("processing");
      waitForOrder(pendingId);
      return focusStep("processing");
    }
    clearTimeout(pay.pendingTimer);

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

  // Coming back from Stripe (redirect-based payment methods): ?session_id=cs_...#processing
  (function () {
    var params = new URLSearchParams(location.search);
    var sid = params.get("session_id");
    if (sid && /^cs_[A-Za-z0-9_]+$/.test(sid)) {
      save(PENDING_KEY, sid);
      history.replaceState(null, "", location.pathname + "#processing");
    }
  })();

  window.addEventListener("hashchange", route);
  // Bag changed (another tab, or a live price/stock update): refresh the numbers in place.
  // Only re-route when the bag became empty, so nobody loses their place in the form.
  Cart.subscribe(function () {
    if (placing || !steps.confirmed.hidden) return;
    if (!Cart.count()) return route();
    if (!steps.empty.hidden) return route();
    renderShippingOptions();
    renderSummary();
    if (!steps.review.hidden && !pay.busy) renderReview();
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
