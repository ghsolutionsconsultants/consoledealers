/*
 * Static preview helpers. There is no server on GitHub Pages, so this script
 * links up the screens build.mjs recorded, filters listings in the browser, and
 * keeps what you do (saved items, messages, orders) on this device only.
 */
(function () {
  var ROOT = "/consoledealers";
  var BASE = "/consoledealers/dealer";
  var BUILD = "mx3j9ieh";
  var ACCOUNTS = {"demo-kabelo":"/consoledealers","demo-sipho":"/consoledealers/seller","demo-pixelvault":"/consoledealers/dealer"};
  var GO = window.__go || {};
  var FACTS = window.__facts || {};
  var KEY = "cd-preview:" + BASE;
  var here = location.pathname.slice(BASE.length) || "/";

  var memory = { build: BUILD, saved: null, orders: {}, chats: {}, address: null, service: null };
  try {
    var old = JSON.parse(localStorage.getItem(KEY) || "null");
    if (old && old.build === BUILD) memory = old;
  } catch {}
  // A phone holding an old copy of the page gets the new one, once per build.
  fetch(ROOT + "/build.txt", { cache: "no-store" })
    .then(function (r) {
      return r.ok ? r.text() : BUILD;
    })
    .then(function (now) {
      now = now.trim();
      if (!now || now === BUILD || sessionStorage.getItem("cd-build") === now) return;
      sessionStorage.setItem("cd-build", now);
      location.reload();
    })
    .catch(function () {});

  function remember() {
    try {
      localStorage.setItem(KEY, JSON.stringify(memory));
    } catch {}
  }
  function ready(fn) {
    // After React has settled, or it would see a mismatch.
    window.addEventListener("load", function () {
      setTimeout(fn, 900);
    });
  }
  function all(sel, root) {
    return [].slice.call((root || document).querySelectorAll(sel));
  }

  var note;
  function toast(text) {
    if (!note) {
      note = document.createElement("div");
      note.setAttribute("role", "status");
      note.style.cssText = "position:fixed;left:50%;bottom:96px;transform:translateX(-50%);z-index:100;width:max-content;max-width:min(92vw,420px);background:#ff6a00;color:#0b0b0c;font:600 15px/1.35 system-ui,sans-serif;padding:12px 16px;border-radius:14px;box-shadow:0 14px 40px rgba(0,0,0,.6);text-align:center";
      document.body.appendChild(note);
    }
    note.textContent = text || "That part needs the full site. Everything else here can be tried.";
    note.style.display = "block";
    clearTimeout(note._t);
    note._t = setTimeout(function () {
      note.style.display = "none";
    }, 4200);
  }

  // Router data requests can't be answered by static files: fail fast so links load the page itself.
  var realFetch = window.fetch;
  window.fetch = function (input, init) {
    try {
      var url = typeof input === "string" ? input : (input && input.url) || String(input);
      if (url.indexOf("_rsc=") > -1) return Promise.resolve(new Response("", { status: 404, headers: { "content-type": "text/html" } }));
      var h = init && init.headers;
      var action = h && (typeof h.get === "function" ? h.get("next-action") : h["next-action"] || h["Next-Action"]);
      if (action) {
        // Publishing a listing is the one form sent from script.
        toast(here === "/sell/" ? "Your listing is ready. On the full site it goes live now." : "");
        return new Promise(function () {});
      }
    } catch {}
    return realFetch.apply(this, arguments);
  };

  // Fetch the next page as the finger goes down, so it's there when it lifts.
  var fetched = {};
  function fetchAhead(e) {
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a || a.origin !== location.origin || fetched[a.pathname] || a.pathname.indexOf(ROOT) !== 0) return;
    fetched[a.pathname] = 1;
    var l = document.createElement("link");
    if (!l.relList || !l.relList.supports("prefetch")) return void realFetch(a.pathname).catch(function () {}); // Safari
    l.rel = "prefetch";
    l.href = a.pathname;
    document.head.appendChild(l);
  }
  document.addEventListener("touchstart", fetchAhead, { passive: true, capture: true });
  document.addEventListener("pointerover", fetchAhead, { passive: true, capture: true });

  function fields(form, submitter) {
    var out = {};
    new FormData(form, submitter || undefined).forEach(function (v, k) {
      if (typeof v === "string" && k.charAt(0) !== "$") out[k] = v;
    });
    return out;
  }

  // ------------------------------------------------------------------ saved
  function savedIds() {
    if (memory.saved) return memory.saved;
    return BASE === ROOT ? ["l-switch-oled"] : [];
  }
  function paintHeart() {
    var m = /^\/listings\/([^/]+)\/$/.exec(here);
    if (!m) return;
    all('button[aria-label="Save for later"],button[aria-label="Remove from saved"]').forEach(function (b) {
      var on = savedIds().indexOf(m[1]) > -1;
      b.setAttribute("aria-pressed", String(on));
      b.setAttribute("aria-label", on ? "Remove from saved" : "Save for later");
      var svg = b.querySelector("svg");
      if (svg) svg.style.cssText = on ? "fill:#ff6a00;color:#ff6a00" : "fill:none;color:inherit";
    });
  }
  ready(paintHeart);
  if (here === "/saved/")
    ready(function () {
      if (!memory.saved) return;
      realFetch(BASE + "/listings/")
        .then(function (r) {
          return r.text();
        })
        .then(function (html) {
          var doc = new DOMParser().parseFromString(html, "text/html");
          var grid = document.querySelector("main ul.grid");
          if (!grid) return;
          grid.innerHTML = "";
          savedIds().forEach(function (id) {
            var card = doc.querySelector('article[data-lid="' + id + '"]');
            if (card) grid.appendChild(document.importNode(card.closest("li"), true));
          });
          if (!grid.children.length) grid.innerHTML = '<li style="grid-column:1/-1;padding:40px 0;text-align:center;color:#b5b5bc">Nothing saved yet. Tap the heart on a listing.</li>';
        });
    });

  // ------------------------------------------------------------------- bag
  function rands(cents) {
    var whole = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+$)/g, ",");
    return "R" + whole + (cents % 100 ? "." + ("0" + (cents % 100)).slice(-2) : "");
  }
  if (here === "/pay/bag/")
    ready(function () {
      var items = memory.bag || [];
      var h = document.querySelector("main h1");
      if (!h) return;
      h.textContent = rands(
        items.reduce(function (t, b) {
          return t + b.cents;
        }, 0),
      );
      h.nextElementSibling.textContent = items.length === 1 ? "1 item" : items.length + " items";
    });
  if (here === "/orders/")
    ready(function () {
      if (!memory.paid) return;
      var p = document.createElement("p");
      p.setAttribute("role", "status");
      p.style.cssText = "margin-top:20px;border-radius:16px;padding:16px;font-weight:600;background:rgba(25,195,125,.15);color:#19c37d";
      p.textContent = "Paid. " + (memory.paid === 1 ? "Your order is with the seller" : "All " + memory.paid + " orders are with the sellers") + " to confirm.";
      var main = document.querySelector("main h1");
      if (main) main.closest("[data-cj-perch]").after(p);
      memory.paid = 0;
      remember();
    });

  // ----------------------------------------------------------------- orders
  if (FACTS.order)
    ready(function () {
      var pill = document.querySelector("main .rounded-full");
      var img = document.querySelector("main img");
      var total = all("main dt").filter(function (d) {
        return d.textContent === "Total" || d.textContent === "You receive";
      })[0];
      memory.orders[FACTS.order.listing] = {
        url: location.pathname,
        title: FACTS.order.title,
        status: pill ? pill.textContent : "Paid",
        tone: pill ? pill.className : "",
        img: img && img.closest(".rounded-2xl") ? img.currentSrc || img.src : "",
        total: total && total.nextElementSibling ? total.nextElementSibling.textContent : "",
        when: Date.now(),
      };
      remember();
      var box = document.querySelector("main address");
      var a = memory.address;
      if (box && a && BASE === ROOT) {
        var lines = [a.name, a.line1 + (a.line2 ? ", " + a.line2 : ""), a.city + ", " + (a.provinceName || "") + ", " + a.postalCode, a.phone];
        box.textContent = "";
        lines.forEach(function (l) {
          box.appendChild(document.createTextNode(l));
          box.appendChild(document.createElement("br"));
        });
      }
    });
  ready(function () {
    var m = /^\/listings\/([^/]+)\/$/.exec(here);
    var o = m && memory.orders[m[1]];
    if (o && BASE === ROOT)
      all('a[href^="' + BASE + '/checkout/"]').forEach(function (a) {
        a.setAttribute("href", o.url);
        a.textContent = "See your order";
      });
    if (here !== "/orders/" || BASE !== ROOT) return;
    var list = document.querySelector("main ul.divide-y");
    var model = list && list.querySelector("li");
    if (!model) return;
    Object.keys(memory.orders)
      .sort(function (x, y) {
        return memory.orders[x].when - memory.orders[y].when;
      })
      .forEach(function (id) {
        var it = memory.orders[id];
        var li = model.cloneNode(true);
        li.querySelector("a").setAttribute("href", it.url);
        var title = li.querySelector(".truncate");
        title.textContent = it.title;
        title.nextElementSibling.textContent = it.total + " · just now";
        var pill = li.querySelector(".rounded-full");
        pill.textContent = it.status;
        if (it.tone) pill.className = it.tone + " mt-1.5";
        if (pill.nextElementSibling) pill.nextElementSibling.remove();
        var pic = li.querySelector("img");
        if (pic && it.img) {
          pic.removeAttribute("srcset");
          pic.src = it.img;
        } else if (pic) pic.style.visibility = "hidden";
        list.insertBefore(li, list.firstChild);
      });
  });

  // --------------------------------------------------------------- messages
  var thread = /^\/messages\/([^/]+)\/$/.exec(here);
  function bubble(text) {
    var ol = document.querySelector('ol[aria-label="Messages"]');
    if (!ol) return;
    var li = document.createElement("li");
    var row = document.createElement("div");
    row.style.cssText = "display:flex;justify-content:flex-end;margin-top:8px";
    var b = document.createElement("div");
    b.style.cssText = "max-width:85%;background:#ff6a00;color:#0b0b0c;border-radius:10px;padding:8px 14px;font-size:15px;line-height:1.35;white-space:pre-line;overflow-wrap:anywhere";
    b.textContent = text;
    row.appendChild(b);
    li.appendChild(row);
    ol.appendChild(li);
    li.scrollIntoView({ block: "center" });
  }
  if (thread)
    ready(function () {
      var mine = memory.chats[thread[1]] || [];
      // The recorded chat opens with the standard question; show what was really typed.
      if (/^about-/.test(thread[1]) && mine.length) {
        var last = all('ol[aria-label="Messages"] li').pop();
        if (last) last.remove();
      }
      mine.forEach(bubble);
    });

  // --------------------------------------------------------------- services
  if (FACTS.service && memory.service)
    ready(function () {
      var s = memory.service;
      var h = document.querySelector("main h1");
      if (h && s.model) h.textContent = s.model;
      all("main dt").forEach(function (dt) {
        var v = { Condition: s.condition, Problems: s.problems, Where: s.where }[dt.textContent];
        if (v && dt.nextElementSibling) dt.nextElementSibling.textContent = v;
      });
      all("main p").forEach(function (p) {
        if (/What you typed shows here/.test(p.textContent)) p.textContent = s.description;
      });
    });
  function chosen(form, name) {
    return all('input[name="' + name + '"]:checked', form).map(function (i) {
      var l = i.closest("label");
      var b = l && (l.querySelector(".font-bold") || l);
      return b ? b.textContent.trim() : "";
    });
  }
  function picked(form, id) {
    var el = form.querySelector("#" + id);
    return el && el.selectedIndex > 0 ? el.options[el.selectedIndex].textContent : "";
  }

  document.addEventListener(
    "submit",
    function (e) {
      var form = e.target;
      var action = form.getAttribute("action") || "";
      var method = (form.getAttribute("method") || "get").toLowerCase();
      e.preventDefault();
      e.stopImmediatePropagation();
      var f = fields(form, e.submitter);
      if (method === "get" && action.charAt(0) === "/") {
        var q = new URLSearchParams();
        Object.keys(f).forEach(function (k) {
          if (f[k] !== "") q.append(k, f[k]);
        });
        all("input:checked", form).forEach(function (i) {
          if (i.name && q.getAll(i.name).indexOf(i.value) < 0) q.append(i.name, i.value);
        });
        var path = action.indexOf(BASE) === 0 ? action : BASE + action;
        location.href = path.replace(/\/?$/, "/") + (String(q) ? "?" + q : "");
        return;
      }
      // Choosing a sample account opens that person's copy of the site.
      if (f.account && ACCOUNTS[f.account]) {
        var next = f.next && f.next.charAt(0) === "/" && f.next !== "/" ? f.next.replace(/\/?$/, "/") : "/account/";
        location.href = ACCOUNTS[f.account] + (f.account === "demo-kabelo" ? next : "/account/");
        return;
      }
      var label = e.submitter ? (e.submitter.textContent || "").trim() || e.submitter.getAttribute("aria-label") || "" : "";
      if (label === "Sign out") return void location.assign(ROOT + "/signin/");
      if (/Save for later|Remove from saved/.test(label)) {
        var id = here.split("/")[2];
        var ids = savedIds().slice();
        var at = ids.indexOf(id);
        if (at > -1) ids.splice(at, 1);
        else ids.unshift(id);
        memory.saved = ids;
        remember();
        paintHeart();
        return;
      }
      if (f.body !== undefined && thread) {
        if (!f.body.trim()) return;
        (memory.chats[thread[1]] = memory.chats[thread[1]] || []).push(f.body);
        remember();
        bubble(f.body);
        form.reset();
        return;
      }
      if (f.body !== undefined && GO["*message"]) {
        var name = GO["*message"].split("/").slice(-2)[0];
        (memory.chats[name] = memory.chats[name] || []).push(f.body);
        remember();
        location.href = GO["*message"];
        return;
      }
      if (/^\/checkout\//.test(here)) {
        if (f.fulfilment !== "collection") {
          var missing = ["name", "phone", "line1", "city", "province", "postalCode"].filter(function (k) {
            return !f[k];
          })[0];
          if (missing) {
            var el = form.querySelector("#" + missing);
            toast("Fill in your delivery details. They stay on this device.");
            if (el) el.focus();
            return;
          }
          f.provinceName = picked(form, "province");
          memory.address = f;
          remember();
        }
        var to = GO[f.fulfilment + (f.protection ? "+" : "")];
        if (to) return void (location.href = to);
      }
      // The bag: one payment, one order per item.
      if (here === "/bag/" && GO["*pay"]) {
        var rows = all("[data-bag-row]", form).filter(function (r) {
          return r.dataset.how;
        });
        if (form.querySelector("#line1")) {
          var gap = ["name", "phone", "line1", "city", "province", "postalCode"].filter(function (k) {
            return !f[k];
          })[0];
          if (gap) {
            toast("Fill in your delivery details. They stay on this device.");
            var where = form.querySelector("#" + gap);
            if (where) where.focus();
            return;
          }
          f.provinceName = picked(form, "province");
          memory.address = f;
        }
        memory.bag = rows.map(function (r) {
          var img = r.querySelector("img");
          var how = r.dataset.how;
          return { id: r.dataset.bagRow, title: r.dataset.title, cents: Number(r.dataset.total), img: img ? img.currentSrc || img.src : "", url: BASE + "/orders/" + r.dataset.bagRow + "-" + how.replace("+", "-safe").replace("_", "-") + "-0/" };
        });
        remember();
        if (memory.bag.length) location.href = GO["*pay"];
        return;
      }
      if (here === "/pay/bag/" && label === "Approve the test payment") {
        (memory.bag || []).forEach(function (b, i) {
          memory.orders[b.id] = { url: b.url, title: b.title, status: "Paid", tone: "", img: b.img, total: rands(b.cents), when: Date.now() + i };
        });
        var bought = (memory.bag || []).map(function (b) {
          return b.id;
        });
        var left = (document.cookie.match(/(?:^|; )cd_bag=([^;]*)/) || ["", ""])[1].split(".").filter(function (id) {
          return id && bought.indexOf(id) < 0;
        });
        document.cookie = "cd_bag=" + left.join(".") + "; path=" + BASE + "; max-age=" + (left.length ? 2592000 : 0) + "; samesite=lax";
        memory.bag = null;
        memory.paid = bought.length;
        remember();
        location.href = BASE + "/orders/";
        return;
      }
      if (GO["*service"] && form.querySelector("#description")) {
        if (!picked(form, "modelSlug") || (f.description || "").trim().length < 10) {
          toast("Choose the model and tell us a little more first.");
          return;
        }
        memory.service = { model: picked(form, "modelSlug"), condition: chosen(form, "condition")[0] || "", problems: chosen(form, "problems").join(", "), where: f.city + ", " + picked(form, "province"), description: f.description };
        remember();
        location.href = GO["*service"];
        return;
      }
      if (f.note !== undefined && f.note.trim().length < 10) return void toast("Say what's wrong in a sentence or two.");
      if (GO[label]) return void (location.href = GO[label]);
      if (/report\/$/.test(here)) return void toast("On the full site a moderator gets this report.");
      toast();
    },
    true,
  );

  // The filter form remembers what you picked.
  function fillForms(q) {
    [].forEach.call(document.querySelectorAll('form[action*="/listings"]'), function (f) {
      [].forEach.call(f.elements, function (e) {
        if (!e.name || e.type === "hidden" || e.type === "search") return;
        var all = q.getAll(e.name);
        if (e.type === "checkbox" || e.type === "radio") e.checked = all.indexOf(e.value) > -1 || (e.type === "radio" && !e.value && !all.join(""));
        else if (all.length) e.value = all[0];
      });
    });
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest('button[aria-haspopup="dialog"]');
    if (b && /Filters/.test(b.textContent)) setTimeout(fillForms, 60, new URLSearchParams(location.search));
  });

  // Listings: filter and sort what's already on the page, with CSS so React's DOM is untouched.
  function filter(words_too) {
    if (location.pathname.replace(/\/$/, "") !== BASE + "/listings") return;
    var q = new URLSearchParams(location.search);
    if (!String(q)) return;
    var cards = [].slice.call(document.querySelectorAll("article[data-lid]"));
    if (!cards.length) return;
    var words = (q.get("q") || "").toLowerCase().split(/\s+/).filter(Boolean);
    var min = Number((q.get("min") || "").replace(/\D/g, "")) * 100;
    var max = Number((q.get("max") || "").replace(/\D/g, "")) * 100;
    var conditions = q.getAll("condition");
    var keep = cards.filter(function (c) {
      var d = c.dataset;
      return (
        (!q.get("platform") || d.platform === q.get("platform")) &&
        (!q.get("type") || d.type === q.get("type")) &&
        (!q.get("model") || d.model === q.get("model")) &&
        (!q.get("province") || d.province === q.get("province")) &&
        (!q.get("verified") || d.verified === "1") &&
        (!q.get("seller") || d.seller === q.get("seller")) &&
        (!conditions.length || conditions.indexOf(d.condition) > -1) &&
        (!min || Number(d.cents) >= min) &&
        (!max || Number(d.cents) <= max) &&
        words.every(function (w) {
          return d.text.indexOf(w) > -1;
        })
      );
    });
    var sort = q.get("sort");
    keep.sort(function (a, b) {
      if (sort === "price_asc") return a.dataset.cents - b.dataset.cents;
      if (sort === "price_desc") return b.dataset.cents - a.dataset.cents;
      return a.dataset.when < b.dataset.when ? 1 : -1;
    });
    var ids = keep.map(function (c) {
      return c.dataset.lid;
    });
    var css = cards
      .map(function (c) {
        var i = ids.indexOf(c.dataset.lid);
        return 'li:has(>article[data-lid="' + c.dataset.lid + '"]){' + (i < 0 ? "display:none" : "order:" + i) + "}";
      })
      .join("");
    var style = document.getElementById("preview-filter") || document.head.appendChild(Object.assign(document.createElement("style"), { id: "preview-filter" }));
    style.textContent = css;
    // Text changes wait until React has hydrated, or it would see a mismatch.
    if (!words_too) return;
    fillForms(q);
    var chip = document.querySelector("[data-verified-chip]");
    if (chip && q.get("verified")) {
      chip.style.cssText = "border-color:#ff6a00;background:rgba(255,106,0,.12);color:#f4f4f2";
      chip.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        q.delete("verified");
        location.search = String(q);
      }, true);
    }
    var count = document.querySelector('section[aria-label="Results"] p[aria-live]');
    if (count) count.textContent = keep.length === 1 ? "1 listing" : keep.length + " listings";
    var names = { playstation: "PlayStation", xbox: "Xbox", nintendo: "Nintendo", "pc-handheld": "PC handhelds", retro: "Retro", console: "Consoles", game: "Games", controller: "Controllers", accessory: "Accessories" };
    var h1 = document.querySelector("main h1");
    var title = [names[q.get("platform")], names[q.get("type")]].filter(Boolean).join(" ") || (q.get("q") ? "Results for “" + q.get("q") + "”" : max && !min ? "Under R" + (max / 100).toLocaleString("en-US") : "");
    if (h1 && title) h1.textContent = title;
    [].forEach.call(document.querySelectorAll('nav[aria-label="Platforms"] a, nav[aria-label="Product types"] a'), function (a) {
      var p = new URL(a.href).searchParams;
      var on = (q.get("platform") && a.textContent.trim() === names[q.get("platform")]) || (q.get("type") && a.textContent.trim() === names[q.get("type")]);
      if (on) a.style.cssText = "border-color:#ff6a00;background:rgba(255,106,0,.12);color:#f4f4f2";
      else if (String(p) === "" && q.get("platform")) a.style.cssText = "border-color:#2c2c31;background:none";
    });
  }
  window.addEventListener("load", function () {
    setTimeout(filter, 900, true);
    setTimeout(filter, 2600, true);
  });
  // Hide before paint as well, so unfiltered cards don't flash.
  document.addEventListener("DOMContentLoaded", function () {
    filter(false);
  });
})();
