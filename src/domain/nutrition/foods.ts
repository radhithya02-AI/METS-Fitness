/**
 * The built-in food table, offline and deterministic. Values are per 100 g of the food as eaten (edible
 * part), from USDA FoodData Central SR Legacy / Foundation records, with Indian staples from the Indian
 * Food Composition Tables (IFCT 2017) and common Indian pack labels (soya chunks, paneer, toned milk).
 * Portions are grams for one unit. Small/medium/large scale a piece.
 */

export type Per100g = { kcal: number; proteinG: number; carbsG: number; fatG: number; fiberG: number };

/** Household units the parser understands. `piece` covers "1 egg", "2 rotis", "1 medium onion". */
export const PORTION_UNITS = ["piece", "slice", "cup", "bowl", "tbsp", "tsp", "scoop", "serving", "handful", "clove", "inch"] as const;
export type PortionUnit = (typeof PORTION_UNITS)[number];

export type Food = {
  id: string;
  name: string;
  /** Lower-case names the parser matches, singular. The name itself is always matched too. */
  aliases: readonly string[];
  per100g: Per100g;
  portions: Partial<Record<PortionUnit, number>>;
  /** g per ml, for foods logged by volume. */
  density?: number;
  /** What a bare "1 <food>" means when the food has no piece size. */
  defaultUnit?: PortionUnit;
  group: FoodGroup;
};

export type FoodGroup = "protein" | "dairy" | "grain" | "pulse" | "vegetable" | "fruit" | "fat" | "nut" | "sweet" | "drink" | "seasoning" | "custom";

type Row = [id: string, name: string, aliases: string, kcal: number, protein: number, carbs: number, fat: number, fiber: number, portions?: Partial<Record<PortionUnit, number>>, extra?: { density?: number; defaultUnit?: PortionUnit }];

const OIL = { tsp: 4.5, tbsp: 13.6 };
const KATORI = 150;

const group = (g: FoodGroup, rows: Row[]): Food[] =>
  rows.map(([id, name, aliases, kcal, proteinG, carbsG, fatG, fiberG, portions = {}, extra = {}]) => ({
    id,
    name,
    aliases: aliases ? aliases.split("|") : [],
    per100g: { kcal, proteinG, carbsG, fatG, fiberG },
    portions,
    group: g,
    ...extra,
  }));

