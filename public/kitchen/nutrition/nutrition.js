/*
 * Oh Stuffing — Nutrition Tracker & Photo Scanner.
 * Goals:  localStorage "oh_stuffing_nutrition_goals"
 * Logs:   localStorage "oh_stuffing_nutrition_logs"  ({ "YYYY-MM-DD": [entry, ...] })
 */
(function(){
  "use strict";
  var K = window.Kitchen;
  if(!K) return;
  var el = K.el, button = K.button;

  var ui = null;
  var viewDay = K.dateKey();
  var MULTIPLIERS = [0.5, 1, 1.5, 2];

  function shiftDay(day, delta){
    var p = day.split("-");
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    d.setDate(d.getDate() + delta);
    return K.dateKey(d);
  }
  function dayLabel(day){
    var today = K.dateKey();
    if(day === today) return "Today";
    if(day === shiftDay(today, -1)) return "Yesterday";
    var p = day.split("-");
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  }

  function build(){
    var d = K.makeDialog("nutritionDialog", "📊 Nutrition Tracker");
    var body = d.body;

    var dayNav = el("div", { className: "ks-daynav" });
    var prev = button("‹", { label: "Previous day", onClick: function(){ viewDay = shiftDay(viewDay, -1); render(); } });
    var dayText = el("div", { className: "ks-daynav-label" });
    var next = button("›", { label: "Next day", onClick: function(){ viewDay = shiftDay(viewDay, 1); render(); } });
    dayNav.appendChild(prev); dayNav.appendChild(dayText); dayNav.appendChild(next);

    var fileInput = el("input", { type: "file", accept: "image/*", capture: "environment", className: "ks-file", id: "ksNutritionPhoto" });
    var scanBtn = el("label", { className: "ks-btn ks-btn-hero", "for": "ksNutritionPhoto", role: "button", tabindex: "0", text: "📸 Scan Food or Label" });
    scanBtn.addEventListener("keydown", function(ev){ if(ev.key === "Enter" || ev.key === " "){ ev.preventDefault(); fileInput.click(); } });
    var manualBtn = button("✏️ Quick manual entry", { variant: "soft", onClick: function(){ showConfirm({ itemName: "", servingSize: "", values: {}, source: "manual" }); } });
    var status = el("div", { className: "ks-status", role: "status", "aria-live": "polite" });

    var confirmWrap = el("div", { className: "ks-confirm-wrap" });
    var progress = el("div", { className: "ks-progress-list" });
    var logList = el("ul", { className: "ks-log" });
    var settingsDetails = el("details", { className: "ks-details" });
    settingsDetails.appendChild(el("summary", { text: "⚙️ Choose what to track & daily goals" }));
    var settingsBody = el("div", { className: "ks-settings" });
    settingsDetails.appendChild(settingsBody);

    body.appendChild(dayNav);
    body.appendChild(el("div", { className: "ks-row ks-row-stack" }, [fileInput, scanBtn, manualBtn]));
    body.appendChild(status);
    body.appendChild(confirmWrap);
    body.appendChild(el("h3", { className: "ks-h3", text: "Progress" }));
    body.appendChild(progress);
    body.appendChild(el("h3", { className: "ks-h3", text: "Logged" }));
    body.appendChild(logList);
    body.appendChild(settingsDetails);

    fileInput.addEventListener("change", function(){
      var file = fileInput.files && fileInput.files[0];
      fileInput.value = "";
      if(file) scanPhoto(file);
    });

    ui = { d: d, dayText: dayText, next: next, status: status, confirmWrap: confirmWrap, progress: progress, logList: logList, settingsBody: settingsBody, scanBtn: scanBtn };
    K.on("kitchen:logs-changed", function(){ if(ui.d.dlg.open) render(); });
    K.on("kitchen:goals-changed", function(){ if(ui.d.dlg.open) render(); });
  }

  // ---------- Scan ----------
  function scanPhoto(file){
    ui.status.textContent = "Checking your Pro access…";
    K.ensureAccess("Nutrition Photo Scanner").then(function(ok){
      if(!ok){ ui.status.textContent = "Photo scans come with Oh Stuffing Pro. Manual entry is always free."; return; }
      var t = K.trackedForApi();
      if(!t.length){ ui.status.textContent = "Turn on at least one nutrient below first."; return; }
      ui.status.textContent = "Reading your photo… this can take up to 30 seconds.";
      ui.scanBtn.classList.add("ks-busy");
      var app = K.app();
      var compress = app ? app.compressImage(file, 1280, 0.78) : Promise.reject(new Error("App not ready"));
      return compress.then(function(dataUrl){
        var m = String(dataUrl).match(/^data:(image\/(?:jpeg|webp|png));base64,(.+)$/);
        if(!m) throw Object.assign(new Error("That photo didn't work. Try a JPEG or PNG."), { code: "invalid_request_error" });
        return K.api("/api/nutrition-scan", { image: { media_type: m[1], data: m[2] }, tracked: t });
      }).then(function(res){
        ui.status.textContent = res.isLabel ? "Read the label. Check the numbers, then save." : "Here's our best estimate. Adjust anything, then save.";
        showConfirm({
          itemName: res.itemName,
          servingSize: res.servingSize,
          values: res.values || {},
          confidence: res.confidence,
          isLabel: !!res.isLabel,
          source: "scan"
        });
        if(app) app.track("nutrition_scan_success", { isLabel: !!res.isLabel });
      });
    }).catch(function(err){
      ui.status.textContent = K.errorText(err);
    }).then(function(){
      ui.scanBtn.classList.remove("ks-busy");
    });
  }

  // ---------- Confirmation card ----------
  function showConfirm(draft){
    var t = K.tracked();
    var multiplier = 1;
    var wrap = ui.confirmWrap;
    wrap.innerHTML = "";
    var card = el("div", { className: "ks-card ks-confirm" });
    card.appendChild(el("h3", { className: "ks-h3", text: draft.source === "manual" ? "Add food" : "Check & save" }));
    if(draft.confidence){
      var conf = { high: "High confidence", medium: "Medium confidence — worth a quick check", low: "Low confidence — please check the numbers" }[draft.confidence];
      card.appendChild(el("div", { className: "ks-conf ks-conf-" + draft.confidence, text: (draft.isLabel ? "🏷️ Label · " : "🍽️ Food photo · ") + conf }));
    }
    var nameIn = el("input", { type: "text", className: "ks-input", value: draft.itemName || "", placeholder: "What did you eat?", "aria-label": "Food name" });
    var servingIn = el("input", { type: "text", className: "ks-input", value: draft.servingSize || "", placeholder: "Serving size (optional), e.g. 1 cup", "aria-label": "Serving size" });
    card.appendChild(el("label", { className: "ks-label", text: "Food" }));
    card.appendChild(nameIn);
    card.appendChild(el("label", { className: "ks-label", text: "Serving size" }));
    card.appendChild(servingIn);

    card.appendChild(el("label", { className: "ks-label", text: "How much did you have?" }));
    var seg = el("div", { className: "ks-seg", role: "group", "aria-label": "Portion size" });
    var segBtns = MULTIPLIERS.map(function(m){
      var b = button(m + "x", { pressed: m === 1, onClick: function(){
        multiplier = m;
        segBtns.forEach(function(x, i){ x.setAttribute("aria-pressed", MULTIPLIERS[i] === m ? "true" : "false"); });
        updateTotals();
      } });
      seg.appendChild(b);
      return b;
    });
    card.appendChild(seg);

    var inputs = {};
    var grid = el("div", { className: "ks-nutrient-grid" });
    if(!t.length) grid.appendChild(el("div", { className: "ks-hint", text: "You're not tracking any nutrients yet. Turn some on under “Choose what to track”." }));
    t.forEach(function(n){
      var v = draft.values && draft.values[n.key];
      var input = el("input", { type: "number", inputmode: "decimal", min: "0", step: "any", className: "ks-input ks-num", value: v == null ? "" : String(v), "aria-label": n.label + " per serving" });
      var total = el("span", { className: "ks-total" });
      inputs[n.key] = { input: input, total: total, unit: n.unit };
      input.addEventListener("input", updateTotals);
      grid.appendChild(el("label", { className: "ks-nutrient-row" }, [
        el("span", { className: "ks-nutrient-name", text: n.label + (n.unit ? " (" + n.unit + ")" : "") }),
        input,
        total
      ]));
    });
    card.appendChild(el("div", { className: "ks-hint", text: "Numbers are for 1 serving. The portion button multiplies them." }));
    card.appendChild(grid);

    function computed(){
      var out = {};
      Object.keys(inputs).forEach(function(k){
        var n = parseFloat(inputs[k].input.value);
        if(isFinite(n) && n >= 0) out[k] = Math.round(n * multiplier * 10) / 10;
      });
      return out;
    }
    function updateTotals(){
      var c = computed();
      Object.keys(inputs).forEach(function(k){
        inputs[k].total.textContent = multiplier === 1 || c[k] == null ? "" : "= " + K.fmt(c[k]) + " " + inputs[k].unit;
      });
    }
    updateTotals();

    var msg = el("div", { className: "ks-status" });
    var save = button("✅ Save to " + dayLabel(viewDay), { variant: "primary", onClick: function(){
      var name = nameIn.value.trim();
      if(!name){ msg.textContent = "Add a name for this food."; nameIn.focus(); return; }
      var base = {};
      Object.keys(inputs).forEach(function(k){
        var n = parseFloat(inputs[k].input.value);
        if(isFinite(n) && n >= 0) base[k] = n;
      });
      K.addLog(viewDay, {
        itemName: name.slice(0, 80),
        servingSize: servingIn.value.trim().slice(0, 60),
        multiplier: multiplier,
        perServing: base,
        values: computed(),
        source: draft.source || "manual"
      });
      wrap.innerHTML = "";
      ui.status.textContent = "Saved “" + name + "”.";
    } });
    var cancel = button("Cancel", { variant: "quiet", onClick: function(){ wrap.innerHTML = ""; ui.status.textContent = ""; } });
    card.appendChild(msg);
    card.appendChild(el("div", { className: "ks-row" }, [save, cancel]));
    wrap.appendChild(card);
    setTimeout(function(){
      try{ card.scrollIntoView({ block: "nearest", behavior: "smooth" }); }catch(e){}
      if(!nameIn.value) nameIn.focus();
    }, 30);
  }

  // ---------- Progress, log, settings ----------
  function render(){
    if(!ui) return;
    var today = K.dateKey();
    ui.dayText.textContent = dayLabel(viewDay);
    ui.next.disabled = viewDay >= today;
    var t = K.tracked();
    var entries = K.logsFor(viewDay);
    var totals = K.sumValues(entries.map(function(e){ return e.values; }));

    ui.progress.innerHTML = "";
    if(!t.length){
      ui.progress.appendChild(el("div", { className: "ks-hint", text: "Nothing is being tracked. Open “Choose what to track” below." }));
    }
    t.forEach(function(n){
      var have = totals[n.key] || 0;
      var pct = n.goal > 0 ? Math.min(100, Math.round(have / n.goal * 100)) : 0;
      var over = n.goal > 0 && have > n.goal;
      var bar = el("div", { className: "ks-bar", role: "progressbar", "aria-label": n.label, "aria-valuemin": "0", "aria-valuemax": String(n.goal || 0), "aria-valuenow": String(Math.round(have)) }, [
        el("div", { className: "ks-bar-fill" + (over ? " ks-over" : ""), style: "width:" + pct + "%" })
      ]);
      ui.progress.appendChild(el("div", { className: "ks-progress" }, [
        el("div", { className: "ks-progress-top" }, [
          el("span", { className: "ks-progress-name", text: n.label }),
          el("span", { className: "ks-progress-num", text: K.fmt(have) + (n.goal ? " / " + K.fmt(n.goal) : "") + " " + n.unit })
        ]),
        bar
      ]));
    });

    ui.logList.innerHTML = "";
    if(!entries.length){
      ui.logList.appendChild(el("li", { className: "ks-hint", text: "Nothing logged " + (viewDay === today ? "today" : "this day") + " yet." }));
    }
    entries.forEach(function(e){
      var meta = [e.servingSize, e.multiplier && e.multiplier !== 1 ? e.multiplier + "x portion" : "", e.source === "scan" ? "📸 scanned" : (e.source === "meal" ? "🥗 meal idea" : "")].filter(Boolean).join(" · ");
      ui.logList.appendChild(el("li", { className: "ks-log-item" }, [
        el("div", { className: "ks-log-main" }, [
          el("div", { className: "ks-log-name", text: e.itemName }),
          meta ? el("div", { className: "ks-hint", text: meta }) : null,
          K.badges(e.values, t)
        ]),
        el("button", { type: "button", className: "ks-del", "aria-label": "Remove " + e.itemName, text: "✕", onClick: function(){ K.removeLog(viewDay, e.id); } })
      ]));
    });

    renderSettings();
  }

  function renderSettings(){
    var box = ui.settingsBody;
    box.innerHTML = "";
    var goals = K.loadGoals();
    function save(){ K.saveGoals(goals); }
    function row(label, unit, state, onRemove){
      var check = el("input", { type: "checkbox", className: "ks-switch", checked: state.on !== false, "aria-label": "Track " + label });
      var goal = el("input", { type: "number", inputmode: "decimal", min: "0", step: "any", className: "ks-input ks-num", value: String(state.goal || ""), "aria-label": label + " daily goal" });
      check.addEventListener("change", function(){ state.on = check.checked; save(); });
      goal.addEventListener("change", function(){ var n = parseFloat(goal.value); state.goal = isFinite(n) && n > 0 ? n : 0; save(); });
      return el("div", { className: "ks-goal-row" }, [
        el("label", { className: "ks-goal-name" }, [check, el("span", { text: label })]),
        el("span", { className: "ks-goal-goal" }, [goal, el("span", { className: "ks-unit", text: unit })]),
        onRemove ? el("button", { type: "button", className: "ks-del", "aria-label": "Remove " + label, text: "✕", onClick: onRemove }) : null
      ]);
    }
    box.appendChild(el("div", { className: "ks-hint", text: "Switch on what matters to you. Only those show progress bars and appear on meal ideas." }));
    K.NUTRIENTS.forEach(function(n){ box.appendChild(row(n.label, n.unit, goals.nutrients[n.key])); });
    goals.custom.forEach(function(c){
      box.appendChild(row(c.label, c.unit || "", c, function(){
        goals.custom = goals.custom.filter(function(x){ return x.key !== c.key; });
        save();
      }));
    });

    var label = el("input", { type: "text", className: "ks-input", placeholder: "Custom: e.g. Potassium", maxlength: "30", "aria-label": "Custom nutrient name" });
    var unit = el("input", { type: "text", className: "ks-input ks-unit-in", placeholder: "Unit: mg", maxlength: "8", "aria-label": "Custom nutrient unit" });
    var add = button("➕ Add custom", { variant: "soft", onClick: function(){
      var name = label.value.trim();
      if(!name){ label.focus(); return; }
      var key = "custom_" + (name.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 16) || "x") + Math.random().toString(36).slice(2, 6);
      goals.custom.push({ key: key, label: name.slice(0, 30), unit: unit.value.trim().slice(0, 8), goal: 0, on: true });
      save();
    } });
    box.appendChild(el("div", { className: "ks-row ks-custom-add" }, [label, unit, add]));
  }

  function open(){
    if(!ui) build();
    viewDay = K.dateKey();
    ui.status.textContent = "";
    ui.confirmWrap.innerHTML = "";
    render();
    ui.d.open();
  }

  /** 1-tap "Log This Meal" from meal ideas: logs one serving to today. */
  function logMeal(meal){
    var values = meal.nutrition || {};
    K.addLog(K.dateKey(), {
      itemName: String(meal.title || "Meal").slice(0, 80),
      servingSize: "1 serving",
      multiplier: 1,
      perServing: values,
      values: values,
      source: "meal"
    });
    var t = K.tracked();
    var missing = t.filter(function(n){ return values[n.key] == null; }).length;
    K.toast("Logged “" + meal.title + "” to today's tracker" + (missing && Object.keys(values).length === 0 ? " (no nutrition info on this one)." : "."));
  }

  K.nutrition = { open: open, logMeal: logMeal };

  var btn = document.getElementById("nutritionTrackerBtn");
  if(btn) btn.addEventListener("click", open);
})();
