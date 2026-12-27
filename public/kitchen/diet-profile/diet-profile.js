/*
 * Oh Stuffing — Diet & Allergy Profile + Meal Recommendations.
 * Profile: localStorage "oh_stuffing_diet_profile"
 * Ideas come from /api/meal-ideas (Pro). Ingredients go through the main
 * app's aisle sorter via window.OhStuffingApp.addToList.
 */
(function(){
  "use strict";
  var K = window.Kitchen;
  if(!K) return;
  var el = K.el, button = K.button;

  var MEALS = [
    { id: "breakfast", label: "Breakfast" },
    { id: "lunch", label: "Lunch" },
    { id: "dinner", label: "Dinner" },
    { id: "snack", label: "Snack" }
  ];
  var ui = null;
  var mealType = "dinner";
  var ideasByMeal = {};   // mealType -> last ideas (this visit only)
  var pickTarget = null;  // { day, dayLabel, slot, onPick } when choosing for the Weekly Menu

  function defaultMealForNow(){
    var h = new Date().getHours();
    if(h < 10) return "breakfast";
    if(h < 14) return "lunch";
    if(h < 16) return "snack";
    return "dinner";
  }

  function build(){
    var d = K.makeDialog("mealIdeasDialog", "🥗 Meal Ideas & Diet");
    var body = d.body;

    var pickBanner = el("div", { className: "ks-pick-banner", hidden: true });
    var profileDetails = el("details", { className: "ks-details" });
    var profileSummary = el("summary");
    profileDetails.appendChild(profileSummary);
    var profileBody = el("div", { className: "ks-settings" });
    profileDetails.appendChild(profileBody);

    var mealSeg = el("div", { className: "ks-seg ks-seg-wrap", role: "group", "aria-label": "Which meal" });
    var craving = el("input", { type: "text", className: "ks-input", maxlength: "120", placeholder: "In the mood for… (optional) e.g. something cozy, Mexican, quick", "aria-label": "What you're in the mood for" });
    var go = button("✨ Get 3 meal ideas", { variant: "primary", onClick: function(){ fetchIdeas(); } });
    var status = el("div", { className: "ks-status", role: "status", "aria-live": "polite" });
    var list = el("div", { className: "ks-cards" });
    var logBtn = button("📜 View log: my saved diet & past meal ideas", { variant: "soft", onClick: function(){ openHistory(); } });

    body.appendChild(pickBanner);
    body.appendChild(profileDetails);
    body.appendChild(el("label", { className: "ks-label", text: "Which meal?" }));
    body.appendChild(mealSeg);
    body.appendChild(craving);
    body.appendChild(go);
    body.appendChild(status);
    body.appendChild(list);
    body.appendChild(logBtn);

    d.dlg.addEventListener("close", function(){ pickTarget = null; });
    ui = { d: d, pickBanner: pickBanner, profileDetails: profileDetails, profileSummary: profileSummary, profileBody: profileBody, mealSeg: mealSeg, craving: craving, go: go, status: status, list: list };
  }

  // ---------- Profile ----------
  function renderProfile(){
    var p = K.loadProfile();
    ui.profileSummary.textContent = "🥗 My diet & allergies: " + K.profileSummary(p);
    var box = ui.profileBody;
    box.innerHTML = "";
    var savedNote = el("div", { className: "ks-saved", role: "status", "aria-live": "polite" });
    var savedTimer = null;
    function save(){
      p.avoidTags = K.loadProfile().avoidTags;
      K.saveProfile(p);
      ui.profileSummary.textContent = "🥗 My diet & allergies: " + K.profileSummary(p);
      savedNote.textContent = "✓ Saved";
      if(savedTimer) clearTimeout(savedTimer);
      savedTimer = setTimeout(function(){ savedNote.textContent = ""; }, 6000);
    }

    box.appendChild(el("div", { className: "ks-label", text: "Specialty diet (pick any that apply)" }));
    var dietWrap = el("div", { className: "ks-pills", role: "group", "aria-label": "Diets" });
    var customDiet = el("input", { type: "text", className: "ks-input", maxlength: "160", value: p.customDiet, placeholder: "Describe your custom diet, e.g. low FODMAP, no red meat", "aria-label": "Custom diet", hidden: p.diets.indexOf("custom") === -1 });
    customDiet.addEventListener("input", function(){ p.customDiet = customDiet.value.trim(); p.avoidTags = K.loadProfile().avoidTags; K.saveProfile(p); });
    customDiet.addEventListener("change", function(){ p.customDiet = customDiet.value.trim(); save(); });
    function paintDiets(){
      Array.prototype.forEach.call(dietWrap.children, function(b){
        b.setAttribute("aria-pressed", p.diets.indexOf(b.getAttribute("data-id")) !== -1 ? "true" : "false");
      });
      customDiet.hidden = p.diets.indexOf("custom") === -1;
    }
    K.DIETS.forEach(function(diet){
      var b = el("button", { type: "button", className: "ks-pill", "data-id": diet.id, text: diet.label, onClick: function(){
        var i = p.diets.indexOf(diet.id);
        if(diet.id === "standard") p.diets = ["standard"];
        else {
          p.diets = p.diets.filter(function(x){ return x !== "standard"; });
          if(i === -1) p.diets.push(diet.id); else p.diets.splice(p.diets.indexOf(diet.id), 1);
          if(!p.diets.length) p.diets = ["standard"];
        }
        paintDiets();
        save();
        if(diet.id === "custom" && !customDiet.hidden) customDiet.focus();
      } });
      dietWrap.appendChild(b);
    });
    box.appendChild(dietWrap);
    box.appendChild(customDiet);

    box.appendChild(el("div", { className: "ks-label", text: "Allergies & restrictions (always left out)" }));
    var alWrap = el("div", { className: "ks-pills", role: "group", "aria-label": "Allergies" });
    K.ALLERGENS.forEach(function(a){
      var b = el("button", { type: "button", className: "ks-pill ks-pill-allergy", text: a.label, "aria-pressed": p.allergies.indexOf(a.id) !== -1 ? "true" : "false", onClick: function(){
        var i = p.allergies.indexOf(a.id);
        if(i === -1) p.allergies.push(a.id); else p.allergies.splice(i, 1);
        b.setAttribute("aria-pressed", i === -1 ? "true" : "false");
        save();
      } });
      alWrap.appendChild(b);
    });
    box.appendChild(alWrap);
    var other = el("textarea", { className: "ks-input", rows: "2", maxlength: "300", placeholder: "e.g. mushrooms, cilantro, kiwi, nightshades", "aria-label": "Other allergies or dislikes" });
    other.value = p.other;
    other.addEventListener("input", function(){ p.other = other.value.trim(); p.avoidTags = K.loadProfile().avoidTags; K.saveProfile(p); });
    other.addEventListener("change", function(){ p.other = other.value.trim(); save(); });
    box.appendChild(el("label", { className: "ks-label", text: "Other Allergies / Dislikes" }));
    box.appendChild(other);
    var avoidBox = el("div", { className: "ks-avoid" });
    box.appendChild(avoidBox);
    K.renderAvoidEditor(avoidBox, function(fresh){ ui.profileSummary.textContent = "🥗 My diet & allergies: " + K.profileSummary(fresh); });
    var saveBtn = button("💾 Save my diet & allergies", { variant: "primary", onClick: function(){
      p.customDiet = customDiet.value.trim();
      p.other = other.value.trim();
      // Keep an ingredient that was typed in the avoid box but not added yet.
      var pending = box.querySelector('.ks-avoid input[aria-label="Ingredient to flag"]');
      if(pending && pending.value.trim()){
        var fresh = K.loadProfile();
        var tag = pending.value.replace(/\s+/g, " ").trim().slice(0, 40);
        if(!fresh.avoidTags.some(function(x){ return x.toLowerCase() === tag.toLowerCase(); })) fresh.avoidTags.push(tag);
        K.saveProfile(fresh);
        pending.value = "";
        K.renderAvoidEditor(avoidBox, function(f){ ui.profileSummary.textContent = "🥗 My diet & allergies: " + K.profileSummary(f); });
      }
      save();
      savedNote.textContent = "✓ Saved: " + K.profileSummary(p);
    } });
    box.appendChild(saveBtn);
    box.appendChild(savedNote);
    box.appendChild(el("div", { className: "ks-hint", text: "Saved on this phone. Every meal idea follows your diet and leaves out everything above — including hidden sources in sauces and marinades. Always double-check labels for serious allergies." }));
  }

  function renderMealSeg(){
    ui.mealSeg.innerHTML = "";
    MEALS.forEach(function(m){
      ui.mealSeg.appendChild(button(m.label, { pressed: m.id === mealType, onClick: function(){
        mealType = m.id;
        renderMealSeg();
        renderIdeas();
      } }));
    });
  }

  // ---------- Ideas ----------
  function fetchIdeas(){
    var p = K.loadProfile();
    ui.status.textContent = "Checking your Pro access…";
    ui.go.disabled = true;
    K.ensureAccess("Meal Ideas").then(function(ok){
      if(!ok){ ui.status.textContent = "AI meal ideas come with Oh Stuffing Pro."; return; }
      ui.status.textContent = "Cooking up 3 ideas that fit your diet… (about 15–30 seconds)";
      var previous = (ideasByMeal[mealType] || []).map(function(m){ return m.title; });
      return K.api("/api/meal-ideas", {
        meal: mealType,
        diets: p.diets.filter(function(x){ return x !== "custom"; }),
        customDiet: p.diets.indexOf("custom") !== -1 ? p.customDiet : "",
        allergies: p.allergies,
        other: p.other,
        craving: ui.craving.value.trim(),
        tracked: K.trackedForApi(),
        avoidTitles: previous
      }).then(function(res){
        ideasByMeal[mealType] = (res.meals || []).map(function(m){ m.mealType = mealType; return m; });
        addHistory(mealType, ideasByMeal[mealType], K.profileSummary(p));
        ui.status.textContent = "";
        ui.profileDetails.open = false;
        renderIdeas();
        setTimeout(function(){ try{ ui.list.scrollIntoView({ block: "start", behavior: "smooth" }); }catch(e){} }, 30);
        var app = K.app();
        if(app) app.track("meal_ideas_generated", { meal: mealType });
      });
    }).catch(function(err){
      ui.status.textContent = K.errorText(err);
    }).then(function(){
      ui.go.disabled = false;
    });
  }

  function renderIdeas(){
    var list = ui.list;
    list.innerHTML = "";
    var ideas = ideasByMeal[mealType] || [];
    ui.go.textContent = ideas.length ? "🔄 Show me 3 different ideas" : "✨ Get 3 meal ideas";
    ideas.forEach(function(meal){ list.appendChild(mealCard(meal)); });
  }

  function mealCard(meal, onPicked){
    var t = K.tracked();
    var card = el("article", { className: "ks-card ks-meal" });
    card.appendChild(el("div", { className: "ks-meal-top" }, [
      el("h3", { className: "ks-meal-title", text: meal.title }),
      meal.prepTime ? el("span", { className: "ks-chip", text: "⏱ " + meal.prepTime }) : null
    ]));
    if(meal.hook) card.appendChild(el("p", { className: "ks-hook", text: meal.hook }));
    if(t.length && meal.nutrition && Object.keys(meal.nutrition).length){
      card.appendChild(el("div", { className: "ks-hint", text: "Per serving (estimate):" }));
      card.appendChild(K.badges(meal.nutrition, t));
    }
    var details = el("details", { className: "ks-meal-details" });
    details.appendChild(el("summary", { text: "Ingredients (" + meal.ingredients.length + ") & steps" }));
    var ul = el("ul", { className: "ks-ing" });
    meal.ingredients.forEach(function(i){ ul.appendChild(el("li", { text: (i.amount ? i.amount + " " : "") + i.item })); });
    details.appendChild(ul);
    if(meal.steps && meal.steps.length){
      var ol = el("ol", { className: "ks-steps" });
      meal.steps.forEach(function(s){ ol.appendChild(el("li", { text: s })); });
      details.appendChild(ol);
    }
    card.appendChild(details);

    var msg = el("div", { className: "ks-status", role: "status", "aria-live": "polite" });
    var actions = el("div", { className: "ks-actions" });
    if(pickTarget){
      var target = pickTarget;
      actions.appendChild(button("✓ Put on " + target.dayLabel + " " + target.slotLabel, { variant: "primary", onClick: function(){
        target.onPick(toMenuMeal(meal));
        if(onPicked) onPicked();
        ui.d.close();
      } }));
    }
    actions.appendChild(button("🛒 Add Ingredients to Shopping List", { variant: pickTarget ? "soft" : "primary", onClick: function(){
      var app = K.app();
      if(!app){ msg.textContent = "The shopping list isn't ready yet. Try again in a moment."; return; }
      var added = app.addToList(meal.ingredients.map(function(i){ return { name: i.item }; }), meal.title);
      msg.textContent = added
        ? "Added " + added + " item" + (added === 1 ? "" : "s") + " to your list, sorted by aisle."
        : "Those are already on your list.";
    } }));
    if(!pickTarget){
      actions.appendChild(button("📅 Add to Weekly Menu", { variant: "soft", onClick: function(){
        if(K.weekly) K.weekly.chooseSlotFor(toMenuMeal(meal), meal.mealType || mealType);
      } }));
    }
    actions.appendChild(button("✅ Log This Meal", { variant: "soft", onClick: function(){
      if(K.nutrition) K.nutrition.logMeal(meal);
      msg.textContent = "Logged to today's Nutrition Tracker.";
    } }));
    actions.appendChild(button("📖 Save to Recipe Vault", { variant: "soft", onClick: function(){
      var app = K.app();
      if(!app) return;
      var ok = app.saveRecipe({
        title: meal.title,
        servings: meal.servings || 2,
        prepTime: meal.prepTime || "",
        ingredients: meal.ingredients.map(function(i){ return (i.amount ? i.amount + " " : "") + i.item; }),
        instructions: meal.steps || []
      });
      msg.textContent = ok ? "Saved to your Recipe Vault." : "“" + meal.title + "” is already in your Recipe Vault.";
    } }));
    card.appendChild(actions);
    card.appendChild(msg);
    return card;
  }

  // ---------- History ("View log") ----------
  var HISTORY_KEY = "oh_stuffing_meal_ideas_history";
  var MEAL_LABEL = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" };
  function loadHistory(){
    var h = K.read(HISTORY_KEY, []);
    return Array.isArray(h) ? h : [];
  }
  function addHistory(type, meals, summary){
    if(!meals || !meals.length) return;
    var h = loadHistory();
    h.unshift({ id: "h" + Date.now(), date: new Date().toISOString(), mealType: type, profile: summary, meals: meals });
    K.write(HISTORY_KEY, h.slice(0, 30));
  }
  var historyUi = null;
  function openHistory(){
    if(!historyUi) historyUi = K.makeDialog("mealIdeasHistoryDialog", "📜 My diet & meal ideas log");
    var body = historyUi.body;
    body.innerHTML = "";
    var p = K.loadProfile();
    var saved = el("div", { className: "ks-card" }, [
      el("h3", { className: "ks-h3", text: "My saved diet & allergies" }),
      el("div", { text: K.profileSummary(p) }),
      button("✏️ Change these", { variant: "soft", onClick: function(){ historyUi.close(); ui.profileDetails.open = true; renderProfile(); try{ ui.profileDetails.scrollIntoView({ block: "start" }); }catch(e){} } })
    ]);
    body.appendChild(saved);
    var h = loadHistory();
    body.appendChild(el("h3", { className: "ks-h3", text: "Past meal ideas" }));
    if(!h.length){
      body.appendChild(el("div", { className: "ks-hint", text: "No meal ideas yet. Ideas you get show up here so you can come back to them." }));
    }
    h.forEach(function(entry){
      var when = new Date(entry.date);
      var det = el("details", { className: "ks-details" });
      det.appendChild(el("summary", { text: when.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) + " · " + (MEAL_LABEL[entry.mealType] || "Meal") + " · " + entry.meals.map(function(m){ return m.title; }).join(", ") }));
      var inner = el("div", { className: "ks-settings" });
      if(entry.profile) inner.appendChild(el("div", { className: "ks-hint", text: "Diet at the time: " + entry.profile }));
      entry.meals.forEach(function(m){ inner.appendChild(mealCard(m, function(){ historyUi.close(); })); });
      det.appendChild(inner);
      body.appendChild(det);
    });
    if(h.length){
      body.appendChild(button("Clear meal idea log", { variant: "quiet", onClick: function(){ K.write(HISTORY_KEY, []); openHistory(); } }));
    }
    historyUi.open();
  }

  function toMenuMeal(meal){
    return {
      title: meal.title,
      source: "idea",
      prepTime: meal.prepTime || "",
      ingredients: (meal.ingredients || []).map(function(i){ return { item: i.item, amount: i.amount || "" }; }),
      nutrition: meal.nutrition || {}
    };
  }

  /**
   * opts.pick: { day, dayLabel, slot, slotLabel, onPick(menuMeal) } to choose
   * a meal for a Weekly Menu slot.
   */
  function open(opts){
    opts = opts || {};
    if(!ui) build();
    pickTarget = opts.pick || null;
    K.syncFromAccount();
    mealType = pickTarget ? pickTarget.slot : (opts.meal || (ideasByMeal[mealType] ? mealType : defaultMealForNow()));
    ui.pickBanner.hidden = !pickTarget;
    ui.pickBanner.textContent = pickTarget ? "📅 Choosing a " + pickTarget.slotLabel.toLowerCase() + " for " + pickTarget.dayLabel + ". Get ideas, then tap “Put on " + pickTarget.dayLabel + "”." : "";
    ui.status.textContent = "";
    renderProfile();
    // First visit: open the profile so people set it before asking for ideas.
    ui.profileDetails.open = !K.read(K.KEYS.profile, null);
    renderMealSeg();
    renderIdeas();
    ui.d.open();
  }

  K.meals = { open: open };

  var btn = document.getElementById("mealIdeasDietBtn");
  if(btn) btn.addEventListener("click", function(){ open(); });
})();