export const FOODS: readonly Food[] = [
  ...group("protein", [
    ["soya-chunks", "Soya chunks (dry)", "soya chunk|soy chunk|soya|soya bean chunk|nutrela|meal maker|textured soy protein|tvp|soya granule", 345, 52, 33, 0.5, 13, { cup: 45, handful: 20, bowl: 50 }],
    ["paneer", "Paneer", "cottage cheese indian|malai paneer", 265, 18.3, 1.2, 20.8, 0, { cup: 130, piece: 25, bowl: 100 }],
    ["tofu", "Tofu (firm)", "firm tofu|bean curd", 144, 17.3, 2.8, 8.7, 2.3, { cup: 250, piece: 85 }],
    ["egg", "Egg (whole)", "whole egg|boiled egg|hard boiled egg|anda|eggs|poached egg", 143, 12.6, 0.7, 9.5, 0, { piece: 50 }],
    ["egg-white", "Egg white", "egg whites|white of egg", 52, 10.9, 0.7, 0.2, 0, { piece: 33, cup: 243 }],
    ["chicken-breast", "Chicken breast (raw)", "chicken breast raw|raw chicken breast|chicken|boneless chicken|chicken breast", 120, 22.5, 0, 2.6, 0, { piece: 175 }],
    ["chicken-breast-cooked", "Chicken breast (cooked)", "grilled chicken|grilled chicken breast|cooked chicken breast|roasted chicken breast|cooked chicken|boiled chicken|chicken tikka", 165, 31, 0, 3.6, 0, { piece: 140, cup: 140 }],
    ["chicken-thigh", "Chicken thigh (raw, skinless)", "chicken thigh|chicken leg|curry cut chicken|chicken curry cut", 121, 19.7, 0, 4.1, 0, { piece: 110 }],
    ["mutton", "Mutton / goat (raw)", "mutton|goat meat|goat", 109, 20.6, 0, 2.3, 0],
    ["beef-mince", "Beef mince 85% lean (raw)", "ground beef|beef mince|minced beef|beef", 215, 18.6, 0, 15, 0],
    ["fish", "Fish, white (raw)", "fish|white fish|cod|rohu|basa|tilapia", 82, 17.8, 0, 0.7, 0, { piece: 100 }],
    ["salmon", "Salmon (raw)", "salmon fillet", 208, 20.4, 0, 13.4, 0, { piece: 150 }],
    ["tuna", "Tuna, canned in water", "canned tuna|tuna in water", 116, 25.5, 0, 0.8, 0, { piece: 140, cup: 150 }],
    ["prawns", "Prawns / shrimp (raw)", "prawn|shrimp|jhinga", 85, 20.1, 0, 0.5, 0, { piece: 7 }],
    ["whey", "Whey protein powder", "whey|whey protein|protein powder", 400, 78, 8, 6, 0, { scoop: 30, tbsp: 8 }],
  ]),
  ...group("dairy", [
    ["milk-whole", "Milk, whole (3.3% fat)", "whole milk|full cream milk|full fat milk", 61, 3.2, 4.8, 3.3, 0, { cup: 244 }, { density: 1.03 }],
    ["milk-toned", "Milk, toned (3% fat)", "milk|toned milk|doodh", 58, 3.0, 4.7, 3.0, 0, { cup: 244 }, { density: 1.03 }],
    ["milk-double-toned", "Milk, double toned (1.5% fat)", "double toned milk|low fat milk|2% milk", 45, 3.1, 4.8, 1.5, 0, { cup: 244 }, { density: 1.03 }],
    ["milk-skim", "Milk, skimmed", "skim milk|skimmed milk|fat free milk", 34, 3.4, 5.0, 0.1, 0, { cup: 245 }, { density: 1.03 }],
    ["curd", "Curd / plain yogurt (whole milk)", "curd|dahi|yogurt|yoghurt|plain yogurt", 61, 3.5, 4.7, 3.3, 0, { cup: 245, bowl: KATORI, tbsp: 15 }],
    ["greek-yogurt", "Greek yogurt, plain non-fat", "greek yogurt|greek yoghurt|hung curd", 59, 10.3, 3.6, 0.4, 0, { cup: 245, bowl: KATORI, tbsp: 15 }],
    ["buttermilk", "Buttermilk / chaas", "chaas|chhaas|buttermilk|mattha|lassi salted", 40, 3.3, 4.8, 0.9, 0, { cup: 245 }, { density: 1.03 }],
    ["cheese", "Cheddar cheese", "cheese|cheddar|cheese slice", 403, 24.9, 1.3, 33.1, 0, { slice: 20, cup: 113, tbsp: 7 }],
    ["cream", "Cream (heavy)", "fresh cream|malai|heavy cream", 340, 2.8, 2.7, 36, 0, { tbsp: 15, cup: 238 }],
  ]),
  ...group("grain", [
    ["rice-cooked", "Rice, white (cooked)", "rice|white rice|cooked rice|chawal|boiled rice|steamed rice|basmati rice|jeera rice|plain rice", 130, 2.7, 28.2, 0.3, 0.4, { cup: 158, bowl: KATORI, serving: 150, handful: 50 }],
    ["rice-raw", "Rice, white (raw)", "raw rice|uncooked rice|dry rice|rice raw|rice uncooked", 365, 7.1, 80, 0.7, 1.3, { cup: 185 }],
    ["brown-rice-cooked", "Brown rice (cooked)", "brown rice|cooked brown rice", 123, 2.7, 25.6, 1.0, 1.6, { cup: 195, bowl: KATORI }],
    ["roti", "Chapati / roti (whole wheat)", "chapati|chapatti|roti|phulka|fulka|chappati", 264, 8.5, 48, 3.7, 6, { piece: 40 }],
    ["paratha", "Paratha (plain)", "paratha|parantha|plain paratha", 320, 7, 45, 13, 5, { piece: 80 }],
    ["naan", "Naan", "naan|nan", 310, 9, 50, 7, 2, { piece: 90 }],
    ["atta", "Whole wheat flour (atta)", "atta|wheat flour|whole wheat flour", 340, 13.2, 72, 2.5, 10.7, { cup: 120, tbsp: 8 }],
    ["maida", "All-purpose flour (maida)", "maida|all purpose flour|refined flour", 364, 10.3, 76.3, 1.0, 2.7, { cup: 125, tbsp: 8 }],
    ["bread-white", "White bread", "bread|white bread|toast|sandwich bread", 266, 7.6, 50.6, 3.3, 2.4, { slice: 25 }],
    ["bread-brown", "Whole wheat bread", "brown bread|whole wheat bread|wheat bread|multigrain bread", 252, 12.4, 42.7, 3.5, 6, { slice: 28 }],
    ["oats", "Oats, rolled (dry)", "oat|oats|rolled oats|oatmeal|quaker oats|porridge oats", 379, 13.2, 67.7, 6.5, 10.1, { cup: 81, tbsp: 5, bowl: 40, serving: 40 }],
    ["poha", "Poha, flattened rice (dry)", "poha|aval|flattened rice|chivda raw", 350, 6.6, 77, 1.2, 2, { cup: 60 }],
    ["rava", "Semolina / rava (dry)", "rava|sooji|suji|semolina", 360, 12.7, 72.8, 1.1, 3.9, { cup: 167, tbsp: 10 }],
    ["quinoa-cooked", "Quinoa (cooked)", "quinoa", 120, 4.4, 21.3, 1.9, 2.8, { cup: 185, bowl: KATORI }],
    ["pasta-cooked", "Pasta (cooked)", "pasta|spaghetti|penne|macaroni|noodles", 158, 5.8, 30.9, 0.9, 1.8, { cup: 140, bowl: 200 }],
    ["pasta-dry", "Pasta (dry)", "dry pasta|uncooked pasta|raw pasta", 371, 13, 74.7, 1.5, 3.2, { cup: 100 }],
    ["cornflakes", "Corn flakes", "cornflakes|corn flake|cereal", 357, 7.5, 84, 0.4, 3.3, { cup: 28, bowl: 30 }],
    ["idli", "Idli", "idly", 146, 4.6, 30, 0.7, 1.5, { piece: 40 }],
    ["dosa", "Dosa (plain)", "dosa|plain dosa|dosai", 168, 3.9, 29, 3.7, 1.5, { piece: 80 }],
  ]),
  ...group("pulse", [
    ["dal-cooked", "Dal, plain (cooked)", "dal|daal|dhal|cooked dal|plain dal|lentil|lentils|toor dal cooked|moong dal cooked", 116, 9.0, 20.1, 0.4, 7.9, { bowl: KATORI, cup: 198, serving: KATORI }],
    ["toor-dal", "Toor / arhar dal (raw)", "toor dal|arhar dal|tur dal|toor|arhar|pigeon pea", 343, 21.7, 62.8, 1.5, 15, { cup: 200, tbsp: 12 }],
    ["moong-dal", "Moong dal (raw)", "moong dal|mung dal|yellow moong|green moong|moong|mung bean|green gram", 347, 23.9, 62.6, 1.2, 16.3, { cup: 207, tbsp: 12 }],
    ["masoor-dal", "Masoor dal (raw)", "masoor dal|red lentil|masoor", 352, 24.6, 63.4, 1.1, 10.7, { cup: 192, tbsp: 12 }],
    ["chana-dal", "Chana dal (raw)", "chana dal|bengal gram|split chickpea", 360, 20.8, 60.7, 5.3, 17, { cup: 200, tbsp: 12 }],
    ["urad-dal", "Urad dal (raw)", "urad dal|black gram|urad", 341, 25.2, 59, 1.6, 18.3, { cup: 200, tbsp: 12 }],
    ["rajma", "Rajma / kidney beans (cooked)", "rajma|kidney bean|kidney beans|red beans", 127, 8.7, 22.8, 0.5, 6.4, { cup: 177, bowl: KATORI }],
    ["rajma-raw", "Rajma / kidney beans (dry)", "raw rajma|dry rajma|rajma dry|rajma raw|dry kidney beans", 333, 23.6, 60, 0.8, 24.9, { cup: 184 }],
    ["chickpeas", "Chickpeas / chole (cooked)", "chole|chana|kabuli chana|chickpea|garbanzo|chhole|boiled chana", 164, 8.9, 27.4, 2.6, 7.6, { cup: 164, bowl: KATORI }],
    ["chickpeas-raw", "Chickpeas (dry)", "raw chana|dry chana|kabuli chana dry|dry chickpeas|chana dry|chana raw", 378, 20.5, 63, 6, 12.2, { cup: 200 }],
    ["moong-sprouts", "Moong sprouts", "sprouts|sprouted moong|bean sprouts|mung sprouts", 30, 3.0, 5.9, 0.2, 1.8, { cup: 104, bowl: 100 }],
    ["roasted-chana", "Roasted chana", "roasted chana|bhuna chana|roasted gram", 369, 20.5, 58, 5.2, 16.8, { cup: 140, handful: 30, tbsp: 9 }],
  ]),
  ...group("vegetable", [
    ["onion", "Onion", "onion|pyaz|pyaaz|red onion", 40, 1.1, 9.3, 0.1, 1.7, { piece: 110, cup: 160, tbsp: 10 }],
    ["tomato", "Tomato", "tomato|tamatar", 18, 0.9, 3.9, 0.2, 1.2, { piece: 123, cup: 180 }],
    ["potato", "Potato (raw)", "potato|aloo|alu", 77, 2.0, 17.5, 0.1, 2.1, { piece: 173, cup: 150 }],
    ["potato-boiled", "Potato (boiled)", "boiled potato|boiled aloo|mashed potato", 87, 1.9, 20.1, 0.1, 1.8, { piece: 136, cup: 156 }],
    ["sweet-potato", "Sweet potato", "sweet potato|shakarkandi", 86, 1.6, 20.1, 0.1, 3, { piece: 130 }],
    ["spinach", "Spinach / palak", "spinach|palak", 23, 2.9, 3.6, 0.4, 2.2, { cup: 30, bowl: 100, handful: 25 }],
    ["cauliflower", "Cauliflower", "gobi|phool gobhi|cauliflower", 25, 1.9, 5.0, 0.3, 2, { cup: 107 }],
    ["cabbage", "Cabbage", "patta gobhi|cabbage", 25, 1.3, 5.8, 0.1, 2.5, { cup: 89 }],
    ["carrot", "Carrot", "gajar|carrot", 41, 0.9, 9.6, 0.2, 2.8, { piece: 61, cup: 128 }],
    ["capsicum", "Capsicum / bell pepper", "capsicum|bell pepper|shimla mirch|pepper", 20, 0.9, 4.6, 0.2, 1.7, { piece: 120, cup: 150 }],
    ["cucumber", "Cucumber", "kheera|cucumber", 15, 0.7, 3.6, 0.1, 0.5, { piece: 200, cup: 120 }],
    ["peas", "Green peas", "peas|matar|green peas", 81, 5.4, 14.5, 0.4, 5.7, { cup: 145, tbsp: 10 }],
    ["okra", "Okra / bhindi", "bhindi|okra|ladyfinger|lady finger", 33, 1.9, 7.5, 0.2, 3.2, { cup: 100, piece: 12 }],
    ["brinjal", "Brinjal / eggplant", "baingan|brinjal|eggplant|aubergine", 25, 1.0, 5.9, 0.2, 3, { piece: 250, cup: 82 }],
    ["mushroom", "Mushroom", "mushroom|button mushroom", 22, 3.1, 3.3, 0.3, 1, { cup: 70, piece: 18 }],
    ["broccoli", "Broccoli", "broccoli", 34, 2.8, 6.6, 0.4, 2.6, { cup: 91 }],
    ["green-beans", "Green beans", "french beans|green beans|beans", 31, 1.8, 7.0, 0.2, 2.7, { cup: 100 }],
    ["corn", "Sweet corn", "corn|sweet corn|bhutta|makai", 86, 3.3, 19, 1.4, 2, { cup: 145, piece: 100 }],
    ["mixed-veg", "Mixed vegetables", "mixed veg|mixed vegetable|veggies|vegetables|sabzi veg", 65, 2.6, 13, 0.3, 4, { cup: 150, bowl: KATORI }],
    ["lettuce", "Lettuce", "lettuce|salad leaves|salad greens", 15, 1.4, 2.9, 0.2, 1.3, { cup: 47, handful: 20 }],
    ["garlic", "Garlic", "garlic|lahsun|garlic clove", 149, 6.4, 33, 0.5, 2.1, { clove: 3, tsp: 3, tbsp: 9, piece: 3 }],
    ["ginger", "Ginger", "ginger|adrak", 80, 1.8, 17.8, 0.8, 2, { inch: 5, tsp: 2, tbsp: 6 }],
    ["green-chilli", "Green chilli", "green chilli|green chili|hari mirch|chilli|chili", 40, 2, 9.5, 0.2, 1.5, { piece: 5 }],
    ["lemon", "Lemon", "lemon|nimbu|lime|lemon juice", 29, 1.1, 9.3, 0.3, 2.8, { piece: 60, tsp: 5, tbsp: 15 }],
    ["coriander", "Coriander leaves", "coriander|cilantro|dhania", 23, 2.1, 3.7, 0.5, 2.8, { tbsp: 2, cup: 16, handful: 10 }],
  ]),
  ...group("fruit", [
    ["banana", "Banana", "banana|kela", 89, 1.1, 22.8, 0.3, 2.6, { piece: 118 }],
    ["apple", "Apple", "apple|seb", 52, 0.3, 13.8, 0.2, 2.4, { piece: 182 }],
    ["mango", "Mango", "mango|aam", 60, 0.8, 15, 0.4, 1.6, { piece: 200, cup: 165 }],
    ["orange", "Orange", "orange|santra", 47, 0.9, 11.8, 0.1, 2.4, { piece: 131 }],
    ["papaya", "Papaya", "papaya|papita", 43, 0.5, 10.8, 0.3, 1.7, { cup: 145, bowl: 150 }],
    ["grapes", "Grapes", "grape|grapes|angoor", 69, 0.7, 18.1, 0.2, 0.9, { cup: 151, piece: 5 }],
    ["watermelon", "Watermelon", "watermelon|tarbooz", 30, 0.6, 7.6, 0.2, 0.4, { cup: 152, slice: 286 }],
    ["pomegranate", "Pomegranate (arils)", "pomegranate|anar", 83, 1.7, 18.7, 1.2, 4, { cup: 174, piece: 174 }],
    ["guava", "Guava", "guava|amrood", 68, 2.6, 14.3, 1.0, 5.4, { piece: 55, cup: 165 }],
    ["pineapple", "Pineapple", "pineapple|ananas", 50, 0.5, 13.1, 0.1, 1.4, { cup: 165, slice: 84 }],
    ["dates", "Dates", "date|dates|khajur|medjool", 277, 1.8, 75, 0.2, 6.7, { piece: 24 }],
    ["raisins", "Raisins", "raisin|kishmish", 299, 3.1, 79, 0.5, 3.7, { tbsp: 9, handful: 30, cup: 145 }],
    ["strawberries", "Strawberries", "strawberry|strawberries", 32, 0.7, 7.7, 0.3, 2, { cup: 152, piece: 12 }],
    ["blueberries", "Blueberries", "blueberry|blueberries", 57, 0.7, 14.5, 0.3, 2.4, { cup: 148, handful: 40 }],
    ["avocado", "Avocado", "avocado|butter fruit", 160, 2.0, 8.5, 14.7, 6.7, { piece: 150 }],
  ]),
  ...group("fat", [
    ["oil", "Cooking oil", "oil|vegetable oil|sunflower oil|mustard oil|olive oil|groundnut oil|peanut oil|rice bran oil|canola oil|refined oil", 884, 0, 0, 100, 0, OIL, { density: 0.92, defaultUnit: "tsp" }],
    ["coconut-oil", "Coconut oil", "coconut oil", 892, 0, 0, 99.1, 0, OIL, { density: 0.92, defaultUnit: "tsp" }],
    ["ghee", "Ghee", "ghee|clarified butter|desi ghee", 876, 0.3, 0, 99.5, 0, { tsp: 5, tbsp: 14 }, { density: 0.91, defaultUnit: "tsp" }],
    ["butter", "Butter", "butter|makhan|amul butter", 717, 0.9, 0.1, 81.1, 0, { tsp: 5, tbsp: 14, slice: 10 }, { defaultUnit: "tsp" }],
    ["mayonnaise", "Mayonnaise", "mayo|mayonnaise", 680, 1.0, 0.6, 75, 0, { tbsp: 14, tsp: 5 }, { defaultUnit: "tbsp" }],
  ]),
  ...group("nut", [
    ["peanuts", "Peanuts", "peanut|groundnut|moongphali", 567, 25.8, 16.1, 49.2, 8.5, { handful: 30, tbsp: 9, cup: 146 }],
    ["peanut-butter", "Peanut butter", "peanut butter|pb", 588, 25, 20, 50, 6, { tbsp: 16, tsp: 5 }, { defaultUnit: "tbsp" }],
    ["almonds", "Almonds", "almond|badam", 579, 21.2, 21.6, 49.9, 12.5, { piece: 1.2, handful: 28, tbsp: 9 }],
    ["cashews", "Cashews", "cashew|kaju", 553, 18.2, 30.2, 43.9, 3.3, { piece: 1.5, handful: 28, tbsp: 9 }],
    ["walnuts", "Walnuts", "walnut|akhrot", 654, 15.2, 13.7, 65.2, 6.7, { piece: 4, handful: 28 }],
    ["chia", "Chia seeds", "chia|chia seed", 486, 16.5, 42.1, 30.7, 34.4, { tbsp: 12, tsp: 4 }, { defaultUnit: "tbsp" }],
    ["flaxseed", "Flaxseed", "flax|flaxseed|alsi|linseed", 534, 18.3, 28.9, 42.2, 27.3, { tbsp: 10, tsp: 3.5 }, { defaultUnit: "tbsp" }],
    ["coconut", "Coconut, fresh", "coconut|nariyal|grated coconut", 354, 3.3, 15.2, 33.5, 9, { cup: 80, tbsp: 5 }],
  ]),
  ...group("sweet", [
    ["sugar", "Sugar", "sugar|cheeni|chini", 387, 0, 100, 0, 0, { tsp: 4.2, tbsp: 12.5 }, { defaultUnit: "tsp" }],
    ["jaggery", "Jaggery", "jaggery|gur|gud", 383, 0.4, 98, 0.1, 0, { tsp: 5, tbsp: 15, piece: 10 }, { defaultUnit: "tsp" }],
    ["honey", "Honey", "honey|shahad", 304, 0.3, 82.4, 0, 0.2, { tsp: 7, tbsp: 21 }, { density: 1.42, defaultUnit: "tsp" }],
    ["dark-chocolate", "Dark chocolate (70-85%)", "dark chocolate|chocolate", 598, 7.8, 45.9, 42.6, 10.9, { piece: 10 }],
    ["ketchup", "Tomato ketchup", "ketchup|tomato sauce", 101, 1.0, 27.4, 0.1, 0.3, { tbsp: 17, tsp: 6 }, { defaultUnit: "tbsp" }],
  ]),
  ...group("drink", [
    ["tea-black", "Tea / coffee, black (no sugar)", "black coffee|black tea|green tea|americano|espresso|tea|coffee|chai patti", 1, 0.1, 0.2, 0, 0, { cup: 240 }, { density: 1 }],
  ]),
  ...group("seasoning", [
    ["salt", "Salt", "salt|namak|rock salt", 0, 0, 0, 0, 0, { tsp: 6, tbsp: 18 }, { defaultUnit: "tsp" }],
    ["spices", "Spices (powder)", "masala|garam masala|haldi|turmeric|chilli powder|red chilli powder|chili powder|jeera|cumin|coriander powder|spice|spices|mustard seed|rai|hing|asafoetida|pepper powder|black pepper|cumin seed|jeera powder|pav bhaji masala|chaat masala|kasuri methi", 300, 12, 50, 8, 25, { tsp: 2.5, tbsp: 7 }, { defaultUnit: "tsp" }],
    ["water", "Water", "water|pani", 0, 0, 0, 0, 0, { cup: 240 }, { density: 1 }],
  ]),
];

