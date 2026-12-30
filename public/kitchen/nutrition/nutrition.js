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
  var keepSettings = false;
  var viewDay = K.dateKey();
  var MULTIPLIERS = [0.5, 1, 1.5, 2, 3];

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

    // No "capture": phones then offer Take Photo or Photo Library, so a saved photo can be used too.
    var fileInput = el("input", { type: "file", accept: "image/*", className: "ks-file", id: "ksNutritionPhoto" });
    var scanBtn = el("label", { className: "ks-btn ks-btn-hero", "for": "ksNutritionPhoto", role: "button", tabindex: "0", text: "📷 Open Camera or Photos" });
    var scanHint = el("div", { className: "ks-hint", text: "Snap a nutrition label OR a photo of your food/plate for an estimate." });
    var typeIn = el("textarea", { className: "ks-input ks-type-food", rows: "2", maxlength: "200", id: "ksNutritionType", placeholder: "e.g., 1 homemade chocolate chip cookie, 2 scrambled eggs with toast, bowl of chili...", "aria-label": "Type what you ate" });
    var typeBtn = button("✨ Estimate Nutrition", { variant: "hero", onClick: function(){ estimateText(typeIn.value); } });
    typeIn.addEventListener("keydown", function(ev){ if(ev.key === "Enter" && !ev.shiftKey){ ev.preventDefault(); typeBtn.click(); } });
    var photoOption = el("div", { className: "ks-entry-option", role: "group", "aria-labelledby": "ksEntryPhotoTitle" }, [
      el("div", { className: "ks-entry-title", id: "ksEntryPhotoTitle", text: "📸 Take / Upload Photo" }),
      scanHint, fileInput, scanBtn
    ]);
    var typeOption = el("div", { className: "ks-entry-option", role: "group", "aria-labelledby": "ksEntryTypeTitle" }, [
      el("label", { className: "ks-entry-title", id: "ksEntryTypeTitle", "for": "ksNutritionType", text: "⌨️ Type What You Ate" }),
      typeIn, typeBtn
    ]);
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
    body.appendChild(el("h3", { className: "ks-h3", text: "Scan Food or Label" }));
    body.appendChild(el("div", { className: "ks-entry" }, [photoOption, typeOption]));
    body.appendChild(el("div", { className: "ks-row ks-row-stack" }, [manualBtn]));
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

    ui = { d: d, fileInput: fileInput, dayText: dayText, next: next, status: status, confirmWrap: confirmWrap, progress: progress, logList: logList, settingsBody: settingsBody, scanBtn: scanBtn, typeIn: typeIn, typeBtn: typeBtn };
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
        return K.api("/api/nutrition-scan", { image: { media_type: m[1], data: m[2] }, tracked: t, avoid: K.avoidList() });
      }).then(function(res){
        showEstimate(res, "scan");
        if(app) app.track("nutrition_scan_success", { isLabel: !!res.isLabel });
      });
    }).catch(function(err){
      ui.status.textContent = K.errorText(err);
    }).then(function(){
      ui.scanBtn.classList.remove("ks-busy");
    });
  }

  // ---------- Typed estimate ("2 scrambled eggs with toast") ----------
  function estimateText(text){
    text = String(text || "").replace(/\s+/g, " ").trim();
    if(!text){ ui.status.textContent = "Type what you ate first, e.g. “1 homemade chocolate chip cookie”."; ui.typeIn.focus(); return; }
    ui.status.textContent = "Checking your Pro access…";
    K.ensureAccess("Nutrition Estimator").then(function(ok){
      if(!ok){ ui.status.textContent = "AI estimates come with Oh Stuffing Pro. Manual entry is always free."; return; }
      var t = K.trackedForApi();
      if(!t.length){ ui.status.textContent = "Turn on at least one nutrient below first."; return; }
      ui.status.textContent = "Estimating… this can take up to 30 seconds.";
      ui.typeBtn.classList.add("ks-busy");
      return K.api("/api/nutrition-scan", { text: text.slice(0, 200), tracked: t, avoid: K.avoidList() }).then(function(res){
        showEstimate(res, "typed");
        ui.typeIn.value = "";
        var app = K.app();
        if(app) app.track("nutrition_text_estimate_success", {});
      });
    }).catch(function(err){
      ui.status.textContent = K.errorText(err);
    }).then(function(){
      ui.typeBtn.classList.remove("ks-busy");
    });
  }

  /** Photo or typed AI reply → confirmation card. */
  function showEstimate(res, source){
    var isLabel = res.isLabel === true && res.confidence !== "estimated";
    ui.status.textContent = isLabel ? "Read the label. Check the numbers, then log it." : "Here's our best estimate. Adjust anything, then log it.";
    showConfirm({
      itemName: res.name || res.itemName,
      servingSize: res.servingDescription || res.servingSize,
      values: res.values || {},
      readQuality: res.readQuality,
      isLabel: isLabel,
      estimated: !isLabel,
      assumptionNote: res.assumptionNote || "",
      ingredientsVisible: !!res.ingredientsVisible,
      flags: res.flags || [],
      source: source
    });
  }

  // ---------- Scan Result Card (also used for manual entry) ----------
  function fitStatus(draft, rows, servings){
    var reasons = [];
    var status = "fits";
    if(draft.flags && draft.flags.length){
      status = "avoid";
      reasons.push("Contains something on your avoid list.");
    }
    rows.forEach(function(r){
      if(r.mode === "limit" && r.goal > 0 && r.used + r.per * servings > r.goal){
        if(status !== "avoid") status = "caution";
        reasons.push("Puts you over today's " + r.label + " limit.");
      }
    });
    if(draft.source === "scan" && K.avoidList().length && !draft.ingredientsVisible && !(draft.flags && draft.flags.length)){
      if(status === "fits") status = "caution";
      reasons.push(draft.isLabel
        ? "We couldn't see an ingredients list to check your avoid list. Snap the ingredients too, or check the package."
        : "This is an estimate from a photo, so we can't see every ingredient. Check the recipe against your avoid list.");
    }
    if(draft.source === "typed" && K.avoidList().length && !(draft.flags && draft.flags.length)){
      if(status === "fits") status = "caution";
      reasons.push("This is an estimate from your description. Check the recipe against your avoid list.");
    }
    if(draft.readQuality === "low"){
      if(status === "fits") status = "caution";
      reasons.push(draft.source === "typed" ? "That description was a bit vague. Please check the numbers." : "The photo was hard to read. Please check the numbers.");
    }
    return { status: status, reasons: reasons };
  }

  function showConfirm(draft){
    var t = K.tracked();
    var servings = 1;
    var wrap = ui.confirmWrap;
    wrap.innerHTML = "";
    var isScan = draft.source === "scan" || draft.source === "typed";
    var card = el("div", { className: "ks-card ks-confirm" });
    var head = el("div", { className: "ks-confirm-head" }, [
      el("h3", { className: "ks-h3", text: isScan ? (draft.source === "typed" ? "Estimate" : "Scan result") : "Add food" })
    ]);
    if(isScan){
      head.appendChild(draft.estimated
        ? el("span", { className: "ks-src-badge ks-src-estimated", text: "≈ Estimated" })
        : el("span", { className: "ks-src-badge ks-src-label", text: "✓ From Label" }));
    }
    card.appendChild(head);

    var fitBox = el("div", { className: "ks-fit", role: "status", "aria-live": "polite" });
    if(isScan) card.appendChild(fitBox);

    if(draft.flags && draft.flags.length){
      var flagBox = el("div", { className: "ks-flags" });
      flagBox.appendChild(el("div", { className: "ks-flags-title", text: "⚠️ Flagged ingredients" }));
      draft.flags.forEach(function(f){
        flagBox.appendChild(el("div", { className: "ks-flag" }, [
          el("span", { className: "ks-flag-badge", text: "AVOID" }),
          el("span", { className: "ks-flag-text" }, [
            el("strong", { text: f.ingredient }),
            f.matches ? el("span", { text: " · matches “" + f.matches + "”" }) : null,
            el("span", { className: "ks-hint ks-block", text: f.amount })
          ])
        ]));
      });
      card.appendChild(flagBox);
    }

    var nameIn = el("input", { type: "text", className: "ks-input", value: draft.itemName || "", placeholder: "What is it?", "aria-label": "Food name" });
    var servingIn = el("input", { type: "text", className: "ks-input", value: draft.servingSize || "", placeholder: "Serving size (optional), e.g. 1 cup (240 ml)", "aria-label": "Serving size" });
    card.appendChild(el("label", { className: "ks-label", text: "Food" }));
    card.appendChild(nameIn);
    if(isScan && draft.assumptionNote) card.appendChild(el("div", { className: "ks-assume" + (draft.estimated ? " ks-assume-est" : ""), text: draft.assumptionNote }));
    card.appendChild(el("label", { className: "ks-label", text: "Serving size" }));
    card.appendChild(servingIn);

    card.appendChild(el("label", { className: "ks-label", text: "How many servings?" }));
    var seg = el("div", { className: "ks-seg", role: "group", "aria-label": "Servings" });
    var segBtns = MULTIPLIERS.map(function(m){
      var b = button(m + "x", { pressed: m === 1, label: m + " servings", onClick: function(){
        servings = m;
        segBtns.forEach(function(x, i){ x.setAttribute("aria-pressed", MULTIPLIERS[i] === m ? "true" : "false"); });
        update();
      } });
      seg.appendChild(b);
      return b;
    });
    card.appendChild(seg);

    card.appendChild(el("div", { className: "ks-label", text: "Per serving" + (isScan ? (draft.isLabel ? " (from the label — tap a number to fix it)" : " (estimated — tap a number to fix it)") : "") }));
    var usedToday = K.sumValues(K.logsFor(viewDay).map(function(e){ return e.values; }));
    var rows = [];
    var grid = el("div", { className: "ks-allow-list" });
    if(!t.length) grid.appendChild(el("div", { className: "ks-hint", text: "You're not tracking any nutrients yet. Turn some on under “Choose what to track”." }));
    t.forEach(function(n){
      var v = draft.values && draft.values[n.key];
      var input = el("input", { type: "number", inputmode: "decimal", min: "0", step: "any", className: "ks-input ks-num", value: v == null ? "" : String(v), placeholder: "—", "aria-label": n.label + " per serving" });
      var math = el("div", { className: "ks-allow-math" });
      var fill = el("div", { className: "ks-bar-fill" });
      var usedFill = el("div", { className: "ks-bar-used" });
      var bar = el("div", { className: "ks-bar ks-bar-stack" }, [usedFill, fill]);
      var row = { key: n.key, label: n.label, unit: n.unit, goal: n.goal, mode: n.mode, used: usedToday[n.key] || 0, per: 0, input: input, math: math, fill: fill, usedFill: usedFill, bar: bar };
      input.addEventListener("input", update);
      rows.push(row);
      var box = el("div", { className: "ks-allow" }, [
        el("label", { className: "ks-nutrient-row" }, [
          el("span", { className: "ks-nutrient-name", text: n.label + (n.unit ? " (" + n.unit + ")" : "") }),
          input
        ]),
        math,
        n.goal > 0 ? bar : null
      ]);
      row.box = box;
      grid.appendChild(box);
    });
    card.appendChild(grid);

    function update(){
      rows.forEach(function(r){
        var n = parseFloat(r.input.value);
        r.per = isFinite(n) && n >= 0 ? n : 0;
        var has = r.input.value !== "" && isFinite(n);
        var add = r.per * servings;
        var total = r.used + add;
        var u = r.unit ? " " + r.unit : "";
        var line = "Today " + K.fmt(r.used) + " + this " + (has ? K.fmt(add) : "—") + " = " + K.fmt(total) + u;
        var over = false;
        if(r.goal > 0){
          if(r.mode === "limit"){
            var left = r.goal - total;
            over = left < 0;
            line += over ? " · ⚠️ " + K.fmt(-left) + u + " over your " + K.fmt(r.goal) + u + " limit" : " · " + K.fmt(left) + u + " left today";
          } else {
            var togo = r.goal - total;
            line += togo > 0 ? " · " + K.fmt(togo) + u + " to reach your goal" : " · ✓ goal reached";
          }
          r.usedFill.style.width = Math.min(100, r.used / r.goal * 100) + "%";
          r.fill.style.width = Math.max(0, Math.min(100, total / r.goal * 100) - Math.min(100, r.used / r.goal * 100)) + "%";
          r.fill.className = "ks-bar-fill" + (over ? " ks-over" : "");
        }
        if(!has && isScan) line = draft.isLabel ? "Not listed on the label. Type it in if you know it." : "No estimate for this one. Type it in if you know it.";
        r.math.textContent = line;
        r.box.classList.toggle("ks-allow-over", over);
      });
      if(isScan){
        var fit = fitStatus(draft, rows, servings);
        var label = { fits: "✅ Fits your rules", caution: "⚠️ Caution", avoid: "⛔ Avoid — matches your avoid list" }[fit.status];
        fitBox.className = "ks-fit ks-fit-" + fit.status;
        fitBox.innerHTML = "";
        fitBox.appendChild(el("div", { className: "ks-fit-title", text: label }));
        fit.reasons.forEach(function(r){ fitBox.appendChild(el("div", { className: "ks-fit-reason", text: r })); });
      }
    }
    update();

    if(isScan) card.appendChild(el("div", { className: "ks-safety", text: draft.estimated
      ? "AI estimate from typical recipes and portions — real numbers vary. Please double-check for severe allergies or medical diets."
      : "AI-read estimate — please verify physical packaging for severe allergies or medical diets." }));

    var msg = el("div", { className: "ks-status", role: "status", "aria-live": "polite" });
    var save = button("✅ Log Food" + (viewDay === K.dateKey() ? "" : " to " + dayLabel(viewDay)), { variant: "primary", onClick: function(){
      var name = nameIn.value.trim();
      if(!name){ msg.textContent = "Add a name for this food."; nameIn.focus(); return; }
      var base = {}, values = {};
      rows.forEach(function(r){
        if(r.input.value === "" || !isFinite(parseFloat(r.input.value))) return;
        base[r.key] = r.per;
        values[r.key] = Math.round(r.per * servings * 10) / 10;
      });
      K.addLog(viewDay, {
        itemName: name.slice(0, 80),
        servingSize: servingIn.value.trim().slice(0, 60),
        multiplier: servings,
        perServing: base,
        values: values,
        flagged: (draft.flags || []).map(function(f){ return f.ingredient; }).slice(0, 10),
        estimated: !!draft.estimated,
        source: draft.source || "manual"
      });
      wrap.innerHTML = "";
      ui.status.textContent = "Logged “" + name + "” (" + servings + " serving" + (servings === 1 ? "" : "s") + ").";
    } });
    var pantry = button("🧺 Save to Pantry", { variant: "soft", onClick: function(){
      var name = nameIn.value.trim();
      if(!name){ msg.textContent = "Add a name first."; nameIn.focus(); return; }
      var app = K.app();
      if(app && app.saveToPantry(name)) msg.textContent = "Saved “" + name + "” to What's My Stock.";
    } });
    var cancel = button("Cancel", { variant: "quiet", onClick: function(){ wrap.innerHTML = ""; ui.status.textContent = ""; } });
    card.appendChild(msg);
    card.appendChild(el("div", { className: "ks-actions" }, [save, pantry, cancel]));
    wrap.appendChild(card);
    setTimeout(function(){
      try{ card.scrollIntoView({ block: "start", behavior: "smooth" }); }catch(e){}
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
      var over = n.mode === "limit" && n.goal > 0 && have > n.goal;
      var bar = el("div", { className: "ks-bar", role: "progressbar", "aria-label": n.label, "aria-valuemin": "0", "aria-valuemax": String(n.goal || 0), "aria-valuenow": String(Math.round(have)) }, [
        el("div", { className: "ks-bar-fill" + (over ? " ks-over" : ""), style: "width:" + pct + "%" })
      ]);
      ui.progress.appendChild(el("div", { className: "ks-progress" }, [
        el("div", { className: "ks-progress-top" }, [
          el("span", { className: "ks-progress-name", text: n.label }),
          el("span", { className: "ks-progress-num", text: K.fmt(have) + (n.goal ? " / " + K.fmt(n.goal) : "") + " " + n.unit + (n.goal ? (n.mode === "limit" ? (over ? " · over limit" : " · " + K.fmt(n.goal - have) + " left") : (have >= n.goal ? " · goal reached" : " goal")) : "") })
        ]),
        bar
      ]));
    });

    ui.logList.innerHTML = "";
    if(!entries.length){
      ui.logList.appendChild(el("li", { className: "ks-hint", text: "Nothing logged " + (viewDay === today ? "today" : "this day") + " yet." }));
    }
    entries.forEach(function(e){
      var meta = [e.servingSize, e.multiplier && e.multiplier !== 1 ? e.multiplier + "x portion" : "", e.source === "scan" ? (e.estimated ? "📸 photo estimate" : "📸 scanned") : (e.source === "typed" ? "⌨️ estimated" : (e.source === "meal" ? "🥗 meal idea" : ""))].filter(Boolean).join(" · ");
      ui.logList.appendChild(el("li", { className: "ks-log-item" }, [
        el("div", { className: "ks-log-main" }, [
          el("div", { className: "ks-log-name", text: e.itemName }),
          meta ? el("div", { className: "ks-hint", text: meta }) : null,
          K.badges(e.values, t)
        ]),
        el("button", { type: "button", className: "ks-del", "aria-label": "Remove " + e.itemName, text: "✕", onClick: function(){ K.removeLog(viewDay, e.id); } })
      ]));
    });

    if(!keepSettings) renderSettings();
  }

  function renderSettings(){
    var box = ui.settingsBody;
    box.innerHTML = "";
    var goals = K.loadGoals();
    var commits = [];
    // Saving from these controls updates the bars but leaves the form alone,
    // so typing isn't interrupted.
    function save(){ keepSettings = true; K.saveGoals(goals); keepSettings = false; }
    function row(label, unit, state, onRemove){
      var check = el("input", { type: "checkbox", className: "ks-switch", checked: state.on !== false, "aria-label": "Track " + label });
      var goal = el("input", { type: "number", inputmode: "decimal", min: "0", step: "any", className: "ks-input ks-num", value: String(state.goal || ""), "aria-label": label + " daily amount" });
      var mode = el("select", { className: "ks-input ks-mode", "aria-label": label + ": limit or goal" }, [
        el("option", { value: "limit", text: "max / day" }),
        el("option", { value: "goal", text: "goal / day" })
      ]);
      mode.value = state.mode === "goal" ? "goal" : "limit";
      mode.addEventListener("change", function(){ state.mode = mode.value; save(); });
      function readGoal(){ var n = parseFloat(goal.value); state.goal = isFinite(n) && n > 0 ? n : 0; }
      commits.push(function(){ state.on = check.checked; readGoal(); state.mode = mode.value; });
      check.addEventListener("change", function(){ state.on = check.checked; save(); });
      goal.addEventListener("input", function(){ readGoal(); save(); });
      goal.addEventListener("change", function(){ readGoal(); save(); });
      return el("div", { className: "ks-goal-row" }, [
        el("label", { className: "ks-goal-name" }, [check, el("span", { text: label })]),
        el("span", { className: "ks-goal-goal" }, [goal, el("span", { className: "ks-unit", text: unit }), mode]),
        onRemove ? el("button", { type: "button", className: "ks-del", "aria-label": "Remove " + label, text: "✕", onClick: onRemove }) : null
      ]);
    }
    box.appendChild(el("div", { className: "ks-hint", text: "Switch on what matters to you. “max / day” is a daily limit to stay under (like sodium); “goal / day” is a target to reach (like protein). Only these show on scans and meal ideas. Your log starts fresh each day at midnight." }));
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
      goals.custom.push({ key: key, label: name.slice(0, 30), unit: unit.value.trim().slice(0, 8), goal: 0, on: true, mode: "limit" });
      K.saveGoals(goals);
      ui.status.textContent = "✓ Added “" + name + "”. Set its daily amount above, then tap Save.";
    } });
    box.appendChild(el("div", { className: "ks-row ks-custom-add" }, [label, unit, add]));


    // Avoid list (shared with Meal Ideas & Diet) and the diet-sheet reader.
    var avoidBox = el("div", { className: "ks-avoid" });
    box.appendChild(avoidBox);
    K.renderAvoidEditor(avoidBox);
    box.appendChild(el("div", { className: "ks-hint", text: "Allergy pills (peanuts, dairy, gluten…) live in 🥗 Meal Ideas & Diet and are flagged on scans too." }));
    box.appendChild(sheetSection());

    // Save bar: sticks to the bottom of the screen while this panel is open,
    // so it's always in reach on a phone.
    var savedNote = el("div", { className: "ks-saved", role: "status", "aria-live": "polite" });
    var saveBtn = button("💾 Save my settings", { variant: "primary", onClick: function(){
      commits.forEach(function(fn){ fn(); });
      if(label.value.trim()) add.click();
      var pendingAvoid = avoidBox.querySelector('input[aria-label="Ingredient to flag"]');
      var pendingTag = pendingAvoid ? pendingAvoid.value.replace(/\s+/g, " ").trim().slice(0, 40) : "";
      if(pendingTag){
        var prof = K.loadProfile();
        if(!prof.avoidTags.some(function(x){ return x.toLowerCase() === pendingTag.toLowerCase(); })) prof.avoidTags.push(pendingTag);
        K.saveProfile(prof);
      }
      K.saveGoals(goals);
      var summary = K.tracked().map(function(n){
        return n.label + (n.goal ? (n.mode === "goal" ? " goal " : " max ") + K.fmt(n.goal) + " " + n.unit : "");
      }).join(" · ");
      var avoid = K.loadProfile().avoidTags;
      // Saving redraws this panel; show the note in the new one.
      var note = ui.settingsBody.querySelector(".ks-save-bar .ks-saved");
      if(note) note.textContent = "✓ Saved. Tracking: " + (summary || "nothing yet") + (avoid.length ? ". Flagging: " + avoid.join(", ") : "") + ".";
    } });
    box.appendChild(el("div", { className: "ks-save-bar" }, [saveBtn, savedNote]));
  }

  // ---------- Read a doctor / nutritionist diet sheet ----------
  function sheetSection(){
    var wrap = el("div", { className: "ks-sheet" });
    // No "capture" here: phones offer Take Photo, Photo Library or Files, so a saved sheet can be uploaded too.
    var input = el("input", { type: "file", accept: "image/*", className: "ks-file", id: "ksDietSheetPhoto" });
    var btn = el("label", { className: "ks-btn ks-btn-soft", "for": "ksDietSheetPhoto", role: "button", tabindex: "0", text: "📄 Upload or snap my diet sheet" });
    var typeBtn = button("⌨️ Type my limits in myself", { variant: "soft", onClick: function(){
      var first = ui.settingsBody.querySelector(".ks-goal-row input[type=number]");
      if(first){
        try{ first.scrollIntoView({ block: "center", behavior: "smooth" }); }catch(e){}
        first.focus();
      }
      status.textContent = "Tick what to track, then type each daily amount and choose max / day or goal / day. Add foods to avoid in “Ingredients to flag on labels”.";
    } });
    btn.addEventListener("keydown", function(ev){ if(ev.key === "Enter" || ev.key === " "){ ev.preventDefault(); input.click(); } });
    var status = el("div", { className: "ks-status", role: "status", "aria-live": "polite" });
    var result = el("div");
    wrap.appendChild(el("div", { className: "ks-label", text: "Have a diet sheet from your doctor or nutritionist?" }));
    wrap.appendChild(input);
    wrap.appendChild(btn);
    wrap.appendChild(typeBtn);
    wrap.appendChild(el("div", { className: "ks-hint", text: "Upload a photo or screenshot of the sheet, or take one now. We suggest limits and foods to avoid, and you choose what to keep. The photo is not saved anywhere. Or type the numbers in yourself." }));
    wrap.appendChild(status);
    wrap.appendChild(result);
    input.addEventListener("change", function(){
      var file = input.files && input.files[0];
      input.value = "";
      if(!file) return;
      status.textContent = "Checking your Pro access…";
      K.ensureAccess("Diet sheet reader").then(function(ok){
        if(!ok){ status.textContent = "Reading a diet sheet comes with Oh Stuffing Pro. You can still type limits in above."; return; }
        status.textContent = "Reading your sheet… this can take up to 30 seconds.";
        var app = K.app();
        return (app ? app.compressImage(file, 1600, 0.8) : Promise.reject(new Error("App not ready"))).then(function(dataUrl){
          var m = String(dataUrl).match(/^data:(image\/(?:jpeg|webp|png));base64,(.+)$/);
          if(!m) throw Object.assign(new Error("That photo didn't work. Try a JPEG or PNG."), { code: "invalid_request_error" });
          return K.api("/api/diet-sheet", { image: { media_type: m[1], data: m[2] } });
        }).then(function(res){
          status.textContent = "";
          showSheetResult(result, res);
        });
      }).catch(function(err){ status.textContent = K.errorText(err); });
    });
    return wrap;
  }

  function showSheetResult(box, res){
    box.innerHTML = "";
    var card = el("div", { className: "ks-card" });
    card.appendChild(el("h3", { className: "ks-h3", text: "From your diet sheet" }));
    card.appendChild(el("div", { className: "ks-hint", text: "Uncheck anything that's wrong, then tap Use these." }));
    var limitBoxes = [], avoidBoxes = [];
    (res.limits || []).forEach(function(l){
      var c = el("input", { type: "checkbox", checked: true, "aria-label": l.label });
      limitBoxes.push({ box: c, limit: l });
      card.appendChild(el("label", { className: "ks-check-row" }, [c, el("span", { text: l.label + ": " + (l.kind === "target" ? "goal " : "max ") + K.fmt(l.amount) + " " + l.unit + " / day" })]));
    });
    (res.avoid || []).forEach(function(a){
      var c = el("input", { type: "checkbox", checked: true, "aria-label": a });
      avoidBoxes.push({ box: c, tag: a });
      card.appendChild(el("label", { className: "ks-check-row" }, [c, el("span", { text: "Avoid: " + a })]));
    });
    if(!limitBoxes.length && !avoidBoxes.length) card.appendChild(el("div", { className: "ks-hint", text: "We didn't find any daily limits or foods to avoid on that sheet." }));
    (res.notes || []).forEach(function(n){ card.appendChild(el("div", { className: "ks-hint", text: "Note: " + n })); });
    var msg = el("div", { className: "ks-status" });
    card.appendChild(msg);
    card.appendChild(button("✅ Use these", { variant: "primary", disabled: !limitBoxes.length && !avoidBoxes.length, onClick: function(){
      var goals = K.loadGoals();
      limitBoxes.forEach(function(x){
        if(!x.box.checked) return;
        var l = x.limit;
        var mode = l.kind === "target" ? "goal" : "limit";
        if(goals.nutrients[l.key]){
          goals.nutrients[l.key] = { on: true, goal: l.amount, mode: mode };
        } else {
          var existing = goals.custom.find(function(c){ return c.label.toLowerCase() === l.label.toLowerCase(); });
          if(existing){ existing.goal = l.amount; existing.on = true; existing.mode = mode; existing.unit = l.unit; }
          else goals.custom.push({ key: "custom_" + (l.label.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 16) || "x") + Math.random().toString(36).slice(2, 6), label: l.label, unit: l.unit, goal: l.amount, on: true, mode: mode });
        }
      });
      var p = K.loadProfile();
      avoidBoxes.forEach(function(x){
        if(x.box.checked && !p.avoidTags.some(function(t){ return t.toLowerCase() === x.tag.toLowerCase(); })) p.avoidTags.push(x.tag.slice(0, 40));
      });
      K.saveProfile(p);
      K.saveGoals(goals);
      ui.status.textContent = "Saved your limits and avoid list from the sheet.";
    } }));
    box.appendChild(card);
  }

  function open(){
    if(!ui) build();
    K.syncFromAccount();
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

  /** Open the tracker and go straight to the camera (used from What's My Stock). */
  function openScan(){
    open();
    ui.fileInput.click();
  }

  K.nutrition = { open: open, openScan: openScan, logMeal: logMeal };

  // "Scan a Label" inside the existing What's My Stock camera screen.
  var pantryArea = document.getElementById("pantryScanArea");
  if(pantryArea){
    var labelBtn = el("button", { type: "button", className: "ks-btn ks-btn-hero ks-pantry-label", text: "🏷️ Scan a Label — nutrition & ingredients", onClick: openScan });
    pantryArea.appendChild(labelBtn);
    pantryArea.appendChild(el("div", { className: "ks-hint", text: "Checks a product against your daily limits and avoid list." }));
  }

  // Home-screen button: opens the tracker and shows today's progress.
  var homeBtn = document.getElementById("nutritionHomeBtn");
  var homeSub = document.getElementById("nutritionHomeSub");
  function paintHome(){
    if(!homeSub) return;
    var t = K.tracked();
    var entries = K.logsFor(K.dateKey());
    if(!entries.length){ homeSub.textContent = "Scan a label or log what you ate"; return; }
    var totals = K.sumValues(entries.map(function(e){ return e.values; }));
    var first = t[0];
    homeSub.textContent = "Today: " + entries.length + " logged" + (first ? " · " + K.fmt(totals[first.key] || 0) + (first.goal ? " of " + K.fmt(first.goal) : "") + " " + first.unit + " " + (first.key === "calories" ? "" : first.label) : "");
  }
  if(homeBtn) homeBtn.addEventListener("click", open);
  K.on("kitchen:logs-changed", paintHome);
  K.on("kitchen:goals-changed", paintHome);
  document.addEventListener("visibilitychange", function(){ if(document.visibilityState === "visible") paintHome(); });
  paintHome();

  var btn = document.getElementById("nutritionTrackerBtn");
  if(btn) btn.addEventListener("click", open);
})();
