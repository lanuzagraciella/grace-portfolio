// Client side of accounts: talks to /api/auth/*, and updates the account link in the nav.
// The session lives in an HttpOnly cookie, so this script never sees or stores a token.
(function () {
  var mePromise = null;

  function api(method, path, body) {
    return fetch(path, {
      method: method,
      credentials: "same-origin",
      headers: body !== undefined ? { "Content-Type": "application/json" } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined
    }).then(function (res) {
      if (res.status === 204) return { ok: true, status: 204, data: {} };
      return res.json().catch(function () { return {}; }).then(function (data) {
        return { ok: res.ok, status: res.status, data: data };
      });
    }, function () {
      // Network failure, or the page was opened from disk without the server.
      Auth.offline = true;
      return { ok: false, status: 0, data: { error: "Can't reach the store server. Start it with npm start, then reload." } };
    });
  }

  // Only same-site page paths like "checkout.html#review" are allowed as a redirect target,
  // so a crafted link can't bounce someone to another site after they sign in.
  function safeNext(value, fallback) {
    return /^[a-z0-9-]+\.html(#[a-z0-9-]+)?$/i.test(value || "") ? value : (fallback || "account.html");
  }

  var Auth = {
    offline: false,
    api: api,
    safeNext: safeNext,
    me: function (fresh) {
      if (!mePromise || fresh) {
        mePromise = api("GET", "/api/auth/me").then(function (r) { return r.ok ? r.data.user : null; });
      }
      return mePromise;
    },
    signup: function (data) { return api("POST", "/api/auth/signup", data).then(remember); },
    login: function (data) { return api("POST", "/api/auth/login", data).then(remember); },
    logout: function () {
      return api("POST", "/api/auth/logout", {}).then(function () { mePromise = Promise.resolve(null); renderNav(null); });
    },
    firstName: function (user) { return user ? String(user.name).trim().split(/\s+/)[0] : ""; }
  };
  function remember(r) {
    if (r.ok) { mePromise = Promise.resolve(r.data.user); renderNav(r.data.user); }
    return r;
  }
  window.Auth = Auth;

  // ---- Nav account link ---------------------------------------------------------
  function renderNav(user) {
    document.querySelectorAll("[data-account-link]").forEach(function (a) {
      a.classList.toggle("is-signed-in", !!user);
      a.setAttribute("aria-label", user ? "Your account, signed in as " + user.name : "Account: sign in or create an account");
      var label = a.querySelector("[data-account-label]");
      if (label) label.textContent = user ? Auth.firstName(user) : "Account";
    });
    // Convenience link only: the server still checks the role on every admin request.
    document.querySelectorAll("[data-admin-link]").forEach(function (a) {
      a.hidden = !(user && user.role === "admin");
    });
  }
  Auth.me().then(renderNav);
})();
