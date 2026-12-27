/*
 * Oh Stuffing — Kitchen & Nutrition Suite: shared core.
 * Storage, nutrient catalog, small DOM helpers, the API caller and the bridge
 * to the main app (window.OhStuffingApp, set up at the end of index.html).
 * Nothing here touches the main app's state directly.
 */
(function(){
  "use strict";

  var KEYS = {
    goals: "oh_stuffing_nutrition_goals",
    logs: "oh_stuffing_nutrition_logs",
    profile: "oh_stuffing_diet_profile",
    weekly: "oh_stuffing_weekly_menu",
    updated: "oh_stuffing_kitchen_updated"
  };

  // mode "limit" = a daily maximum (stay under), "goal" = a daily target (reach it).
  var NUTRIENTS = [
    { key: "calories", label: "Calories", short: "Cal", unit: "kcal", goal: 2000, on: true, mode: "limit" },
    { key: "protein", label: "Protein", short: "Protein", unit: "g", goal: 60, on: true, mode: "goal" },
    { key: "carbs", label: "Carbs", short: "Carbs", unit: "g", goal: 225, on: true, mode: "limit" },
    { key: "sugars", label: "Sugars", short: "Sugar", unit: "g", goal: 25, on: false, mode: "limit" },
    { key: "fat", label: "Fat", short: "Fat", unit: "g", goal: 70, on: false, mode: "limit" },
    { key: "satfat", label: "Saturated Fat", short: "Sat fat", unit: "g", goal: 15, on: false, mode: "limit" },
    { key: "fiber", label: "Fiber", short: "Fiber", unit: "g", goal: 28, on: false, mode: "goal" },
    { key: "sodium", label: "Sodium", short: "Sodium", unit: "mg", goal: 2000, on: false, mode: "limit" }
  ];

  // ---------- Storage ----------
  function read(key, fallback){
    try{
      var raw = localStorage.getItem(key);
      if(raw) return JSON.parse(raw);
    }catch(e){}
    return fallback;
  }
  var SYNCED = {};
  function write(key, value){
    try{
      localStorage.setItem(key, JSON.stringify(value));
      if(SYNCED[key]){
        localStorage.setItem(KEYS.updated, String(Date.now()));
        schedulePush();
      }
      return true;
    }
    catch(e){ return false; }
  }

  function dateKey(d){
    d = d || new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  // ---------- Nutrition goals ----------
  function loadGoals(){
    var saved = read(KEYS.goals, null) || {};
    var nutrients = {};
    NUTRIENTS.forEach(function(n){
      var s = saved.nutrients && saved.nutrients[n.key];
      nutrients[n.key] = {
        on: s && typeof s.on === "boolean" ? s.on : n.on,
        goal: s && Number(s.goal) > 0 ? Number(s.goal) : n.goal,
        mode: s && (s.mode === "goal" || s.mode === "limit") ? s.mode : n.mode
      };
    });
    var custom = Array.isArray(saved.custom) ? saved.custom.filter(function(c){
      return c && /^custom_[a-z0-9]{1,30}$/.test(c.key) && String(c.label || "").trim();
    }).map(function(c){ if(c.mode !== "goal") c.mode = "limit"; return c; }) : [];
    return { nutrients: nutrients, custom: custom };
  }
  function saveGoals(goals){
    write(KEYS.goals, goals);
    emit("kitchen:goals-changed");
  }
  /** Every nutrient the user has switched on, in display order: [{key,label,short,unit,goal}]. */
  function tracked(){
    var g = loadGoals();
    var out = [];
    NUTRIENTS.forEach(function(n){
      var s = g.nutrients[n.key];
      if(s.on) out.push({ key: n.key, label: n.label, short: n.short, unit: n.unit, goal: s.goal, mode: s.mode });
    });
    g.custom.forEach(function(c){
      if(c.on !== false) out.push({ key: c.key, label: c.label, short: c.label, unit: c.unit || "", goal: Number(c.goal) || 0, mode: c.mode });
    });
    return out;
  }
  /** What the server needs to know about tracked nutrients. */
  function trackedForApi(){
    return tracked().map(function(t){ return { key: t.key, label: t.label, unit: t.unit }; });
  }

  // ---------- Nutrition logs ----------
  function loadLogs(){
    var logs = read(KEYS.logs, {});
    return logs && typeof logs === "object" && !Array.isArray(logs) ? logs : {};
  }
  function logsFor(day){
    var list = loadLogs()[day];
    return Array.isArray(list) ? list : [];
  }
  function addLog(day, entry){
    var logs = loadLogs();
    if(!Array.isArray(logs[day])) logs[day] = [];
    entry.id = entry.id || ("n" + Date.now() + Math.random().toString(16).slice(2, 8));
    entry.time = entry.time || new Date().toISOString();
    logs[day].push(entry);
    // Keep about a year of history so localStorage stays small.
    var days = Object.keys(logs).sort();
    while(days.length > 370){ delete logs[days.shift()]; }
    write(KEYS.logs, logs);
    emit("kitchen:logs-changed");
    return entry;
  }
  function removeLog(day, id){
    var logs = loadLogs();
    if(!Array.isArray(logs[day])) return;
    logs[day] = logs[day].filter(function(e){ return e.id !== id; });
    if(!logs[day].length) delete logs[day];
    write(KEYS.logs, logs);
    emit("kitchen:logs-changed");
  }
  function sumValues(list){
    var total = {};
    (list || []).forEach(function(v){
      if(!v) return;
      Object.keys(v).forEach(function(k){
        var n = Number(v[k]);
        if(isFinite(n)) total[k] = (total[k] || 0) + n;
      });
    });
    return total;
  }

  // ---------- Diet profile ----------
  var DIETS = [
    { id: "standard", label: "None / Standard" },
    { id: "keto", label: "Keto / Low Carb" },
    { id: "paleo", label: "Paleo" },
    { id: "vegetarian", label: "Vegetarian" },
    { id: "vegan", label: "Vegan" },
    { id: "carnivore", label: "Carnivore" },
    { id: "mediterranean", label: "Mediterranean" },
    { id: "gluten-free", label: "Gluten-Free" },
    { id: "dairy-free", label: "Dairy-Free" },
    { id: "diabetic", label: "Diabetic / Low Glycemic" },
    { id: "whole30", label: "Whole30" },
    { id: "custom", label: "Custom" }
  ];
  var ALLERGENS = [
    { id: "peanuts", label: "Peanuts" },
    { id: "tree-nuts", label: "Tree Nuts" },
    { id: "shellfish", label: "Shellfish" },
    { id: "fish", label: "Fish" },
    { id: "eggs", label: "Eggs" },
    { id: "dairy", label: "Milk / Dairy" },
    { id: "soy", label: "Soy" },
    { id: "wheat", label: "Wheat / Gluten" },
    { id: "sesame", label: "Sesame" }
  ];
  function loadProfile(){
    var p = read(KEYS.profile, null) || {};
    var dietIds = DIETS.map(function(d){ return d.id; });
    var allergyIds = ALLERGENS.map(function(a){ return a.id; });
    var diets = Array.isArray(p.diets) ? p.diets.filter(function(d){ return dietIds.indexOf(d) !== -1; }) : [];
    if(!diets.length) diets = ["standard"];
    return {
      diets: diets,
      customDiet: typeof p.customDiet === "string" ? p.customDiet : "",
      allergies: Array.isArray(p.allergies) ? p.allergies.filter(function(a){ return allergyIds.indexOf(a) !== -1; }) : [],
      other: typeof p.other === "string" ? p.other : "",
      avoidTags: Array.isArray(p.avoidTags) ? p.avoidTags.map(String).filter(Boolean).slice(0, 30) : []
    };
  }
  function saveProfile(p){
    write(KEYS.profile, p);
    emit("kitchen:profile-changed");
  }
  function profileSummary(p){
    p = p || loadProfile();
    var parts = [];
    var diets = p.diets.filter(function(d){ return d !== "standard"; }).map(function(id){
      if(id === "custom") return p.customDiet ? "Custom: " + p.customDiet : "Custom";
      var d = DIETS.find(function(x){ return x.id === id; });
      return d ? d.label : id;
    });
    parts.push(diets.length ? diets.join(", ") : "No special diet");
    var al = p.allergies.map(function(id){
      var a = ALLERGENS.find(function(x){ return x.id === id; });
      return a ? a.label : id;
    });
    p.avoidTags.forEach(function(t){ al.push(t); });
    if(p.other.trim()) al.push(p.other.trim());
    if(al.length) parts.push("Avoiding: " + al.join(", "));
    return parts.join(" · ");
  }

  /** Everything a label scan should flag: allergy pills, avoid tags and typed dislikes. */
  function avoidList(p){
    p = p || loadProfile();
    var out = [];
    function add(t){
      t = String(t || "").trim();
      if(t && !out.some(function(x){ return x.toLowerCase() === t.toLowerCase(); })) out.push(t);
    }
    p.allergies.forEach(function(id){ var a = ALLERGENS.find(function(x){ return x.id === id; }); if(a) add(a.label); });
    p.avoidTags.forEach(add);
    p.other.split(/[,;\n]+/).forEach(add);
    return out.slice(0, 30);
  }
  var AVOID_SUGGESTIONS = ["High Fructose Corn Syrup", "Added sugar", "Artificial sweeteners", "MSG", "Red 40 / artificial colors", "Palm oil", "Nitrates / nitrites", "Hydrogenated oils", "Caffeine", "Alcohol"];
  /** Tag editor for ingredients to flag on labels. Saves straight to the diet profile. */
  function renderAvoidEditor(box, onSaved){
    box.innerHTML = "";
    var p = loadProfile();
    var tagsWrap = el("div", { className: "ks-pills", role: "list", "aria-label": "Ingredients to flag" });
    var note = el("div", { className: "ks-saved", role: "status", "aria-live": "polite" });
    var noteTimer = null;
    function persist(message){
      // Only this editor's field; other profile fields may have changed elsewhere.
      var fresh = loadProfile();
      fresh.avoidTags = p.avoidTags.slice();
      saveProfile(fresh);
      paint();
      note.textContent = message || "✓ Saved";
      if(noteTimer) clearTimeout(noteTimer);
      noteTimer = setTimeout(function(){ note.textContent = ""; }, 6000);
      if(onSaved) onSaved(fresh);
    }
    function paint(){
      tagsWrap.innerHTML = "";
      if(!p.avoidTags.length) tagsWrap.appendChild(el("span", { className: "ks-hint", text: "No extra ingredients yet." }));
      p.avoidTags.forEach(function(t){
        tagsWrap.appendChild(el("button", { type: "button", className: "ks-pill ks-pill-tag", role: "listitem", "aria-label": "Remove " + t, onClick: function(){
          p.avoidTags = p.avoidTags.filter(function(x){ return x !== t; });
          persist("✓ Removed “" + t + "”");
        } }, [t + "  ✕"]));
      });
      sugg.innerHTML = "";
      AVOID_SUGGESTIONS.filter(function(sg){ return !p.avoidTags.some(function(x){ return x.toLowerCase() === sg.toLowerCase(); }); }).forEach(function(sg){
        sugg.appendChild(el("button", { type: "button", className: "ks-pill", text: "+ " + sg, onClick: function(){ addTag(sg); } }));
      });
    }
    function addTag(t){
      t = String(t || "").replace(/\s+/g, " ").trim().slice(0, 40);
      if(!t || p.avoidTags.some(function(x){ return x.toLowerCase() === t.toLowerCase(); })) return;
      p.avoidTags.push(t);
      persist("✓ Saved “" + t + "” to your avoid list");
    }
    var input = el("input", { type: "text", className: "ks-input", maxlength: "40", placeholder: "Type an ingredient, e.g. corn syrup", "aria-label": "Ingredient to flag" });
    input.addEventListener("keydown", function(ev){ if(ev.key === "Enter"){ ev.preventDefault(); addTag(input.value); input.value = ""; } });
    var addBtn = button("➕ Add", { variant: "soft", onClick: function(){ addTag(input.value); input.value = ""; input.focus(); } });
    var sugg = el("div", { className: "ks-pills" });
    box.appendChild(el("div", { className: "ks-label", text: "Ingredients to flag on labels" }));
    box.appendChild(tagsWrap);
    box.appendChild(el("div", { className: "ks-row ks-custom-add" }, [input, addBtn]));
    box.appendChild(el("div", { className: "ks-hint", text: "Quick add:" }));
    box.appendChild(sugg);
    box.appendChild(button("💾 Save my avoid list", { variant: "primary", onClick: function(){
      if(input.value.trim()){ addTag(input.value); input.value = ""; }
      persist("✓ Saved. Flagging: " + (p.avoidTags.length ? p.avoidTags.join(", ") : "nothing extra yet"));
    } }));
    box.appendChild(note);
    paint();
  }

  // ---------- Account sync (signed-in only; settings and logged numbers, never photos) ----------
  SYNCED[KEYS.goals] = SYNCED[KEYS.logs] = SYNCED[KEYS.profile] = true;
  var pushTimer = null;
  var synced = false;
  function signedIn(){
    var a = window.OhStuffingApp;
    return !!(a && a.isSignedIn && a.isSignedIn());
  }
  function localStamp(){ return Number(localStorage.getItem(KEYS.updated)) || 0; }
  function snapshot(){
    var logs = loadLogs();
    var days = Object.keys(logs).sort().slice(-60);
    var recent = {};
    days.forEach(function(d){ recent[d] = logs[d]; });
    return { updatedAt: localStamp() || Date.now(), goals: read(KEYS.goals, null), profile: read(KEYS.profile, null), logs: recent };
  }
  function schedulePush(){
    if(!synced || !signedIn()) return;
    if(pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(function(){
      pushTimer = null;
      fetch("/api/kitchen-prefs", {
        method: "PUT", credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prefs: snapshot() })
      }).catch(function(){});
    }, 1200);
  }
  function syncFromAccount(){
    if(synced || !signedIn()) return Promise.resolve(false);
    synced = true;
    return fetch("/api/kitchen-prefs", { credentials: "same-origin" }).then(function(res){
      return res.ok ? res.json() : null;
    }).then(function(data){
      var remote = data && data.prefs;
      if(!remote){ if(localStamp()) schedulePush(); return false; }
      // Settings: newer copy wins. Logs: keep every entry from both.
      if((Number(remote.updatedAt) || 0) > localStamp()){
        if(remote.goals) localStorage.setItem(KEYS.goals, JSON.stringify(remote.goals));
        if(remote.profile) localStorage.setItem(KEYS.profile, JSON.stringify(remote.profile));
      }
      var logs = loadLogs();
      Object.keys(remote.logs || {}).forEach(function(day){
        var mine = Array.isArray(logs[day]) ? logs[day] : [];
        (remote.logs[day] || []).forEach(function(e){
          if(e && e.id && !mine.some(function(m){ return m.id === e.id; })) mine.push(e);
        });
        if(mine.length) logs[day] = mine;
      });
      localStorage.setItem(KEYS.logs, JSON.stringify(logs));
      localStorage.setItem(KEYS.updated, String(Math.max(localStamp(), Number(remote.updatedAt) || 0)));
      emit("kitchen:goals-changed");
      emit("kitchen:profile-changed");
      emit("kitchen:logs-changed");
      schedulePush();
      return true;
    }).catch(function(){ synced = false; return false; });
  }
  window.addEventListener("load", function(){ setTimeout(syncFromAccount, 3000); });

  // ---------- Events ----------
  function emit(name, detail){
    try{ document.dispatchEvent(new CustomEvent(name, { detail: detail })); }catch(e){}
  }
  function on(name, fn){ document.addEventListener(name, fn); }

  // ---------- DOM helpers (textContent only — never innerHTML with data) ----------
  function el(tag, attrs, children){
    var node = document.createElement(tag);
    if(attrs){
      Object.keys(attrs).forEach(function(k){
        var v = attrs[k];
        if(v == null || v === false) return;
        if(k === "text") node.textContent = v;
        else if(k === "className") node.className = v;
        else if(k === "onClick") node.addEventListener("click", v);
        else if(k === "onInput") node.addEventListener("input", v);
        else if(k === "onChange") node.addEventListener("change", v);
        else if(k === "hidden") node.hidden = !!v;
        else if(k === "value") node.value = v;
        else if(k === "checked") node.checked = !!v;
        else if(k === "disabled") node.disabled = !!v;
        else node.setAttribute(k, v === true ? "" : String(v));
      });
    }
    (Array.isArray(children) ? children : (children == null ? [] : [children])).forEach(function(c){
      if(c == null || c === false) return;
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return node;
  }
  function button(text, opts){
    opts = opts || {};
    return el("button", {
      type: "button",
      className: "ks-btn" + (opts.variant ? " ks-btn-" + opts.variant : ""),
      text: text,
      onClick: opts.onClick,
      "aria-pressed": opts.pressed == null ? null : (opts.pressed ? "true" : "false"),
      "aria-label": opts.label || null,
      disabled: opts.disabled
    });
  }

  /** A dialog in the app's style. Returns { dlg, body, open, close, setTitle }. */
  function makeDialog(id, title){
    var dlg = el("dialog", { id: id, className: "ks-dialog", "aria-labelledby": id + "Title" });
    var head = el("div", { className: "ks-head" });
    var h = el("h2", { id: id + "Title", text: title });
    var x = el("button", { type: "button", className: "ks-x", "aria-label": "Close", text: "✕" });
    head.appendChild(h);
    head.appendChild(x);
    var body = el("div", { className: "ks-body" });
    dlg.appendChild(head);
    dlg.appendChild(body);
    document.body.appendChild(dlg);
    function close(){ if(dlg.open) dlg.close(); }
    x.addEventListener("click", close);
    dlg.addEventListener("click", function(ev){ if(ev.target === dlg) close(); });
    return {
      dlg: dlg,
      body: body,
      open: function(){ if(!dlg.open) dlg.showModal(); },
      close: close,
      setTitle: function(t){ h.textContent = t; }
    };
  }

  var toastTimer = null;
  function toast(message){
    var t = document.getElementById("ksToast");
    if(!t){
      t = el("div", { id: "ksToast", className: "ks-toast", role: "status", "aria-live": "polite" });
      document.body.appendChild(t);
    }
    // Show above an open modal dialog too.
    var openDlg = Array.prototype.slice.call(document.querySelectorAll("dialog[open]")).pop();
    var host = openDlg || document.body;
    if(t.parentNode !== host) host.appendChild(t);
    t.textContent = message;
    t.hidden = false;
    if(toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){ t.hidden = true; }, 3200);
  }

  function fmt(n){
    n = Number(n) || 0;
    var r = n >= 100 ? Math.round(n) : Math.round(n * 10) / 10;
    return r.toLocaleString();
  }

  /** Small badges like "520 kcal · 32 g Protein" for the user's tracked metrics only. */
  function badges(values, list){
    list = list || tracked();
    var wrap = el("div", { className: "ks-badges" });
    list.forEach(function(t){
      var v = values && values[t.key];
      if(v == null || !isFinite(Number(v))) return;
      wrap.appendChild(el("span", { className: "ks-badge", text: fmt(v) + (t.unit ? " " + t.unit : "") + (t.key === "calories" ? "" : " " + t.short) }));
    });
    return wrap;
  }

  // ---------- Bridge & AI ----------
  function app(){ return window.OhStuffingApp || null; }

  function ensureAccess(label){
    var a = app();
    if(!a) return Promise.resolve(true);
    return Promise.resolve(a.requireAccess(label));
  }

  function api(path, payload){
    return fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function(res){
      return res.json().catch(function(){ return null; }).then(function(data){
        if(res.ok && data) return data;
        var type = data && data.error && data.error.type;
        var e = new Error((data && data.error && data.error.message) || ("Request failed (" + res.status + ")"));
        if(type === "auth_required") e.code = "auth_required";
        else if(type === "subscription_required" || res.status === 402) e.code = "subscription_required";
        else if(type === "configuration_error") e.code = "configuration_error";
        else if(type === "rate_limit_error" || res.status === 429) e.code = "rate_limited";
        else if(type === "unavailable") e.code = "session_unavailable";
        else e.code = type || "api_error";
        e.serverMessage = data && data.error && data.error.message;
        if(e.code === "auth_required" || e.code === "subscription_required"){
          var a = app();
          if(a) a.openUpgradeGate("Kitchen & Nutrition AI");
        }
        throw e;
      });
    }, function(){
      var e = new Error("Couldn't reach Oh Stuffing just now. Check your connection and try again.");
      e.code = "api_error";
      throw e;
    });
  }
  function errorText(err){
    var code = err && err.code;
    // Our own friendly server messages (bad photo, not food, busy) read well as-is.
    if(code === "not_food" || code === "invalid_request_error") return err.message;
    var a = app();
    if(a && code) return a.aiErrorMessage(code, err.serverMessage || err.message);
    return (err && err.message) || "Something went wrong. Please try again.";
  }

  // ---------- Ingredient helpers (used by the Weekly Menu and the Vault picker) ----------
  var UNIT_ALIASES = {
    cup: "cup", cups: "cup", c: "cup",
    tbsp: "tbsp", tablespoon: "tbsp", tablespoons: "tbsp", tbs: "tbsp",
    tsp: "tsp", teaspoon: "tsp", teaspoons: "tsp",
    lb: "lb", lbs: "lb", pound: "lb", pounds: "lb",
    oz: "oz", ounce: "oz", ounces: "oz",
    g: "g", gram: "g", grams: "g", kg: "kg",
    ml: "ml", l: "l", liter: "l", liters: "l",
    clove: "clove", cloves: "clove", can: "can", cans: "can",
    pkg: "pkg", package: "pkg", packages: "pkg", bunch: "bunch", bunches: "bunch",
    slice: "slice", slices: "slice", head: "head", heads: "head", large: "", medium: "", small: ""
  };
  var FRACTIONS = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125 };
  function parseNumber(str){
    str = String(str || "").trim();
    if(!str) return NaN;
    var total = 0, any = false;
    str.split(/\s+/).forEach(function(part){
      if(FRACTIONS[part] != null){ total += FRACTIONS[part]; any = true; return; }
      var m = part.match(/^(\d+)([½¼¾⅓⅔⅛])$/);
      if(m){ total += Number(m[1]) + FRACTIONS[m[2]]; any = true; return; }
      if(/^\d+\/\d+$/.test(part)){ var f = part.split("/"); total += Number(f[0]) / Number(f[1]); any = true; return; }
      if(/^\d*\.?\d+$/.test(part)){ total += Number(part); any = true; return; }
      total = NaN;
    });
    return any ? total : NaN;
  }
  /** "1.5 lb" -> { n: 1.5, unit: "lb" }, "3" -> { n: 3, unit: "" }, otherwise null. */
  function parseAmount(amount){
    var s = String(amount || "").trim().toLowerCase().replace(/[()]/g, "");
    if(!s) return null;
    var m = s.match(/^([\d\s\/\.½¼¾⅓⅔⅛]+)\s*([a-z]*)\.?$/);
    if(!m) return null;
    var n = parseNumber(m[1]);
    if(!isFinite(n) || n <= 0) return null;
    var unit = m[2] ? UNIT_ALIASES[m[2]] : "";
    if(unit === undefined) return null;
    return { n: n, unit: unit };
  }
  /** "2 cups flour" -> { item: "flour", amount: "2 cups" } */
  function splitIngredientLine(line){
    var s = String(line || "").replace(/^[\s•\-*–·]+/, "").replace(/\s+/g, " ").trim();
    if(!s) return null;
    var m = s.match(/^([\d\s\/\.½¼¾⅓⅔⅛]+)\s*([A-Za-z]+\.?)?\s+(?:of\s+)?(.+)$/);
    if(m && isFinite(parseNumber(m[1]))){
      var unitWord = (m[2] || "").replace(/\.$/, "").toLowerCase();
      if(unitWord && UNIT_ALIASES[unitWord] !== undefined){
        return { item: m[3].trim(), amount: (m[1].trim() + " " + m[2]).trim() };
      }
      return { item: ((m[2] ? m[2] + " " : "") + m[3]).trim(), amount: m[1].trim() };
    }
    return { item: s, amount: "" };
  }
  /** Best-effort ingredient list from a Recipe Vault entry. */
  function recipeIngredients(recipe){
    if(Array.isArray(recipe.ingredients) && recipe.ingredients.length){
      return recipe.ingredients.map(splitIngredientLine).filter(Boolean);
    }
    var lines = String(recipe.text || "").split(/\r?\n/);
    var out = [];
    var inIngredients = !/ingredients?\s*:?\s*$/im.test(recipe.text || "");
    for(var i = 0; i < lines.length; i++){
      var line = lines[i].trim();
      if(/^ingredients?\s*:?$/i.test(line)){ inIngredients = true; continue; }
      if(/^(steps|instructions|directions|method|preparation)\s*:?$/i.test(line)) break;
      if(!line){ if(out.length) break; continue; }
      if(!inIngredients) continue;
      if(line.length > 70 || /^\d+[\.)]\s+[A-Z]/.test(line)) continue;
      var parsed = splitIngredientLine(line);
      if(parsed) out.push(parsed);
      if(out.length >= 30) break;
    }
    return out;
  }

  window.Kitchen = {
    KEYS: KEYS,
    NUTRIENTS: NUTRIENTS,
    DIETS: DIETS,
    ALLERGENS: ALLERGENS,
    read: read,
    write: write,
    dateKey: dateKey,
    loadGoals: loadGoals,
    saveGoals: saveGoals,
    tracked: tracked,
    trackedForApi: trackedForApi,
    loadLogs: loadLogs,
    logsFor: logsFor,
    addLog: addLog,
    removeLog: removeLog,
    sumValues: sumValues,
    loadProfile: loadProfile,
    saveProfile: saveProfile,
    profileSummary: profileSummary,
    avoidList: avoidList,
    renderAvoidEditor: renderAvoidEditor,
    syncFromAccount: syncFromAccount,
    emit: emit,
    on: on,
    el: el,
    button: button,
    makeDialog: makeDialog,
    toast: toast,
    fmt: fmt,
    badges: badges,
    app: app,
    ensureAccess: ensureAccess,
    api: api,
    errorText: errorText,
    parseAmount: parseAmount,
    splitIngredientLine: splitIngredientLine,
    recipeIngredients: recipeIngredients
  };
})();
