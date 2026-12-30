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
    d.dlg.classList.add("ks-nt");
    var body = d.body;

    // ---- Today at a glance ----
    var glance = el("div", { className: "ks-nt-glance" });
    var dayBanner = el("div", { className: "ks-nt-daybanner" });
    var allProgress = el("div", { className: "ks-progress-list" });
    var allDetails = el("details", { className: "ks-details ks-nt-more" }, [
      el("summary", { text: "📊 See all my nutrients" }),
      el("div", { className: "ks-nt-more-body" }, [allProgress])
    ]);

    // ---- "What did you eat?" ----
    // capture="environment" opens the camera straight away.
    var fileInput = el("input", { type: "file", accept: "image/*", capture: "environment", className: "ks-file", id: "ksNutritionPhoto" });
    var scanBtn = el("label", { className: "ks-btn ks-nt-photo", "for": "ksNutritionPhoto", role: "button", tabindex: "0", text: "📷 Take a Photo" });
    scanBtn.addEventListener("keydown", function(ev){ if(ev.key === "Enter" || ev.key === " "){ ev.preventDefault(); fileInput.click(); } });
    var typeIn = el("textarea", { rows: "2", className: "ks-input ks-nt-type", maxlength: "200", id: "ksNutritionType", placeholder: "Example: 1 homemade chocolate chip cookie", "aria-label": "Type what you ate", enterkeyhint: "go", autocomplete: "off" });
    var typeBtn = button("Get Estimate", { onClick: function(){ estimateText(typeIn.value); } });
    typeBtn.classList.add("ks-nt-estimate");
    typeIn.addEventListener("keydown", function(ev){ if(ev.key === "Enter"){ ev.preventDefault(); typeBtn.click(); } });
    var manualBtn = button("✏️ Type in the numbers myself", { variant: "quiet", onClick: function(){ showConfirm({ itemName: "", servingSize: "", values: {}, source: "manual" }); } });
    var status = el("div", { className: "ks-status ks-nt-status", role: "status", "aria-live": "polite" });
    var eatCard = el("div", { className: "ks-card ks-nt-eat" }, [
      el("h3", { className: "ks-nt-title", text: "What did you eat?" }),
      el("p", { className: "ks-nt-help", text: "Take a quick photo of your food OR type it below for a general estimate." }),
      el("div", { className: "ks-nt-actions" }, [
        el("div", { className: "ks-nt-action" }, [fileInput, scanBtn]),
        el("div", { className: "ks-nt-action" }, [typeIn, typeBtn])
      ]),
      status,
      manualBtn
    ]);

    var confirmWrap = el("div", { className: "ks-confirm-wrap" });

    // ---- Tucked away ----
    var logList = el("ul", { className: "ks-log" });
    var logSummary = el("summary", { text: "🍽️ What I ate today" });
    var logDetails = el("details", { className: "ks-details ks-nt-more" }, [logSummary, el("div", { className: "ks-nt-more-body" }, [logList])]);

    var dayNav = el("div", { className: "ks-daynav" });
    var prev = button("‹", { label: "Previous day", onClick: function(){ viewDay = shiftDay(viewDay, -1); render(); } });
    var dayText = el("div", { className: "ks-daynav-label" });
    var next = button("›", { label: "Next day", onClick: function(){ viewDay = shiftDay(viewDay, 1); render(); } });
    dayNav.appendChild(prev); dayNav.appendChild(dayText); dayNav.appendChild(next);
    var dayDetails = el("details", { className: "ks-details ks-nt-more" }, [el("summary", { text: "📅 Look at another day" }), el("div", { className: "ks-nt-more-body" }, [dayNav])]);

    var settingsDetails = el("details", { className: "ks-details ks-nt-more" });
    settingsDetails.appendChild(el("summary", { text: "⚙️ Settings: what to track & daily goals" }));
    var settingsBody = el("div", { className: "ks-settings" });
    settingsDetails.appendChild(settingsBody);

    body.appendChild(dayBanner);
    body.appendChild(glance);
    body.appendChild(eatCard);
    body.appendChild(confirmWrap);
    body.appendChild(allDetails);
    body.appendChild(logDetails);
    body.appendChild(dayDetails);
    body.appendChild(settingsDetails);

    fileInput.addEventListener("change", function(){
      var file = fileInput.files && fileInput.files[0];
      fileInput.value = "";
      if(file) scanPhoto(file);
    });

    ui = { d: d, fileInput: fileInput, dayText: dayText, next: next, status: status, confirmWrap: confirmWrap, glance: glance, dayBanner: dayBanner, progress: allProgress, logList: logList, logSummary: logSummary, settingsBody: settingsBody, scanBtn: scanBtn, typeIn: typeIn, typeBtn: typeBtn };
    K.on("kitchen:logs-changed", function(){ if(ui.d.dlg.open) render(); });
    K.on("kitchen:goals-changed", function(){ if(ui.d.dlg.open) render(); });
  }

  // ---------- Scan ----------
  function scanPhoto(file){
    ui.status.textContent = "Checking your Pro access…";
    K.ensureAccess("Nutrition Photo Scanner").then(function(ok){
      if(!ok){ ui.status.textContent = "Photo scans come with Oh Stuffing Pro. Manual entry is always free."; return; }
      var t = K.trackedForApi();
      if(!t.length){ ui.status.textContent = "Choose what to track in ⚙️ Settings below first."; return; }
      ui.status.textContent = "Looking at your photo… this can take up to 30 seconds.";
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
      if(!t.length){ ui.status.textContent = "Choose what to track in ⚙️ Settings below first."; return; }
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
    ui.status.textContent = "";
    showConfirm({
      itemName: res.name || res.itemName,
      servingSize: res.servingDescription || res.servingSize,
      values: res.values || {},
      readQuality: res.readQuality,
      isLabel: isLabel,
      estimated: !isLabel,
      estimateNote: res.estimateNote || res.assumptionNote || "",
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
        ? "We couldn't see the ingredients, so check the package against your avoid list."
        : "We can't see every ingredient in a photo. Check the recipe against your avoid list.");
    }
    if(draft.source === "typed" && K.avoidList().length && !(draft.flags && draft.flags.length)){
      if(status === "fits") status = "caution";
      reasons.push("We can't know every ingredient from a description. Check the recipe against your avoid list.");
    }
    if(draft.readQuality === "low"){
      if(status === "fits") status = "caution";
      reasons.push(draft.source === "typed" ? "That was a little hard to pin down, so this is a rough guess." : "The photo was hard to see, so this is a rough guess.");
    }
    return { status: status, reasons: reasons };
  }

  /** Size buttons. A label scan is per printed serving, so it gets serving counts instead. */
  var SIZES = [{ label: "Small", m: 0.75 }, { label: "Medium", m: 1 }, { label: "Large", m: 1.5 }];
  var LABEL_SIZES = [{ label: "½ serving", m: 0.5 }, { label: "1 serving", m: 1 }, { label: "2 servings", m: 2 }];

  function showConfirm(draft){
    var t = K.tracked();
    var servings = 1;
    var sizeLabel = "";
    var wrap = ui.confirmWrap;
    wrap.innerHTML = "";
    var isScan = draft.source === "scan" || draft.source === "typed";
    var approx = isScan && draft.estimated ? "~" : "";
    var card = el("div", { className: "ks-card ks-confirm ks-nt-result" });
    if(!isScan) card.appendChild(el("h3", { className: "ks-nt-title", text: "Add food" }));

    var nameIn = el("textarea", { rows: "2", maxlength: "80", className: "ks-input ks-nt-name", value: draft.itemName || "", placeholder: "What did you eat?", "aria-label": "Food name (tap to change)" });
    nameIn.addEventListener("keydown", function(ev){ if(ev.key === "Enter"){ ev.preventDefault(); } });
    card.appendChild(nameIn);
    if(isScan){
      card.appendChild(el("div", { className: "ks-nt-tagrow" }, [
        draft.estimated
          ? el("span", { className: "ks-src-badge ks-src-estimated", text: "≈ Estimated" })
          : el("span", { className: "ks-src-badge ks-src-label", text: "✓ From Label" })
      ]));
      if(draft.estimateNote) card.appendChild(el("div", { className: "ks-nt-note", text: draft.estimateNote }));
    }

    var fitBox = el("div", { className: "ks-fit", role: "status", "aria-live": "polite" });
    if(isScan) card.appendChild(fitBox);

    if(draft.flags && draft.flags.length){
      var flagBox = el("div", { className: "ks-flags" });
      flagBox.appendChild(el("div", { className: "ks-flags-title", text: "⚠️ May contain something you avoid" }));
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

    // Size: one tap, no decimals.
    var sizes = isScan && draft.isLabel ? LABEL_SIZES : SIZES;
    card.appendChild(el("div", { className: "ks-nt-label", text: isScan && draft.isLabel ? "How much did you have?" : "How big was it?" }));
    var seg = el("div", { className: "ks-seg ks-nt-sizes", role: "group", "aria-label": "Portion size" });
    var segBtns = sizes.map(function(s){
      var b = button(s.label, { pressed: s.m === 1, onClick: function(){
        servings = s.m;
        sizeLabel = s.m === 1 ? "" : s.label;
        segBtns.forEach(function(x, i){ x.setAttribute("aria-pressed", sizes[i].m === s.m ? "true" : "false"); });
        update();
      } });
      seg.appendChild(b);
      return b;
    });
    card.appendChild(seg);

    // Big, plain rows for tracked nutrients only.
    var usedToday = K.sumValues(K.logsFor(viewDay).map(function(e){ return e.values; }));
    var rows = [];
    var big = el("div", { className: "ks-nt-values" });
    var editGrid = el("div", { className: "ks-nt-edit" });
    if(!t.length) big.appendChild(el("div", { className: "ks-hint", text: "You're not tracking anything yet. Open ⚙️ Settings below to choose." }));
    t.forEach(function(n){
      var v = draft.values && draft.values[n.key];
      var input = el("input", { type: "number", inputmode: "decimal", min: "0", step: "any", className: "ks-input ks-num", value: v == null ? "" : String(v), placeholder: "—", "aria-label": n.label + " for a medium portion" });
      var valueEl = el("span", { className: "ks-nt-value" });
      var sub = el("div", { className: "ks-nt-sub" });
      var row = { key: n.key, label: n.label, unit: n.unit, goal: n.goal, mode: n.mode, used: usedToday[n.key] || 0, per: 0, input: input, valueEl: valueEl, sub: sub };
      input.addEventListener("input", update);
      rows.push(row);
      row.box = el("div", { className: "ks-nt-vrow" }, [
        el("div", { className: "ks-nt-vtop" }, [el("span", { className: "ks-nt-vname", text: n.label }), valueEl]),
        sub
      ]);
      big.appendChild(row.box);
      editGrid.appendChild(el("label", { className: "ks-nutrient-row" }, [
        el("span", { className: "ks-nutrient-name", text: n.label + (n.unit ? " (" + n.unit + ")" : "") }),
        input
      ]));
    });
    card.appendChild(big);

    var servingIn = el("input", { type: "text", className: "ks-input", value: draft.servingSize || "", placeholder: "e.g. 1 cup", "aria-label": "Portion description" });
    var editDetails = el("details", { className: "ks-details ks-nt-more" }, [
      el("summary", { text: isScan ? "✏️ Change the numbers" : "✏️ Type the numbers" }),
      el("div", { className: "ks-nt-more-body" }, [
        el("div", { className: "ks-hint", text: "Numbers for a " + (isScan && draft.isLabel ? "1-serving" : "medium") + " portion." }),
        editGrid,
        el("label", { className: "ks-nt-label", text: "Portion (optional)" }),
        servingIn
      ])
    ]);
    if(!isScan) editDetails.open = true;
    card.appendChild(editDetails);

    function update(){
      rows.forEach(function(r){
        var n = parseFloat(r.input.value);
        var has = r.input.value !== "" && isFinite(n) && n >= 0;
        r.per = has ? n : 0;
        var add = r.per * servings;
        var total = r.used + add;
        var u = r.unit && r.unit !== "kcal" ? " " + r.unit : "";
        r.valueEl.textContent = has ? approx + K.fmt(add) + u : "—";
        var over = r.mode === "limit" && r.goal > 0 && total > r.goal;
        var line;
        if(!has) line = "Not known. Tap “" + (isScan ? "Change the numbers" : "Type the numbers") + "” if you know it.";
        else if(r.goal > 0) line = "Today after this: " + K.fmt(total) + " of " + K.fmt(r.goal) + u + (over ? " ⚠️ over your limit" : "");
        else line = "Today after this: " + K.fmt(total) + u;
        r.sub.textContent = line;
        r.box.classList.toggle("ks-nt-over", over);
      });
      if(isScan){
        var fit = fitStatus(draft, rows, servings);
        // Stay calm when all is well: only speak up for a caution or an avoid.
        fitBox.hidden = fit.status === "fits";
        fitBox.className = "ks-fit ks-fit-" + fit.status;
        fitBox.innerHTML = "";
        fitBox.appendChild(el("div", { className: "ks-fit-title", text: { fits: "", caution: "⚠️ Heads up", avoid: "⛔ Matches your avoid list" }[fit.status] }));
        fit.reasons.forEach(function(r){ fitBox.appendChild(el("div", { className: "ks-fit-reason", text: r })); });
      }
    }
    update();

    if(isScan) card.appendChild(el("div", { className: "ks-nt-fine", text: draft.estimated
      ? "A general estimate. Real food varies, so double-check if you have allergies or a medical diet."
      : "Read from the label. Please check the package if you have allergies or a medical diet." }));

    var msg = el("div", { className: "ks-status", role: "status", "aria-live": "polite" });
    var save = button("✓ Add to " + (viewDay === K.dateKey() ? "Today" : dayLabel(viewDay)), { variant: "primary", onClick: function(){
      var name = nameIn.value.replace(/\s+/g, " ").trim();
      if(!name){ msg.textContent = "Type what the food is first."; nameIn.focus(); return; }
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
        size: sizeLabel,
        perServing: base,
        values: values,
        flagged: (draft.flags || []).map(function(f){ return f.ingredient; }).slice(0, 10),
        estimated: !!draft.estimated,
        source: draft.source || "manual"
      });
      wrap.innerHTML = "";
      ui.status.textContent = "✓ Added “" + name + "”.";
      try{ ui.glance.scrollIntoView({ block: "start", behavior: "smooth" }); }catch(e){}
    } });
    save.classList.add("ks-nt-add");
    var cancel = button("Cancel", { variant: "quiet", onClick: function(){ wrap.innerHTML = ""; ui.status.textContent = ""; } });
    var pantry = button("🧺 Save to Pantry", { variant: "quiet", onClick: function(){
      var name = nameIn.value.replace(/\s+/g, " ").trim();
      if(!name){ msg.textContent = "Type what the food is first."; nameIn.focus(); return; }
      var app = K.app();
      if(app && app.saveToPantry(name)) msg.textContent = "Saved “" + name + "” to What's My Stock.";
    } });
    card.appendChild(msg);
    card.appendChild(save);
    card.appendChild(el("div", { className: "ks-nt-quiet" }, [cancel, pantry]));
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
    var isToday = viewDay === today;
    ui.dayText.textContent = dayLabel(viewDay);
    ui.next.disabled = viewDay >= today;
    var t = K.tracked();
    var entries = K.logsFor(viewDay);
    var totals = K.sumValues(entries.map(function(e){ return e.values; }));

    // Looking at another day: say so plainly, with a way back.
    ui.dayBanner.innerHTML = "";
    ui.dayBanner.hidden = isToday;
    if(!isToday){
      ui.dayBanner.appendChild(el("span", { text: "Showing " + dayLabel(viewDay) }));
      ui.dayBanner.appendChild(button("Back to today", { variant: "soft", onClick: function(){ viewDay = K.dateKey(); render(); } }));
    }

    // Big at-a-glance number: calories if tracked, otherwise the first thing tracked.
    ui.glance.innerHTML = "";
    var hero = t.filter(function(n){ return n.key === "calories"; })[0] || t[0];
    if(!hero){
      ui.glance.appendChild(el("div", { className: "ks-nt-glance-label", text: "Nothing is being tracked yet. Open ⚙️ Settings below." }));
    } else {
      var have = totals[hero.key] || 0;
      var u = hero.unit && hero.unit !== "kcal" ? " " + hero.unit : "";
      var over = hero.mode === "limit" && hero.goal > 0 && have > hero.goal;
      var pct = hero.goal > 0 ? Math.min(100, Math.round(have / hero.goal * 100)) : 0;
      ui.glance.appendChild(el("div", { className: "ks-nt-glance-num" }, [
        el("strong", { text: K.fmt(have) }),
        hero.goal > 0 ? el("span", { text: " / " + K.fmt(hero.goal) + u }) : el("span", { text: u })
      ]));
      ui.glance.appendChild(el("div", { className: "ks-nt-glance-label", text: hero.label + " " + (isToday ? "today" : "on " + dayLabel(viewDay)) }));
      if(hero.goal > 0){
        ui.glance.appendChild(el("div", { className: "ks-nt-bar", role: "progressbar", "aria-label": hero.label + (isToday ? " today" : ""), "aria-valuemin": "0", "aria-valuemax": String(hero.goal), "aria-valuenow": String(Math.round(have)) }, [
          el("div", { className: "ks-nt-bar-fill" + (over ? " ks-over" : ""), style: "width:" + pct + "%" })
        ]));
        var left = hero.goal - have;
        ui.glance.appendChild(el("div", { className: "ks-nt-glance-sub", text: hero.mode === "limit"
          ? (over ? "⚠️ " + K.fmt(-left) + u + " over your limit" : K.fmt(left) + u + " left")
          : (left > 0 ? K.fmt(left) + u + " to go" : "✓ Goal reached") }));
      }
    }

    ui.progress.innerHTML = "";
    if(!t.length){
      ui.progress.appendChild(el("div", { className: "ks-hint", text: "Nothing is being tracked. Open ⚙️ Settings below." }));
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

    ui.logSummary.textContent = "🍽️ What I ate " + (isToday ? "today" : "on " + dayLabel(viewDay)) + " (" + entries.length + ")";
    ui.logList.innerHTML = "";
    if(!entries.length){
      ui.logList.appendChild(el("li", { className: "ks-hint", text: "Nothing added " + (isToday ? "today" : "this day") + " yet." }));
    }
    entries.forEach(function(e){
      var portion = e.size || (e.multiplier && e.multiplier !== 1 ? e.multiplier + "x portion" : "");
      var meta = [e.servingSize, portion, e.source === "scan" ? (e.estimated ? "📷 photo estimate" : "📷 from label") : (e.source === "typed" ? "≈ estimated" : (e.source === "meal" ? "🥗 meal idea" : ""))].filter(Boolean).join(" · ");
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
