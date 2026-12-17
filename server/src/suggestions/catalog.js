// Eingebauter Grundkatalog für die Autovervollständigung.
//
// Die Preis-Datenbank (prices.db) kennt nur Produkte, nach denen der Importer schon
// gesucht hat. Damit trotzdem jedes übliche Lebensmittel vorgeschlagen wird, steht hier
// eine feste Liste allgemeiner Produktnamen, sortiert in Überkategorien.
//
// Aufbau:  { name, aliases?, items: ['Name', 'Name|Suchwort|Suchwort', ...] }
// Alles hinter "|" sind zusätzliche Suchwörter (z. B. Einzahl), die nicht angezeigt werden.
// Eine Kategorie selbst ist auch ein Vorschlag: "Obst" kann direkt auf die Liste.

export const CATEGORIES = [
  {
    name: 'Obst',
    aliases: ['Früchte', 'Frisches Obst'],
    items: [
      'Äpfel|Apfel', 'Bananen|Banane', 'Birnen|Birne', 'Orangen|Orange|Apfelsinen', 'Mandarinen|Mandarine',
      'Clementinen|Clementine', 'Zitronen|Zitrone', 'Limetten|Limette', 'Grapefruit', 'Weintrauben|Trauben',
      'Erdbeeren|Erdbeere', 'Himbeeren|Himbeere', 'Heidelbeeren|Blaubeeren', 'Brombeeren', 'Johannisbeeren',
      'Kirschen|Kirsche', 'Pflaumen|Pflaume|Zwetschgen', 'Pfirsiche|Pfirsich', 'Nektarinen|Nektarine',
      'Aprikosen|Aprikose', 'Kiwis|Kiwi', 'Ananas', 'Mango', 'Papaya', 'Melone|Wassermelone', 'Honigmelone',
      'Avocado', 'Granatapfel', 'Feigen|Feige', 'Datteln|Dattel', 'Physalis', 'Maracuja', 'Rhabarber',
    ],
  },
  {
    name: 'Gemüse',
    aliases: ['Frisches Gemüse', 'Salat'],
    items: [
      'Tomaten|Tomate', 'Cherrytomaten|Kirschtomaten', 'Gurke|Salatgurke', 'Paprika', 'Karotten|Möhren|Karotte|Möhre',
      'Kartoffeln|Kartoffel', 'Süßkartoffeln|Süßkartoffel', 'Zwiebeln|Zwiebel', 'Rote Zwiebeln', 'Frühlingszwiebeln',
      'Knoblauch', 'Lauch|Porree', 'Zucchini', 'Aubergine', 'Brokkoli', 'Blumenkohl', 'Rosenkohl', 'Weißkohl',
      'Rotkohl|Blaukraut', 'Wirsing', 'Grünkohl', 'Kohlrabi', 'Spinat', 'Mangold', 'Eisbergsalat', 'Kopfsalat',
      'Feldsalat', 'Rucola', 'Romanasalat', 'Salatmix', 'Champignons|Pilze', 'Kräuterseitlinge', 'Mais',
      'Erbsen', 'Grüne Bohnen|Bohnen', 'Sellerie|Staudensellerie', 'Fenchel', 'Spargel', 'Rote Bete',
      'Radieschen', 'Rettich', 'Kürbis|Hokkaido', 'Ingwer', 'Chili|Peperoni', 'Pastinaken', 'Petersilienwurzel',
      'Petersilie', 'Schnittlauch', 'Basilikum', 'Dill', 'Koriander', 'Minze', 'Rosmarin', 'Thymian',
    ],
  },
  {
    name: 'Milch',
    aliases: ['Milchprodukte', 'Molkereiprodukte'],
    items: [
      'Vollmilch', 'Fettarme Milch', 'H-Milch|Haltbare Milch', 'Frischmilch', 'Laktosefreie Milch',
      'Buttermilch', 'Kakao|Kakaomilch', 'Hafermilch|Haferdrink', 'Sojamilch|Sojadrink', 'Mandelmilch|Mandeldrink',
      'Joghurt', 'Naturjoghurt', 'Griechischer Joghurt', 'Fruchtjoghurt', 'Skyr', 'Quark|Magerquark', 'Kefir',
      'Schmand', 'Saure Sahne', 'Crème fraîche|Creme fraiche', 'Sahne|Schlagsahne', 'Kochsahne',
      'Butter', 'Margarine', 'Pudding', 'Milchreis', 'Grießbrei',
    ],
  },
  {
    name: 'Käse',
    items: [
      'Gouda', 'Emmentaler', 'Edamer', 'Butterkäse', 'Bergkäse', 'Tilsiter', 'Mozzarella', 'Feta|Schafskäse',
      'Hirtenkäse', 'Parmesan', 'Grana Padano', 'Frischkäse', 'Hüttenkäse', 'Camembert', 'Brie', 'Halloumi',
      'Reibekäse|Geriebener Käse', 'Scheibenkäse', 'Schmelzkäse', 'Ricotta', 'Mascarpone', 'Cheddar',
    ],
  },
  {
    name: 'Eier',
    items: ['Eier|Ei', 'Freilandeier', 'Bio-Eier'],
  },
  {
    name: 'Brot & Backwaren',
    aliases: ['Brot', 'Backwaren', 'Bäcker'],
    items: [
      'Toastbrot|Toast', 'Vollkorntoast', 'Brötchen|Semmeln', 'Aufbackbrötchen', 'Vollkornbrot', 'Mischbrot',
      'Roggenbrot', 'Baguette', 'Ciabatta', 'Laugenbrezeln|Brezel|Brezeln', 'Croissants|Croissant', 'Knäckebrot',
      'Zwieback', 'Wraps|Tortillas', 'Pita|Fladenbrot', 'Burgerbrötchen', 'Hotdog-Brötchen', 'Kuchen',
    ],
  },
  {
    name: 'Fleisch',
    aliases: ['Fleisch & Wurst', 'Metzgerei'],
    items: [
      'Hackfleisch|Hack', 'Rinderhack', 'Hähnchenbrust|Hühnerbrust', 'Hähnchenschenkel', 'Ganzes Hähnchen',
      'Putenbrust', 'Putenschnitzel', 'Schweineschnitzel|Schnitzel', 'Schweinenacken', 'Schweinefilet',
      'Rindersteak|Steak', 'Rindergulasch|Gulasch', 'Rouladen', 'Bratwurst', 'Grillwürstchen', 'Hackbällchen',
      'Lammkotelett', 'Speck|Bacon', 'Schinkenwürfel|Speckwürfel',
    ],
  },
  {
    name: 'Wurst & Aufschnitt',
    aliases: ['Wurst', 'Aufschnitt'],
    items: [
      'Salami', 'Kochschinken|Schinken', 'Lachsschinken', 'Rohschinken', 'Leberwurst', 'Mortadella', 'Fleischwurst',
      'Wiener Würstchen|Würstchen', 'Frankfurter Würstchen', 'Mettwurst', 'Teewurst', 'Putenaufschnitt',
      'Geflügelwurst', 'Chorizo',
    ],
  },
  {
    name: 'Fisch',
    aliases: ['Meeresfrüchte'],
    items: [
      'Lachs|Lachsfilet', 'Räucherlachs', 'Thunfisch', 'Fischstäbchen', 'Seelachs', 'Forelle', 'Kabeljau',
      'Garnelen|Shrimps', 'Hering|Matjes', 'Sardinen', 'Makrele', 'Backfisch',
    ],
  },
  {
    name: 'Vegetarisch & Vegan',
    aliases: ['Vegan', 'Vegetarisch', 'Fleischersatz'],
    items: ['Tofu', 'Räuchertofu', 'Tempeh', 'Veggie-Burger', 'Vegane Würstchen', 'Veganes Hack', 'Seitan', 'Falafel', 'Hummus'],
  },
  {
    name: 'Nudeln, Reis & Getreide',
    aliases: ['Nudeln', 'Pasta', 'Reis', 'Getreide', 'Beilagen'],
    items: [
      'Spaghetti', 'Penne', 'Fusilli', 'Farfalle', 'Tagliatelle', 'Lasagneplatten', 'Makkaroni', 'Tortellini',
      'Gnocchi', 'Spätzle', 'Eiernudeln', 'Vollkornnudeln', 'Reis', 'Basmatireis', 'Jasminreis', 'Langkornreis',
      'Risottoreis', 'Milchreis', 'Couscous', 'Bulgur', 'Quinoa', 'Linsen', 'Kichererbsen', 'Kidneybohnen',
      'Weiße Bohnen', 'Kartoffelpüree|Püree', 'Kroketten', 'Mie-Nudeln|Mienudeln', 'Reisnudeln',
    ],
  },
  {
    name: 'Backen',
    aliases: ['Backzutaten'],
    items: [
      'Mehl|Weizenmehl', 'Dinkelmehl', 'Zucker', 'Puderzucker', 'Brauner Zucker', 'Vanillezucker', 'Backpulver',
      'Hefe|Trockenhefe', 'Speisestärke', 'Kakaopulver', 'Schokotropfen', 'Gemahlene Mandeln', 'Haselnüsse gemahlen',
      'Rosinen', 'Kokosraspel', 'Paniermehl|Semmelbrösel', 'Tortenguss', 'Gelatine',
    ],
  },
  {
    name: 'Frühstück',
    aliases: ['Aufstrich', 'Brotaufstrich'],
    items: [
      'Haferflocken', 'Müsli', 'Cornflakes', 'Knuspermüsli|Granola', 'Marmelade|Konfitüre', 'Honig', 'Nutella|Nuss-Nougat-Creme',
      'Erdnussbutter', 'Ahornsirup',
    ],
  },
  {
    name: 'Konserven & Fertiggerichte',
    aliases: ['Konserven', 'Dosen', 'Fertiggerichte'],
    items: [
      'Passierte Tomaten|Passata', 'Gehackte Tomaten|Dosentomaten', 'Tomatenmark', 'Mais aus der Dose', 'Erbsen und Möhren',
      'Sauerkraut', 'Rotkohl im Glas', 'Gewürzgurken|Essiggurken', 'Oliven', 'Kapern', 'Thunfisch in der Dose',
      'Ravioli', 'Eintopf', 'Suppe|Tütensuppe', 'Instantnudeln', 'Fertigpizza|Tiefkühlpizza', 'Pesto', 'Nudelsoße|Tomatensoße',
    ],
  },
  {
    name: 'Tiefkühl',
    aliases: ['Tiefkühlkost', 'TK'],
    items: [
      'Tiefkühlpizza|Pizza', 'Pommes|Pommes frites', 'Rahmspinat', 'TK-Gemüse|Tiefkühlgemüse', 'TK-Beeren|Tiefkühlbeeren',
      'Eis|Speiseeis', 'Fischstäbchen', 'Kroketten', 'Rösti', 'Kräuter TK', 'Blätterteig', 'Frühlingsrollen',
    ],
  },
  {
    name: 'Gewürze & Soßen',
    aliases: ['Gewürze', 'Soßen', 'Saucen', 'Würzen'],
    items: [
      'Salz', 'Pfeffer', 'Paprikapulver', 'Curry|Currypulver', 'Zimt', 'Oregano', 'Muskat', 'Kreuzkümmel',
      'Gemüsebrühe|Brühe', 'Rinderbrühe', 'Ketchup', 'Senf', 'Mayonnaise|Mayo', 'Remoulade', 'Sojasoße|Sojasauce',
      'Grillsoße|BBQ-Soße', 'Essig|Balsamico', 'Olivenöl', 'Sonnenblumenöl|Öl', 'Rapsöl', 'Salatdressing', 'Sambal Oelek',
    ],
  },
  {
    name: 'Süßes & Snacks',
    aliases: ['Süßigkeiten', 'Snacks', 'Knabberzeug', 'Naschen'],
    items: [
      'Schokolade', 'Kekse', 'Gummibärchen|Fruchtgummi', 'Chips', 'Salzstangen', 'Erdnüsse', 'Nüsse|Nussmischung',
      'Studentenfutter', 'Popcorn', 'Müsliriegel', 'Pralinen', 'Waffeln', 'Lakritz', 'Cracker', 'Reiswaffeln',
    ],
  },
  {
    name: 'Getränke',
    aliases: ['Trinken'],
    items: [
      'Mineralwasser|Wasser', 'Stilles Wasser', 'Sprudel|Sprudelwasser', 'Apfelsaft', 'Orangensaft|O-Saft', 'Multivitaminsaft',
      'Apfelschorle|Schorle', 'Cola', 'Limonade|Limo', 'Eistee', 'Energydrink', 'Sirup', 'Bier', 'Alkoholfreies Bier',
      'Radler', 'Weißwein', 'Rotwein', 'Sekt', 'Kaffee|Kaffeebohnen', 'Gemahlener Kaffee', 'Kaffeepads|Kaffeekapseln',
      'Espresso', 'Tee|Schwarzer Tee', 'Grüner Tee', 'Früchtetee', 'Kräutertee', 'Kakaopulver',
    ],
  },
  {
    name: 'Baby',
    aliases: ['Babybedarf', 'Kinder'],
    items: ['Windeln', 'Feuchttücher', 'Babybrei|Gläschen', 'Babymilch|Säuglingsnahrung', 'Quetschies'],
  },
  {
    name: 'Drogerie',
    aliases: ['Hygiene', 'Körperpflege', 'Bad'],
    items: [
      'Toilettenpapier|Klopapier', 'Küchenrolle|Küchentücher', 'Taschentücher', 'Zahnpasta', 'Zahnbürste', 'Zahnseide',
      'Duschgel', 'Shampoo', 'Spülung', 'Seife|Flüssigseife', 'Deo|Deodorant', 'Rasierer', 'Rasierschaum',
      'Bodylotion', 'Handcreme', 'Sonnencreme', 'Wattepads', 'Wattestäbchen', 'Binden', 'Tampons', 'Pflaster',
    ],
  },
  {
    name: 'Haushalt',
    aliases: ['Putzmittel', 'Reinigung', 'Haushaltswaren'],
    items: [
      'Spülmittel', 'Spülmaschinentabs|Tabs', 'Waschmittel', 'Weichspüler', 'Allzweckreiniger', 'Badreiniger',
      'WC-Reiniger', 'Glasreiniger', 'Schwämme|Spülschwamm', 'Müllbeutel|Mülltüten', 'Alufolie', 'Frischhaltefolie',
      'Backpapier', 'Gefrierbeutel', 'Batterien', 'Kerzen', 'Streichhölzer', 'Teelichter',
    ],
  },
  {
    name: 'Tierbedarf',
    aliases: ['Tierfutter', 'Haustier'],
    items: ['Katzenfutter', 'Hundefutter', 'Katzenstreu', 'Hundeleckerli'],
  },
];

