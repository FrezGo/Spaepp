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
      'Blutorangen', 'Kaki|Sharon', 'Litschi|Lychee', 'Drachenfrucht', 'Kokosnuss', 'Stachelbeeren', 'Cranberries',
      'Quitten|Quitte', 'Pomelo', 'Babybananen', 'Obstsalat', 'Trockenobst', 'Getrocknete Aprikosen',
      'Getrocknete Mangos', 'Apfelmus', 'Pfirsiche in der Dose|Dosenpfirsiche', 'Ananas in der Dose',
      'Mandarinen in der Dose',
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
      'Rispentomaten', 'Strauchtomaten', 'Snackpaprika|Mini-Paprika', 'Spitzpaprika', 'Snackgurken|Minigurken',
      'Speisekartoffeln', 'Festkochende Kartoffeln', 'Mehligkochende Kartoffeln', 'Drillinge', 'Schalotten',
      'Gemüsezwiebeln', 'Chinakohl', 'Spitzkohl', 'Pak Choi', 'Babyspinat', 'Endivie', 'Radicchio', 'Chicorée',
      'Lollo Rosso', 'Kresse', 'Sprossen', 'Braune Champignons', 'Pfifferlinge', 'Austernpilze', 'Shiitake',
      'Maiskolben', 'Zuckerschoten', 'Edamame', 'Okra', 'Artischocken', 'Topinambur', 'Butternut-Kürbis|Butternut',
      'Meerrettich', 'Suppengrün', 'Salatherzen', 'Ofengemüse', 'Gemüsemix', 'Salbei', 'Estragon', 'Zitronengras',
      'Kräutermix',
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
      'Weidemilch', 'Bio-Milch|Biomilch', 'Milch 1,5%', 'Milch 3,5%', 'Haferdrink Barista|Barista',
      'Reisdrink|Reismilch', 'Kokosdrink|Kokosmilch Drink', 'Eiskaffee', 'Milchshake', 'Trinkjoghurt', 'Joghurtdrink',
      'Ayran', 'Proteinjoghurt|High Protein Joghurt', 'Proteinpudding', 'Sojajoghurt',
      'Veganer Joghurt|Hafer-Joghurt', 'Joghurt 3,5%', 'Joghurt 1,5%', 'Schokopudding', 'Vanillepudding',
      'Desserts|Dessert', 'Grießpudding', 'Milchschnitte', 'Kräuterquark', 'Speisequark', 'Schlagsahne 30%',
      'Sprühsahne', 'Pflanzliche Sahne|Hafersahne', 'Kondensmilch|Dosenmilch', 'Kaffeesahne', 'Süßrahmbutter',
      'Sauerrahmbutter', 'Streichzart|Streichfähige Butter', 'Kräuterbutter', 'Butterschmalz', 'Ghee',
      'Vegane Butter',
    ],
  },
  {
    name: 'Käse',
    items: [
      'Gouda', 'Emmentaler', 'Edamer', 'Butterkäse', 'Bergkäse', 'Tilsiter', 'Mozzarella', 'Feta|Schafskäse',
      'Hirtenkäse', 'Parmesan', 'Grana Padano', 'Frischkäse', 'Hüttenkäse', 'Camembert', 'Brie', 'Halloumi',
      'Reibekäse|Geriebener Käse', 'Scheibenkäse', 'Schmelzkäse', 'Ricotta', 'Mascarpone', 'Cheddar',
      'Gouda jung', 'Gouda mittelalt', 'Alter Gouda', 'Maasdamer', 'Leerdammer', 'Appenzeller', 'Gruyère',
      'Raclettekäse|Raclette', 'Fondue', 'Pizzakäse', 'Mozzarella gerieben', 'Büffelmozzarella', 'Burrata',
      'Mini-Mozzarella|Mozzarella Kugeln', 'Ziegenkäse', 'Gorgonzola', 'Blauschimmelkäse', 'Roquefort',
      'Harzer|Harzer Käse', 'Obazda', 'Grillkäse', 'Pecorino', 'Manchego', 'Käseaufschnitt', 'Kräuterfrischkäse',
      'Körniger Frischkäse', 'Philadelphia', 'Babybel', 'Käsesticks', 'Veganer Käse',
    ],
  },
  {
    name: 'Eier',
    items: [
      'Eier|Ei', 'Freilandeier', 'Bio-Eier',
      'Eier Größe M', 'Eier Größe L', 'Bodenhaltung Eier', 'Gekochte Eier|Gefärbte Eier|Ostereier', 'Flüssigei',
    ],
  },
  {
    name: 'Brot & Backwaren',
    aliases: ['Brot', 'Backwaren', 'Bäcker'],
    items: [
      'Toastbrot|Toast', 'Vollkorntoast', 'Brötchen|Semmeln', 'Aufbackbrötchen', 'Vollkornbrot', 'Mischbrot',
      'Roggenbrot', 'Baguette', 'Ciabatta', 'Laugenbrezeln|Brezel|Brezeln', 'Croissants|Croissant', 'Knäckebrot',
      'Zwieback', 'Wraps|Tortillas', 'Pita|Fladenbrot', 'Burgerbrötchen', 'Hotdog-Brötchen', 'Kuchen',
      'Sandwichtoast', 'Buttertoast', 'Dinkelbrot', 'Sauerteigbrot', 'Bauernbrot', 'Weißbrot', 'Kastenbrot',
      'Körnerbrot', 'Pumpernickel', 'Eiweißbrot|Low Carb Brot', 'Glutenfreies Brot', 'Laugenstangen',
      'Laugenbrötchen', 'Körnerbrötchen', 'Dinkelbrötchen', 'Ciabattabrötchen', 'Toastbrötchen', 'Rosinenbrötchen',
      'Milchbrötchen', 'Hefezopf', 'Brioche', 'Bagels|Bagel', 'Pinsa', 'Pizzateig', 'Flammkuchenteig', 'Quiche',
      'Tortenboden', 'Muffins|Muffin', 'Donuts|Donut', 'Berliner|Krapfen', 'Plunder', 'Apfeltasche',
      'Streuselkuchen', 'Käsekuchen', 'Marmorkuchen', 'Stollen|Christstollen', 'Lebkuchen', 'Spekulatius',
      'Dominosteine', 'Zimtsterne', 'Panettone', 'Toast Vollkorn',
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
      'Gemischtes Hackfleisch|Gemischtes Hack', 'Schweinehack', 'Putenhack', 'Hähnchenbrustfilet',
      'Hähnchenkeulen|Hähnchenunterschenkel', 'Hähnchenflügel|Chicken Wings', 'Hähnchengeschnetzeltes',
      'Hähnchen-Nuggets|Chicken Nuggets', 'Cordon bleu', 'Putengeschnetzeltes', 'Putenkeule',
      'Schweinebauch|Bauchfleisch', 'Schweinekotelett|Kotelett', 'Schweinebraten', 'Schweinerücken|Lachsbraten',
      'Spareribs|Rippchen', 'Kasseler', 'Schweinemedaillons', 'Leberkäse', 'Weißwurst|Weißwürste',
      'Nürnberger Rostbratwürstchen|Nürnberger', 'Thüringer Rostbratwurst|Thüringer', 'Currywurst', 'Krakauer',
      'Cevapcici', 'Burger Patties|Hamburger', 'Rinderfilet', 'Rumpsteak', 'Entrecôte|Entrecote', 'Rinderbraten',
      'Suppenfleisch|Beinscheibe', 'Tafelspitz', 'Lammfleisch|Lamm', 'Lammkeule', 'Ente|Entenbrust',
      'Gans|Gänsekeule', 'Kaninchen', 'Wild|Rehrücken', 'Mett|Hackepeter', 'Döner Fleisch|Gyros',
      'Grillfleisch|Marinierte Steaks', 'Fleischspieße|Schaschlik', 'Frikadellen|Buletten',
    ],
  },
  {
    name: 'Wurst & Aufschnitt',
    aliases: ['Wurst', 'Aufschnitt'],
    items: [
      'Salami', 'Kochschinken|Schinken', 'Lachsschinken', 'Rohschinken', 'Leberwurst', 'Mortadella', 'Fleischwurst',
      'Wiener Würstchen|Würstchen', 'Frankfurter Würstchen', 'Mettwurst', 'Teewurst', 'Putenaufschnitt',
      'Geflügelwurst', 'Chorizo',
      'Pfeffersalami', 'Salami Sticks|Minisalami', 'Bierschinken', 'Jagdwurst', 'Lyoner', 'Bierwurst', 'Blutwurst',
      'Leberkäse Aufschnitt', 'Schwarzwälder Schinken', 'Serrano Schinken', 'Parmaschinken', 'Prosciutto',
      'Hähnchenbrust Aufschnitt', 'Putenbrust Aufschnitt', 'Bacon Scheiben|Frühstücksspeck', 'Pastrami', 'Roastbeef',
      'Corned Beef', 'Landjäger', 'Cabanossi', 'Gelbwurst', 'Streichwurst', 'Pastete|Leberpastete', 'Fleischsalat',
      'Wurstsalat', 'Vegane Wurst|Veganer Aufschnitt',
    ],
  },
  {
    name: 'Fisch',
    aliases: ['Meeresfrüchte'],
    items: [
      'Lachs|Lachsfilet', 'Räucherlachs', 'Thunfisch', 'Fischstäbchen', 'Seelachs', 'Forelle', 'Kabeljau',
      'Garnelen|Shrimps', 'Hering|Matjes', 'Sardinen', 'Makrele', 'Backfisch',
      'Lachsfilet TK', 'Graved Lachs', 'Thunfischsteak', 'Pangasius', 'Alaska-Seelachs', 'Rotbarsch', 'Dorade',
      'Wolfsbarsch|Loup de Mer', 'Zander', 'Scholle', 'Tilapia', 'Räucherforelle', 'Bismarckhering', 'Rollmops',
      'Heringsfilets in Tomatensoße|Hering in Tomatensoße', 'Bratheringe', 'Krabben|Nordseekrabben',
      'Muscheln|Miesmuscheln', 'Tintenfischringe|Calamari', 'Surimi|Krebsfleisch', 'Fischfrikadellen',
      'Schlemmerfilet', 'Lachs in der Dose', 'Kaviar|Forellenkaviar', 'Sushi', 'Heringssalat',
    ],
  },
  {
    name: 'Vegetarisch & Vegan',
    aliases: ['Vegan', 'Vegetarisch', 'Fleischersatz'],
    items: [
      'Tofu', 'Räuchertofu', 'Tempeh', 'Veggie-Burger', 'Vegane Würstchen', 'Veganes Hack', 'Seitan', 'Falafel', 'Hummus',
      'Seidentofu', 'Tofu natur', 'Vegane Nuggets', 'Vegane Schnitzel', 'Veggie-Frikadellen', 'Vegane Bratwurst',
      'Sojaschnetzel', 'Grünkernbratlinge|Bratlinge', 'Gemüsebratlinge', 'Vegane Aufstriche|Brotaufstrich vegan',
      'Beyond Meat', 'Rügenwalder Veggie|Rügenwalder', 'Like Chicken', 'Jackfruit', 'Linsenaufstrich', 'Vegane Mayo',
    ],
  },
  {
    name: 'Nudeln, Reis & Getreide',
    aliases: ['Nudeln', 'Pasta', 'Reis', 'Getreide', 'Beilagen'],
    items: [
      'Spaghetti', 'Penne', 'Fusilli', 'Farfalle', 'Tagliatelle', 'Lasagneplatten', 'Makkaroni', 'Tortellini',
      'Gnocchi', 'Spätzle', 'Eiernudeln', 'Vollkornnudeln', 'Reis', 'Basmatireis', 'Jasminreis', 'Langkornreis',
      'Risottoreis', 'Milchreis', 'Couscous', 'Bulgur', 'Quinoa', 'Linsen', 'Kichererbsen', 'Kidneybohnen',
      'Weiße Bohnen', 'Kartoffelpüree|Püree', 'Kroketten', 'Mie-Nudeln|Mienudeln', 'Reisnudeln',
      'Rigatoni', 'Linguine', 'Bandnudeln', 'Spiralnudeln', 'Hörnchennudeln', 'Muschelnudeln|Conchiglie',
      'Orecchiette', 'Cannelloni', 'Ravioli frisch', 'Frische Pasta|Frische Nudeln', 'Glutenfreie Nudeln',
      'Linsennudeln', 'Suppennudeln', 'Buchstabennudeln', 'Schupfnudeln', 'Kartoffelknödel|Knödel|Klöße',
      'Semmelknödel', 'Reibekuchen|Kartoffelpuffer', 'Wildreis', 'Naturreis|Vollkornreis', 'Parboiled Reis',
      'Kochbeutelreis|Reis im Kochbeutel', 'Sushireis', 'Milchreis Pudding', 'Hirse', 'Polenta|Maisgrieß',
      'Grieß|Hartweizengrieß', 'Graupen', 'Amaranth', 'Buchweizen', 'Rote Linsen', 'Berglinsen', 'Schwarze Bohnen',
      'Dicke Bohnen', 'Baked Beans|Gebackene Bohnen', 'Kartoffelsalat', 'Nudelsalat', 'Fertigreis|Express Reis',
    ],
  },
  {
    name: 'Backen',
    aliases: ['Backzutaten'],
    items: [
      'Mehl|Weizenmehl', 'Dinkelmehl', 'Zucker', 'Puderzucker', 'Brauner Zucker', 'Vanillezucker', 'Backpulver',
      'Hefe|Trockenhefe', 'Speisestärke', 'Kakaopulver', 'Schokotropfen', 'Gemahlene Mandeln', 'Haselnüsse gemahlen',
      'Rosinen', 'Kokosraspel', 'Paniermehl|Semmelbrösel', 'Tortenguss', 'Gelatine',
      'Weizenmehl Type 405', 'Weizenmehl Type 550', 'Roggenmehl', 'Vollkornmehl', 'Glutenfreies Mehl', 'Mandelmehl',
      'Kokosmehl', 'Hartweizengrieß', 'Rohrzucker', 'Gelierzucker', 'Hagelzucker', 'Xylit|Birkenzucker', 'Erythrit',
      'Süßstoff', 'Stevia', 'Frischhefe|Würfelhefe', 'Natron', 'Backaroma|Rum-Aroma|Bittermandel-Aroma',
      'Vanilleschote', 'Bourbon-Vanille', 'Zitronenschale|Zitronenabrieb', 'Kuvertüre', 'Zartbitterschokolade',
      'Backkakao', 'Mandelblättchen|Gehobelte Mandeln', 'Mandelstifte', 'Walnusskerne|Walnüsse', 'Haselnusskerne',
      'Pistazien', 'Pinienkerne', 'Sonnenblumenkerne', 'Kürbiskerne', 'Leinsamen', 'Chiasamen', 'Sesam',
      'Marzipan|Marzipanrohmasse', 'Fondant', 'Zuckerstreusel|Streusel', 'Lebensmittelfarbe', 'Backmischung',
      'Kuchenmischung', 'Puddingpulver', 'Sahnesteif', 'Agar-Agar', 'Pektin', 'Muffinförmchen', 'Pfannkuchenmix',
    ],
  },
  {
    name: 'Frühstück',
    aliases: ['Aufstrich', 'Brotaufstrich'],
    items: [
      'Haferflocken', 'Müsli', 'Cornflakes', 'Knuspermüsli|Granola', 'Marmelade|Konfitüre', 'Honig', 'Nutella|Nuss-Nougat-Creme',
      'Erdnussbutter', 'Ahornsirup',
      'Zarte Haferflocken', 'Kernige Haferflocken', 'Porridge|Haferbrei', 'Schokomüsli', 'Früchtemüsli',
      'Bircher Müsli', 'Crunchy|Schoko Crunchy', 'Smacks|Honey Pops', 'Choco Krispies|Schokoflakes',
      'Frühstücksflocken|Cerealien', 'Erdbeermarmelade', 'Kirschmarmelade', 'Aprikosenmarmelade', 'Orangenmarmelade',
      'Gelee', 'Pflaumenmus', 'Blütenhonig', 'Waldhonig', 'Akazienhonig', 'Agavendicksaft',
      'Rübenkraut|Zuckerrübensirup', 'Schokoaufstrich', 'Mandelmus', 'Cashewmus', 'Tahini|Sesammus', 'Streichkäse',
      'Pancakes', 'Aufbacktoast',
    ],
  },
  {
    name: 'Konserven & Fertiggerichte',
    aliases: ['Konserven', 'Dosen', 'Fertiggerichte'],
    items: [
      'Passierte Tomaten|Passata', 'Gehackte Tomaten|Dosentomaten', 'Tomatenmark', 'Mais aus der Dose', 'Erbsen und Möhren',
      'Sauerkraut', 'Rotkohl im Glas', 'Gewürzgurken|Essiggurken', 'Oliven', 'Kapern', 'Thunfisch in der Dose',
      'Ravioli', 'Eintopf', 'Suppe|Tütensuppe', 'Instantnudeln', 'Fertigpizza|Tiefkühlpizza', 'Pesto', 'Nudelsoße|Tomatensoße',
      'Pizzatomaten', 'Geschälte Tomaten|Tomaten in der Dose', 'Getrocknete Tomaten', 'Kidneybohnen Dose',
      'Kichererbsen Dose', 'Champignons Dose|Pilze aus der Dose', 'Rote Bete im Glas', 'Silberzwiebeln',
      'Mixed Pickles', 'Peperoni im Glas', 'Jalapeños|Jalapenos', 'Artischockenherzen', 'Kokosmilch', 'Linseneintopf',
      'Erbseneintopf', 'Gulaschsuppe', 'Hühnersuppe|Hühnerbrühe', 'Tomatensuppe', 'Kartoffelsuppe',
      'Asia-Nudeln|Yum Yum', 'Cup Noodles|Becher Nudeln', 'Fix-Produkte|Maggi Fix|Knorr Fix',
      'Fertigsoße|Soßenbinder', 'Bratensoße', 'Hollandaise|Sauce Hollandaise', 'Bechamelsoße', 'Currysoße',
      'Pesto Rosso', 'Pesto Genovese', 'Bolognese', 'Chili con Carne', 'Maultaschen', 'Fertiglasagne|Lasagne',
      'Mikrowellengericht|Fertiggericht', 'Wiener Würstchen im Glas', 'Hering in der Dose|Fischkonserve',
      'Sardinen in Öl', 'Apfelrotkohl', 'Sauerkraut Dose', 'Kartoffelpüree Pulver', 'Knödel Pulver|Kloßteig',
      'Instant Kartoffelbrei', 'Wraps Fertig|Burrito', 'Taco Shells|Tacos', 'Nachos', 'Salsa|Salsa Dip', 'Guacamole',
      'Tzatziki', 'Kräuterquark Dip|Dips', 'Antipasti', 'Gefüllte Weinblätter',
    ],
  },
  {
    name: 'Tiefkühl',
    aliases: ['Tiefkühlkost', 'TK'],
    items: [
      'Tiefkühlpizza|Pizza', 'Pommes|Pommes frites', 'Rahmspinat', 'TK-Gemüse|Tiefkühlgemüse', 'TK-Beeren|Tiefkühlbeeren',
      'Eis|Speiseeis', 'Fischstäbchen', 'Kroketten', 'Rösti', 'Kräuter TK', 'Blätterteig', 'Frühlingsrollen',
      'Pizza Margherita', 'Pizza Salami', 'Flammkuchen', 'Baguettes TK|Baguette Pizza', 'Ofenkartoffeln',
      'Kartoffelecken|Wedges', 'Kroketten TK', 'Bratkartoffeln', 'Gemüsepfanne', 'Asia-Pfanne', 'Brokkoli TK',
      'Erbsen TK', 'Spinat TK|Blattspinat', 'Buttergemüse', 'Suppengemüse TK', 'Kaisergemüse', 'Mango TK',
      'Himbeeren TK', 'Smoothie-Mix TK', 'Chicken Nuggets TK', 'Fischfilet TK', 'Garnelen TK', 'Lachs TK',
      'Burger TK', 'Lasagne TK', 'Gyros TK', 'Dampfnudeln', 'Germknödel', 'Kaiserschmarrn', 'Apfelstrudel',
      'Torte TK|Tiefkühltorte', 'Croissants TK', 'Brötchen TK', 'Eis am Stiel', 'Magnum', 'Eiscreme|Eis Packung',
      'Vanilleeis', 'Schokoladeneis', 'Sorbet', 'Eiswürfel', 'Frozen Joghurt', 'Pfannengericht|Iglo',
    ],
  },
  {
    name: 'Gewürze & Soßen',
    aliases: ['Gewürze', 'Soßen', 'Saucen', 'Würzen'],
    items: [
      'Salz', 'Pfeffer', 'Paprikapulver', 'Curry|Currypulver', 'Zimt', 'Oregano', 'Muskat', 'Kreuzkümmel',
      'Gemüsebrühe|Brühe', 'Rinderbrühe', 'Ketchup', 'Senf', 'Mayonnaise|Mayo', 'Remoulade', 'Sojasoße|Sojasauce',
      'Grillsoße|BBQ-Soße', 'Essig|Balsamico', 'Olivenöl', 'Sonnenblumenöl|Öl', 'Rapsöl', 'Salatdressing', 'Sambal Oelek',
      'Meersalz', 'Jodsalz', 'Kräutersalz', 'Pfeffer schwarz', 'Pfefferkörner', 'Paprika edelsüß',
      'Paprika rosenscharf', 'Geräuchertes Paprikapulver', 'Chiliflocken|Chilipulver', 'Cayennepfeffer', 'Kurkuma',
      'Ingwerpulver', 'Knoblauchpulver|Knoblauchgranulat', 'Zwiebelpulver', 'Basilikum getrocknet',
      'Petersilie getrocknet', 'Thymian getrocknet', 'Italienische Kräuter', 'Kräuter der Provence', 'Majoran',
      'Lorbeerblätter', 'Kümmel', 'Nelken', 'Sternanis', 'Kardamom', 'Garam Masala', 'Gyros Gewürz', 'Hähnchengewürz',
      'Steakpfeffer', 'Grillgewürz', 'Pizzagewürz', 'Lebkuchengewürz', 'Vanillepulver', 'Hühnerbrühe Pulver',
      'Fond|Kalbsfond', 'Maggi|Würze', 'Worcestersauce|Worcestershire', 'Tabasco|Chilisoße', 'Sriracha',
      'Sweet Chili Soße', 'Teriyaki', 'Austernsoße', 'Fischsoße', 'Hoisin', 'Currypaste', 'Harissa',
      'Curry-Ketchup|Curryketchup', 'Mittelscharfer Senf', 'Süßer Senf', 'Dijon Senf', 'Körniger Senf', 'Aioli',
      'Knoblauchsoße', 'Cocktailsoße', 'Burgersoße', 'Hamburger Soße', 'Joghurtdressing', 'Balsamico Creme',
      'Apfelessig', 'Weißweinessig', 'Kräuteressig', 'Natives Olivenöl|Olivenöl extra vergine', 'Sesamöl', 'Kokosöl',
      'Leinöl', 'Walnussöl', 'Bratöl', 'Frittierfett|Frittieröl', 'Kochspray|Sprühöl', 'Tomatenketchup',
    ],
  },
  {
    name: 'Süßes & Snacks',
    aliases: ['Süßigkeiten', 'Snacks', 'Knabberzeug', 'Naschen'],
    items: [
      'Schokolade', 'Kekse', 'Gummibärchen|Fruchtgummi', 'Chips', 'Salzstangen', 'Erdnüsse', 'Nüsse|Nussmischung',
      'Studentenfutter', 'Popcorn', 'Müsliriegel', 'Pralinen', 'Waffeln', 'Lakritz', 'Cracker', 'Reiswaffeln',
      'Vollmilchschokolade', 'Zartbitter', 'Weiße Schokolade', 'Nussschokolade', 'Schokoriegel',
      'Kinderschokolade|Kinder Schokolade', 'Kinder Riegel', 'Kinder Bueno', 'Überraschungsei|Kinder Überraschung',
      'Milka', 'Ritter Sport', 'Lindt', 'Toblerone', 'Merci', 'Raffaello', 'Ferrero Rocher', 'Duplo', 'Hanuta',
      'Snickers', 'Mars', 'Twix', 'Bounty', 'KitKat', 'M&Ms|M&M', 'Smarties', 'Haribo|Goldbären', 'Katjes', 'Trolli',
      'Maoam', 'Mentos', 'Tic Tac', 'Kaugummi', 'Bonbons', 'Lutscher', 'Mini-Schokolade|Schokoladentäfelchen',
      'Schokokekse', 'Butterkekse', 'Leibniz', 'Prinzenrolle', 'Oreo', 'Doppelkekse', 'Löffelbiskuits',
      'Spritzgebäck', 'Kokosmakronen', 'Biscotti', 'Schokobons', 'Pringles', 'Paprikachips', 'Gesalzene Chips',
      'Tortilla Chips', 'Kartoffelchips', 'Erdnussflips|Flips', 'Brezeln Snack|Laugenbrezeln Snack',
      'Cashews|Cashewkerne', 'Mandeln', 'Macadamia', 'Gesalzene Erdnüsse', 'Trockenfrüchte|Trockenobst Mix',
      'Bananenchips', 'Proteinriegel', 'Energiekugeln', 'Fruchtschnitten', 'Schaumküsse|Schokoküsse', 'Marshmallows',
      'Zuckerwatte', 'Lebkuchenherzen', 'Schokoweihnachtsmann|Weihnachtsmann', 'Adventskalender',
      'Schokohasen|Osterhase', 'Nougat', 'Krokant',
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
      'Mineralwasser Medium|Medium', 'Mineralwasser Classic|Classic', 'Wasser 1,5 l', 'Wasser Kasten|Wasserkasten',
      'Aromawasser|Wasser mit Geschmack', 'Tafelwasser', 'Heilwasser', 'Coca-Cola|Coke', 'Coca-Cola Zero|Cola Zero',
      'Pepsi', 'Fanta', 'Sprite', 'Mezzo Mix', 'Spezi|Paulaner Spezi|Cola-Mix', 'Fritz-Kola|Fritz Kola',
      'Club Mate|Mate', 'Bionade', 'Ginger Ale', 'Tonic Water', 'Bitter Lemon', 'Zitronenlimonade', 'Orangenlimonade',
      'Red Bull', 'Monster Energy|Monster', 'Rockstar', 'Eistee Pfirsich', 'Eistee Zitrone', 'Lipton Ice Tea|Lipton',
      'Capri-Sun|Capri Sonne', 'Kindergetränk', 'Traubensaft', 'Kirschsaft', 'Johannisbeersaft', 'Grapefruitsaft',
      'Tomatensaft', 'Karottensaft|Möhrensaft', 'Ananassaft', 'Maracujasaft|Maracujanektar', 'Orangennektar',
      'Smoothie', 'Direktsaft', 'Saftschorle', 'Rhabarberschorle', 'Johannisbeerschorle', 'Wasserkefir|Kombucha',
      'Sportgetränk|Isotonisches Getränk', 'Proteinshake', 'Pils', 'Helles', 'Weizenbier|Weißbier|Hefeweizen',
      'Alkoholfreies Weizen', 'Export', 'Kölsch', 'Altbier', 'Dunkles Bier|Dunkles', 'Bockbier|Bock',
      'Craft Beer|IPA', 'Bierkasten|Kasten Bier', 'Biermischgetränk', 'Cidre|Cider', 'Roséwein|Rosé', 'Glühwein',
      'Prosecco', 'Champagner', 'Alkoholfreier Sekt', 'Alkoholfreier Wein', 'Aperol', 'Hugo|Lillet', 'Wodka', 'Rum',
      'Gin', 'Whisky|Whiskey', 'Likör', 'Jägermeister', 'Korn|Doppelkorn', 'Obstler|Schnaps', 'Eierlikör', 'Amaretto',
      'Baileys', 'Kaffee gemahlen', 'Espressobohnen', 'Löslicher Kaffee|Instantkaffee',
      'Cappuccino Pulver|Instant Cappuccino', 'Kaffeesticks', 'Kapseln|Nespresso Kapseln',
      'Senseo Pads|Kaffeepads Senseo', 'Dolce Gusto Kapseln', 'Entkoffeinierter Kaffee', 'Pfefferminztee',
      'Kamillentee', 'Fencheltee', 'Ingwertee', 'Rooibostee|Rotbuschtee', 'Chai', 'Matcha', 'Earl Grey',
      'Eisteepulver', 'Trinkschokolade|Heiße Schokolade', 'Kaba|Nesquik', 'Kaffeeweißer',
    ],
  },
  {
    name: 'Baby',
    aliases: ['Babybedarf', 'Kinder'],
    items: [
      'Windeln', 'Feuchttücher', 'Babybrei|Gläschen', 'Babymilch|Säuglingsnahrung', 'Quetschies',
      'Windeln Größe 3', 'Windeln Größe 4', 'Windeln Größe 5', 'Pampers', 'Höschenwindeln|Pants', 'Schwimmwindeln',
      'Babypuder', 'Wundschutzcreme|Wundcreme', 'Babyshampoo', 'Babyöl', 'Babybad', 'Babykekse|Babykeks',
      'Getreidebrei|Milchbrei', 'Obstbrei|Fruchtbrei', 'Pre-Nahrung|Pre Milch', 'Folgemilch', 'Kindertee',
      'Babywasser', 'Schnuller', 'Babyflasche|Fläschchen', 'Stilleinlagen', 'Wickelunterlagen',
    ],
  },
  {
    name: 'Drogerie',
    aliases: ['Hygiene', 'Körperpflege', 'Bad'],
    items: [
      'Toilettenpapier|Klopapier', 'Küchenrolle|Küchentücher', 'Taschentücher', 'Zahnpasta', 'Zahnbürste', 'Zahnseide',
      'Duschgel', 'Shampoo', 'Spülung', 'Seife|Flüssigseife', 'Deo|Deodorant', 'Rasierer', 'Rasierschaum',
      'Bodylotion', 'Handcreme', 'Sonnencreme', 'Wattepads', 'Wattestäbchen', 'Binden', 'Tampons', 'Pflaster',
      'Zahnpasta Kinder', 'Elektrische Zahnbürste Aufsätze|Aufsteckbürsten', 'Mundspülung|Mundwasser',
      'Zahnzwischenraumbürsten|Interdentalbürsten', 'Haftcreme', 'Duschgel Männer', 'Duschbad|Duschcreme',
      'Schaumbad|Badezusatz', 'Anti-Schuppen Shampoo', 'Trockenshampoo', 'Haarkur|Haarmaske', 'Haarspray', 'Haargel',
      'Haarwachs', 'Haarfarbe|Haartönung', 'Haargummis', 'Deo Roller', 'Deospray', 'Antitranspirant', 'Rasierklingen',
      'Rasiergel', 'After Shave', 'Einwegrasierer', 'Gesichtscreme|Tagescreme', 'Nachtcreme', 'Feuchtigkeitscreme',
      'Nivea Creme|Nivea', 'Lippenpflege|Labello', 'Gesichtsreinigung|Waschgel', 'Abschminktücher', 'Mizellenwasser',
      'Make-up Entferner', 'Gesichtsmaske', 'Peeling', 'Make-up', 'Mascara', 'Lippenstift', 'Nagellack',
      'Nagellackentferner', 'Parfüm|Parfum', 'After Sun', 'Insektenschutz|Mückenspray', 'Slipeinlagen',
      'Menstruationstasse', 'Inkontinenzeinlagen', 'Kondome', 'Gleitgel', 'Schwangerschaftstest',
      'Feuchtes Toilettenpapier', 'Kosmetiktücher', 'Hygienetücher', 'Desinfektionsmittel',
      'Handdesinfektion|Desinfektionsgel', 'Fieberthermometer', 'Kopfschmerztabletten|Schmerzmittel', 'Ibuprofen',
      'Paracetamol', 'Nasenspray', 'Halsbonbons|Hustenbonbons', 'Vitamintabletten|Vitamine', 'Magnesium', 'Vitamin D',
      'Brausetabletten', 'Wärmepflaster', 'Kontaktlinsenflüssigkeit', 'Ohropax|Ohrstöpsel', 'Nagelschere',
      'Haarbürste|Kamm', 'Wattebäusche',
    ],
  },
  {
    name: 'Haushalt',
    aliases: ['Putzmittel', 'Reinigung', 'Haushaltswaren'],
    items: [
      'Spülmittel', 'Spülmaschinentabs|Tabs', 'Waschmittel', 'Weichspüler', 'Allzweckreiniger', 'Badreiniger',
      'WC-Reiniger', 'Glasreiniger', 'Schwämme|Spülschwamm', 'Müllbeutel|Mülltüten', 'Alufolie', 'Frischhaltefolie',
      'Backpapier', 'Gefrierbeutel', 'Batterien', 'Kerzen', 'Streichhölzer', 'Teelichter',
      'Handspülmittel', 'Spülmaschinensalz|Regeneriersalz', 'Klarspüler', 'Maschinenpfleger|Spülmaschinenreiniger',
      'Vollwaschmittel', 'Colorwaschmittel', 'Feinwaschmittel', 'Wollwaschmittel', 'Waschpulver',
      'Flüssigwaschmittel', 'Waschmittel Pods|Caps', 'Fleckentferner', 'Gallseife', 'Hygienespüler', 'Entkalker',
      'Waschmaschinenreiniger', 'Farbfangtücher', 'Trocknertücher', 'Bügelwasser', 'Küchenreiniger', 'Fettlöser',
      'Backofenreiniger', 'Entkalker Wasserkocher', 'Essigreiniger', 'Zitronensäure', 'Scheuermilch',
      'Bodenreiniger|Wischpflege', 'Holzpflege', 'Edelstahlreiniger', 'Abflussreiniger|Rohrreiniger',
      'Schimmelentferner', 'WC-Steine|WC Duftspüler', 'Duftkerze', 'Raumduft|Lufterfrischer', 'Mikrofasertücher',
      'Putztücher|Wischtücher', 'Staubtücher', 'Spültücher', 'Topfschwamm|Stahlwolle',
      'Gummihandschuhe|Haushaltshandschuhe', 'Einweghandschuhe', 'Wischmopp Bezug', 'Staubsaugerbeutel',
      'Müllbeutel 35 l', 'Biomüllbeutel', 'Gelbe Säcke', 'Brotbeutel|Brottüten', 'Gefrierdosen|Frischhaltedosen',
      'Butterbrotpapier', 'Zipbeutel', 'Muffinpapier', 'Servietten', 'Pappteller', 'Pappbecher',
      'Plastikbesteck|Einwegbesteck', 'Strohhalme', 'Grillkohle|Holzkohle', 'Grillanzünder|Anzünder', 'Feuerzeug',
      'Glühbirnen|LED Lampe', 'Klebeband|Tesafilm', 'Geschenkpapier', 'Kaffeefilter|Filtertüten',
      'Wasserfilter Kartuschen|Brita', 'Insektenspray', 'Mottenschutz', 'Schuhcreme', 'Pflanzenerde|Blumenerde',
      'Dünger', 'Streusalz', 'Taschen|Einkaufstüten',
    ],
  },
  {
    name: 'Tierbedarf',
    aliases: ['Tierfutter', 'Haustier'],
    items: [
      'Katzenfutter', 'Hundefutter', 'Katzenstreu', 'Hundeleckerli',
      'Katzenfutter nass|Nassfutter Katze', 'Katzenfutter trocken|Trockenfutter Katze', 'Katzensnacks|Katzenleckerli',
      'Hundefutter nass', 'Hundefutter trocken|Trockenfutter Hund', 'Kauknochen|Kausnack', 'Hundekotbeutel',
      'Vogelfutter', 'Meisenknödel', 'Fischfutter', 'Kleintierfutter|Kaninchenfutter', 'Heu', 'Einstreu',
      'Welpenfutter', 'Kitten Futter',
    ],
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
