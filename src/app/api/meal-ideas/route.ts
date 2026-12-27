import { NextResponse } from "next/server";
import { parseJsonObject, requireAiAccess, serverApiKey } from "@/lib/ai-access";
import { KitchenAiError, askClaudeContent, cleanTracked, cleanValues, describeTracked } from "@/lib/kitchen-ai";

export const runtime = "nodejs";
export const maxDuration = 60;

const MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;

const DIETS: Record<string, string> = {
  standard: "No special diet",
  keto: "Keto / Low Carb (roughly under 20–30 g net carbs per meal; no sugar, grains, potatoes or starchy foods)",
  paleo: "Paleo (no grains, legumes, dairy, refined sugar or processed foods)",
  vegetarian: "Vegetarian (no meat, poultry, fish or seafood, and no gelatin or meat/fish stocks or sauces like fish sauce)",
  vegan: "Vegan (no animal products at all: no meat, fish, dairy, eggs, honey, gelatin or animal-based stocks)",
  carnivore: "Carnivore (animal foods only: meat, fish, eggs, and optionally some dairy; no plants)",
  mediterranean: "Mediterranean (vegetables, olive oil, legumes, whole grains, fish; little red meat or sugar)",
  "gluten-free": "Gluten-Free (no wheat, barley, rye or regular soy sauce; use tamari, certified GF oats)",
  "dairy-free": "Dairy-Free (no milk, butter, cheese, cream, yogurt, whey or casein)",
  diabetic: "Diabetic / Low Glycemic (low added sugar, high fiber, low-GI carbs in modest portions)",
  whole30: "Whole30 (no added sugar, alcohol, grains, legumes, soy, or dairy)",
};

const ALLERGENS: Record<string, string> = {
  peanuts: "peanuts (incl. peanut oil, peanut butter, satay sauces)",
  "tree-nuts": "tree nuts (almonds, cashews, walnuts, pecans, pistachios, pesto with pine nuts, nut milks, nut flours)",
  shellfish: "shellfish (shrimp, crab, lobster, clams, mussels, oyster sauce)",
  fish: "fish (incl. anchovies, fish sauce, Worcestershire sauce, Caesar dressing)",
  eggs: "eggs (incl. mayonnaise, aioli, egg-washed or egg-based batters and pasta)",
  dairy: "milk/dairy (milk, butter, ghee, cheese, cream, yogurt, whey, casein)",
  soy: "soy (soy sauce, tamari, tofu, edamame, miso, soybean oil, soy lecithin)",
  wheat: "wheat/gluten (flour, bread, pasta, breadcrumbs, soy sauce, beer, malt)",
  sesame: "sesame (sesame oil, tahini, hummus, sesame seeds, many Asian sauces)",
};

function errorJson(status: number, type: string, message: string) {
  return NextResponse.json({ error: { type, message } }, { status });
}

