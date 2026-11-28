/** Common wine regions for quick entry; custom countries and regions stay possible.
 * These suggestions do not replace the separate appellation field.
 */
export const WINE_REGIONS: Record<string, readonly string[]> = {
  'Argentinië': ['Mendoza', 'Salta', 'San Juan', 'Patagonië', 'La Rioja'],
  'Australië': ['Barossa Valley', 'Clare Valley', 'Eden Valley', 'McLaren Vale', 'Adelaide Hills', 'Coonawarra', 'Margaret River', 'Hunter Valley', 'Yarra Valley', 'Tasmanië'],
  'België': ['Vlaanderen', 'Wallonië', 'Hageland', 'Haspengouw', 'Heuvelland', 'Maasvallei'],
  'Chili': ['Maipo Valley', 'Colchagua Valley', 'Casablanca Valley', 'Aconcagua Valley', 'Cachapoal Valley', 'Curicó Valley', 'Maule Valley', 'Itata Valley', 'Bío-Bío Valley', 'Limarí Valley'],
  'Duitsland': ['Ahr', 'Baden', 'Franken', 'Hessische Bergstraße', 'Mittelrhein', 'Mosel', 'Nahe', 'Pfalz', 'Rheingau', 'Rheinhessen', 'Saale-Unstrut', 'Sachsen', 'Württemberg'],
  'Frankrijk': ['Alsace', 'Beaujolais', 'Bordeaux', 'Bourgogne', 'Champagne', 'Corse', 'Jura', 'Languedoc-Roussillon', 'Loire', 'Provence', 'Rhône', 'Savoie', 'Sud-Ouest'],
  'Georgië': ['Kacheti', 'Kartli', 'Imereti', 'Ratsja-Letsjchoemi'],
  'Griekenland': ['Macedonië', 'Thessalië', 'Centraal-Griekenland', 'Peloponnesos', 'Kreta', 'Santorini', 'Samos'],
  'Hongarije': ['Tokaj', 'Eger', 'Villány', 'Szekszárd', 'Balaton', 'Somló'],
  'Italië': ['Abruzzo', 'Basilicata', 'Calabria', 'Campania', 'Emilia-Romagna', 'Friuli-Venezia Giulia', 'Lazio', 'Liguria', 'Lombardia', 'Marche', 'Molise', 'Piemonte', 'Puglia', 'Sardegna', 'Sicilia', 'Toscane', 'Trentino-Alto Adige', 'Umbria', 'Valle d’Aosta', 'Veneto'],
  'Kroatië': ['Istrië', 'Dalmatië', 'Slavonië'],
  'Libanon': ['Bekavallei'],
  'Nederland': ['Limburg', 'Gelderland', 'Noord-Brabant', 'Zeeland', 'Overijssel'],
  'Nieuw-Zeeland': ['Marlborough', 'Hawke’s Bay', 'Central Otago', 'Wairarapa', 'Nelson', 'Gisborne', 'Auckland', 'North Canterbury'],
  'Oostenrijk': ['Niederösterreich', 'Burgenland', 'Steiermark', 'Wien', 'Wachau', 'Kamptal', 'Kremstal', 'Weinviertel', 'Wagram', 'Thermenregion', 'Carnuntum', 'Traisental'],
  'Portugal': ['Alentejo', 'Algarve', 'Bairrada', 'Beira Interior', 'Dão', 'Douro', 'Lisboa', 'Madeira', 'Península de Setúbal', 'Tejo', 'Trás-os-Montes', 'Vinho Verde', 'Açores'],
  'Roemenië': ['Transsylvanië', 'Moldavië', 'Muntenië', 'Oltenië', 'Dobroedzja', 'Banaat'],
  'Slovenië': ['Primorska', 'Podravje', 'Posavje'],
  'Spanje': ['Andalusië', 'Aragón', 'Asturië', 'Balearen', 'Baskenland', 'Canarische Eilanden', 'Cantabrië', 'Castilla-La Mancha', 'Castilla y León', 'Catalonië', 'Extremadura', 'Galicië', 'La Rioja', 'Madrid', 'Murcia', 'Navarra', 'Valencia', 'Rioja', 'Ribera del Duero', 'Priorat', 'Rías Baixas'],
  'Uruguay': ['Canelones', 'Maldonado', 'Montevideo', 'Colonia', 'San José'],
  'Verenigde Staten': ['Californië', 'Oregon', 'Washington', 'New York', 'Virginia'],
  'Zuid-Afrika': ['Stellenbosch', 'Paarl', 'Franschhoek', 'Swartland', 'Walker Bay', 'Elgin', 'Constantia', 'Robertson', 'Worcester', 'Klein Karoo'],
  'Zwitserland': ['Valais', 'Vaud', 'Genève', 'Ticino', 'Duitstalig Zwitserland'],
};

export const WINE_COUNTRIES = Object.keys(WINE_REGIONS).sort((a, b) => a.localeCompare(b, 'nl'));
