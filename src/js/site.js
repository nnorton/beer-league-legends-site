/* Beer League Legends site. No dependencies. Everything degrades: without JS the
   forms post straight to Buttondown and media links open the files directly. */
(() => {
  "use strict";
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------------- signup ---------------- */
  // Buttondown's docs say the embed endpoint must be the action of a real <form>
  // (not fetch), so subscribers can follow its response for CAPTCHA/validation.
  // We validate inline, let the browser submit into a new tab/popup, and show our
  // own "confirm your email" + share state here.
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
      document.title = "You're on deck · Beer League Legends";
    } catch (_) { /* ignore */ }
  }

  $$(".js-signup").forEach((form) => {
    const input = $('input[type="email"]', form);
    let warnedFix = null;

    input.addEventListener("input", () => { if (input.hasAttribute("aria-invalid")) clearFieldError(form, input); });
    input.addEventListener("blur", () => {
      if (!input.value.trim()) return;
      const r = validate(input);
      if (!r.ok && !r.fix) showFieldError(form, input, r);
    });

    form.addEventListener("submit", (e) => {
      if (form.classList.contains("is-sent")) { e.preventDefault(); return; }
      const r = validate(input);
      // A typo suggestion is shown once; submitting again sends what they typed.
      if (!r.ok && !(r.fix && warnedFix === input.value.trim())) {
        e.preventDefault();
        if (r.fix) warnedFix = input.value.trim();
        showFieldError(form, input, r);
        input.focus();
        return;
      }
      if (!navigator.onLine) {
        e.preventDefault();
        showFieldError(form, input, { msg: "You look offline. Check your connection and try again." });
        return;
      }
      clearFieldError(form, input);
      const email = input.value.trim();
      input.value = email;

      // Open Buttondown's response in a small window (a new tab on phones) so our
      // page stays put for the share prompt. Popup blocked? Fall back to _blank.
      const win = window.open("", "bll-buttondown", "popup=yes,width=560,height=720");
      form.target = win ? "bll-buttondown" : "_blank";
      form.classList.add("is-sending");

      // Let the browser build and send the submission first, then swap the UI.
      setTimeout(() => {
        form.classList.remove("is-sending");
        form.classList.add("is-sent");
        $(".signup-fields", form).hidden = true;
        const done = $(".signup-done", form);
        $(".js-done-email", done).textContent = email;
        done.hidden = false;
        done.focus({ preventScroll: true });
        done.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "nearest" });
        trackConversion();
        try { localStorage.setItem("bll-signed-up", "1"); } catch (_) {}
      }, 60);
    });
  });

  /* ---------------- share ---------------- */
  const SHARE_TEXT = document.documentElement.dataset.shareText ||
    "Beer League Legends: a slowpitch softball video game for the beer league. Out February 2027. Get on the list:";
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
        setStatus(btn, "Sent. Your team thanks you.");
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

  /* ---------------- header CTA: quiet while a signup form is on screen ---------------- */
  const headerCta = $(".header-cta");
  const forms = $$(".js-signup");
  if (headerCta && forms.length && "IntersectionObserver" in window) {
    const visible = new Set();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => (en.isIntersecting ? visible.add(en.target) : visible.delete(en.target)));
      headerCta.classList.toggle("is-quiet", visible.size > 0);
    }, { threshold: 0.25 });
    forms.forEach((f) => io.observe(f));
  }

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
  const shots = $$(".js-shot");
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
    shots.forEach((a, n) => a.addEventListener("click", (e) => { e.preventDefault(); show(n); openDialog(lb); }));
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

  /* trailer */
  const td = $(".js-trailer-dialog");
  if (supportsDialog && td) {
    const tv = $(".js-trailer-video", td);
    $$(".js-trailer").forEach((a) => a.addEventListener("click", (e) => {
      e.preventDefault();
      if (!tv.getAttribute("src")) tv.src = tv.dataset.src;
      if (video && !video.paused) video.pause();
      openDialog(td);
      tv.play().catch(() => {});
    }));
    td.addEventListener("close", () => tv.pause());
  }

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
