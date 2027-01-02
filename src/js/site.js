/* Beer League Legends site. No dependencies. Everything degrades: without JS the
   forms post straight to Buttondown and media links open the files directly. */
(() => {
  "use strict";
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------------- Google Analytics, through Google Tag Manager ---------------- */
  // Google's own snippet, kept in this file because the Content-Security-Policy allows nothing
  // inline. It loads once the page has finished, so it never slows the signup form down, and not
  // in automated browsers or on a local copy of the site. No ads run here, so everything to do with ads is off; where the law
  // wants a yes before analytics cookies (Europe, the UK, Switzerland), it runs without them.
  const googleTag = (document.currentScript && document.currentScript.dataset.googleTag) || "";
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  if (googleTag && !navigator.webdriver && !/^(localhost$|127\.|\[::1\])/.test(location.hostname)) {
    const off = { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" };
    gtag("consent", "default", {
      ...off, analytics_storage: "denied",
      region: ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "IS", "LI", "NO", "GB", "CH"],
    });
    gtag("consent", "default", { ...off, analytics_storage: "granted" });
    const load = () => {
      gtag("js", new Date()); // last: the first page view goes out on this, campaign and all
      const s = document.createElement("script");
      s.async = true;
      s.src = "https://www.googletagmanager.com/gtm.js?id=" + encodeURIComponent(googleTag);
      document.head.append(s);
    };
    if (document.readyState === "complete") load();
    else window.addEventListener("load", load, { once: true });
  }

  // What Google Analytics can't see by itself: which form somebody signed up on, a team
  // signing up, and which video got played (once a page). Never anything a visitor typed.
  const track = (name, params) => gtag("event", name, params);
  const videosPlayed = new Set();
  function trackVideo(src) {
    const name = String(src || "").split("/").pop().replace(/\.\w+$/, "");
    if (!name || videosPlayed.has(name)) return;
    videosPlayed.add(name);
    track("video_start", { video_title: name, video_provider: "site" });
  }

  /* ---------------- campaign tagging (physical vs digital) ---------------- */
  // Remember where this visitor came from for 30 days: a campaign link's UTM tags, the
  // poster's QR code (/poster), or an outside site. A direct visit keeps what was there, so
  // someone who scans the poster and signs up days later from the home page still counts
  // as the poster. The Worker turns this into Buttondown's UTM fields (worker/index.js).
  const ATTR_KEY = "bll-attr";
  const ATTR_DAYS = 30;
  (() => {
    const q = new URLSearchParams(location.search);
    const utm = {};
    ["utm_source", "utm_medium", "utm_campaign"].forEach((k) => { const v = (q.get(k) || "").trim(); if (v) utm[k] = v.slice(0, 60); });
    let ref = "";
    try { const r = document.referrer ? new URL(document.referrer) : null; if (r && r.host !== location.host && /^https?:$/.test(r.protocol)) ref = r.host; } catch (_) {}
    let next = null;
    if (Object.keys(utm).length) next = { ...utm, landing: location.pathname };
    else if (location.pathname === "/poster") next = { landing: "/poster" };
    else if (ref) next = { ref, landing: location.pathname };
    if (next) { next.t = Date.now(); try { localStorage.setItem(ATTR_KEY, JSON.stringify(next)); } catch (_) {} }
    // tidy the address bar so a copied link doesn't carry this visitor's campaign (Google
    // Analytics reads campaigns from the address, so it's told about this one first)
    if (Object.keys(utm).length && history.replaceState) {
      gtag("set", {
        ...(utm.utm_source && { campaign_source: utm.utm_source }),
        ...(utm.utm_medium && { campaign_medium: utm.utm_medium }),
        ...(utm.utm_campaign && { campaign_name: utm.utm_campaign }),
      });
      ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"].forEach((k) => q.delete(k));
      const rest = q.toString();
      history.replaceState(history.state, "", location.pathname + (rest ? "?" + rest : "") + location.hash);
    }
  })();
  function campaign() {
    const out = { page: location.pathname };
    try {
      const a = JSON.parse(localStorage.getItem(ATTR_KEY) || "null");
      if (a && Date.now() - a.t < ATTR_DAYS * 864e5) ["utm_source", "utm_medium", "utm_campaign", "ref", "landing"].forEach((k) => { if (a[k]) out[k] = a[k]; });
    } catch (_) {}
    return out;
  }

  /* ---------------- visit count (the owner's dashboard) ---------------- */
  // One small ping per view of the home page or the devlog, so the dashboard can show
  // poster traffic next to everything else. No cookies and nothing about the visitor is
  // sent: the Worker counts each visitor once per half hour and skips bots. Not sent from
  // /poster (it counts its own scans), by anyone who came by the poster in the last 30 days
  // (they're poster traffic), or by automated browsers.
  (() => {
    if (navigator.webdriver || !/^\/(devlog\/([a-z0-9-]+\/)?)?$/.test(location.pathname)) return;
    try {
      const r = document.referrer ? new URL(document.referrer) : null;
      if (r && r.host === location.host && /^\/poster\/?$/.test(r.pathname)) return;
    } catch (_) {}
    if (campaign().landing === "/poster") return;
    const send = () => {
      try {
        fetch("/api/visit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: location.pathname }), keepalive: true }).catch(() => {});
      } catch (_) {}
    };
    if (document.prerendering) document.addEventListener("prerenderingchange", send, { once: true });
    else send();
  })();

  /* ---------------- signup ---------------- */
  // We validate inline (with typo suggestions), then POST the email to our Worker
  // (/api/subscribe), which adds it through Buttondown's API: no popup, no confirmation
  // email, and "You're subscribed" right here. See the submit handler for the fallback.
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const DOMAIN_FIXES = {
    "gmial.com": "gmail.com", "gamil.com": "gmail.com", "gmai.com": "gmail.com", "gmail.co": "gmail.com",
    "gmail.con": "gmail.com", "gnail.com": "gmail.com", "gmaill.com": "gmail.com", "yahooo.com": "yahoo.com",
    "yaho.com": "yahoo.com", "yahoo.con": "yahoo.com", "hotmial.com": "hotmail.com", "hotmail.con": "hotmail.com",
    "outlok.com": "outlook.com", "outlook.con": "outlook.com", "iclod.com": "icloud.com", "icloud.con": "icloud.com",
  };

  function validate(input) {
    const v = input.value.trim();
    if (!v) return { ok: false, msg: "Enter your email and we'll tell you when it's out." };
    if (!EMAIL_RE.test(v)) return { ok: false, msg: "That doesn't look like an email address. Check for typos?" };
    const domain = v.split("@")[1].toLowerCase();
    if (DOMAIN_FIXES[domain]) return { ok: false, fix: v.split("@")[0] + "@" + DOMAIN_FIXES[domain] };
    return { ok: true, value: v };
  }

  function showFieldError(form, input, result) {
    const msg = $("#" + input.id + "-msg", form);
    input.setAttribute("aria-invalid", "true");
    msg.textContent = "";
    if (result.fix) {
      msg.append("Did you mean ");
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = result.fix;
      b.addEventListener("click", () => { input.value = result.fix; clearFieldError(form, input); input.focus(); });
      msg.append(b, "?");
    } else {
      msg.textContent = result.msg;
    }
  }
  function clearFieldError(form, input) {
    input.removeAttribute("aria-invalid");
    const msg = $("#" + input.id + "-msg", form);
    if (msg) msg.textContent = "";
  }

  let trackedConversion = false;
  function trackConversion() {
    // Cloudflare Web Analytics has no custom events, but it records History API
    // navigations as page views. /thanks/ is also a real page, so a reload works.
    if (trackedConversion || location.pathname === "/thanks/") return;
    trackedConversion = true;
    try {
      history.pushState({ bll: "thanks" }, "", "/thanks/");
      document.title = "You're on the list · Beer League Legends";
    } catch (_) { /* ignore */ }
  }

  const LAUNCH = document.documentElement.dataset.launch || "February 2027";
  const DONE_COPY = {
    subscribed: ["You're subscribed", "Updates will go to ", ", including one on launch day in " + LAUNCH + ". Nothing to confirm."],
    already: ["Already on the list", "", " is already signed up for updates."],
    pending: ["One more step", "Buttondown sent a confirmation link to ", ". Tap it to start getting updates."],
  };

  function showDone(form, email, status) {
    const box = form.closest(".signup") || form.parentElement;
    const done = $(".signup-done", box);
    const [title, before, after] = DONE_COPY[status] || DONE_COPY.subscribed;
    $(".js-done-title", done).textContent = title;
    const copy = $(".js-done-copy", done);
    const strong = document.createElement("strong");
    strong.textContent = email;
    copy.replaceChildren(before, strong, after);
    $$(".js-feedback-email", box).forEach((i) => { i.value = email; });
    form.classList.add("is-sent");
    form.hidden = true;
    done.hidden = false;
    done.focus({ preventScroll: true });
    done.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "nearest" });
    if (status !== "already") track("sign_up", { method: form.dataset.form || "site" });
    trackConversion();
    signedUp = true;
    updateCta();
    try { localStorage.setItem("bll-signed-up", "1"); sessionStorage.setItem("bll-email", email); } catch (_) {}
  }

  // Signups go through our Worker (/api/subscribe -> Buttondown's API), so the visitor
  // stays on the page and sees "You're subscribed" right here. If the Worker can't do it
  // (no API key yet, Buttondown hiccup), the form falls back to Buttondown's own embed
  // endpoint in this tab, which is also what happens without JavaScript.
  $$(".js-signup").forEach((form) => {
    const input = $('input[type="email"]', form);
    const button = $('button[type="submit"]', form);
    let warnedFix = null;

    input.addEventListener("input", () => { if (input.hasAttribute("aria-invalid")) clearFieldError(form, input); });
    input.addEventListener("blur", () => {
      if (!input.value.trim()) return;
      const r = validate(input);
      if (!r.ok && !r.fix) showFieldError(form, input, r);
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (form.classList.contains("is-sent") || form.classList.contains("is-sending")) return;
      const r = validate(input);
      // A typo suggestion is shown once; submitting again sends what they typed.
      if (!r.ok && !(r.fix && warnedFix === input.value.trim())) {
        if (r.fix) warnedFix = input.value.trim();
        showFieldError(form, input, r);
        input.focus();
        return;
      }
      if (!navigator.onLine) {
        showFieldError(form, input, { msg: "You look offline. Check your connection and try again." });
        return;
      }
      clearFieldError(form, input);
      const email = input.value.trim();
      input.value = email;

      form.classList.add("is-sending");
      const label = button.textContent;
      button.textContent = "Signing you up...";
      let res = null;
      try {
        const resp = await fetch("/api/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, source: form.dataset.form || "", ...campaign() }) });
        res = await resp.json().catch(() => null);
      } catch (_) { res = null; }
      form.classList.remove("is-sending");
      button.textContent = label;

      if (res && res.ok) { showDone(form, email, res.status); return; }
      const msgs = {
        email: "That doesn't look like an email address. Check for typos?",
        slow: "That's a lot of signups from one place. Give it a few minutes and try again.",
        closed: "Signups are paused for a moment. Please try again soon.",
      };
      if (res && !res.fallback && msgs[res.error]) { showFieldError(form, input, { msg: msgs[res.error] }); input.focus(); return; }

      // Hand off to Buttondown's own signup page in this tab (no popup).
      try { localStorage.setItem("bll-signed-up", "1"); } catch (_) {}
      form.target = "_self";
      HTMLFormElement.prototype.submit.call(form);
    });
  });

  /* ---------------- share ---------------- */
  const SHARE_TEXT = document.documentElement.dataset.shareText ||
    "Beer League Legends is a slowpitch softball video game set at real Chicago parks. It comes out in February 2027. Sign up for updates:";
  const canShare = typeof navigator.share === "function";

  function setStatus(btn, text) {
    const box = btn.closest(".share, .share-box");
    const status = box && $(".share-status", box);
    if (status) status.textContent = text;
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (_) {}
    const ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (_) {}
    ta.remove();
    return ok;
  }

  $$(".js-share").forEach((btn) => {
    if (!canShare) return;
    btn.hidden = false;
    const copy = $(".js-copy", btn.parentElement);
    if (copy) copy.classList.replace("btn--primary", "btn--ghost");
    btn.addEventListener("click", async () => {
      try {
        await navigator.share({ title: "Beer League Legends", text: SHARE_TEXT, url: btn.dataset.shareUrl });
        setStatus(btn, "Sent.");
      } catch (err) {
        if (err && err.name === "AbortError") return;
        const ok = await copyText(btn.dataset.shareUrl);
        setStatus(btn, ok ? "Link copied. Paste it in the group chat." : btn.dataset.shareUrl);
      }
    });
  });
  $$(".js-copy").forEach((btn) => {
    if (!canShare) btn.classList.replace("btn--ghost", "btn--primary");
    btn.addEventListener("click", async () => {
      const ok = await copyText(btn.dataset.shareUrl);
      if (ok) { setStatus(btn, "Link copied. Paste it in the group chat."); return; }
      const box = btn.closest(".share, .share-box");
      if (box && !$(".share-url", box)) {
        const field = document.createElement("input");
        field.className = "share-url"; field.readOnly = true; field.value = btn.dataset.shareUrl;
        field.setAttribute("aria-label", "Link to share");
        box.appendChild(field);
        field.select();
      }
      setStatus(btn, "Copy this link and paste it in the group chat:");
    });
  });

  /* ---------------- "sign up" shortcuts ----------------
     Desktop: the header button. Phones: a sticky bar in the thumb zone. Both stay out of
     the way while a signup form is on screen, and the bar is gone once you've signed up. */
  const headerCta = $(".header-cta");
  const bar = $(".js-cta-bar");
  const signupBoxes = $$(".signup");
  const visibleForms = new Set();
  let signedUp = location.pathname === "/thanks/";
  try { if (localStorage.getItem("bll-signed-up")) signedUp = true; } catch (_) {}
  let barReady = false;
  function updateCta() {
    const formOnScreen = visibleForms.size > 0;
    if (headerCta) headerCta.classList.toggle("is-quiet", formOnScreen);
    if (bar) bar.classList.toggle("is-shown", barReady && !signedUp && !formOnScreen);
  }
  if (bar && !signedUp) {
    bar.hidden = false;
    document.body.classList.add("has-cta-bar");
    // Nothing pops up in the first moments of a visit.
    setTimeout(() => { barReady = true; updateCta(); }, 1200);
    $(".js-cta-bar-btn", bar).addEventListener("click", (e) => {
      // Jump to the last signup form on this page and put the cursor in it.
      const target = signupBoxes[signupBoxes.length - 1];
      const input = target && $('input[type="email"]', target);
      if (!input || input.closest("[hidden]")) return; // follow the link to /#join instead
      e.preventDefault();
      target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
      setTimeout(() => input.focus({ preventScroll: true }), reduceMotion ? 0 : 450);
    });
  }
  if ("IntersectionObserver" in window && signupBoxes.length) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => (en.isIntersecting ? visibleForms.add(en.target) : visibleForms.delete(en.target)));
      updateCta();
    }, { threshold: 0.2 });
    [...signupBoxes, ...$$(".team-card")].forEach((f) => io.observe(f));
  }

  /* ---------------- "help shape the game" (optional, after signup) ---------------- */
  // Posts to our own Worker (/api/feedback -> D1). Without JS it's a plain form post
  // that comes back to /thanks/?feedback=sent.
  let savedEmail = "";
  try { savedEmail = sessionStorage.getItem("bll-email") || ""; } catch (_) {}
  $$(".js-feedback").forEach((fb) => {
    const msg = $(".feedback-msg", fb);
    const emailField = $(".js-feedback-email", fb);
    if (emailField && !emailField.value && savedEmail) emailField.value = savedEmail;
    const sent = () => {
      fb.classList.add("is-sent");
      msg.classList.remove("is-error");
      msg.textContent = "Thanks, the dev has it.";
    };
    if (fb.id === "feedback-thanks" && /[?&]feedback=sent/.test(location.search)) sent();
    fb.addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(fb));
      if (!data.plays && !(data.where || "").trim() && !(data.wish || "").trim()) {
        msg.classList.add("is-error");
        msg.textContent = "Pick an answer or type something first.";
        return;
      }
      const btn = $('button[type="submit"]', fb);
      btn.disabled = true;
      try {
        const res = await fetch(fb.action, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
        if (res.status === 429) {
          msg.classList.add("is-error");
          msg.textContent = "Lots of answers from this network. Give it a few minutes and try again.";
          return;
        }
        if (!res.ok) throw new Error(String(res.status));
        sent();
      } catch (_) {
        msg.classList.add("is-error");
        msg.textContent = "That didn't send. Check your connection and try again.";
      } finally {
        btn.disabled = false;
      }
    });
  });

  /* ---------------- put your team in the game ---------------- */
  // Posts to /api/team (D1). If they tick "updates", the Worker also adds them to the list,
  // and that counts as a signup here. Without JS it's a plain form post that comes back to
  // /?team=sent#team-sent, where CSS (:target) shows the thank-you.
  $$(".js-team").forEach((form) => {
    const card = form.closest(".team-card");
    const done = $(".team-done", card);
    const nameInput = $('input[name="team"]', form);
    const emailInput = $('input[name="email"]', form);
    const msg = $(".team-msg", form);
    const button = $('button[type="submit"]', form);
    let warnedFix = null;
    if (!emailInput.value && savedEmail) emailInput.value = savedEmail;

    [nameInput, emailInput].forEach((i) => i.addEventListener("input", () => { if (i.hasAttribute("aria-invalid")) clearFieldError(form, i); }));

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (form.classList.contains("is-sending")) return;
      msg.textContent = "";
      if (!nameInput.value.trim()) {
        showFieldError(form, nameInput, { msg: "What's your team called?" });
        nameInput.focus();
        return;
      }
      const r = emailInput.value.trim() ? validate(emailInput) : { ok: false, msg: "Add an email so the dev can write back." };
      if (!r.ok && !(r.fix && warnedFix === emailInput.value.trim())) {
        if (r.fix) warnedFix = emailInput.value.trim();
        showFieldError(form, emailInput, r);
        emailInput.focus();
        return;
      }
      clearFieldError(form, nameInput);
      clearFieldError(form, emailInput);
      const data = Object.fromEntries(new FormData(form));
      data.team = data.team.trim();
      data.email = data.email.trim();

      form.classList.add("is-sending");
      button.disabled = true;
      let res = null;
      try {
        const resp = await fetch(form.action, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...data, ...campaign() }) });
        res = await resp.json().catch(() => null);
      } catch (_) { res = null; }
      form.classList.remove("is-sending");
      button.disabled = false;

      if (!res || !res.ok) {
        if (res && res.error === "team") { showFieldError(form, nameInput, { msg: "What's your team called?" }); nameInput.focus(); return; }
        if (res && res.error === "email") { showFieldError(form, emailInput, { msg: "That doesn't look like an email address. Check for typos?" }); emailInput.focus(); return; }
        msg.textContent = res && res.error === "slow"
          ? "Lots of sign-ups from this network. Give it a few minutes and try again."
          : "That didn't send. Check your connection and try again.";
        return;
      }

      $(".js-team-done-title", done).textContent = `${data.team} is on the sign-up sheet`;
      const strong = document.createElement("strong");
      strong.textContent = data.email;
      const extra = {
        subscribed: " You're signed up for updates too.",
        already: " You were already signed up for updates.",
        pending: " Check your inbox to confirm the updates.",
        failed: " The updates signup didn't go through, so use the signup form at the bottom of the page.",
      }[res.updates] || "";
      $(".js-team-done-copy", done).replaceChildren("Thanks. The dev will email you at ", strong, "." + extra);
      card.classList.add("is-done");
      done.focus({ preventScroll: true });
      done.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "nearest" });
      track("team_sign_up", { method: "team" });
      if (["subscribed", "already", "pending"].includes(res.updates)) {
        if (res.updates !== "already") track("sign_up", { method: "team" });
        trackConversion();
        signedUp = true;
        updateCta();
        try { localStorage.setItem("bll-signed-up", "1"); sessionStorage.setItem("bll-email", data.email); } catch (_) {}
      }
    });
  });

  /* ---------------- hero video ---------------- */
  const video = $(".js-hero-video");
  const toggle = $(".js-video-toggle");
  if (video) {
    const conn = navigator.connection || {};
    const lowData = conn.saveData || /(^|-)2g$/.test(conn.effectiveType || "");
    let userPaused = reduceMotion || lowData;
    let loaded = false;

    const setToggle = (paused) => {
      if (!toggle) return;
      toggle.setAttribute("aria-pressed", String(paused));
      $(".js-video-toggle-label", toggle).textContent = paused ? "Play background video" : "Pause background video";
    };
    const load = () => {
      if (loaded) return;
      loaded = true;
      const size = window.matchMedia("(min-width: 960px)").matches ? "720" : "480";
      ["webm", "mp4"].forEach((type) => {
        const s = document.createElement("source");
        s.src = video.getAttribute("data-src-" + size + "-" + type);
        s.type = "video/" + type;
        video.appendChild(s);
      });
      video.load();
    };
    const play = () => { load(); const p = video.play(); if (p && p.catch) p.catch(() => setToggle(true)); setToggle(false); };
    const pause = () => { video.pause(); setToggle(true); };

    if (toggle) {
      toggle.hidden = false;
      setToggle(userPaused);
      toggle.addEventListener("click", () => {
        if (video.paused) { userPaused = false; play(); } else { userPaused = true; pause(); }
      });
    }

    const start = () => { if (!userPaused) play(); };
    if (document.readyState === "complete") setTimeout(start, 250);
    else window.addEventListener("load", () => setTimeout(start, 250), { once: true });

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([en]) => {
        if (!loaded || userPaused) return;
        if (en.isIntersecting) video.play().catch(() => {}); else video.pause();
      }).observe(video);
    }
  }

  /* ---------------- dialogs ---------------- */
  const supportsDialog = typeof HTMLDialogElement === "function";
  let lastFocus = null;
  function openDialog(d) {
    lastFocus = document.activeElement;
    d.showModal();
    document.documentElement.style.overflow = "hidden";
  }
  $$("dialog").forEach((d) => {
    d.addEventListener("close", () => {
      document.documentElement.style.overflow = "";
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    });
    d.addEventListener("click", (e) => { if (e.target === d) d.close(); }); // backdrop click
    $$(".js-dialog-close", d).forEach((b) => b.addEventListener("click", () => d.close()));
  });

  /* lightbox */
  const lb = $(".js-lightbox");
  let shots = $$(".js-shot"); // the set being looked at: the parks (16:9) or the gallery (square)
  if (supportsDialog && lb && shots.length) {
    const img = $(".js-lightbox-img", lb);
    const cap = $(".js-lightbox-caption", lb);
    const count = $(".js-lightbox-count", lb);
    let i = 0;
    const show = (n) => {
      i = (n + shots.length) % shots.length;
      const a = shots[i];
      img.src = a.getAttribute("href");
      img.alt = $("img", a).alt;
      cap.textContent = a.dataset.caption || "";
      count.textContent = (i + 1) + " / " + shots.length;
      const next = new Image(); next.src = shots[(i + 1) % shots.length].getAttribute("href");
    };
    [".parks", ".gallery"].forEach((list) => {
      const set = $$(list + " .js-shot");
      set.forEach((a, n) => a.addEventListener("click", (e) => {
        e.preventDefault();
        shots = set;
        lb.classList.toggle("lightbox--wide", list === ".parks");
        show(n);
        openDialog(lb);
      }));
    });
    $(".js-lightbox-prev", lb).addEventListener("click", () => show(i - 1));
    $(".js-lightbox-next", lb).addEventListener("click", () => show(i + 1));
    lb.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") { e.preventDefault(); show(i - 1); }
      if (e.key === "ArrowRight") { e.preventDefault(); show(i + 1); }
    });
    let x0 = null;
    lb.addEventListener("pointerdown", (e) => { x0 = e.clientX; });
    lb.addEventListener("pointerup", (e) => {
      if (x0 === null) return;
      const dx = e.clientX - x0; x0 = null;
      if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1));
    });
  }

  /* videos: one player for the trailers and the five about the modes; each link goes to the
     video's own page (without JS, or in a new tab) and carries its file, poster, name and shape (data-shape="tall" is vertical 9:16; trailer 1 is 4:5) */
  const td = $(".js-trailer-dialog");
  if (supportsDialog && td) {
    const tv = $(".js-trailer-video", td);
    $$(".js-trailer").forEach((a) => a.addEventListener("click", (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      const src = a.dataset.video || tv.dataset.src;
      if (tv.getAttribute("src") !== src) {
        if (a.dataset.poster) tv.poster = a.dataset.poster;
        tv.src = src;
      }
      td.classList.toggle("trailer--tall", a.dataset.shape === "tall");
      td.setAttribute("aria-label", a.dataset.title ? a.dataset.title + " video" : "Beer League Legends trailer");
      if (video && !video.paused) video.pause();
      openDialog(td);
      tv.play().catch(() => {});
      trackVideo(src);
    }));
    td.addEventListener("close", () => tv.pause());
  }

  const watch = $(".watch-video");
  if (watch) watch.addEventListener("play", () => trackVideo(watch.currentSrc));

  /* ---------------- soundtrack clips (never autoplay) ---------------- */
  const tracks = $$(".js-track");
  tracks.forEach((t) => {
    const audio = $("audio", t);
    const btn = $(".js-track-play", t);
    const bar = $(".js-track-progress", t);
    const label = $(".sr-only", btn);
    const title = $(".track-title", t).textContent;
    const set = (playing) => {
      btn.setAttribute("aria-pressed", String(playing));
      t.classList.toggle("is-playing", playing);
      label.textContent = (playing ? "Pause " : "Play a clip of ") + title;
    };
    btn.addEventListener("click", () => {
      if (audio.paused) {
        tracks.forEach((o) => { const a = $("audio", o); if (a !== audio && !a.paused) a.pause(); });
        audio.play().catch(() => set(false));
      } else audio.pause();
    });
    audio.addEventListener("play", () => set(true));
    audio.addEventListener("pause", () => set(false));
    audio.addEventListener("ended", () => { set(false); bar.style.width = "0"; });
    audio.addEventListener("timeupdate", () => {
      if (audio.duration) bar.style.width = (100 * audio.currentTime / audio.duration).toFixed(1) + "%";
    });
  });
})();
