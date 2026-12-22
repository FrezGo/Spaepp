// Grundsortiment: Suchbegriffe, die der Importer zusätzlich zu den Listen-Artikeln absucht.
//
// Ohne das kennt prices.db nur Produkte, die schon einmal auf einer Liste standen. Dann fehlen
// in der Autovervollständigung, beim Barcode-Scan und im Preisvergleich viele echte Produkte.
// Pro Lauf wird ein Ausschnitt gesucht (ASSORTMENT_PER_RUN), jeden Tag der nächste. So ist das
// ganze Sortiment nach wenigen Tagen einmal durch, ohne die Händler mit Anfragen zu fluten.
export const ASSORTMENT = [
  // Obst & Gemüse
  'Äpfel', 'Bananen', 'Birnen', 'Orangen', 'Mandarinen', 'Zitronen', 'Weintrauben', 'Erdbeeren', 'Heidelbeeren',
  'Himbeeren', 'Kiwi', 'Ananas', 'Mango', 'Melone', 'Avocado', 'Tomaten', 'Gurke', 'Paprika', 'Karotten',
  'Kartoffeln', 'Süßkartoffeln', 'Zwiebeln', 'Knoblauch', 'Zucchini', 'Brokkoli', 'Blumenkohl', 'Salat',
  'Spinat', 'Champignons', 'Lauch', 'Kohlrabi', 'Radieschen', 'Ingwer', 'Kräuter', 'Trockenobst',
  // Milch, Käse, Eier
  'Milch', 'H-Milch', 'Haferdrink', 'Sojadrink', 'Joghurt', 'Skyr', 'Quark', 'Kefir', 'Buttermilch', 'Sahne',
  'Schmand', 'Crème fraîche', 'Butter', 'Margarine', 'Pudding', 'Milchreis', 'Eier', 'Gouda', 'Emmentaler',
  'Mozzarella', 'Feta', 'Parmesan', 'Frischkäse', 'Hüttenkäse', 'Camembert', 'Reibekäse', 'Scheibenkäse',
  'Halloumi', 'Grillkäse',
  // Brot & Backwaren
  'Toastbrot', 'Brot', 'Brötchen', 'Aufbackbrötchen', 'Baguette', 'Brezel', 'Croissant', 'Knäckebrot', 'Wraps',
  'Kuchen', 'Muffins', 'Pizzateig', 'Blätterteig',
  // Fleisch, Wurst, Fisch, vegetarisch
  'Hackfleisch', 'Hähnchen', 'Hähnchenbrust', 'Pute', 'Schnitzel', 'Steak', 'Gulasch', 'Bratwurst', 'Würstchen',
  'Speck', 'Salami', 'Schinken', 'Aufschnitt', 'Leberwurst', 'Lachs', 'Thunfisch', 'Fischstäbchen', 'Garnelen',
  'Hering', 'Tofu', 'Veggie', 'Vegan', 'Falafel', 'Hummus',
  // Vorrat
  'Nudeln', 'Spaghetti', 'Penne', 'Tortellini', 'Gnocchi', 'Spätzle', 'Reis', 'Basmatireis', 'Couscous',
  'Linsen', 'Kichererbsen', 'Bohnen', 'Mehl', 'Zucker', 'Backpulver', 'Hefe', 'Haferflocken', 'Müsli',
  'Cornflakes', 'Marmelade', 'Honig', 'Nuss-Nougat-Creme', 'Erdnussbutter', 'Passierte Tomaten',
  'Tomatenmark', 'Mais', 'Sauerkraut', 'Gewürzgurken', 'Oliven', 'Suppe', 'Ravioli', 'Fertiggericht', 'Pesto',
  'Tomatensoße', 'Ketchup', 'Senf', 'Mayonnaise', 'Salatdressing', 'Essig', 'Olivenöl', 'Sonnenblumenöl',
  'Salz', 'Pfeffer', 'Gewürz', 'Brühe', 'Sojasoße', 'Kokosmilch',
  // Tiefkühl
  'Pizza', 'Pommes', 'Tiefkühlgemüse', 'Rahmspinat', 'Eis', 'Kroketten', 'Beeren TK',
  // Süßes & Snacks
  'Schokolade', 'Kekse', 'Gummibärchen', 'Chips', 'Salzstangen', 'Nüsse', 'Erdnüsse', 'Popcorn',
  'Müsliriegel', 'Pralinen', 'Waffeln', 'Cracker', 'Milka', 'Ritter Sport', 'Haribo', 'Kinder', 'Lindt',
  'Pringles', 'Leibniz',
  // Getränke
  'Mineralwasser', 'Wasser', 'Apfelsaft', 'Orangensaft', 'Saft', 'Schorle', 'Cola', 'Coca-Cola', 'Fanta',
  'Sprite', 'Spezi', 'Mezzo Mix', 'Limonade', 'Eistee', 'Energy', 'Red Bull', 'Bier', 'Pils', 'Weizen',
  'Radler', 'Alkoholfrei', 'Wein', 'Sekt', 'Prosecco', 'Kaffee', 'Kaffeebohnen', 'Kaffeekapseln', 'Espresso',
  'Tee', 'Kakao',
  // Drogerie & Haushalt
  'Toilettenpapier', 'Küchenrolle', 'Taschentücher', 'Zahnpasta', 'Zahnbürste', 'Duschgel', 'Shampoo',
  'Spülung', 'Seife', 'Deo', 'Rasierer', 'Creme', 'Sonnencreme', 'Windeln', 'Feuchttücher', 'Binden',
  'Tampons', 'Spülmittel', 'Spülmaschinentabs', 'Waschmittel', 'Weichspüler', 'Reiniger', 'WC-Reiniger',
  'Müllbeutel', 'Alufolie', 'Frischhaltefolie', 'Backpapier', 'Gefrierbeutel', 'Batterien', 'Kerzen',
  'Grillkohle',
  // Tiere
  'Katzenfutter', 'Hundefutter', 'Katzenstreu',
];

// Der Ausschnitt für diesen Lauf. `day` zählt die Tage seit 1970, damit jeder Tag weiterrückt.
export function assortmentSlice(size, day = Math.floor(Date.now() / 86400_000), list = ASSORTMENT) {
  if (!(size > 0) || !list.length) return [];
  if (size >= list.length) return [...list];
  const start = (day * size) % list.length;
  return Array.from({ length: size }, (_, i) => list[(start + i) % list.length]);
}