const UMLAUTS = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };

// Gleiche Normalisierung wie in suggestions/index.js (dort exportiert); hier dupliziert,
// damit es keinen Import-Kreis gibt.
function norm(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/[äöüß]/g, (c) => UMLAUTS[c])
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Flache, durchsuchbare Fassung des Katalogs.
 * Jeder Eintrag: { name, norm, keys: [norm...], kind: 'category' | 'generic', category, members? }
 * Ein Produkt, das in mehreren Kategorien steht, erscheint einmal (erste Kategorie gewinnt).
 */
export function buildCatalogIndex(categories = CATEGORIES) {
  const entries = [];
  const seen = new Set();
  for (const cat of categories) {
    const members = cat.items.map((raw) => raw.split('|')[0].trim());
    const catNorm = norm(cat.name);
    entries.push({
      name: cat.name,
      norm: catNorm,
      keys: [catNorm, ...(cat.aliases ?? []).map(norm)],
      kind: 'category',
      category: null,
      members,
    });
    seen.add(catNorm); // ein gleichnamiges Produkt (z. B. "Eier") nicht doppelt zeigen
  }
  for (const cat of categories) {
    for (const raw of cat.items) {
      const [name, ...aliases] = raw.split('|').map((s) => s.trim());
      const n = norm(name);
      if (seen.has(n)) continue;
      seen.add(n);
      entries.push({ name, norm: n, keys: [n, ...aliases.map(norm)], kind: 'generic', category: cat.name });
    }
  }
  return entries;
}