/** One serving of a common dish, as ingredients in grams. Matched by name, e.g. "2 rotis and dal tadka". */
export type Dish = { id: string; name: string; aliases: readonly string[]; servingName: string; ingredients: readonly (readonly [foodId: string, grams: number])[] };

const dish = (id: string, name: string, aliases: string, servingName: string, ingredients: [string, number][]): Dish => ({ id, name, aliases: aliases.split("|"), servingName, ingredients });

export const DISHES: readonly Dish[] = [
  dish("dal-tadka", "Dal tadka", "dal tadka|dal fry|tadka dal|yellow dal", "bowl", [["toor-dal", 45], ["onion", 30], ["tomato", 40], ["oil", 7], ["garlic", 5], ["spices", 2]]),
  dish("rajma-chawal", "Rajma chawal", "rajma chawal|rajma rice", "plate", [["rajma", 150], ["onion", 40], ["tomato", 60], ["oil", 7], ["rice-cooked", 200]]),
  dish("rajma-masala", "Rajma masala", "rajma masala|rajma curry", "bowl", [["rajma", 150], ["onion", 40], ["tomato", 60], ["oil", 7], ["spices", 2]]),
  dish("chole", "Chole / chana masala", "chana masala|chole masala|chole curry|chickpea curry", "bowl", [["chickpeas", 150], ["onion", 40], ["tomato", 60], ["oil", 8], ["spices", 3]]),
  dish("paneer-butter-masala", "Paneer butter masala", "paneer butter masala|paneer makhani|shahi paneer", "bowl", [["paneer", 100], ["butter", 10], ["tomato", 100], ["cream", 20], ["cashews", 10], ["onion", 30]]),
  dish("palak-paneer", "Palak paneer", "palak paneer|saag paneer", "bowl", [["spinach", 150], ["paneer", 80], ["onion", 30], ["tomato", 30], ["oil", 7]]),
  dish("paneer-bhurji", "Paneer bhurji", "paneer bhurji", "serving", [["paneer", 100], ["onion", 40], ["tomato", 40], ["oil", 5], ["spices", 2]]),
  dish("soya-bhurji", "Soya bhurji", "soya bhurji|soya keema|soy bhurji", "serving", [["soya-chunks", 50], ["onion", 60], ["tomato", 60], ["oil", 5], ["spices", 2]]),
  dish("soya-curry", "Soya chunks curry", "soya curry|soya chunk curry|soya chunks curry|meal maker curry", "bowl", [["soya-chunks", 40], ["onion", 50], ["tomato", 60], ["oil", 8], ["spices", 3]]),
  dish("egg-bhurji", "Egg bhurji", "egg bhurji|anda bhurji|scrambled egg|scrambled eggs", "serving", [["egg", 100], ["onion", 40], ["tomato", 40], ["oil", 5]]),
  dish("omelette", "Omelette (2 eggs)", "omelette|omelet|masala omelette", "piece", [["egg", 100], ["onion", 20], ["green-chilli", 5], ["oil", 5]]),
  dish("egg-curry", "Egg curry", "egg curry|anda curry", "bowl", [["egg", 100], ["onion", 50], ["tomato", 60], ["oil", 8], ["spices", 3]]),
  dish("chicken-curry", "Chicken curry", "chicken curry|chicken masala|chicken gravy", "bowl", [["chicken-thigh", 150], ["onion", 60], ["tomato", 60], ["oil", 10], ["curd", 20], ["spices", 3]]),
  dish("butter-chicken", "Butter chicken", "butter chicken|murgh makhani|chicken makhani", "bowl", [["chicken-thigh", 150], ["butter", 15], ["cream", 30], ["tomato", 100], ["cashews", 10]]),
  dish("chicken-biryani", "Chicken biryani", "chicken biryani|biryani", "plate", [["rice-raw", 75], ["chicken-thigh", 120], ["onion", 50], ["oil", 10], ["curd", 30], ["ghee", 5], ["spices", 3]]),
  dish("veg-biryani", "Veg biryani / pulao", "veg biryani|veg pulao|pulao|pulav|vegetable biryani", "plate", [["rice-raw", 75], ["peas", 30], ["carrot", 30], ["green-beans", 20], ["oil", 10], ["spices", 2]]),
  dish("khichdi", "Khichdi", "khichdi|khichri", "bowl", [["rice-raw", 40], ["moong-dal", 30], ["ghee", 5]]),
  dish("curd-rice", "Curd rice", "curd rice|dahi chawal|thayir sadam", "bowl", [["rice-cooked", 150], ["curd", 100], ["oil", 3]]),
  dish("poha-dish", "Poha", "poha|kanda poha|aloo poha|batata poha", "plate", [["poha", 60], ["onion", 40], ["potato", 30], ["peanuts", 10], ["oil", 7]]),
  dish("upma", "Upma", "upma|rava upma", "plate", [["rava", 50], ["onion", 30], ["peas", 15], ["oil", 8]]),
  dish("sambar", "Sambar", "sambar|sambhar", "bowl", [["toor-dal", 25], ["mixed-veg", 80], ["tomato", 30], ["oil", 4], ["spices", 3]]),
  dish("masala-dosa", "Masala dosa", "masala dosa", "piece", [["dosa", 90], ["potato-boiled", 100], ["onion", 30], ["oil", 7]]),
  dish("aloo-paratha", "Aloo paratha", "aloo paratha|alu paratha|potato paratha", "piece", [["atta", 50], ["potato-boiled", 70], ["ghee", 7]]),
  dish("aloo-sabzi", "Aloo sabzi", "aloo sabzi|aloo sabji|potato curry|aloo curry", "bowl", [["potato", 150], ["onion", 30], ["tomato", 40], ["oil", 7]]),
  dish("bhindi-sabzi", "Bhindi sabzi", "bhindi sabzi|bhindi fry|bhindi masala", "bowl", [["okra", 150], ["onion", 40], ["oil", 8]]),
  dish("mixed-veg-sabzi", "Mixed veg sabzi", "mixed veg sabzi|veg curry|sabzi|sabji", "bowl", [["mixed-veg", 150], ["onion", 30], ["tomato", 30], ["oil", 7]]),
  dish("sprouts-salad", "Sprouts salad", "sprouts salad|sprouts chaat|moong salad", "bowl", [["moong-sprouts", 100], ["onion", 20], ["tomato", 30], ["cucumber", 30], ["lemon", 5]]),
  dish("masala-chai", "Masala chai", "masala chai|chai|milk tea|tea with milk|kadak chai", "cup", [["milk-toned", 75], ["sugar", 6], ["water", 75]]),
  dish("milk-coffee", "Coffee with milk", "milk coffee|filter coffee|coffee with milk|latte|cappuccino", "cup", [["milk-toned", 150], ["sugar", 6]]),
  dish("protein-shake", "Protein shake (milk)", "protein shake|whey shake|shake", "serving", [["whey", 30], ["milk-toned", 250]]),
  dish("oats-porridge", "Oats with milk", "oats porridge|oats with milk|porridge|oatmeal with milk", "bowl", [["oats", 40], ["milk-toned", 200]]),
  dish("overnight-oats", "Overnight oats", "overnight oats", "jar", [["oats", 50], ["milk-toned", 150], ["greek-yogurt", 50], ["chia", 10], ["honey", 7]]),
  dish("pb-toast", "Peanut butter toast", "peanut butter toast|pb toast|peanut butter sandwich", "serving", [["bread-brown", 56], ["peanut-butter", 16]]),
  dish("chicken-salad", "Chicken salad", "chicken salad|grilled chicken salad", "bowl", [["chicken-breast-cooked", 120], ["lettuce", 50], ["tomato", 50], ["cucumber", 50], ["oil", 7]]),
  dish("chicken-rice-bowl", "Chicken rice bowl", "chicken rice|chicken and rice|chicken rice bowl", "bowl", [["chicken-breast-cooked", 150], ["rice-cooked", 200], ["mixed-veg", 80], ["oil", 5]]),
];
