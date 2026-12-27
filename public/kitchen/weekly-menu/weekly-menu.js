/*
 * Oh Stuffing — Weekly Menu Planner.
 * Plan: localStorage "oh_stuffing_weekly_menu"
 *   { fullWeek: bool, days: { mon: { breakfast: Meal|null, lunch, dinner, snack }, ... } }
 *   Meal = { title, source: "idea"|"vault"|"custom", ingredients: [{item, amount}], nutrition: {} }
 */
(function(){
  "use strict";
  var K = window.Kitchen;
  if(!K) return;
  var el = K.el, button = K.button;

  var DAYS = [
    { id: "mon", label: "Monday", short: "Mon" },
    { id: "tue", label: "Tuesday", short: "Tue" },
    { id: "wed", label: "Wednesday", short: "Wed" },
    { id: "thu", label: "Thursday", short: "Thu" },
    { id: "fri", label: "Friday", short: "Fri" },
    { id: "sat", label: "Saturday", short: "Sat" },
    { id: "sun", label: "Sunday", short: "Sun" }
  ];
  var SLOTS = [
    { id: "breakfast", label: "Breakfast", emoji: "🍳" },
    { id: "lunch", label: "Lunch", emoji: "🥪" },
    { id: "dinner", label: "Dinner", emoji: "🍲" },
    { id: "snack", label: "Snack", emoji: "🍎" }
  ];
  var STAPLES = /^(salt|kosher salt|sea salt|table salt|pepper|black pepper|ground black pepper|salt and pepper|water|ice|olive oil|extra virgin olive oil|vegetable oil|canola oil|cooking oil|oil|cooking spray|nonstick spray)$/i;

  var PLURALS = { cup: "cups", clove: "cloves", head: "heads", can: "cans", slice: "slices", bunch: "bunches", pkg: "pkgs" };
  function plural(unit, n){ return n > 1 && PLURALS[unit] ? PLURALS[unit] : unit; }
  function slotLabel(id){ return (SLOTS.find(function(s){ return s.id === id; }) || {}).label || id; }
  function dayInfo(id){ return DAYS.find(function(d){ return d.id === id; }); }

  function load(){
    var m = K.read(K.KEYS.weekly, null) || {};
    var days = {};
    DAYS.forEach(function(d){
      var src = (m.days && m.days[d.id]) || {};
      days[d.id] = {};
      SLOTS.forEach(function(s){
        var meal = src[s.id];
        days[d.id][s.id] = meal && meal.title ? meal : null;
      });
    });
    return { fullWeek: !!m.fullWeek, days: days };
  }
  function save(menu){
    K.write(K.KEYS.weekly, menu);
    K.emit("kitchen:menu-changed");
  }
  function visibleDays(menu){ return menu.fullWeek ? DAYS : DAYS.slice(0, 5); }

  // ---------- Main view ----------
  var ui = null;
  function build(){
    var d = K.makeDialog("weeklyMenuDialog", "📅 Weekly Menu");
    var body = d.body;
    var toggle = el("div", { className: "ks-seg", role: "group", "aria-label": "Days to show" });
    var grid = el("div", { className: "ks-week" });
    var genBtn = button("🛒 Generate Shopping List for the Week", { variant: "primary", onClick: function(){ openShoppingPreview(); } });
    var clearBtn = button("Clear the week", { variant: "quiet", onClick: function(){
      if(!clearBtn.getAttribute("data-confirm")){
        clearBtn.setAttribute("data-confirm", "1");
        clearBtn.textContent = "Tap again to clear every meal";
        setTimeout(function(){ clearBtn.removeAttribute("data-confirm"); clearBtn.textContent = "Clear the week"; }, 4000);
        return;
      }
      clearBtn.removeAttribute("data-confirm");
      clearBtn.textContent = "Clear the week";
      var m = load();
      DAYS.forEach(function(dd){ SLOTS.forEach(function(s){ m.days[dd.id][s.id] = null; }); });
      save(m);
    } });
    body.appendChild(toggle);
    body.appendChild(grid);
    body.appendChild(el("div", { className: "ks-sticky" }, [genBtn]));
    body.appendChild(clearBtn);
    ui = { d: d, toggle: toggle, grid: grid };
    K.on("kitchen:menu-changed", function(){ if(ui.d.dlg.open) render(); });
    K.on("kitchen:goals-changed", function(){ if(ui.d.dlg.open) render(); });
  }

  function render(){
    var menu = load();
    ui.toggle.innerHTML = "";
    ui.toggle.appendChild(button("Weekdays (Mon–Fri)", { pressed: !menu.fullWeek, onClick: function(){ var m = load(); m.fullWeek = false; save(m); } }));
    ui.toggle.appendChild(button("Full week (Mon–Sun)", { pressed: menu.fullWeek, onClick: function(){ var m = load(); m.fullWeek = true; save(m); } }));

    var t = K.tracked();
    ui.grid.innerHTML = "";
    visibleDays(menu).forEach(function(day){
      var slots = menu.days[day.id];
      var card = el("section", { className: "ks-card ks-day", "aria-label": day.label });
      var head = el("div", { className: "ks-day-head" }, [el("h3", { className: "ks-h3", text: day.label })]);
      // Daily nutrition rollup (tracked metrics only).
      var planned = SLOTS.map(function(s){ return slots[s.id]; }).filter(Boolean);
      if(t.length && planned.length){
        var withInfo = planned.filter(function(m){ return m.nutrition && Object.keys(m.nutrition).length; });
        var roll = el("div", { className: "ks-rollup" });
        if(withInfo.length){
          roll.appendChild(K.badges(K.sumValues(withInfo.map(function(m){ return m.nutrition; })), t));
        }
        var missing = planned.length - withInfo.length;
        if(missing) roll.appendChild(el("span", { className: "ks-hint", text: (withInfo.length ? "+ " : "") + missing + " meal" + (missing === 1 ? "" : "s") + " without nutrition info" }));
        head.appendChild(roll);
      }
      card.appendChild(head);
      SLOTS.forEach(function(s){
        var meal = slots[s.id];
        var row = el("div", { className: "ks-slot" });
        row.appendChild(el("span", { className: "ks-slot-label", text: s.emoji + " " + s.label }));
        if(meal){
          row.appendChild(el("button", { type: "button", className: "ks-slot-meal", text: meal.title, "aria-label": "Change " + day.label + " " + s.label + ": " + meal.title, onClick: function(){ openSlotPicker(day.id, s.id); } }));
          row.appendChild(el("button", { type: "button", className: "ks-del", "aria-label": "Remove " + meal.title + " from " + day.label + " " + s.label, text: "✕", onClick: function(){
            var m = load(); m.days[day.id][s.id] = null; save(m);
          } }));
        } else {
          row.appendChild(el("button", { type: "button", className: "ks-slot-add", text: "+ Add " + s.label.toLowerCase(), onClick: function(){ openSlotPicker(day.id, s.id); } }));
        }
        card.appendChild(row);
      });
      ui.grid.appendChild(card);
    });
  }

  function setSlot(dayId, slotId, meal){
    var m = load();
    m.days[dayId][slotId] = meal;
    if(!m.fullWeek && (dayId === "sat" || dayId === "sun")) m.fullWeek = true;
    save(m);
  }

  // ---------- Fill a slot: Meal Ideas / Recipe Vault / typed ----------
  var picker = null;
  function openSlotPicker(dayId, slotId){
    if(!picker) picker = K.makeDialog("weeklySlotDialog", "Add a meal");
    var day = dayInfo(dayId);
    picker.setTitle(day.label + " · " + slotLabel(slotId));
    var body = picker.body;
    body.innerHTML = "";
    var current = load().days[dayId][slotId];
    if(current) body.appendChild(el("div", { className: "ks-hint", text: "Now: " + current.title + ". Picking another replaces it." }));

    body.appendChild(button("🥗 Pick from Meal Ideas (fits my diet)", { variant: "primary", onClick: function(){
      picker.close();
      if(!K.meals) return;
      K.meals.open({ pick: {
        day: dayId, dayLabel: day.short, slot: slotId, slotLabel: slotLabel(slotId),
        onPick: function(meal){ setSlot(dayId, slotId, meal); K.toast("Added to " + day.label + " " + slotLabel(slotId).toLowerCase() + "."); }
      } });
    } }));

    // Recipe Vault
    var app = K.app();
    var recipes = app ? app.getRecipes() : [];
    var vault = el("details", { className: "ks-details" });
    vault.appendChild(el("summary", { text: "📖 Pick from my Recipe Vault (" + recipes.length + ")" }));
    var vlist = el("div", { className: "ks-vault-list" });
    if(!recipes.length) vlist.appendChild(el("div", { className: "ks-hint", text: "Your Recipe Vault is empty. Save recipes there and they'll show up here." }));
    recipes.forEach(function(r){
      vlist.appendChild(el("button", { type: "button", className: "ks-btn ks-btn-soft ks-btn-left", text: r.title, onClick: function(){
        setSlot(dayId, slotId, { title: r.title, source: "vault", recipeId: r.id, ingredients: K.recipeIngredients(r), nutrition: {} });
        picker.close();
      } }));
    });
    vault.appendChild(vlist);
    body.appendChild(vault);

    // Typed
    var typed = el("details", { className: "ks-details", open: !recipes.length ? true : null });
    typed.appendChild(el("summary", { text: "✏️ Type a quick meal" }));
    var name = el("input", { type: "text", className: "ks-input", maxlength: "80", placeholder: "e.g. Leftover chili", "aria-label": "Meal name" });
    var ings = el("textarea", { className: "ks-input", rows: "2", placeholder: "Ingredients to buy (optional), separated by commas", "aria-label": "Ingredients" });
    var msg = el("div", { className: "ks-status" });
    var add = button("Save to " + day.short + " " + slotLabel(slotId), { variant: "primary", onClick: function(){
      var title = name.value.trim();
      if(!title){ msg.textContent = "Type a meal name first."; name.focus(); return; }
      var list = ings.value.split(/,|\n/).map(function(x){ return K.splitIngredientLine(x); }).filter(Boolean);
      setSlot(dayId, slotId, { title: title.slice(0, 80), source: "custom", ingredients: list, nutrition: {} });
      picker.close();
    } });
    typed.appendChild(el("div", { className: "ks-settings" }, [name, ings, msg, add]));
    body.appendChild(typed);
    picker.open();
  }

  /** From a meal card: "📅 Add to Weekly Menu" → pick day + slot. */
  var chooser = null;
  function chooseSlotFor(meal, preferredSlot){
    if(!chooser) chooser = K.makeDialog("weeklyChooseDialog", "Add to Weekly Menu");
    var body = chooser.body;
    body.innerHTML = "";
    var slot = SLOTS.some(function(s){ return s.id === preferredSlot; }) ? preferredSlot : "dinner";
    body.appendChild(el("div", { className: "ks-hint", text: meal.title }));
    body.appendChild(el("div", { className: "ks-label", text: "Which meal?" }));
    var seg = el("div", { className: "ks-seg ks-seg-wrap", role: "group", "aria-label": "Meal slot" });
    function paintSeg(){
      seg.innerHTML = "";
      SLOTS.forEach(function(s){
        seg.appendChild(button(s.label, { pressed: s.id === slot, onClick: function(){ slot = s.id; paintSeg(); paintDays(); } }));
      });
    }
    body.appendChild(seg);
    body.appendChild(el("div", { className: "ks-label", text: "Which day?" }));
    var daysWrap = el("div", { className: "ks-day-pick" });
    function paintDays(){
      var menu = load();
      daysWrap.innerHTML = "";
      DAYS.forEach(function(d){
        var taken = menu.days[d.id][slot];
        daysWrap.appendChild(el("button", { type: "button", className: "ks-btn ks-btn-soft ks-btn-left", onClick: function(){
          setSlot(d.id, slot, meal);
          chooser.close();
          K.toast("Added to " + d.label + " " + slotLabel(slot).toLowerCase() + ".");
        } }, [
          el("strong", { text: d.label }),
          el("span", { className: "ks-hint ks-inline", text: taken ? " · replaces " + taken.title : " · open" })
        ]));
      });
    }
    paintSeg();
    paintDays();
    body.appendChild(daysWrap);
    chooser.open();
  }

  // ---------- Shopping list for the week ----------
  var preview = null;
  function combineIngredients(menu, dayIds){
    var map = {};
    var order = [];
    dayIds.forEach(function(dayId){
      SLOTS.forEach(function(s){
        var meal = menu.days[dayId][s.id];
        if(!meal || !Array.isArray(meal.ingredients)) return;
        meal.ingredients.forEach(function(ing){
          var name = String(ing.item || "").replace(/\s+/g, " ").trim();
          if(!name) return;
          var key = name.toLowerCase().replace(/(es|s)$/, "");
          if(!map[key]){ map[key] = { name: name, amounts: [], days: [], meals: [] }; order.push(key); }
          var e = map[key];
          if(ing.amount) e.amounts.push(ing.amount);
          var short = dayInfo(dayId).short;
          if(e.days.indexOf(short) === -1) e.days.push(short);
          if(e.meals.indexOf(meal.title) === -1) e.meals.push(meal.title);
        });
      });
    });
    return order.map(function(key){
      var e = map[key];
      // Add up amounts when they share a unit ("1 cup" + "2 cups" = "3 cup").
      var parsed = e.amounts.map(K.parseAmount);
      var total = null;
      if(parsed.length && parsed.every(function(p){ return p && p.unit === parsed[0].unit; })){
        total = { n: parsed.reduce(function(sum, p){ return sum + p.n; }, 0), unit: parsed[0].unit };
      }
      e.amountText = total
        ? K.fmt(total.n) + (total.unit ? " " + plural(total.unit, total.n) : "")
        : e.amounts.join(" + ");
      // Whole counts (eggs, onions, cans) carry over as the list quantity.
      e.quantity = total && (!total.unit || total.unit === "can" || total.unit === "clove" || total.unit === "head" || total.unit === "bunch" || total.unit === "pkg") ? total.n : 0;
      e.unit = total && total.unit ? total.unit : "";
      e.staple = STAPLES.test(e.name);
      return e;
    });
  }

  function openShoppingPreview(){
    if(!preview) preview = K.makeDialog("weeklyShopDialog", "🛒 Shopping list for the week");
    var menu = load();
    var chosen = {};
    visibleDays(menu).forEach(function(d){ chosen[d.id] = true; });
    var body = preview.body;
    body.innerHTML = "";

    body.appendChild(el("div", { className: "ks-label", text: "Days to shop for" }));
    var dayPills = el("div", { className: "ks-pills", role: "group", "aria-label": "Days" });
    visibleDays(menu).forEach(function(d){
      var b = el("button", { type: "button", className: "ks-pill", "aria-pressed": "true", text: d.short, onClick: function(){
        chosen[d.id] = !chosen[d.id];
        b.setAttribute("aria-pressed", chosen[d.id] ? "true" : "false");
        paintList();
      } });
      dayPills.appendChild(b);
    });
    body.appendChild(dayPills);
    body.appendChild(el("div", { className: "ks-hint", text: "Uncheck anything you already have at home." }));
    var listWrap = el("ul", { className: "ks-checklist" });
    var msg = el("div", { className: "ks-status", role: "status", "aria-live": "polite" });
    var addBtn = button("Add to my list", { variant: "primary" });
    body.appendChild(listWrap);
    body.appendChild(msg);
    body.appendChild(el("div", { className: "ks-sticky" }, [addBtn]));

    var rows = [];
    function paintList(){
      var ids = Object.keys(chosen).filter(function(k){ return chosen[k]; });
      var items = combineIngredients(menu, ids);
      listWrap.innerHTML = "";
      rows = [];
      if(!items.length){
        listWrap.appendChild(el("li", { className: "ks-hint", text: "No ingredients yet. Meals from Meal Ideas and the Recipe Vault bring their ingredients; typed meals bring what you list." }));
      }
      items.forEach(function(it){
        var box = el("input", { type: "checkbox", checked: !it.staple, "aria-label": it.name });
        rows.push({ box: box, item: it });
        box.addEventListener("change", updateCount);
        listWrap.appendChild(el("li", {}, [
          el("label", { className: "ks-check-row" }, [
            box,
            el("span", { className: "ks-check-text" }, [
              el("span", { className: "ks-check-name", text: it.name + (it.amountText ? " — " + it.amountText : "") }),
              el("span", { className: "ks-hint ks-inline", text: (it.staple ? "Pantry staple · " : "") + it.days.join(", ") + " · " + it.meals.slice(0, 2).join(", ") + (it.meals.length > 2 ? " +" + (it.meals.length - 2) : "") })
            ])
          ])
        ]));
      });
      updateCount();
    }
    function updateCount(){
      var n = rows.filter(function(r){ return r.box.checked; }).length;
      addBtn.textContent = n ? "🛒 Add " + n + " item" + (n === 1 ? "" : "s") + " to my list" : "Nothing selected";
      addBtn.disabled = !n;
    }
    addBtn.addEventListener("click", function(){
      var app = K.app();
      if(!app){ msg.textContent = "The shopping list isn't ready yet. Try again in a moment."; return; }
      var picked = rows.filter(function(r){ return r.box.checked; }).map(function(r){
        return { name: r.item.name, quantity: r.item.quantity, unit: r.item.unit };
      });
      var added = app.addToList(picked, "Weekly Menu");
      var already = picked.length - added;
      msg.textContent = "Added " + added + " item" + (added === 1 ? "" : "s") + " to your list, sorted by aisle." + (already > 0 ? " " + already + " were already on it." : "");
      app.track("weekly_menu_list_generated", { items: picked.length });
    });
    paintList();
    preview.open();
  }

  function open(){
    if(!ui) build();
    render();
    ui.d.open();
  }

  K.weekly = { open: open, chooseSlotFor: chooseSlotFor };

  var btn = document.getElementById("weeklyMenuBtn");
  if(btn) btn.addEventListener("click", open);
})();