function cleanText(raw: unknown, max: number): string {
  return typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function cleanList(raw: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((x) => cleanText(x, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

/** Three diet- and allergy-safe meal ideas for one meal slot. Pro feature. */
export async function POST(request: Request) {
  let body: {
    meal?: unknown;
    diets?: unknown;
    customDiet?: unknown;
    allergies?: unknown;
    other?: unknown;
    craving?: unknown;
    tracked?: unknown;
    avoidTitles?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return errorJson(400, "invalid_request_error", "Request body must be JSON.");
  }
  const meal = MEALS.includes(body.meal as (typeof MEALS)[number]) ? String(body.meal) : "dinner";
  const diets = Array.isArray(body.diets)
    ? body.diets.map(String).filter((d) => d in DIETS && d !== "standard").slice(0, 6)
    : [];
  const customDiet = cleanText(body.customDiet, 160);
  const allergies = Array.isArray(body.allergies) ? body.allergies.map(String).filter((a) => a in ALLERGENS) : [];
  const other = cleanText(body.other, 300);
  const craving = cleanText(body.craving, 120);
  const tracked = cleanTracked(body.tracked);
  const avoidTitles = cleanList(body.avoidTitles, 12, 80);

  const access = await requireAiAccess();
  if ("error" in access) {
    return errorJson(access.error.status, access.error.type, access.error.message);
  }
  const apiKey = serverApiKey(request);
  if (!apiKey) {
    return errorJson(
      503,
      "configuration_error",
      "Meal ideas aren't set up on the server yet (missing ANTHROPIC_API_KEY). Add it in Vercel → Settings → Environment Variables, then Redeploy."
    );
  }

  const dietLines = diets.map((d) => "- " + DIETS[d]);
  if (customDiet) dietLines.push("- Custom diet rules from the user: " + JSON.stringify(customDiet));
  const allergyLines = allergies.map((a) => "- " + ALLERGENS[a]);
  if (other) allergyLines.push("- Other allergies / dislikes from the user: " + JSON.stringify(other));

  const nutrientRule = tracked.length
    ? `"nutrition" gives per-serving estimates ONLY for these keys: ${describeTracked(tracked)}.`
    : '"nutrition" is {} (the user tracks no nutrients).';

  const prompt =
    `Suggest 3 realistic, flavor-first ${meal} ideas a home cook can make. Make them different from each other in style and main ingredient.` +
    (craving ? ` The user is in the mood for: ${JSON.stringify(craving)}.` : "") +
    (avoidTitles.length ? ` Don't repeat these: ${JSON.stringify(avoidTitles)}.` : "") +
    "\n\nDiet rules (every meal must follow ALL of them):\n" +
    (dietLines.length ? dietLines.join("\n") : "- No special diet") +
    "\n\nMust NOT contain, in any form (including hidden sources in sauces, marinades, dressings, stocks, breading, oils, garnishes and store-bought shortcuts):\n" +
    (allergyLines.length ? allergyLines.join("\n") : "- Nothing excluded") +
    "\nIf a classic version of a dish usually has an excluded ingredient, swap it and name the safe swap in the ingredient (e.g. \"coconut aminos\" instead of soy sauce)." +
    "\n\nRespond with ONLY JSON shaped like:" +
    '\n{"meals":[{"title": string, "prepTime": string (like "25 min"), "hook": one enticing sentence, "servings": number,' +
    ' "ingredients": [{"item": plain grocery shopping name like "boneless chicken thighs", "amount": like "1.5 lb" or "2 cups"}],' +
    ' "steps": [3 or 4 short steps], "nutrition": {"<key>": number}}]}' +
    `\nList every ingredient, including oils and spices. ${nutrientRule}`;

  let text: string;
  try {
    text = await askClaudeContent({ apiKey, maxTokens: 4000, content: [{ type: "text", text: prompt }] });
  } catch (err) {
    const e = err instanceof KitchenAiError ? err : new KitchenAiError("api_error", "Couldn't get meal ideas right now.");
    return errorJson(e.status, e.type, e.message);
  }

  const parsed = parseJsonObject(text);
  const rawMeals = Array.isArray(parsed?.meals) ? parsed.meals : [];
  const meals = rawMeals
    .slice(0, 3)
    .map((m) => {
      const r = (m || {}) as Record<string, unknown>;
      const ingredients = Array.isArray(r.ingredients)
        ? r.ingredients
            .map((ing) => {
              const i = (ing || {}) as Record<string, unknown>;
              const item = typeof ing === "string" ? cleanText(ing, 60) : cleanText(i.item, 60);
              return item ? { item, amount: cleanText(i.amount, 30) } : null;
            })
            .filter((x): x is { item: string; amount: string } => Boolean(x))
            .slice(0, 25)
        : [];
      return {
        title: cleanText(r.title, 80),
        prepTime: cleanText(r.prepTime, 20),
        hook: cleanText(r.hook, 200),
        servings: Math.min(12, Math.max(1, Math.round(Number(r.servings) || 2))),
        ingredients,
        steps: cleanList(r.steps, 5, 240),
        nutrition: cleanValues(r.nutrition, tracked),
      };
    })
    .filter((m) => m.title && m.ingredients.length >= 2);

  if (!meals.length) {
    return errorJson(502, "api_error", "Couldn't get meal ideas right now. Please try again.");
  }
  return NextResponse.json({ meal, meals });
}
