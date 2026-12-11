// Sign-in and sign-up pages. Both use one form handler; data-auth-form says which.
(function () {
  var form = document.querySelector("[data-auth-form]");
  if (!form) return;
  var mode = form.getAttribute("data-auth-form");
  var params = new URLSearchParams(location.search);
  var rawNext = params.get("next");
  var next = Auth.safeNext(rawNext, "account.html");

  // Coming from checkout: explain that nothing is lost, and keep ?next on the switch link.
  if (rawNext && next === rawNext) {
    if (/^checkout\.html/.test(next)) {
      document.querySelectorAll(".auth__intro").forEach(function (p) { p.hidden = !p.hasAttribute("data-next-message"); });
    }
    document.querySelectorAll("[data-keep-next]").forEach(function (a) {
      a.href = a.getAttribute("href") + "?next=" + encodeURIComponent(next);
    });
  }

  // Already signed in? Go straight on.
  Auth.me().then(function (user) { if (user) location.replace(next); });

  var summary = form.querySelector("[data-form-error]");
  var submit = form.querySelector('button[type="submit"]');

  // Password show/hide
  form.querySelectorAll(".password__toggle").forEach(function (b) {
    b.addEventListener("click", function () {
      var input = document.getElementById(b.getAttribute("aria-controls"));
      var show = input.type === "password";
      input.type = show ? "text" : "password";
      b.textContent = show ? "Hide" : "Show";
      b.setAttribute("aria-pressed", String(show));
    });
  });

  function setError(input, msg) {
    var field = input.closest(".field");
    var id = input.id + "-error";
    var err = document.getElementById(id);
    if (!err) { err = document.createElement("p"); err.className = "field__error"; err.id = id; field.appendChild(err); }
    err.textContent = msg || "";
    err.hidden = !msg;
    field.classList.toggle("has-error", !!msg);
    if (msg) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
    var hint = field.querySelector(".field__hint");
    var ids = [hint && hint.id, msg ? id : null].filter(Boolean).join(" ");
    if (ids) input.setAttribute("aria-describedby", ids); else input.removeAttribute("aria-describedby");
  }

  var MESSAGES = {
    name: { valueMissing: "Enter your name." },
    email: { valueMissing: "Enter your email address.", typeMismatch: "Enter an email address like name@example.com." },
    password: mode === "signup"
      ? { valueMissing: "Choose a password.", tooShort: "Use at least 8 characters." }
      : { valueMissing: "Enter your password." }
  };
  function validate(input) {
    var msg = "";
    if (!input.validity.valid) {
      var m = MESSAGES[input.name] || {};
      for (var k in m) if (input.validity[k]) { msg = m[k]; break; }
      msg = msg || input.validationMessage;
    }
    setError(input, msg);
    return !msg;
  }
  // minlength only reports tooShort after user edits, so check length directly too
  function validateAll() {
    var bad = [];
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name) return;
      var ok = validate(el);
      if (ok && el.name === "password" && mode === "signup" && el.value.length < 8) { setError(el, MESSAGES.password.tooShort); ok = false; }
      if (!ok) bad.push(el);
    });
    return bad;
  }

  form.addEventListener("focusout", function (e) { if (e.target.name && e.target.value) validate(e.target); });
  form.addEventListener("input", function (e) { if (e.target.getAttribute("aria-invalid")) validate(e.target); });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    summary.hidden = true;
    var bad = validateAll();
    if (bad.length) { bad[0].focus(); return; }

    var data = {};
    Array.prototype.forEach.call(form.elements, function (el) { if (el.name) data[el.name] = el.value; });

    submit.disabled = true;
    var label = submit.textContent;
    submit.textContent = mode === "signup" ? "Creating account…" : "Signing in…";

    (mode === "signup" ? Auth.signup(data) : Auth.login(data)).then(function (r) {
      if (r.ok) { location.replace(next); return; }
      submit.disabled = false;
      submit.textContent = label;
      summary.textContent = r.data.error || "Something went wrong. Please try again.";
      summary.hidden = false;
      var fields = r.data.fields || {};
      var first = null;
      Object.keys(fields).forEach(function (name) {
        var input = form.elements[name];
        if (input) { setError(input, fields[name]); first = first || input; }
      });
      (first || form.elements.email).focus();
      if (mode === "login") form.elements.password.value = "";
    });
  });
})();
