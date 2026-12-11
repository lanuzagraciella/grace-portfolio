// Payment UI for checkout step 2.
//
// Stripe mode: loads Stripe.js from js.stripe.com, initialises Checkout with the session's client
// secret and mounts the Payment Element. Card details are typed into Stripe's iframe and go
// straight to Stripe; this page never sees them.
//
// Demo mode (no Stripe keys on the server yet): shows a clearly labelled test-card form. Nothing
// typed in it leaves the browser: only the outcome of the chosen test card ("success" or
// "decline") is sent, and the server then confirms the payment through its own signed webhook.
//
//   Payment.mount(session, { element, demo, onChange }) → controller
//     onChange({ ready, canPay, total })   total is a display string such as "$119.20"
//     controller.confirm() → Promise<{ ok: true } | { ok: false, error }>
//     controller.destroy()
(function () {
  var STRIPE_JS = "https://js.stripe.com/endive/stripe.js";
  var stripeLoading = null;

  function loadStripeJs() {
    if (window.Stripe) return Promise.resolve(window.Stripe);
    if (stripeLoading) return stripeLoading;
    stripeLoading = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = STRIPE_JS;
      s.async = true;
      s.onload = function () { window.Stripe ? resolve(window.Stripe) : reject(new Error("Stripe.js did not load")); };
      s.onerror = function () { stripeLoading = null; reject(new Error("Stripe.js did not load")); };
      document.head.appendChild(s);
    });
    return stripeLoading;
  }

  var money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

  // Matches the storefront: porcelain and charcoal, square corners, Inter.
  var APPEARANCE = {
    theme: "flat",
    variables: {
      colorPrimary: "#222120",
      colorBackground: "#f7f5f0",
      colorText: "#222120",
      colorTextSecondary: "#5c5a55",
      colorDanger: "#8a2a1e",
      fontFamily: "Inter, 'Helvetica Neue', Arial, sans-serif",
      fontSizeBase: "16px",
      spacingUnit: "4px",
      borderRadius: "0px"
    },
    rules: {
      ".Input": { border: "1px solid #222120", boxShadow: "none", padding: "12px" },
      ".Input:focus": { outline: "1px solid #222120", outlineOffset: "2px", boxShadow: "none" },
      ".Label": { fontSize: "14px", marginBottom: "8px" },
      ".Tab": { border: "1px solid #222120", boxShadow: "none" },
      ".Tab--selected": { backgroundColor: "#222120", color: "#f7f5f0" }
    }
  };

  // ---- Stripe ------------------------------------------------------------------
  function mountStripe(session, opts) {
    var destroyed = false, checkout = null, paymentElement = null, actionsPromise = null;
    opts.element.replaceChildren();

    loadStripeJs().then(function (Stripe) {
      if (destroyed) return;
      var stripe = Stripe(session.publishable_key);
      checkout = stripe.initCheckoutElementsSdk({
        clientSecret: session.client_secret,
        elementsOptions: {
          appearance: APPEARANCE,
          fonts: [{ cssSrc: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500&display=swap" }]
        }
      });
      // The amount on the pay button must come from the Checkout Session itself.
      checkout.on("change", function (s) {
        if (destroyed) return;
        opts.onChange({ ready: true, canPay: !!s.canConfirm, total: s.total && s.total.total && s.total.total.amount });
      });
      paymentElement = checkout.createPaymentElement();
      paymentElement.on && paymentElement.on("ready", function () { if (!destroyed) opts.onReady && opts.onReady(); });
      paymentElement.mount(opts.element);
      actionsPromise = checkout.loadActions();
    }).catch(function () {
      if (!destroyed) opts.onError("We couldn't load the secure payment form. Check your connection and reload the page.");
    });

    return {
      confirm: function () {
        if (!actionsPromise) return Promise.resolve({ ok: false, error: "The payment form is still loading." });
        return actionsPromise.then(function (res) {
          if (!res || res.type === "error" || !res.actions) {
            return { ok: false, error: (res && res.error && res.error.message) || "The payment form couldn't start. Reload the page and try again." };
          }
          // Cards confirm in place; redirect-based methods go to Stripe and come back to return_url.
          return res.actions.confirm({ redirect: "if_required" }).then(function (r) {
            if (r && r.type === "error") return { ok: false, error: r.error.message };
            return { ok: true };
          });
        }).catch(function (e) { return { ok: false, error: (e && e.message) || "Payment failed. Please try again." }; });
      },
      destroy: function () {
        destroyed = true;
        try { if (paymentElement) paymentElement.destroy(); } catch (e) {}
        opts.element.replaceChildren();
      }
    };
  }

  // ---- Demo ---------------------------------------------------------------------
  var TEST_CARDS = { "4242424242424242": "success", "4000000000000002": "decline" };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function field(id, label, attrs, full) {
    var wrap = el("div", "field" + (full ? " field--full" : ""));
    var l = el("label", null, label); l.htmlFor = id;
    var input = el("input");
    input.id = id;
    Object.keys(attrs).forEach(function (k) { input.setAttribute(k, attrs[k]); });
    var err = el("p", "field__error"); err.id = id + "-error"; err.hidden = true;
    wrap.append(l, input, err);
    return { wrap: wrap, input: input, err: err };
  }
  function luhn(d) {
    var sum = 0;
    for (var i = 0; i < d.length; i++) {
      var n = +d[d.length - 1 - i];
      if (i % 2) { n *= 2; if (n > 9) n -= 9; }
      sum += n;
    }
    return sum % 10 === 0;
  }

  function mountDemo(session, opts) {
    var root = opts.demo;
    root.replaceChildren();

    var note = el("div", "demo-pay__note");
    note.append(
      el("p", "eyebrow", "Demo payments"),
      el("p", null, "Stripe isn't connected yet, so this form stands in for it. Use a test card — no money moves and nothing typed here leaves your browser."),
      (function () {
        var ul = el("ul", "demo-pay__cards"); ul.setAttribute("role", "list");
        [["4242 4242 4242 4242", "Payment succeeds"], ["4000 0000 0000 0002", "Card is declined"]].forEach(function (c) {
          var li = el("li");
          var b = el("button", "demo-pay__card", c[0]); b.type = "button";
          b.setAttribute("aria-label", "Use test card " + c[0] + ": " + c[1].toLowerCase());
          b.addEventListener("click", function () {
            number.input.value = c[0]; exp.input.value = exp.input.value || "12 / 34"; cvc.input.value = cvc.input.value || "123";
            zip.input.value = zip.input.value || "10001";
            [number, exp, cvc, zip].forEach(clearErr); update(); number.input.focus();
          });
          li.append(b, el("span", "muted", c[1]));
          ul.appendChild(li);
        });
        return ul;
      })(),
      el("p", "muted demo-pay__hint", "Any future expiry date and any 3-digit CVC work.")
    );

    var grid = el("div", "demo-pay__grid");
    // autocomplete="off": this is a test form; browsers shouldn't offer to fill in real cards.
    var number = field("demo-card", "Card number", { inputmode: "numeric", autocomplete: "off", placeholder: "1234 1234 1234 1234", maxlength: "23", spellcheck: "false" }, true);
    var exp = field("demo-exp", "Expiry date", { inputmode: "numeric", autocomplete: "off", placeholder: "MM / YY", maxlength: "7" });
    var cvc = field("demo-cvc", "Security code", { inputmode: "numeric", autocomplete: "off", placeholder: "CVC", maxlength: "4" });
    var zip = field("demo-zip", "ZIP / postal code", { autocomplete: "off", maxlength: "10" });
    grid.append(number.wrap, exp.wrap, cvc.wrap, zip.wrap);
    root.append(note, grid);

    function clearErr(f) { f.err.hidden = true; f.err.textContent = ""; f.wrap.classList.remove("has-error"); f.input.removeAttribute("aria-invalid"); f.input.removeAttribute("aria-describedby"); }
    function setErr(f, msg) { f.err.textContent = msg; f.err.hidden = false; f.wrap.classList.add("has-error"); f.input.setAttribute("aria-invalid", "true"); f.input.setAttribute("aria-describedby", f.err.id); }

    number.input.addEventListener("input", function () {
      var d = number.input.value.replace(/\D/g, "").slice(0, 19);
      number.input.value = d.replace(/(\d{4})(?=\d)/g, "$1 ");
      clearErr(number); update();
    });
    exp.input.addEventListener("input", function (e) {
      var d = exp.input.value.replace(/\D/g, "").slice(0, 4);
      exp.input.value = d.length > 2 ? d.slice(0, 2) + " / " + d.slice(2) : (d.length === 2 && e.inputType !== "deleteContentBackward" ? d + " / " : d);
      clearErr(exp); update();
    });
    cvc.input.addEventListener("input", function () { cvc.input.value = cvc.input.value.replace(/\D/g, "").slice(0, 4); clearErr(cvc); update(); });
    zip.input.addEventListener("input", function () { clearErr(zip); update(); });

    function filled() { return number.input.value && exp.input.value.length >= 7 && cvc.input.value.length >= 3 && zip.input.value.trim(); }
    function update() { opts.onChange({ ready: true, canPay: !!filled(), total: money.format(session.amount_total) }); }

    function validate() {
      var ok = true;
      var digits = number.input.value.replace(/\D/g, "");
      if (digits.length < 13 || !luhn(digits)) { setErr(number, "Enter a valid card number."); ok = false; }
      else if (!TEST_CARDS[digits]) { setErr(number, "In demo mode, use one of the test cards above."); ok = false; }
      var m = /^(\d{2}) \/ (\d{2})$/.exec(exp.input.value);
      var now = new Date();
      if (!m || +m[1] < 1 || +m[1] > 12) { setErr(exp, "Enter the expiry date as MM / YY."); ok = false; }
      else if (new Date(2000 + +m[2], +m[1], 1) <= new Date(now.getFullYear(), now.getMonth(), 1)) { setErr(exp, "This card has expired."); ok = false; }
      if (!/^\d{3,4}$/.test(cvc.input.value)) { setErr(cvc, "Enter the 3-digit security code."); ok = false; }
      if (!zip.input.value.trim()) { setErr(zip, "Enter your ZIP or postal code."); ok = false; }
      if (!ok) root.querySelector("[aria-invalid]").focus();
      return ok ? TEST_CARDS[digits] : null;
    }

    update();
    opts.onReady && opts.onReady();

    return {
      confirm: function () {
        var outcome = validate();
        if (!outcome) return Promise.resolve({ ok: false, error: null });
        return Auth.api("POST", "/api/checkout/sessions/" + encodeURIComponent(session.id) + "/demo-confirm", { outcome: outcome })
          .then(function (r) {
            if (r.ok) return { ok: true };
            if (r.status === 402) setErr(number, r.data.error);
            return { ok: false, error: r.data.error || "Payment failed. Please try again." };
          });
      },
      setDisabled: function (off) { [number, exp, cvc, zip].forEach(function (f) { f.input.disabled = off; }); root.querySelectorAll("button").forEach(function (b) { b.disabled = off; }); },
      destroy: function () { root.replaceChildren(); }
    };
  }

  window.Payment = {
    loadStripeJs: loadStripeJs,
    mount: function (session, opts) {
      return session.provider === "stripe" ? mountStripe(session, opts) : mountDemo(session, opts);
    }
  };
})();
