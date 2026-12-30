(function () {
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var each = function (sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); };

  // Story pages: on wide screens the pictures of the step being read stand on a sticky stage;
  // on narrow screens they stay under their own step.
  (function () {
    var story = document.querySelector(".mk-story");
    if (!story) return;
    var stage = story.querySelector(".mk-stage");
    var deck = story.querySelector(".mk-stage__deck");
    var stageDots = story.querySelector(".mk-stage__dots");
    var wide = window.matchMedia("(min-width: 961px)");
    var saveData = navigator.connection && navigator.connection.saveData;
    var active = null;
    var held = false;
    var waited = 0;

    var steps = Array.prototype.map.call(story.querySelectorAll(".mk-step"), function (el) {
      var box = el.querySelector(".mk-step__media");
      var items = box ? Array.prototype.slice.call(box.children) : [];
      var dots = document.createElement("div");
      dots.className = "mk-dots";
      var step = { el: el, box: box, items: items, dots: dots, current: 0, seen: false };
      var own = items.filter(function (f) { return !f.hasAttribute("data-extra"); });
      step.own = own.length;
      if (own.length > 1) {
        own.forEach(function (f, i) {
          var b = document.createElement("button");
          b.type = "button";
          b.setAttribute("aria-label", "Show picture " + (i + 1) + " of " + own.length);
          b.addEventListener("click", function () { held = true; show(step, i); });
          dots.appendChild(b);
        });
      }
      step.rows = Array.prototype.slice.call(el.querySelectorAll(".mk-row"));
      step.open = function (row) {
        step.rows.forEach(function (r) {
          r.classList.toggle("is-open", r === row);
          r.querySelector(".mk-row__head").setAttribute("aria-expanded", String(r === row));
        });
        show(step, row && row.dataset.shot ? Number(row.dataset.shot) : 0);
      };
      // Once the reader picks a row, it stays open until they move on.
      step.rows.forEach(function (row) {
        row.querySelector(".mk-row__head").addEventListener("click", function () {
          step.chosen = true;
          step.open(row.classList.contains("is-open") ? null : row);
        });
      });
      var open = step.rows[0];
      if (open && open.dataset.shot) step.current = Number(open.dataset.shot);
      return step;
    });

    var soundOff = function (figure) {
      var video = figure.querySelector("video");
      var btn = figure.querySelector(".mk-video__sound");
      if (!video) return;
      video.pause();
      video.muted = true;
      if (btn) {
        btn.setAttribute("aria-pressed", "false");
        btn.querySelector("span").textContent = "Sound";
      }
    };

    var paint = function () {
      steps.forEach(function (step) {
        var visible = wide.matches ? step === active : step.seen;
        step.el.classList.toggle("is-active", step === active);
        step.items.forEach(function (f, i) {
          var on = i === step.current && (!wide.matches || step === active);
          f.classList.toggle("is-on", on);
          var video = f.querySelector("video");
          if (!video) return;
          if (on && visible && !reduceMotion && !saveData) {
            var p = video.play();
            if (p && p.catch) p.catch(function () {});
          } else if (!on || !visible) soundOff(f);
          if (reduceMotion || saveData) video.controls = true;
        });
        Array.prototype.forEach.call(step.dots.children, function (b, i) {
          b.setAttribute("aria-current", String(i === step.current));
        });
      });
      if (active && wide.matches) {
        stageDots.textContent = "";
        stageDots.appendChild(active.dots);
      }
    };

    function show(step, i) {
      if (!step.items[i]) return;
      step.current = i;
      paint();
    }

    // A step with nothing of its own keeps the previous picture on the stage.
    var withMedia = steps.filter(function (s) { return s.items.length; });
    var place = function () {
      steps.forEach(function (step) {
        if (!step.box) return;
        step.items.forEach(function (f) { (wide.matches ? deck : step.box).appendChild(f); });
        if (!wide.matches) step.box.appendChild(step.dots);
      });
      paint();
      window.dispatchEvent(new Event("resize"));
    };

    var track = function () {
      var middle = window.innerHeight * 0.5;
      var best = null;
      var distance = Infinity;
      steps.forEach(function (step) {
        var r = step.el.getBoundingClientRect();
        step.seen = r.bottom > 0 && r.top < window.innerHeight;
        var d = r.top > middle ? r.top - middle : r.bottom < middle ? middle - r.bottom : 0;
        if (d < distance) { distance = d; best = step; }
      });
      var next = best && best.items.length ? best : active || withMedia[0];
      if (next !== active) {
        active = next;
        held = false;
        waited = 0;
        if (active) active.chosen = false;
      }
      paint();
    };

    var queued = false;
    window.addEventListener("scroll", function () {
      if (!queued) { queued = true; window.requestAnimationFrame(function () { queued = false; track(); }); }
    }, { passive: true });
    if (wide.addEventListener) wide.addEventListener("change", function () { place(); track(); });

    stage.addEventListener("pointerenter", function () { held = true; });
    stage.addEventListener("pointerleave", function () { held = false; });
    // Every few seconds the next row opens, or the next picture comes up. Videos get longer.
    if (!reduceMotion) {
      window.setInterval(function () {
        if (document.hidden || !active || !active.seen) return;
        var now = active.items[active.current];
        waited += 1;
        if (waited < (now && now.dataset.type === "video" ? 8 : 4)) return;
        waited = 0;
        if (active.rows.length) {
          if (active.chosen) return;
          var at = active.rows.findIndex(function (r) { return r.classList.contains("is-open"); });
          active.open(active.rows[(at + 1) % active.rows.length]);
        } else if (!held && active.own > 1 && now.dataset.type !== "demo" && now.dataset.type !== "video") {
          show(active, (active.current + 1) % active.own);
        }
      }, 1000);
    }

    story.addEventListener("click", function (e) {
      var btn = e.target.closest(".mk-media .mk-video__sound");
      if (!btn) return;
      var video = btn.parentNode.querySelector("video");
      var on = video.muted;
      video.muted = !on;
      if (on) { video.currentTime = 0; video.play(); }
      btn.setAttribute("aria-pressed", String(on));
      btn.querySelector("span").textContent = on ? "Mute" : "Sound";
    });

    story.classList.add("is-live");
    place();
    track();
  })();

  // Download card: a phone only needs its own store; the other one becomes a quiet link.
  (function () {
    var ua = navigator.userAgent;
    var own = /iPhone|iPad|iPod/.test(ua) ? "apps.apple.com" : /Android/.test(ua) ? "play.google.com" : "";
    if (!own) return;
    each(".mk-get .store-badges", function (box) {
      var badges = Array.prototype.slice.call(box.querySelectorAll("a.store-badge"));
      if (badges.length < 2) return;
      badges.forEach(function (a) {
        if (a.href.indexOf(own) !== -1) return;
        a.className = "mk-get__other";
        a.textContent = "Also on " + (a.href.indexOf("play.google.com") !== -1 ? "Google Play" : "the App Store");
        box.appendChild(a);
      });
    });
  })();

  // Reveal on scroll
  var revealEls = Array.prototype.slice.call(document.querySelectorAll("[data-reveal], .mk-stagger"));
  if ("IntersectionObserver" in window && !reduceMotion) {
    var revealObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.01, rootMargin: "0px 0px 14% 0px" }
    );
    revealEls.forEach(function (el) { revealObserver.observe(el); });
    // Everything within about a screen and a half of the top plays its entrance right away, in order,
    // so the area below the hero never sits empty waiting for a scroll.
    revealEls
      .filter(function (el) { return el.getBoundingClientRect().top < window.innerHeight * 2.4; })
      .forEach(function (el, i) {
        window.setTimeout(function () {
          el.classList.add("is-in");
          revealObserver.unobserve(el);
        }, 140 + Math.min(i, 9) * 90);
      });
  } else {
    revealEls.forEach(function (el) { el.classList.add("is-in"); });
  }

  // Light / dark toggle (choice is remembered; otherwise follows the system)
  var root = document.documentElement;
  var themeBtn = document.querySelector(".mk-theme-toggle");
  var syncTheme = function () {
    if (!themeBtn) return;
    var dark = root.dataset.theme === "dark";
    themeBtn.setAttribute("aria-pressed", String(dark));
    themeBtn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  };
  syncTheme();
  // The new theme grows out of the button as a circle while the button turns.
  const revealTheme = (button, swap) => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return swap();
    button.animate([{ transform: "rotate(0) scale(1)" }, { transform: "rotate(180deg) scale(.72)" }, { transform: "rotate(360deg) scale(1)" }], { duration: 650, easing: "cubic-bezier(.45,0,.2,1)" });
    if (!document.startViewTransition) return swap();
    const box = button.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2;
    const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(swap).ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
        { duration: 700, easing: "cubic-bezier(.45,0,.2,1)", pseudoElement: "::view-transition-new(root)" }
      );
    }, () => {});
  };
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      var next = root.dataset.theme === "dark" ? "light" : "dark";
      try { localStorage.setItem("mk-theme", next); } catch (e) {}
      revealTheme(themeBtn, function () {
        root.dataset.theme = next;
        syncTheme();
        document.dispatchEvent(new Event("mk-themechange"));
      });
    });
  }
  var darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  var onSystemChange = function (e) {
    var stored = null;
    try { stored = localStorage.getItem("mk-theme"); } catch (err) {}
    if (stored === "light" || stored === "dark") return;
    root.dataset.theme = e.matches ? "dark" : "light";
    syncTheme();
  };
  if (darkQuery.addEventListener) darkQuery.addEventListener("change", onSystemChange);

  // Top bar scroll progress
  var bar = document.querySelector(".mk-bar");
  if (bar) {
    var ticking = false;
    var update = function () {
      var max = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.setProperty("--p", max > 0 ? Math.min(1, window.scrollY / max).toFixed(4) : 0);
      ticking = false;
    };
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  // Chapter rail: highlight the chapter in view
  var rail = document.querySelector(".mk-rail");
  if (rail && "IntersectionObserver" in window) {
    var links = Array.prototype.slice.call(rail.querySelectorAll("a"));
    var byId = {};
    links.forEach(function (a) { byId[a.getAttribute("href").slice(1)] = a; });
    var railObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting && byId[entry.target.id]) {
          links.forEach(function (a) { a.classList.remove("is-active"); });
          byId[entry.target.id].classList.add("is-active");
        }
      });
    }, { rootMargin: "-40% 0px -50% 0px" });
    Object.keys(byId).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) railObserver.observe(el);
    });
  }

  // Pages in two languages: switch EN / TR in place, without jumping the page. The other document tabs open in the same language
  each(".lang-switch", function (nav) {
    var links = Array.prototype.slice.call(nav.querySelectorAll("a"));
    var root = document.documentElement;
    var set = function (lang) {
      root.setAttribute("data-kvkk", lang);
      each(".mk-tabs a", function (tab) {
        tab.setAttribute("href", tab.getAttribute("href").split("#")[0] + (lang === "tr" ? "#tr" : ""));
      });
      links.forEach(function (a) {
        var on = a.getAttribute("href") === "#" + lang;
        a.classList.toggle("is-active", on);
        if (on) a.setAttribute("aria-current", "true");
        else a.removeAttribute("aria-current");
      });
    };
    set(window.location.hash === "#tr" ? "tr" : "en");
    links.forEach(function (a) {
      a.addEventListener("click", function (e) {
        e.preventDefault();
        var lang = a.getAttribute("href") === "#tr" ? "tr" : "en";
        set(lang);
        try { history.replaceState(null, "", "#" + lang); } catch (err) {}
      });
    });
  });

  // Sliding pill for document tabs
  each(".mk-tabs", function (nav) {
    var pill = nav.querySelector(".mk-tabs__pill");
    var tabs = Array.prototype.slice.call(nav.querySelectorAll("a"));
    if (!pill || !tabs.length) return;
    // Pages outside the tab set (e.g. the referrer page) start with no tab selected
    var active = nav.querySelector("[aria-current]");
    var move = function (el) {
      tabs.forEach(function (t) { t.classList.toggle("is-under", t === el); });
      if (!el) {
        pill.style.opacity = "0";
        return;
      }
      pill.style.opacity = "1";
      pill.style.width = el.offsetWidth + "px";
      pill.style.height = el.offsetHeight + "px";
      pill.style.transform = "translate(" + el.offsetLeft + "px, " + el.offsetTop + "px)";
    };
    pill.style.transition = "none";
    move(active);
    void pill.offsetWidth;
    pill.style.transition = "";
    // Only a real mouse drives the pill; a tap goes straight to the link, no hover step in between
    tabs.forEach(function (t) {
      t.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") move(t); });
      t.addEventListener("focus", function () { if (t.matches(":focus-visible")) move(t); });
    });
    nav.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") move(active); });
    window.addEventListener("resize", function () { move(active); });
    // On phones the row scrolls sideways: bring the current tab into view
    if (active && nav.scrollWidth > nav.clientWidth) {
      nav.scrollLeft = Math.max(0, active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2);
    }
  });

  // Pointer tilt (fine pointers only)
  if (!reduceMotion && window.matchMedia("(pointer: fine)").matches) {
    each("[data-tilt]", function (el) {
      var max = 3;
      el.addEventListener("pointermove", function (e) {
        var r = el.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5;
        var py = (e.clientY - r.top) / r.height - 0.5;
        el.style.setProperty("--ry", (px * max * 2).toFixed(2) + "deg");
        el.style.setProperty("--rx", (-py * max * 2).toFixed(2) + "deg");
      });
      el.addEventListener("pointerleave", function () {
        el.style.setProperty("--ry", "0deg");
        el.style.setProperty("--rx", "0deg");
      });
    });
  }

  // Hero video: sound toggle, pause off-screen, honour reduced motion
  each(".mk-video", function (box) {
    var video = box.querySelector("video");
    var btn = box.querySelector(".mk-video__sound");
    if (!video) return;

    var saveData = navigator.connection && navigator.connection.saveData;
    if (reduceMotion || saveData) {
      video.removeAttribute("autoplay");
      video.pause();
      video.controls = true;
      if (btn) btn.hidden = true;
      return;
    }

    if (btn) {
      var label = btn.querySelector("span");
      btn.addEventListener("click", function () {
        var willUnmute = video.muted;
        video.muted = !willUnmute;
        if (willUnmute) {
          video.currentTime = 0;
          video.play();
        }
        btn.setAttribute("aria-pressed", String(willUnmute));
        if (label) label.textContent = willUnmute ? "Mute" : "Play with sound";
      });
    }

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            var p = video.play();
            if (p && p.catch) p.catch(function () {});
          } else {
            video.pause();
          }
        });
      }, { threshold: 0.25 }).observe(box);
    }
  });

  // App Views coverflow
  each(".gallery[data-count]", function (g) {
    var track = g.querySelector(".gallery__track");
    var viewport = g.querySelector(".gallery__viewport");
    var slides = Array.prototype.slice.call(g.querySelectorAll(".gallery__slide"));
    var current = g.querySelector(".gallery__current");
    var idx = 0;

    function show(n) {
      idx = (n + slides.length) % slides.length;
      slides.forEach(function (s, i) {
        s.classList.remove("is-active", "is-near", "is-far");
        var d = Math.abs(i - idx);
        s.classList.add(d === 0 ? "is-active" : d === 1 ? "is-near" : "is-far");
      });
      var slideW = slides[0].offsetWidth;
      var offset = viewport.offsetWidth / 2 - slideW / 2 - idx * slideW;
      track.style.transform = "translateX(" + offset + "px)";
      if (current) current.textContent = String(idx + 1);
      g.dispatchEvent(new CustomEvent("gallery:change", { detail: { index: idx } }));
    }

    g.querySelector(".gallery__nav--prev").addEventListener("click", function () { show(idx - 1); });
    g.querySelector(".gallery__nav--next").addEventListener("click", function () { show(idx + 1); });
    slides.forEach(function (s, i) {
      s.addEventListener("click", function () { if (i !== idx) show(i); });
    });
    g.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { e.preventDefault(); show(idx - 1); }
      if (e.key === "ArrowRight") { e.preventDefault(); show(idx + 1); }
    });

    var sx = null;
    g.addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; }, { passive: true });
    g.addEventListener("touchend", function (e) {
      if (sx == null) return;
      var dx = e.changedTouches[0].clientX - sx;
      if (Math.abs(dx) > 40) show(idx + (dx < 0 ? 1 : -1));
      sx = null;
    });

    window.addEventListener("resize", function () { show(idx); });
    g.__mkShow = show;
    g.__mkIndex = function () { return idx; };
    show(0);
  });

  // Arriving from the gallery: lift the curtain, then forget the flag
  if (document.documentElement.classList.contains("mk-entering")) {
    window.setTimeout(function () { document.documentElement.classList.remove("mk-entering"); }, 1400);
  }

  // Try it (Mirror Art): draw on one half and the other half mirrors it live
  each('[data-demo="mirror"]', function (demo) {
    var canvas = demo.querySelector("canvas");
    var ctx = canvas && canvas.getContext && canvas.getContext("2d");
    if (!ctx) return;
    var axisBtns = Array.prototype.slice.call(demo.querySelectorAll("[data-axis]"));
    var axis = "lr";
    var strokes = [];
    var drawing = null;
    var W = 0;
    var H = 0;
    var ghostRaf = 0;
    var ghostPlayed = false;

    var LEAF = [[0.27, 0.8], [0.215, 0.7], [0.175, 0.56], [0.185, 0.4], [0.235, 0.27], [0.33, 0.19], [0.42, 0.17], [0.435, 0.3], [0.415, 0.46], [0.37, 0.62], [0.3, 0.75], [0.27, 0.8]];
    var VEIN = [[0.27, 0.8], [0.3, 0.64], [0.345, 0.48], [0.4, 0.34]];
    var sample = function (poly, n) {
      var lens = [0];
      for (var i = 1; i < poly.length; i++) {
        lens.push(lens[i - 1] + Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]));
      }
      var out = [];
      for (var k = 0; k < n; k++) {
        var d = (lens[lens.length - 1] * k) / (n - 1);
        var j = 1;
        while (j < lens.length - 1 && lens[j] < d) j++;
        var f = (d - lens[j - 1]) / (lens[j] - lens[j - 1] || 1);
        out.push([poly[j - 1][0] + (poly[j][0] - poly[j - 1][0]) * f, poly[j - 1][1] + (poly[j][1] - poly[j - 1][1]) * f]);
      }
      return out;
    };
    var chaikin = function (poly, rounds) {
      var out = poly;
      for (var r = 0; r < rounds; r++) {
        var next = [out[0]];
        for (var i = 0; i < out.length - 1; i++) {
          var p = out[i];
          var q = out[i + 1];
          next.push([0.75 * p[0] + 0.25 * q[0], 0.75 * p[1] + 0.25 * q[1]], [0.25 * p[0] + 0.75 * q[0], 0.25 * p[1] + 0.75 * q[1]]);
        }
        next.push(out[out.length - 1]);
        out = next;
      }
      return out;
    };
    var ghostFull = [sample(chaikin(LEAF, 3), 90), sample(chaikin(VEIN, 3), 28)];
    var ghostTotal = 118;

    var css = function (name) { return getComputedStyle(demo).getPropertyValue(name).trim(); };

    var tracePath = function (pts, mirror) {
      var map = function (p) {
        var x = mirror && axis === "lr" ? 1 - p[0] : p[0];
        var y = mirror && axis === "tb" ? 1 - p[1] : p[1];
        return [x * W, y * H];
      };
      ctx.beginPath();
      var a = map(pts[0]);
      ctx.moveTo(a[0], a[1]);
      if (pts.length === 1) {
        ctx.lineTo(a[0] + 0.01, a[1]);
      } else {
        for (var i = 1; i < pts.length - 1; i++) {
          var p = map(pts[i]);
          var q = map(pts[i + 1]);
          ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
        }
        var z = map(pts[pts.length - 1]);
        ctx.lineTo(z[0], z[1]);
      }
      ctx.stroke();
    };

    var draw = function () {
      ctx.clearRect(0, 0, W, H);
      var line = css("--mk-line");
      var ink = css("--mk-accent");
      var step = Math.max(28, W / 14);
      ctx.lineWidth = 1;
      ctx.strokeStyle = line;
      ctx.globalAlpha = 0.6;
      var x;
      var y;
      for (x = step; x < W; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (y = step; y < H; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.globalAlpha = 0.7;
      ctx.setLineDash([7, 7]);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (axis === "lr") { ctx.moveTo(W / 2, 10); ctx.lineTo(W / 2, H - 10); } else { ctx.moveTo(10, H / 2); ctx.lineTo(W - 10, H / 2); }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = Math.max(3.5, W / 110);
      ctx.strokeStyle = ink;
      strokes.forEach(function (s) {
        if (!s.pts.length) return;
        ctx.shadowBlur = 0;
        tracePath(s.pts, false);
        ctx.shadowColor = ink;
        ctx.shadowBlur = ctx.lineWidth * 2.4;
        tracePath(s.pts, true);
        ctx.shadowBlur = 0;
      });
    };

    var size = function () {
      var r = canvas.getBoundingClientRect();
      if (!r.width) return;
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width;
      H = r.height;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    };

    var stopGhost = function () {
      if (ghostRaf) window.cancelAnimationFrame(ghostRaf);
      ghostRaf = 0;
      strokes = strokes.filter(function (s) { return !s.auto; });
    };
    var playGhost = function () {
      if (ghostPlayed) return;
      ghostPlayed = true;
      if (reduceMotion) {
        strokes = ghostFull.map(function (p) { return { pts: p, auto: true }; });
        demo.classList.add("is-drawn");
        draw();
        return;
      }
      var start = performance.now();
      demo.classList.add("is-drawn");
      var step = function (now) {
        var n = Math.min(ghostTotal, Math.floor(((now - start) / 2600) * ghostTotal));
        strokes = [
          { pts: ghostFull[0].slice(0, Math.min(90, n)), auto: true },
          { pts: n > 90 ? ghostFull[1].slice(0, n - 90) : [], auto: true }
        ];
        draw();
        ghostRaf = n < ghostTotal ? window.requestAnimationFrame(step) : 0;
      };
      ghostRaf = window.requestAnimationFrame(step);
    };

    var point = function (e) {
      var r = canvas.getBoundingClientRect();
      return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
    };
    canvas.addEventListener("pointerdown", function (e) {
      stopGhost();
      drawing = { pts: [point(e)] };
      strokes.push(drawing);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      demo.classList.add("is-drawn");
      draw();
      e.preventDefault();
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!drawing) return;
      var p = point(e);
      var last = drawing.pts[drawing.pts.length - 1];
      if (Math.hypot((p[0] - last[0]) * W, (p[1] - last[1]) * H) > 2) {
        drawing.pts.push(p);
        draw();
      }
    });
    var end = function () { drawing = null; };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);

    axisBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        axis = b.getAttribute("data-axis");
        axisBtns.forEach(function (o) { o.setAttribute("aria-pressed", String(o === b)); });
        draw();
      });
    });
    var undo = demo.querySelector("[data-undo]");
    var clear = demo.querySelector("[data-clear]");
    if (undo) undo.addEventListener("click", function () { stopGhost(); strokes.pop(); if (!strokes.length) demo.classList.remove("is-drawn"); draw(); });
    if (clear) clear.addEventListener("click", function () { stopGhost(); strokes = []; demo.classList.remove("is-drawn"); draw(); });

    if ("ResizeObserver" in window) new ResizeObserver(size).observe(canvas);
    window.addEventListener("resize", size);
    document.addEventListener("mk-themechange", draw);
    size();
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) {
          io.disconnect();
          if (!strokes.length) playGhost();
        }
      }, { threshold: 0.5 });
      io.observe(canvas);
    }
  });

  // Try it (Swipe Todos): a small deck to swipe
  each('[data-demo="swipe"]', function (demo) {
    var cards = [];
    try { cards = JSON.parse(demo.getAttribute("data-cards") || "[]"); } catch (e) {}
    var deck = demo.querySelector(".mk-deck");
    var status = demo.querySelector(".mk-demo__status");
    var btnDone = demo.querySelector("[data-done]");
    var btnLater = demo.querySelector("[data-later]");
    var btnUndo = demo.querySelector("[data-undo]");
    if (!cards.length || !deck) return;

    var queue = cards.slice();
    var history = [];
    var done = 0;
    var later = 0;
    var top = null;
    var busy = false;
    var THRESH = 90;

    var el = function (tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };
    var row = function (label, value, cls) {
      var r = el("div", "mk-sc__row");
      r.appendChild(el("span", "mk-sc__label", label));
      r.appendChild(el("span", "mk-sc__value" + (cls ? " " + cls : ""), value));
      return r;
    };
    var build = function (c, depth) {
      var card = el("div", "mk-sc" + (depth === 0 ? " is-top" : ""));
      card.style.setProperty("--i", depth);
      if (depth > 0) card.setAttribute("aria-hidden", "true");
      var head = el("div", "mk-sc__head");
      head.appendChild(el("span", "mk-sc__tag", c.tag));
      head.appendChild(el("span", "mk-sc__count", cards.indexOf(c) + 1 + "/" + cards.length));
      card.appendChild(head);
      card.appendChild(el("strong", "mk-sc__title", c.title));
      var meta = el("div", "mk-sc__meta");
      meta.appendChild(row("Priority", c.priority, "is-" + String(c.priority).toLowerCase()));
      meta.appendChild(row("Estimate", c.estimate));
      meta.appendChild(row("Due", c.due));
      card.appendChild(meta);
      card.appendChild(el("span", "mk-sc__stamp mk-sc__stamp--done", "DONE"));
      card.appendChild(el("span", "mk-sc__stamp mk-sc__stamp--later", "LATER"));
      return card;
    };
    var updateStatus = function () {
      status.textContent = queue.length + " left · " + done + " done · " + later + " later";
      btnUndo.disabled = !history.length || busy;
      btnDone.disabled = btnLater.disabled = !queue.length || busy;
    };
    var render = function () {
      deck.innerHTML = "";
      top = null;
      if (!queue.length) {
        var empty = el("div", "mk-sc__empty");
        empty.appendChild(el("strong", "", "All clear"));
        empty.appendChild(el("span", "", "Nothing left in the deck."));
        var again = el("button", "mk-demo__btn", "Start over");
        again.type = "button";
        again.addEventListener("click", function () {
          queue = cards.slice();
          history = [];
          done = 0;
          later = 0;
          render();
        });
        empty.appendChild(again);
        deck.appendChild(empty);
      } else {
        for (var i = Math.min(2, queue.length - 1); i >= 0; i--) {
          var c = build(queue[i], i);
          deck.appendChild(c);
          if (i === 0) top = c;
        }
      }
      updateStatus();
    };
    var stamps = function (dx) {
      if (!top) return;
      var p = Math.min(1, Math.abs(dx) / THRESH);
      top.querySelector(".mk-sc__stamp--done").style.opacity = dx > 0 ? p : 0;
      top.querySelector(".mk-sc__stamp--later").style.opacity = dx < 0 ? p : 0;
    };
    var fly = function (dir) {
      if (!top || busy) return;
      busy = true;
      var t = top;
      stamps(dir * THRESH);
      t.style.transition = "transform 0.38s cubic-bezier(0.5, 0, 0.9, 0.4), opacity 0.38s ease";
      t.style.transform = "translate(" + dir * 520 + "px, -30px) rotate(" + dir * 22 + "deg)";
      t.style.opacity = "0";
      updateStatus();
      window.setTimeout(function () {
        var c = queue.shift();
        history.push({ c: c, dir: dir });
        if (dir > 0) done++; else later++;
        busy = false;
        render();
      }, 340);
    };
    var undo = function () {
      if (!history.length || busy) return;
      var h = history.pop();
      queue.unshift(h.c);
      if (h.dir > 0) done--; else later--;
      render();
      var t = top;
      t.style.transition = "none";
      t.style.transform = "translate(" + h.dir * 520 + "px, -30px) rotate(" + h.dir * 22 + "deg)";
      t.style.opacity = "0";
      void t.offsetWidth;
      t.style.transition = "transform 0.45s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.3s ease";
      t.style.transform = "";
      t.style.opacity = "1";
    };

    var startX = null;
    var dx = 0;
    deck.addEventListener("pointerdown", function (e) {
      if (busy || !top || !top.contains(e.target)) return;
      startX = e.clientX;
      dx = 0;
      try { deck.setPointerCapture(e.pointerId); } catch (err) {}
      top.style.transition = "none";
      top.classList.add("is-drag");
    });
    deck.addEventListener("pointermove", function (e) {
      if (startX === null || !top) return;
      dx = e.clientX - startX;
      top.style.transform = "translate(" + dx + "px, " + Math.abs(dx) * 0.06 + "px) rotate(" + dx * 0.06 + "deg)";
      stamps(dx);
    });
    var release = function () {
      if (startX === null || !top) return;
      startX = null;
      top.classList.remove("is-drag");
      if (Math.abs(dx) > THRESH) {
        fly(dx > 0 ? 1 : -1);
      } else {
        top.style.transition = "transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)";
        top.style.transform = "";
        stamps(0);
      }
    };
    deck.addEventListener("pointerup", release);
    deck.addEventListener("pointercancel", release);

    btnDone.addEventListener("click", function () { fly(1); });
    btnLater.addEventListener("click", function () { fly(-1); });
    btnUndo.addEventListener("click", undo);
    deck.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") { e.preventDefault(); fly(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); fly(-1); }
      else if (e.key === "Backspace" || e.key === "z") { e.preventDefault(); undo(); }
    });
    render();
  });

  // Try it (Dailoopy): tap through a sample day and watch the progress line fill up
  each('[data-demo="loop"]', function (demo) {
    var tiles = Array.prototype.slice.call(demo.querySelectorAll(".mk-tile"));
    var moods = Array.prototype.slice.call(demo.querySelectorAll(".mk-mood"));
    var fill = demo.querySelector(".mk-loop__fill");
    var count = demo.querySelector(".mk-loop__count");
    var done = demo.querySelector(".mk-loop__done");
    var stops = Array.prototype.slice.call(demo.querySelectorAll(".mk-loop__line i"));
    var state = {};
    var fmt = function (n) { return n.toLocaleString("en-US"); };

    var isDone = function (t) {
      var s = state[t.dataset.tile];
      return t.dataset.kind === "check" ? !!s : s >= Number(t.dataset.goal);
    };
    var paint = function (t) {
      var kind = t.dataset.kind;
      var val = t.querySelector(".mk-tile__val");
      var s = state[t.dataset.tile];
      var d = isDone(t);
      t.classList.toggle("is-done", d);
      if (kind === "check") {
        t.setAttribute("aria-pressed", d ? "true" : "false");
        val.textContent = d ? "Done" : "Tap to log";
      } else {
        var goal = Number(t.dataset.goal);
        t.style.setProperty("--lvl", Math.min(1, s / goal));
        var unit = t.hasAttribute("data-hide-unit") ? "" : " " + t.dataset.unit;
        val.textContent = s ? fmt(s) + " / " + fmt(goal) + unit : "0" + unit;
        t.setAttribute("aria-label", t.querySelector(".mk-tile__name").textContent + ", " + val.textContent + (d ? ", goal reached" : ". Tap to add " + fmt(Number(t.dataset.step)) + " " + t.dataset.unit));
      }
    };
    var update = function (fromTap) {
      var n = tiles.filter(isDone).length;
      fill.style.transform = "scaleX(" + n / tiles.length + ")";
      stops.forEach(function (el, i) { el.classList.toggle("is-on", i < n); });
      count.textContent = n + " of " + tiles.length + " done";
      var all = n === tiles.length;
      done.hidden = !all;
      demo.classList.toggle("is-complete", all);
      if (all && fromTap) {
        demo.classList.remove("is-pop");
        void demo.offsetWidth;
        demo.classList.add("is-pop");
      }
    };
    var reset = function () {
      tiles.forEach(function (t) { state[t.dataset.tile] = t.dataset.kind === "check" ? false : 0; paint(t); });
      moods.forEach(function (m) { m.setAttribute("aria-pressed", "false"); });
      update(false);
    };
    tiles.forEach(function (t) {
      t.addEventListener("click", function () {
        var key = t.dataset.tile;
        if (t.dataset.kind === "check") {
          state[key] = !state[key];
        } else {
          if (isDone(t)) return;
          state[key] = Math.min(Number(t.dataset.goal), state[key] + Number(t.dataset.step));
        }
        t.classList.remove("is-bump");
        void t.offsetWidth;
        t.classList.add("is-bump");
        paint(t);
        update(true);
      });
    });
    moods.forEach(function (m) {
      m.addEventListener("click", function () {
        moods.forEach(function (o) { o.setAttribute("aria-pressed", o === m ? "true" : "false"); });
      });
    });
    var resetBtn = demo.querySelector("[data-reset]");
    if (resetBtn) resetBtn.addEventListener("click", reset);
    reset();
  });
})();
